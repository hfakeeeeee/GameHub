import { deal, play, moves, schedule, type Hands } from "./cards";
import {
  avatars,
  player,
  defaults,
  wallet,
  frames,
  canStart,
  turn,
  type State,
} from "./shared";
import {
  guestHash,
  loadProfile,
  settle,
  equip,
  type Profile,
  type Settlement,
} from "./profiles";
type Env = { ROOMS: DurableObjectNamespace; DATABASE_URL?: string };
// Local burst guard per Worker instance, independent of per-seat limits.
const connections = new Map<string, { count: number; until: number }>();
export default {
  fetch(req: Request, env: Env) {
    const code = new URL(req.url).pathname.match(
      /^\/rooms\/([A-Z2-9]{6})$/,
    )?.[1];
    if (!code || req.headers.get("Upgrade") !== "websocket")
      return new Response("Bad request", { status: 400 });
    const origin = req.headers.get("Origin");
    if (
      origin &&
      origin !== new URL(req.url).origin &&
      origin !== "https://hfakeeeeee.github.io"
    ) {
      const devHost = new URL(req.url).hostname;
      if (!["localhost", "127.0.0.1"].includes(devHost))
        return new Response("Origin refused", { status: 403 });
    }
    const ip = req.headers.get("CF-Connecting-IP") || "local";
    const now = Date.now();
    if (connections.size >= 2048)
      for (const [key, val] of connections)
        if (val.until <= now) connections.delete(key);
    let rate = connections.get(ip);
    if (!rate || rate.until <= now) {
      rate = { count: 0, until: now + 10000 };
      if (connections.size < 2048) connections.set(ip, rate);
    }
    if (++rate.count > 150)
      return new Response("Too many connections", { status: 429 });
    return env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(req);
  },
};
type Account = { hash: string; games: number; wins: number; points: number };
type Data = {
  accounts: Record<string, Account>;
  recorded: number;
  hands: Hands;
  state: State;
  sessions: Record<string, string>;
};
const initial = (): Data => ({
  accounts: {},
  recorded: 0,
  hands: {},
  sessions: {},
  state: {
    host: "",
    winner: "",
    trick: [],
    buried: 0,
    cut: null,
    rules: { ...defaults },
    history: [],
    round: 0,
    chain: 0,
    event: "",
    seq: 0,
    chat: [],
    game: "cards",
    active: "",
    last: "",
    table: [],
    first: null,
    players: [],
    version: 0,
    phase: "waiting",
    locked: false,
    deadline: 0,
  },
});
export class Room {
  data = initial();
  private queue: Settlement[] = [];
  private retryAt = 0;
  private retries = 0;
  constructor(
    private ctx: DurableObjectState,
    private env: Env,
  ) {
    ctx.blockConcurrencyWhile(async () => {
      this.data = (await ctx.storage.get<Data>("room")) ?? initial();
      if (!this.data.state.rules) this.data = initial();
      this.data.accounts ??= {};
      this.data.recorded ??= this.s.round;
      this.queue = (await ctx.storage.get<Settlement[]>("settlements")) ?? [];
      // Preserve sessions and hands when a pre-upgrade room wakes up.
      const s = this.s;
      if (!s.trick) {
        s.trick = [];
        s.buried = 0;
        s.cut = null;
        s.winner = s.players.find((p) => p.place === 1)?.id ?? "";
        for (const p of s.players) Object.assign(p, wallet());
      }
    });
  }
  fetch() {
    if (this.ctx.getWebSockets().length >= 16)
      return new Response("Busy", { status: 429 });
    const pair = new WebSocketPair();
    this.ctx.acceptWebSocket(pair[1]);
    this.ctx.setWebSocketAutoResponse(
      new WebSocketRequestResponsePair("ping", "pong"),
    );
    return new Response(null, { status: 101, webSocket: pair[0] });
  }
  get s() {
    return this.data.state;
  }
  private setAccount(
    p: State["players"][number],
    hash: string,
    profile: Profile,
  ) {
    const { coins, frame, owned, games, wins, points } = profile;
    Object.assign(p, { coins, frame, owned });
    this.data.accounts[p.id] = { hash, games, wins, points };
  }
  private enqueue() {
    const s = this.s;
    if (
      s.game !== "cards" ||
      s.phase !== "result" ||
      s.round <= this.data.recorded
    )
      return;
    this.data.recorded = s.round;
    const rows = s.players.flatMap((p) => {
      const account = this.data.accounts[p.id];
      return account && !p.bot
        ? [
            {
              guest_hash: account.hash,
              place: p.place,
              delta: p.delta,
              earned: p.earned,
            },
          ]
        : [];
    });
    if (rows.length) {
      this.queue.push({
        match: crypto.randomUUID(),
        at: new Date().toISOString(),
        rows,
      });
      this.ctx.storage.put("settlements", this.queue);
    }
  }
  private async flush() {
    const batch = this.queue[0];
    if (!batch || !this.env.DATABASE_URL || Date.now() < this.retryAt) return;
    try {
      const balances = await settle(this.env.DATABASE_URL, batch);
      this.queue.shift();
      if (this.queue.length) this.ctx.storage.put("settlements", this.queue);
      else this.ctx.storage.delete("settlements");
      this.retries = this.retryAt = 0;
      for (const p of this.s.players) {
        const hash = this.data.accounts[p.id]?.hash;
        const row = balances.find((b) => b.guest_hash === hash);
        if (
          row &&
          !this.queue.some((b) => b.rows.some((r) => r.guest_hash === hash))
        )
          this.setAccount(p, row.guest_hash, row);
      }
    } catch {
      this.retryAt =
        Date.now() + Math.min(300000, 2000 * 2 ** Math.min(this.retries++, 8));
      console.warn("GameHub: retrying pending results");
    }
  }
  save(chat = false) {
    this.enqueue();
    const s = this.s;
    if (!chat) s.version++;
    if (!s.players.some((p) => !p.bot)) {
      this.data = initial();
      this.ctx.storage.delete("room");
      if (this.queue.length && this.env.DATABASE_URL)
        this.ctx.storage.setAlarm(Math.max(Date.now() + 50, this.retryAt));
      else this.ctx.storage.deleteAlarm();
      return;
    }
    this.ctx.storage.put("room", this.data);
    const next = Math.min(
      ...[
        this.queue.length && this.env.DATABASE_URL
          ? Math.max(Date.now() + 50, this.retryAt)
          : 0,
        s.deadline,
        ...s.players.map((p) => p.away),
      ].filter(Boolean),
    );
    if (isFinite(next)) this.ctx.storage.setAlarm(next);
    else this.ctx.storage.deleteAlarm();

    for (const ws of this.ctx.getWebSockets()) {
      const id = ws.deserializeAttachment();
      if (!id || ws.readyState !== 1) continue;
      const a = this.data.accounts[id];
      const profile = a
        ? {
            games: a.games,
            wins: a.wins,
            points: a.points,
            pending: this.queue.some((b) =>
              b.rows.some((r) => r.guest_hash === a.hash),
            ),
          }
        : null;
      const players = s.players.map((p) =>
        p.id === id ? p : { ...p, owned: [], coins: 0 },
      );
      ws.send(
        JSON.stringify({
          state: { ...s, players },
          profile,
          hand: this.data.hands[id] ?? [],
        }),
      );
    }
  }
  advance() {
    this.s.deadline = turn(this.s) ? Date.now() + 20000 : 0;
    if (!this.s.deadline) this.s.phase = "result";
  }
  roll() {
    const p = turn(this.s);
    if (!p) return;
    let n;
    do {
      n = crypto.getRandomValues(new Uint8Array(1))[0];
    } while (n >= 252);
    p.roll = (n % 6) + 1;
    this.advance();
  }
  reset() {
    Object.assign(this.s, {
      phase: "waiting",
      trick: [],
      buried: 0,
      cut: null,
      deadline: 0,
      table: [],
      active: "",
      last: "",
      first: null,
    });
    this.data.hands = {};
    for (const p of this.s.players)
      Object.assign(p, {
        roll: 0,
        ready: p.bot,
        place: 0,
        delta: 0,
        earned: 0,
        notes: [],
        count: 0,
        skipped: false,
      });
  }

