import {
  actPoker,
  advancePoker,
  beginPoker,
  canDeal,
  cancelPoker,
  dealPoker,
  leavePoker,
  pokerHolds,
  removePoker,
  waitPoker,
} from "./poker";
import {
  advanceHorse,
  hurryHorse,
  moveHorse,
  rollHorse,
  stake,
  startHorse,
} from "./horse";
import {
  advanceTycoon,
  answer,
  build,
  buyLand,
  hurryTycoon,
  leaveJam,
  lengths,
  offer,
  rollTycoon,
  sell,
  startTycoon,
  tycoonStake,
} from "./tycoon";
import {
  newShoe,
  holds,
  dealFunded,
  begin,
  bet,
  move,
  view,
  advanceBlackjack,
  removeSeat,
} from "./blackjack";
import {
  settings,
  speeds,
  callEndsAt,
  startLoto,
  draw,
  claim,
  nextDraw,
  finishLoto,
  type Slips,
} from "./loto";
import { Solo, soloRequest } from "./solo";
export { Solo };
import { deal, play, moves, schedule, type Hands } from "./cards";
import {
  reactions,
  avatars,
  player,
  defaults,
  wallet,
  frames,
  walletIssue,
  betting,
  seatLimit,
  canStart,
  turn,
  type State,
} from "./shared";
import {
  guestHash,
  reserve,
  loadProfile,
  settle,
  equip,
  type Profile,
  type Settlement,
} from "./profiles";
type Env = {
  ROOMS: DurableObjectNamespace;
  SOLO: DurableObjectNamespace;
  DATABASE_URL?: string;
};
// Local burst guard per Worker instance, independent of per-seat limits.
const connections = new Map<string, { count: number; until: number }>();
export default {
  async fetch(req: Request, env: Env) {
    const solo = new URL(req.url).pathname === "/solo" && req.method === "POST";
    const code = new URL(req.url).pathname.match(
      /^\/rooms\/([A-Z2-9]{6})$/,
    )?.[1];
    if (!solo && (!code || req.headers.get("Upgrade") !== "websocket"))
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
    if (solo) {
      const res = await soloRequest(req, env.SOLO);
      const headers = new Headers(res.headers);
      if (origin) headers.set("Access-Control-Allow-Origin", origin);
      return new Response(res.body, { status: res.status, headers });
    }
    return env.ROOMS.get(env.ROOMS.idFromName(code!)).fetch(req);
  },
};
type Account = { hash: string; games: number; wins: number; points: number };
type Data = {
  funding?: { hold: string; match: string; ids: string[] };
  shoe: number[];
  slips: Slips;
  accounts: Record<string, Account>;
  recorded: number;
  hands: Hands;
  state: State;
  sessions: Record<string, string>;
};
const tycoonMoves: Record<
  string,
  (s: State, id: string, m: Record<string, unknown>) => boolean
> = {
  // Not passed on: the dice come from the server.
  roll: (s, id) => rollTycoon(s, id),
  buy: (s, id, m) => buyLand(s, id, m.yes),
  build: (s, id, m) => build(s, id, m.count),
  sell: (s, id, m) => sell(s, id, m.cell),
  exit: (s, id, m) => leaveJam(s, id, m.how),
  offer,
  answer: (s, id, m) => answer(s, id, m.yes),
};
const ledger = (game: State["game"]) =>
  game === "loto"
    ? "loto"
    : game === "horse"
      ? "ca-ngua"
      : game === "tycoon"
        ? "co-ti-phu"
        : "tien-len";
