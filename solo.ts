import { ranking } from "./ranking.ts";
import { bonus, guestHash, loadProfile, type Wallet } from "./profiles.ts";
import {
  boards,
  type Standing,
  type Board,
  checkinCoins,
  dailyCap,
  pairs,
  reward,
} from "./shared.ts";
export type Flip = {
  symbol: number;
  // Null for the first card of a pair.
  match: boolean | null;
  done?: { seconds: number; coins: number };
};
export type Reply = {
  error?: string;
  wallet?: Wallet;
  ranking?: Standing[];
  game?: string;
  flip?: Flip;
};
type Game = {
  id: string;
  cards: number[];
  open: number | null;
  found: number[];
  started: number;
};
export function newGame(): Game {
  const cards = Array.from({ length: pairs * 2 }, (_, i) => i >> 1);
  for (let i = cards.length - 1; i > 0; i--) {
    let v;
    do {
      v = crypto.getRandomValues(new Uint8Array(1))[0];
    } while (v >= 256 - (256 % (i + 1)));
    const j = v % (i + 1);
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return {
    id: crypto.randomUUID(),
    cards,
    open: null,
    found: [],
    started: 0,
  };
}
// Turns one card. The clock starts with the first one.
export function flip(g: Game, card: number, now: number): Flip | null {
  if (
    !Number.isInteger(card) ||
    card < 0 ||
    card >= g.cards.length ||
    card === g.open ||
    g.found.includes(card)
  )
    return null;
  g.started ||= now;
  const symbol = g.cards[card];
  if (g.open === null) {
    g.open = card;
    return { symbol, match: null };
  }
  const match = g.cards[g.open] === symbol;
  if (match) g.found.push(g.open, card);
  g.open = null;
  if (g.found.length < g.cards.length) return { symbol, match };
  const seconds = Math.round((now - g.started) / 100) / 10;
  return { symbol, match, done: { seconds, coins: reward(seconds) } };
}
// One instance per guest. It keeps the layout secret and measures the time.
export class Solo {
  private game: Game | null = null;
  // Coins won while the database was unreachable.
  private due = 0;
  private last: Promise<unknown> = Promise.resolve();
  private ctx: DurableObjectState;
  private env: { DATABASE_URL?: string };
  constructor(ctx: DurableObjectState, env: { DATABASE_URL?: string }) {
    this.ctx = ctx;
    this.env = env;
    ctx.blockConcurrencyWhile(async () => {
      this.game = (await ctx.storage.get<Game>("game")) ?? null;
      this.due = (await ctx.storage.get<number>("due")) ?? 0;
    });
  }
  async fetch(req: Request) {
    const m = (await req.json()) as Record<string, unknown>;
    // Requests of one guest run one at a time.
    const run = this.last.then(() => this.handle(m));
    this.last = run.catch(() => {});
    return Response.json(
      await run.catch((): Reply => {
        console.warn("GameHub: solo request failed");
        return { error: "Chưa tải được ví. Vui lòng thử lại." };
      }),
    );
  }
  private async pay(hash: string) {
    const url = this.env.DATABASE_URL!;
    const wallet = await bonus(url, hash, "memory", this.due, dailyCap);
    this.due = 0;
    await this.ctx.storage.delete("due");
    return wallet;
  }
  private async handle(m: Record<string, unknown>): Promise<Reply> {
    const hash = m.hash as string,
      url = this.env.DATABASE_URL;
    if (!url) return { error: "Máy chủ chưa bật hồ sơ khách." };
    if (m.action === "ranking") {
      if (typeof m.board !== "string" || !Object.hasOwn(boards, m.board))
        return { error: "Bảng xếp hạng không hợp lệ." };
      try {
        return { ranking: await ranking(url, hash, m.board as Board) };
      } catch {
        return { error: "Chưa tải được bảng xếp hạng. Thử lại nhé." };
      }
    }
    if (m.action === "wallet" || m.action === "checkin") {
      const name = typeof m.name === "string" ? m.name.trim() : "";
      const avatar = Number.isInteger(m.avatar) ? Number(m.avatar) : 0;
      await loadProfile(
        url,
        hash,
        name.slice(0, 20) || "Khách",
        Math.min(7, Math.max(0, avatar)),
      );
      if (m.action === "checkin")
        return {
          wallet: await bonus(url, hash, "checkin", checkinCoins, checkinCoins),
        };
      return { wallet: await this.pay(hash) };
    }
    if (m.action === "start") {
      this.game = newGame();
      await this.ctx.storage.put("game", this.game);
      return { game: this.game.id };
    }
    if (m.action === "flip") {
      const g = this.game;
      if (!g || g.id !== m.game) return { error: "Ván này đã kết thúc." };
      const result = flip(g, m.card as number, Date.now());
      if (!result) return { error: "Thẻ này đã lật rồi." };
      if (!result.done) {
        this.ctx.storage.put("game", g);
        return { flip: result };
      }
      this.game = null;
      this.due += result.done.coins;
      await this.ctx.storage.put("due", this.due);
      await this.ctx.storage.delete("game");
      // An unpaid reward is added the next time the wallet loads.
      const wallet = await this.pay(hash).catch(() => undefined);
      return { flip: result, wallet };
    }
    return { error: "Lệnh không hợp lệ" };
  }
}
export async function soloRequest(
  req: Request,
  rooms: DurableObjectNamespace,
): Promise<Response> {
  const text = await req.text();
  if (text.length > 1024) return new Response("Too long", { status: 400 });
  try {
    const { guest, ...rest } = JSON.parse(text);
    const hash = await guestHash(String(guest));
    return rooms.get(rooms.idFromName(hash)).fetch("https://solo/", {
      method: "POST",
      body: JSON.stringify({ ...rest, hash }),
    });
  } catch {
    return new Response("Bad request", { status: 400 });
  }
}