  remove(id: string) {
    const s = this.s,
      p = s.players.find((v) => v.id === id);
    if (!p) return;
    delete this.data.sessions[id];
    delete this.data.accounts[id];
    if (s.host === id)
      s.host =
        s.players.find((v) => !v.bot && !v.away && v !== p)?.id ??
        s.players.find((v) => !v.bot && v !== p)?.id ??
        "";
    if (s.game === "cards" && s.phase !== "waiting") {
      p.bot = true;
      p.away = 0;
      p.ready = true;
      if (s.active === id) schedule(s);
      return;
    }
    s.players = s.players.filter((v) => v.id !== id);
    if (s.players.length < 2) {
      this.reset();
      s.locked = false;
    } else if (s.game === "dice" && s.phase === "playing") this.advance();
  }
  alarm() {
    return this.ctx.blockConcurrencyWhile(async () => {
      await this.flush();
      const now = Date.now();
      const expired = this.s.players.filter((p) => p.away && p.away <= now);
      for (const p of expired) this.remove(p.id);
      const due = this.s.deadline && this.s.deadline <= now;
      if (due) {
        const s = this.s;
        if (s.game === "dice") this.roll();
        else
          play(
            s,
            this.data.hands,
            s.active,
            s.players.find((v) => v.id === s.active)?.bot
              ? (moves(this.data.hands[s.active], s)[0] ?? [])
              : s.table.length
                ? []
                : [this.data.hands[s.active][0]],
          );
      }
      this.save(!due && !expired.length);
    });
  }
  webSocketClose(ws: WebSocket) {
    const id = ws.deserializeAttachment();
    const p = this.s.players.find((p) => p.id === id);
    if (p) {
      p.away = Date.now() + 90000;
      this.save();
    }
    ws.close();
  }
  webSocketError(ws: WebSocket) {
    this.webSocketClose(ws);
  }
  limits = new WeakMap<WebSocket, number[]>();
  webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer) {
    return this.ctx.blockConcurrencyWhile(async () => {
      await this.handle(ws, raw);
    });
  }
  private async handle(ws: WebSocket, raw: string | ArrayBuffer) {
    const id = ws.deserializeAttachment();
    const fail = (error: string) => {
      ws.send(JSON.stringify({ error }));
      if (!id) ws.close(4000, "rejected");
    };
    if (typeof raw !== "string" || raw.length > 1024)
      return fail("Tin nhắn quá dài");
    const now = Date.now();
    const recent = (this.limits.get(ws) ?? []).filter((t) => t > now - 2000);
    if (recent.length >= 30) return fail("Thao tác quá nhanh");
    this.limits.set(ws, [...recent, now]);
    let m;
    try {
      m = JSON.parse(raw);
    } catch {
      return fail("Sai định dạng");
    }
    if (!m || typeof m.action !== "string") return fail("Lệnh không hợp lệ");
    const s = this.s;
    if (!id) {
      let p = s.players.find(
        (p) =>
          !p.bot &&
          typeof m.token === "string" &&
          this.data.sessions[p.id] === m.token,
      );
      if (!p) {
        if (m.action === "resume")
          return fail("Phiên đã hết hạn. Hãy vào lại phòng.");
        if (!["create", "join"].includes(m.action))
          return fail("Vui lòng vào phòng");
        if (m.action === "create" && s.players.length)
          return fail("Mã đã được sử dụng, vui lòng tạo lại");
        if (m.action === "join" && !s.players.length)
          return fail("Không tìm thấy phòng");
        if (s.locked || s.phase !== "waiting")
          return fail("Phòng đã khóa hoặc đang chơi");
        if (s.players.length >= 4) return fail("Phòng đã đủ 4 người");
        const name = typeof m.name === "string" ? m.name.trim() : "";
        if (
          !name ||
          name.length > 20 ||
          !Number.isInteger(m.avatar) ||
          !avatars[m.avatar]
        )
          return fail("Kiểm tra tên và avatar");
        if (s.players.some((p) => p.name.toLowerCase() === name.toLowerCase()))
          return fail("Tên này đã có trong phòng");
        p = player(name, m.avatar);
        const game = s.players.length
          ? s.game
          : m.game === "dice"
            ? "dice"
            : "cards";
        if (
          game === "cards" &&
          this.env.DATABASE_URL &&
          m.guest !== undefined
        ) {
          try {
            if (typeof m.guest !== "string")
              return fail("Phiên khách không hợp lệ");
            const hash = await guestHash(m.guest);
            if (Object.values(this.data.accounts).some((a) => a.hash === hash))
              return fail("Hồ sơ đã có ghế trong phòng này.");
            const profile = await loadProfile(
              this.env.DATABASE_URL,
              hash,
              name,
              m.avatar,
            );
            this.setAccount(p, hash, profile);
          } catch {
            return fail("Chưa tải được hồ sơ. Vui lòng thử lại.");
          }
        }
        s.game = game;
        if (!s.host) s.host = p.id;
        s.players.push(p);
        this.data.sessions[p.id] = crypto.randomUUID();
      } else {
        for (const old of this.ctx.getWebSockets())
          if (old.deserializeAttachment() === p.id) {
            old.serializeAttachment(null);
            old.close(4001, "replaced");
          }
        p.away = 0;
      }
      ws.serializeAttachment(p.id);
      ws.send(JSON.stringify({ id: p.id, token: this.data.sessions[p.id] }));
      return this.save();
    }
    const p = s.players.find((p) => p.id === id);
    if (!p) return fail("Phiên đã kết thúc");
    const host = s.host === id;
    if (m.action === "chat") {
      const text = typeof m.text === "string" ? m.text.trim() : "";
      if (!text || text.length > 160)
        return fail("Tin nhắn cần từ 1 đến 160 ký tự");
      if (s.chat.filter((v) => v.id === id && v.at > now - 5000).length >= 4)
        return fail("Hãy đợi một chút rồi gửi tiếp.");
      s.chat = [...s.chat.slice(-29), { id, name: p.name, text, at: now }];
      return this.save(true);
    }
    if (m.action === "leave") {
      ws.serializeAttachment(null);
      this.remove(id);
      ws.close(1000, "left");
      return this.save();
    }
    if (m.version !== s.version)
      return fail("Phòng vừa cập nhật. Thử lại nhé.");
    if (m.action === "frame" && s.game === "cards" && s.phase !== "playing") {
      const item = Number.isInteger(m.index) && frames[m.index];
      if (!item) return fail("Khung không hợp lệ");
      const account = this.data.accounts[id];
      if (account) {
        if (
          !this.env.DATABASE_URL ||
          this.queue.some((b) =>
            b.rows.some((r) => r.guest_hash === account.hash),
          )
        )
          return fail("Đang lưu kết quả, vui lòng thử lại.");
        try {
          const updated = await equip(
            this.env.DATABASE_URL,
            account.hash,
            m.index,
            item.cost,
          );
          if (!updated) return fail("Chưa đủ xu");
          this.setAccount(p, account.hash, updated);
          return this.save();
        } catch {
          return fail("Chưa cập nhật được ví. Hãy thử lại.");
        }
      }
      if (!p.owned.includes(m.index)) {
        if (p.coins < item.cost) return fail("Chưa đủ xu");
        p.coins -= item.cost;
        p.owned.push(m.index);
      }
      p.frame = m.index;
      return this.save();
    }
    if (host && s.phase === "waiting") {
      const target = s.players.find((v) => v.id === m.target && v !== p);
      if (m.action === "kick" && target) {
        for (const conn of this.ctx.getWebSockets())
          if (conn.deserializeAttachment() === target.id) {
            conn.serializeAttachment(null);
            conn.close(4002, "removed");
          }
        this.remove(target.id);
        return this.save();
      }
      if (m.action === "transfer" && target && !target.bot && !target.away) {
        s.host = target.id;
        p.ready = false;
        return this.save();
      }
      if (m.action === "bot" && s.game === "cards" && s.players.length < 4) {
        const i = Array.from({ length: 8 }, (_, i) => i).find(
          (i) => !s.players.some((v) => v.name === "Máy " + (i + 1)),
        )!;
        s.players.push(player("Máy " + (i + 1), (i + 3) % 8, true));
        return this.save();
      }
      if (m.action === "rules" && s.game === "cards") {
        const { seconds, instant, penalties, chains } = m.rules ?? {};
        if (
          ![15, 30, 45, 60].includes(seconds) ||
          ![instant, penalties, chains].every((v) => typeof v === "boolean")
        )
          return fail("Luật không hợp lệ");
        s.rules = { seconds, instant, penalties, chains };
        for (const v of s.players) v.ready = v.bot;
        return this.save();
      }
    }
    if (m.action === "ready" && s.phase === "waiting" && !host)
      p.ready = !p.ready;
    else if (m.action === "lock" && host && s.phase === "waiting")
      s.locked = !s.locked;
    else if (
      m.action === "start" &&
      host &&
      s.phase === "waiting" &&
      canStart(s)
    ) {
      s.phase = "playing";
      if (s.game === "cards") this.data.hands = deal(s);
      else this.advance();
    } else if (m.action === "play" && s.game === "cards") {
      if (!play(s, this.data.hands, p.id, m.cards))
        return fail("Nước bài không hợp lệ");
    } else if (
      s.game === "dice" &&
      m.action === "roll" &&
      s.phase === "playing" &&
      turn(s) === p
    )
      this.roll();
    else if (m.action === "reset" && host && s.phase === "result") this.reset();
    else return fail("Chưa thể thực hiện thao tác này");
    this.save();
  }
}
