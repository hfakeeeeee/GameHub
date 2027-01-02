// Plays whole games through the Worker as fast as it answers.
import assert from "node:assert/strict";
import { once } from "node:events";
import { setTimeout as sleep } from "node:timers/promises";
import WebSocket from "ws";
import { guest, balance, audit, sql } from "./qa-wallet.mjs";
async function until(f, ms = 12000) {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(20))
    if (await f()) return;
  throw Error("Timeout " + f);
}
function play(c) {
  const { ty: t, version, active, phase } = c.state ?? {};
  if (!t || phase !== "playing" || c.idle || c.sent === version) return;
  if (t.stage === "trade") {
    if (t.trade.to !== c.id) return;
    c.sent = version;
    c.trades++;
    return c.send("answer", { yes: true });
  }
  if (active !== c.id) return;
  c.sent = version;
  const lands = Object.keys(t.own)
    .map(Number)
    .filter((n) => t.own[n].id === c.id);
  const me = t.seats[c.id];
  if (t.stage === "buy") return c.send("buy", { yes: true });
  // Few houses, so that debts come up too.
  if (t.stage === "build") return c.send("build", { count: 1 });
  if (t.stage === "debt") {
    c.debts++;
    return c.send("sell", { cell: lands[0] });
  }
  if (me.jam && me.cash >= 50 && t.turns % 2)
    return c.send("exit", { how: "fee" });
  const plain = lands.find((n) => !t.own[n].level);
  if (!t.offers && plain && t.turns % 5 === 2)
    return c.send("offer", {
      target: c.state.players.find((p) => p.id !== c.id && !t.seats[p.id].out)
        .id,
      give: [plain],
      get: [],
      cash: 0,
    });
  c.send("roll");
}
async function table(n, bots = 0) {
  const room = Array.from(
    crypto.getRandomValues(new Uint8Array(6)),
    (v) => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[v % 32],
  ).join("");
  const list = [];
  for (let i = 0; i < n; i++) {
    const c = { g: await guest(20), trades: 0, debts: 0 },
      ws = new WebSocket("ws://127.0.0.1:8787/rooms/" + room);
    c.send = (action, data = {}) => {
      c.error = null;
      ws.send(JSON.stringify({ action, version: c.state?.version, ...data }));
    };
    c.me = () => c.state.players.find((p) => p.id === c.id);
    ws.on("message", (raw) => {
      Object.assign(c, JSON.parse(raw));
      if (c.error === "Thao tác quá nhanh")
        return setTimeout(() => {
          c.error = c.sent = null;
          play(c);
        }, 400);
      if (c.error && c.state?.ty) c.failed ??= c.error;
      play(c);
    });
    await once(ws, "open");
    c.send(i ? "join" : "create", {
      game: "tycoon",
      guest: c.g.key,
      name: "QA-" + i,
      avatar: 0,
    });
    await until(() => c.state || c.error);
    assert(c.state, c.error);
    list.push(c);
  }
  const host = list[0];
  for (let i = 1; i <= bots; i++) {
    host.send("bot");
    await until(() => host.state.players.length === n + i);
  }
  host.send("minutes", { count: 15 });
  await until(() => host.state.minutes === 15);
  for (const c of list.slice(1)) {
    await until(() => c.state.version === host.state.version);
    c.send("ready");
    await until(() => host.state.players.find((p) => p.id === c.id).ready);
  }
  return list;
}
const begin = async (list) => {
  list[0].send("start");
  await until(() => list.every((c) => c.state.ty));
};
const rows = (g) =>
  sql`SELECT game,earned FROM public.gh_results WHERE guest_hash=${g.hash}`;
const whole = async (n) => {
  const list = await table(n);
  await begin(list);
  await until(() => list.every((c) => c.state.phase === "result"), 960000);
  await until(() => list.every((c) => !c.profile.pending), 30000);
  let sum = 0;
  for (const c of list) {
    assert.equal(c.failed, undefined);
    const place = c.me().place,
      due = place === 1 ? n * (n - 1) : -2 * (place - 1);
    sum += due;
    assert.equal(c.me().delta, due);
    assert.equal(await balance(c.g), 20 + due);
    assert.deepEqual(await rows(c.g), [{ game: "co-ti-phu", earned: due }]);
  }
  assert.equal(sum, 0);
  await audit(list.map((c) => c.g));
  const t = list[0].state.ty;
  console.log(
    `A whole game for ${n} OK:`,
    t.turns,
    "rounds,",
    list.reduce((k, c) => k + c.trades, 0),
    "trades,",
    list.reduce((k, c) => k + c.debts, 0),
    "sales",
  );
};
await Promise.all([
  (async () => {
    // Leaving pays like the last place, and a computer takes the seat.
    const list = await table(3),
      [a, b, c] = list;
    for (const v of list) v.idle = true;
    await begin(list);
    // Nobody may act for somebody else, or make up dice.
    const other = list.find((v) => v.id !== a.state.active),
      turn = list.find((v) => v.id === a.state.active);
    other.send("roll");
    await until(() => other.error);
    turn.send("roll", { dice: [6, 6], cash: 9999 });
    await until(() => a.state.ty.seq > 0);
    assert(a.state.ty.seats[turn.id].cash <= 1700);
    c.send("leave");
    await until(() => a.state.players.find((p) => p.id === c.id).bot);
    await until(async () => (await balance(c.g)) === 16);
    assert.deepEqual(await rows(c.g), [{ game: "co-ti-phu", earned: -4 }]);
    b.send("leave");
    await until(async () => (await balance(b.g)) === 16);
    await audit([b.g, c.g]);
    a.send("leave");
    console.log("Leaving a game OK");
  })(),
  (async () => {
    // With a computer at the table nobody pays.
    const [a] = await table(1, 2);
    a.idle = true;
    await begin([a]);
    assert.equal(a.state.ty.coins, false);
    a.send("leave");
    await sleep(1500);
    assert.equal(await balance(a.g), 20);
    assert.deepEqual(await rows(a.g), []);
    console.log("No coins with computers OK");
  })(),
  whole(2),
  whole(4),
  whole(6),
]);
process.exit(0);
