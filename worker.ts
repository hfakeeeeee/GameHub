import { deal, play, type Hands } from "./cards";
import { avatars, canStart, turn, type State } from "./shared";
type Env = { ROOMS: DurableObjectNamespace };
export default {
  fetch(req: Request, env: Env) {
    const code = new URL(req.url).pathname.match(
      /^\/rooms\/([A-Z2-9]{6})$/,
    )?.[1];
    if (!code || req.headers.get("Upgrade") !== "websocket")
      return new Response("Bad request", { status: 400 });
    return env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(req);
  },
};
type Data = { hands: Hands; state: State; sessions: Record<string, string> };
const initial = (): Data => ({
  hands: {},
  sessions: {},
  state: {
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
  constructor(private ctx: DurableObjectState) {
    ctx.blockConcurrencyWhile(async () => {
      this.data = (await ctx.storage.get<Data>("room")) ?? initial();
    });
  }
  fetch() {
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
  save() {
    const s = this.s;
    s.version++;
    if (!s.players.length) {
      this.data = initial();
      this.ctx.storage.delete("room");
      this.ctx.storage.deleteAlarm();
      return;
    }
    this.ctx.storage.put("room", this.data);
    const next = Math.min(
      ...[s.deadline, ...s.players.map((p) => p.away)].filter(Boolean),
    );
    if (isFinite(next)) this.ctx.storage.setAlarm(next);
    else this.ctx.storage.deleteAlarm();

    for (const ws of this.ctx.getWebSockets())
      if (ws.deserializeAttachment() && ws.readyState === 1)
        ws.send(
          JSON.stringify({
            state: s,
            hand: this.data.hands[ws.deserializeAttachment()] ?? [],
          }),
        );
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
      deadline: 0,
      table: [],
      active: "",
      last: "",
      first: null,
    });
    this.data.hands = {};
    for (const p of this.s.players)
      Object.assign(p, { roll: 0, ready: false, count: 0, skipped: false });
  }
  remove(id: string) {
    const s = this.s;
    const current = turn(s)?.id;
    s.players = s.players.filter((p) => p.id !== id);
    delete this.data.sessions[id];
    if (s.game === "cards") {
      this.reset();
      s.locked = false;
      return;
    }
    if (s.players.length < 2) {
      s.phase = "waiting";
      s.deadline = 0;
      s.locked = false;
      for (const p of s.players) {
        p.roll = 0;
        p.ready = false;
      }
    } else if (s.phase === "playing" && id === current) this.advance();
  }
  alarm() {
    const now = Date.now();
    for (const p of this.s.players)
      if (p.away && p.away <= now) this.remove(p.id);
    if (this.s.deadline && this.s.deadline <= now) {
      const s = this.s;
      if (s.game === "dice") this.roll();
      else
        play(
          s,
          this.data.hands,
          s.active,
          s.table.length ? [] : [this.data.hands[s.active][0]],
        );
    }
    this.save();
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
  webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer) {
    const id = ws.deserializeAttachment();
    const fail = (error: string) => {
      ws.send(JSON.stringify({ error }));
      if (!id) ws.close(4000, "rejected");
    };
    if (typeof raw !== "string" || raw.length > 1024)
      return fail("Tin nhắn quá dài");
    let m;
    try {
      m = JSON.parse(raw);
    } catch {
      return fail("Sai định dạng");
    }
    if (!m || typeof m.action !== "string") return fail("Lệnh không hợp lệ");
    const s = this.s;
    if (!id) {
      let p = s.players.find((p) => this.data.sessions[p.id] === m.token);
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
        if (!s.players.length) s.game = m.game === "dice" ? "dice" : "cards";
        p = {
          count: 0,
          skipped: false,
          id: crypto.randomUUID(),
          name,
          avatar: m.avatar,
          ready: false,
          roll: 0,
          away: 0,
        };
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
    const host = s.players[0] === p;
    if (m.action === "leave") {
      ws.serializeAttachment(null);
      this.remove(id);
      ws.close(1000, "left");
      return this.save();
    }
    if (m.version !== s.version)
      return fail("Phòng vừa cập nhật. Thử lại nhé.");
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