const initial = (): Data => ({
  shoe: [],
  slips: {},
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
  private flushing = false;
  private settled = 0;
  // Sockets waiting for Neon. The room keeps handling everyone else meanwhile.
  private waiting = new WeakSet<WebSocket>();
  constructor(
    private ctx: DurableObjectState,
    private env: Env,
  ) {
    ctx.blockConcurrencyWhile(async () => {
      this.data = (await ctx.storage.get<Data>("room")) ?? initial();
      if (!this.data.state.rules) this.data = initial();
      // Races saved before the second die start the current turn again.
      const race = this.data.state.horse;
      if (race && !race.dice)
        Object.assign(race, { dice: [0, 0], stage: "roll", moves: [] });
      this.data.accounts ??= {};
      this.data.slips ??= {};
      this.data.recorded ??= this.s.round;
      this.queue = (await ctx.storage.get<Settlement[]>("settlements")) ?? [];
      // Preserve sessions and hands when a pre-upgrade room wakes up.
      const s = this.s;
      // Old xu rooms never had wallets. Never convert their balances to coins.
      if (betting(s.game) && s.players.some((p) => !this.data.accounts[p.id]))
        this.data = initial();
      if (!s.trick) {
        s.trick = [];
        s.buried = 0;
        s.cut = null;
        s.winner = s.players.find((p) => p.place === 1)?.id ?? "";
        for (const p of s.players) Object.assign(p, wallet());
      }
      for (const p of s.players) {
        p.sheets ??= 1;
        p.paid ??= 0;
      }
      // Tickets from before several sheets cannot continue.
      if (s.loto && !s.loto.mode) {
        s.loto = settings();
        this.reset();
      }
    });
  }
  fetch() {
    if (this.ctx.getWebSockets().length >= 112)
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
  private startBlackjack(next = false) {
    this.data.shoe = begin(this.s, next ? this.s.bj : undefined);
    this.s.bj!.wallet = true;
  }
  private startPoker() {
    beginPoker(this.s, this.s.pk);
    this.data.hands = {};
  }
  private get round() {
    return this.s.bj ?? this.s.pk;
  }
  private holds() {
    const { bj, pk } = this.s;
    return bj ? holds(bj) : pk ? pokerHolds(pk) : [];
  }
  private async fund() {
    const s = this.s,
      b = this.round!,
      f = this.data.funding!;
    const requests = this.holds().map(({ id, amount }) => ({
      guest_hash: this.data.accounts[id].hash,
      amount,
    }));
    try {
      const balances = await reserve(
        this.env.DATABASE_URL!,
        s.bj ? "blackjack" : "poker",
        f.hold,
        requests,
      );
      if (this.data.funding !== f) return;
      const funded = balances.every((v) => v.held > 0);
      for (const p of s.players) {
        const row = balances.find(
          (v) => v.guest_hash === this.data.accounts[p.id].hash,
        );
        if (row) {
          p.coins = row.coins + row.held;
          const seat = s.bj?.seats[p.id];
          if (seat) {
            seat.available = p.coins - (funded ? seat.bet : 0);
            if (funded) seat.reserved = row.held;
          }
        }
      }
      if (funded) {
        delete b.notice;
        if (s.bj) dealFunded(s, this.data.shoe);
        else {
          this.data.shoe = newShoe(1);
          this.data.hands = dealPoker(s, this.data.shoe);
        }
      } else if (s.pk) {
        delete this.data.funding;
        cancelPoker(s);
      } else if (s.bj) {
        const b = s.bj;
        delete this.data.funding;
        for (const v of Object.values(b.seats)) {
          v.bet = 0;
          v.status = "Đã hủy";
        }
        b.notice = "Ví đã thay đổi · Ván bị hủy";
        b.over = !!walletIssue(s);
        b.stage = "settled";
        b.number--;
        s.phase = "result";
        s.deadline = 0;
      }
    } catch {
      b.notice = "Đang kết nối lại với ví…";
      s.deadline = Date.now() + 5000;
    }
    this.save();
  }
  private enqueue() {
    const s = this.s;
    if (this.round?.stage === "funding" && !this.data.funding) {
      this.data.funding = {
        hold: crypto.randomUUID(),
        match: crypto.randomUUID(),
        ids: this.holds().map((v) => v.id),
      };
    }
    if (s.game === "blackjack" || s.game === "poker") {
      const f = this.data.funding;
      if (s.phase === "result" && f) {
        this.queue.push({
          game: s.game,
          hold: f.hold,
          match: f.match,
          at: new Date().toISOString(),
          rows: f.ids.map((id) => {
            const p = s.players.find((v) => v.id === id)!;
            return {
              guest_hash: this.data.accounts[id].hash,
              place: p.delta > 0 ? 1 : 2,
              delta: p.delta,
              earned: p.delta,
            };
          }),
        });
        this.round!.syncing = true;
        delete this.data.funding;
        this.ctx.storage.put("settlements", this.queue);
      }
      return;
    }
    if (
      s.game === "dice" ||
      s.phase !== "result" ||
      s.round <= this.data.recorded
    )
      return;
    this.data.recorded = s.round;
    if ((s.horse ?? s.ty)?.coins === false) return;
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
        game: ledger(s.game),
        match: crypto.randomUUID(),
        at: new Date().toISOString(),
        rows,
      });
      this.ctx.storage.put("settlements", this.queue);
    }
  }
  private async flush() {
    const batch = this.queue[0];
    if (
      !batch ||
      this.flushing ||
      !this.env.DATABASE_URL ||
      Date.now() < this.retryAt
    )
      return;
    this.flushing = true;
    // Outlasts the query timeout, so the alarm set by save() only retries
    // when this instance was evicted before the query finished.
    this.retryAt = Date.now() + 10000;
    try {
      const balances = await settle(this.env.DATABASE_URL, batch);
      this.queue.shift();
      if (batch.hold && this.round?.syncing) {
        this.round.syncing = false;
        for (const p of this.s.players) {
          const row = balances.find(
            (r) => r.guest_hash === this.data.accounts[p.id].hash,
          );
          if (row && this.s.bj) this.s.bj.seats[p.id].available = row.coins;
          // Coins earned elsewhere count from the next hand.
          if (row && this.s.pk) p.coins = row.coins;
        }
      }
      this.settled++;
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
    this.flushing = false;
    this.save(true);
  }
  save(chat = false) {
    this.enqueue();
    const s = this.s;
    if (this.round?.stage === "settled") {
      for (const p of [...s.players])
        if (!this.data.sessions[p.id]) this.remove(p.id);
    }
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

    const roster =
      s.game === "loto"
        ? s.players.map(
            ({
              id,
              name,
              avatar,
              away,
              ready,
              sheets,
              frame,
              total,
              place,
              earned,
            }) => ({
              id,
              name,
              avatar,
              away,
              ready,
              sheets,
              frame,
              total,
              place,
              earned,
            }),
          )
        : null;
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
      const players = roster
        ? roster.map((p, i) => (p.id === id ? s.players[i] : p))
        : s.players.map((p) =>
            p.id === id ? p : { ...p, owned: [], coins: 0 },
          );
      ws.send(
        JSON.stringify({
          state: {
            ...s,
            players,
            walletMessage: betting(s.game) ? walletIssue(s) : undefined,
            bj: s.bj ? view(s.bj, id) : undefined,
          },
          profile,
          hand: this.data.hands[id] ?? [],
          slip: this.data.slips[id],
          serverTime: Date.now(),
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
    delete this.s.bj;
    delete this.s.pk;
    delete this.s.horse;
    delete this.s.ty;
    this.data.shoe = [];
    this.data.hands = {};
    this.data.slips = {};
    if (this.s.loto) this.s.loto = settings(this.s.loto);
    for (const p of this.s.players)
      Object.assign(p, {
        roll: 0,
        ready: p.bot,
        place: 0,
        delta: 0,
        earned: 0,
        paid: 0,
        notes: [],
        count: 0,
        skipped: false,
      });
  }

  // Leaving a running game still costs coins, so nobody quits to avoid a loss.
  private forfeit(p: State["players"][number]) {
    const s = this.s,
      account = this.data.accounts[p.id];
    if (s.phase !== "playing" || !account || p.bot) return;
    const cost =
      s.game === "loto"
        ? p.paid
        : s.game === "cards"
          ? (p.place || s.players.length) - 1
          : s.horse?.coins
            ? stake * (s.players.length - 1)
            : s.ty?.coins
              ? // Somebody who already went broke keeps that place.
                tycoonStake * (s.players.length - (s.ty.seats[p.id].out || 1))
              : 0;
    if (!cost) return;
    this.queue.push({
      game: ledger(s.game),
      match: crypto.randomUUID(),
      at: new Date().toISOString(),
      rows: [
        {
          guest_hash: account.hash,
          place: s.game === "loto" ? 2 : p.place || s.players.length,
          delta: 0,
          earned: -cost,
        },
      ],
    });
    this.ctx.storage.put("settlements", this.queue);
  }
  remove(id: string) {
    const s = this.s,
      p = s.players.find((v) => v.id === id);
    if (!p) return;
    // Once committed, leaving a socket cannot cancel losses or change payouts.
    // Keep the wallet until the result is queued. Timeouts play the absent seat.
    if (s.phase === "playing" && this.round && this.round.stage !== "bets") {
      delete this.data.sessions[id];
      p.away = Date.now() + 90000;
      if (s.host === id)
        s.host =
          s.players.find((v) => v !== p && !v.away)?.id ??
          s.players.find((v) => v !== p && this.data.sessions[v.id])?.id ??
          "";
      leavePoker(s, this.data.shoe, this.data.hands, id);
      return;
    }
    this.forfeit(p);
    delete this.data.sessions[id];
    delete this.data.slips[id];
    delete this.data.accounts[id];
    if (s.host === id)
      s.host =
        s.players.find((v) => !v.bot && !v.away && v !== p)?.id ??
        s.players.find((v) => !v.bot && v !== p)?.id ??
        "";
    if ((s.game === "cards" || s.horse || s.ty) && s.phase !== "waiting") {
      p.bot = true;
      p.away = 0;
      p.ready = true;
      if (s.ty) hurryTycoon(s, id);
      else if (s.active === id) {
        if (s.horse) hurryHorse(s);
        else schedule(s);
      }
      return;
    }
    s.players = s.players.filter((v) => v.id !== id);
    if (s.game === "blackjack") {
      removeSeat(s, this.data.shoe, id);
      return;
    }
    if (s.game === "poker") return removePoker(s, id);
    if (s.game === "loto" && s.phase !== "waiting") return;
    if (s.players.length < 2) {
      this.reset();
      s.locked = false;
    } else if (s.game === "dice" && s.phase === "playing") this.advance();
  }
  alarm() {
    if (this.round?.stage === "funding" && this.s.deadline <= Date.now())
      // Blocking the room here would also stop the query timeout. Bets, moves
      // and resets are refused in this stage, and leaving keeps the seat.
      return this.fund();
    // Not awaited: a slow database must not hold back the next turn or draw.
    this.ctx.waitUntil(this.flush());
    const now = Date.now();
    const expired = this.s.players.filter((p) => p.away && p.away <= now);
    for (const p of expired) this.remove(p.id);
    const due = this.s.deadline && this.s.deadline <= now;
    if (due) {
      const s = this.s;
      if (s.game === "blackjack") advanceBlackjack(s, this.data.shoe);
      else if (s.game === "poker") {
        if (s.phase === "playing")
          advancePoker(s, this.data.shoe, this.data.hands);
        // Wait for the last hand to be saved, or for players to reconnect.
        else if (this.queue.length) s.deadline = now + 1000;
        else if (!canDeal(s)) waitPoker(s);
        else this.startPoker();
      } else if (s.game === "loto") {
        if (s.loto!.checking || s.loto!.called.length === 90)
          finishLoto(s, this.data.slips);
        else draw(s, this.data.slips);
      } else if (s.horse) advanceHorse(s);
      else if (s.ty) advanceTycoon(s);
      else if (s.game === "dice") this.roll();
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
  private lastReaction = new WeakMap<WebSocket, number>();
  limits = new WeakMap<WebSocket, number[]>();
  webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer) {
    return this.handle(ws, raw);
  }
  private joinError(action: string, name: string) {
    const s = this.s;
    if (action === "create" && s.players.length)
      return "Mã đã được sử dụng, vui lòng tạo lại";
    if (action === "join" && !s.players.length) return "Không tìm thấy phòng";
    if (s.locked || s.phase !== "waiting")
      return "Phòng đã khóa hoặc đang chơi";
    const max = seatLimit(s.game);
    if (s.players.length >= max) return "Phòng đã đủ " + max + " người";
    if (s.players.some((p) => p.name.toLowerCase() === name.toLowerCase()))
      return "Tên này đã có trong phòng";
    return "";
  }
  private seated(hash: string) {
    return Object.values(this.data.accounts).some((a) => a.hash === hash);
  }
  // Other messages and alarms run during an await in here, and may replace
  // this.data. Validate again after every await before changing the room.
  private async handle(ws: WebSocket, raw: string | ArrayBuffer) {
    const id = ws.deserializeAttachment();
    const fail = (error: string) => {
      if (ws.readyState !== 1) return;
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
    let s = this.s;
    if (!id) {
      if (this.waiting.has(ws)) return;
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
        const name = typeof m.name === "string" ? m.name.trim() : "";
        if (
          !name ||
          name.length > 20 ||
          !Number.isInteger(m.avatar) ||
          !avatars[m.avatar]
        )
          return fail("Kiểm tra tên và avatar");
        const refused = this.joinError(m.action, name);
        if (refused) return fail(refused);
        p = player(name, m.avatar);
        const game = s.players.length
          ? s.game
          : m.game === "blackjack" || m.game === "poker"
            ? (m.game as "blackjack" | "poker")
            : m.game === "loto"
              ? "loto"
              : m.game === "horse" || m.game === "tycoon"
                ? (m.game as "horse" | "tycoon")
                : m.game === "dice"
                  ? "dice"
                  : "cards";
        if (betting(game) && (!this.env.DATABASE_URL || !m.guest))
          return fail(
            "Cần ví xu GameHub. Hãy mở trang qua HTTPS hoặc localhost.",
          );
        if (game !== "dice" && this.env.DATABASE_URL && m.guest !== undefined) {
          if (typeof m.guest !== "string")
            return fail("Phiên khách không hợp lệ");
          this.waiting.add(ws);
          let hash: string, profile: Profile, settled: number;
          try {
            hash = await guestHash(m.guest);
            if (this.seated(hash))
              return fail("Hồ sơ đã có ghế trong phòng này.");
            // Reload if results were posted meanwhile, the balance may be old.
            do {
              settled = this.settled;
              profile = await loadProfile(
                this.env.DATABASE_URL,
                hash,
                name,
                m.avatar,
              );
            } while (settled !== this.settled);
          } catch {
            return fail("Chưa tải được hồ sơ. Vui lòng thử lại.");
          } finally {
            this.waiting.delete(ws);
          }
          if (ws.readyState !== 1) return;
          s = this.s;
          const late = this.joinError(m.action, name);
          if (late) return fail(late);
          if (m.action === "join" && s.game !== game)
            return fail("Phòng vừa cập nhật. Thử lại nhé.");
          if (this.seated(hash))
            return fail("Hồ sơ đã có ghế trong phòng này.");
          this.setAccount(p, hash, profile);
        }
        if (!s.players.length && game === "blackjack")
          s.bjMode = m.bjMode === "international" ? "international" : "vn";
        s.game = game;
        if (game === "loto") s.loto ??= settings();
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
    if (s.game === "loto") {
      const l = s.loto!;
      if (
        m.action === "react" &&
        s.phase === "playing" &&
        m.round === s.round &&
        reactions.includes(m.emoji)
      ) {
        if (now - (this.lastReaction.get(ws) ?? 0) < 900) return;
        this.lastReaction.set(ws, now);
        const event = JSON.stringify({
          reaction: {
            emoji: m.emoji,
            name: p.name,
            at: now,
            id: crypto.randomUUID(),
          },
          round: s.round,
        });
        for (const peer of this.ctx.getWebSockets())
          if (peer.readyState === 1 && peer.deserializeAttachment())
            peer.send(event);
        return;
      }
      if (m.action === "again" && s.phase === "result" && m.round === s.round) {
        if (!host && typeof m.ready === "boolean") {
          p.ready = m.ready;
          return this.save();
        }
        if (host && m.ready === undefined && canStart(s)) {
          this.reset();
          s.phase = "playing";
          this.data.slips = startLoto(s);
          return this.save();
        }
        return fail("Chờ mọi người đồng ý chơi tiếp.");
      }
      if (
        m.action === "ready" &&
        s.phase === "waiting" &&
        !host &&
        typeof m.ready === "boolean" &&
        m.round === s.round
      ) {
        p.ready = m.ready;
        return this.save();
      }
      if (
        m.action === "sheets" &&
        s.phase === "waiting" &&
        [1, 2, 3].includes(m.count)
      ) {
        p.sheets = m.count;
        return this.save();
      }
      if (s.phase === "playing" && m.round === s.round) {
        const slip = this.data.slips[id];
        if (m.action === "mark") {
          if (
            !Number.isInteger(m.number) ||
            !Number.isInteger(m.sheet) ||
            typeof m.selected !== "boolean" ||
            !slip.tickets[m.sheet]?.some((row) => row.includes(m.number)) ||
            (l.assist && !l.called.includes(m.number))
          )
            return fail("Số này chưa được gọi hoặc không có trên vé");
          const mark = m.sheet * 100 + m.number;
          slip.marks = slip.marks.filter((n) => n !== mark);
          if (m.selected) slip.marks.push(mark);
          this.ctx.storage.put("room", this.data);
          ws.send(JSON.stringify({ marks: slip.marks, round: s.round }));
          return;
        }
        if (m.action === "claim") {
          const missed = l.miss;
          const wrong = claim(s, this.data.slips, id);
          // The table shows a wrong claim to everyone.
          if (wrong && l.miss === missed) return fail(wrong);
          return this.save();
        }
      }
    }
    // Bets are independent and may arrive simultaneously.
    if (s.bj && m.action === "bet") {
      if (
        m.round !== s.round ||
        now >= s.deadline ||
        !bet(s, this.data.shoe, id, m.amount)
      )
        return fail("Không thể đặt số xu này.");
      return this.save();
    }
    if (m.version !== s.version)
      return fail("Phòng vừa cập nhật. Thử lại nhé.");
    if (s.game === "loto" && host) {
      const l = s.loto!;
      if (
        m.action === "lotoSettings" &&
        s.phase === "waiting" &&
        ["ho", "doc"].includes(m.mode) &&
        typeof m.auto === "boolean" &&
        typeof m.assist === "boolean" &&
        speeds.includes(m.seconds)
      ) {
        l.mode = m.mode;
        l.auto = m.auto;
        l.assist = m.assist;
        l.seconds = m.seconds;
        for (const v of s.players) v.ready = false;
        return this.save();
      }
      if (s.phase === "playing" && !l.checking) {
        if (m.action === "draw" && !l.auto) {
          if (Date.now() < callEndsAt(l))
            return fail("Chờ gọi xong số hiện tại nhé");
          if (draw(s, this.data.slips)) return this.save();
        }
        if (m.action === "pause" && l.auto && l.called.length < 90) {
          l.paused = !l.paused;
          s.deadline = l.paused ? 0 : nextDraw(l);
          return this.save();
        }
      }
    }
    if (
      s.bj &&
      m.action === "next" &&
      s.phase === "result" &&
      host &&
      !s.bj.over
    ) {
      if (this.queue.length || walletIssue(s))
        return fail(walletIssue(s) || "Đang lưu ví xu.");
      this.startBlackjack(true);
      return this.save();
    }
    if (
      s.bj &&
      ["hit", "stand", "double", "split", "inspect"].includes(m.action)
    ) {
      if (now >= s.deadline || !move(s, this.data.shoe, id, m.action, m.target))
        return fail("Chưa đến lượt hoặc thao tác không hợp lệ.");
      return this.save();
    }
    if (s.pk && ["fold", "check", "call", "raise"].includes(m.action)) {
      const { shoe, hands } = this.data;
      if (
        now >= s.deadline ||
        !actPoker(s, shoe, hands, id, m.action, m.amount)
      )
        return fail("Chưa đến lượt hoặc thao tác không hợp lệ.");
      return this.save();
    }
    if (
      m.action === "frame" &&
      !betting(s.game) &&
      s.game !== "dice" &&
      s.phase !== "playing"
    ) {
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
        if (this.waiting.has(ws)) return;
        this.waiting.add(ws);
        try {
          const updated = await equip(
            this.env.DATABASE_URL,
            account.hash,
            m.index,
            item.cost,
          );
          if (!updated) return fail("Chưa đủ xu");
          // The seat may have been given up while the purchase was saved.
          if (this.data.accounts[id]?.hash !== account.hash) return;
          this.setAccount(p, account.hash, updated);
          return this.save();
        } catch {
          return fail("Chưa cập nhật được ví. Hãy thử lại.");
        } finally {
          this.waiting.delete(ws);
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
      if (
        m.action === "bot" &&
        ["cards", "horse", "tycoon"].includes(s.game) &&
        s.players.length < seatLimit(s.game)
      ) {
        const i = Array.from({ length: 8 }, (_, i) => i).find(
          (i) => !s.players.some((v) => v.name === "Máy " + (i + 1)),
        )!;
        s.players.push(player("Máy " + (i + 1), (i + 3) % 8, true));
        return this.save();
      }
      if (m.action === "horses" && s.game === "horse") {
        if (m.count !== 2 && m.count !== 4) return fail("Số ngựa không hợp lệ");
        s.horses = m.count;
        for (const v of s.players) v.ready = v.bot;
        return this.save();
      }
      if (m.action === "minutes" && s.game === "tycoon") {
        if (!lengths.includes(m.count)) return fail("Thời gian không hợp lệ");
        s.minutes = m.count;
        for (const v of s.players) v.ready = v.bot;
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
      if (betting(s.game)) {
        if (this.queue.length) {
          s.phase = "waiting";
          return fail("Đang lưu ví xu.");
        }
        if (s.game === "poker") this.startPoker();
        else this.startBlackjack();
      } else if (s.game === "loto") this.data.slips = startLoto(s);
      else if (s.game === "horse") startHorse(s);
      else if (s.game === "tycoon") startTycoon(s);
      else if (s.game === "cards") this.data.hands = deal(s);
      else this.advance();
    } else if (s.horse && m.action === "roll") {
      if (!rollHorse(s, id)) return fail("Chưa đến lượt tung xúc xắc.");
    } else if (s.horse && m.action === "move") {
      if (!moveHorse(s, id, m.piece, m.use))
        return fail("Ngựa này chưa đi được.");
    } else if (s.ty && Object.hasOwn(tycoonMoves, m.action)) {
      if (!tycoonMoves[m.action](s, id, m))
        return fail("Chưa làm được việc này.");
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
    else if (
      m.action === "reset" &&
      host &&
      s.phase === "result" &&
      !this.round?.syncing
    )
      this.reset();
    else return fail("Chưa thể thực hiện thao tác này");
    this.save();
  }
}
