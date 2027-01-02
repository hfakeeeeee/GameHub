import assert from "node:assert/strict";
import { once } from "node:events";
import { setTimeout as sleep } from "node:timers/promises";
import WebSocket from "ws";
import { guest, balance, audit, sql } from "./qa-wallet.mjs";
async function until(f, ms = 12000) {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(15))
    if (await f()) return;
  throw Error("Timeout " + f);
}
const code = () =>
  Array.from(
    crypto.getRandomValues(new Uint8Array(6)),
    (v) => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[v % 32],
  ).join("");
async function enter(room, g, name, action) {
  const ws = new WebSocket("ws://127.0.0.1:8787/rooms/" + room);
  const c = {
    ws,
    g,
    send(action, data = {}) {
      c.error = null;
      ws.send(JSON.stringify({ action, version: c.state?.version, ...data }));
    },
    me: () => c.state.players.find((p) => p.id === c.id),
  };
  ws.on("message", (raw) => {
    Object.assign(c, JSON.parse(raw));
    const k = c.state?.pk;
    // Nobody may receive another hand before it is shown, or the deck.
    if (k && k.stage !== "runout" && k.stage !== "settled")
      for (const v of Object.values(k.seats))
        if (v.cards) c.leak = "cards on " + k.stage;
    if (c.shoe || c.hands || c.state?.shoe) c.leak = "deck";
  });
  await once(ws, "open");
  c.send(action, { game: "poker", guest: g?.key, name, avatar: 0 });
  await until(() => c.state || c.error);
  return c;
}
async function table(coins) {
  const room = code(),
    list = [];
  for (const [i, n] of coins.entries())
    list.push(
      await enter(
        room,
        typeof n === "number" ? await guest(n) : n,
        "QA-" + i,
        i ? "join" : "create",
      ),
    );
  for (const c of list.slice(1)) {
    await until(() => c.state.players.length === list.length);
    c.send("ready");
    await until(() => c.me().ready);
  }
  await until(() => list[0].state.version === list.at(-1).state.version);
  return list;
}
async function start(list) {
  list[0].send("start");
  await until(() => list.every((c) => c.state.pk));
}
const done = (c) => c.state.phase === "result" && !c.state.pk.syncing;
// Everybody calls, unless told otherwise.
async function finish(list, choose = () => undefined, ms = 40000) {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(20)) {
    if (list.every(done)) return;
    for (const c of list) {
      const { pk, active, version } = c.state;
      if (active !== c.id || c.sent === version) continue;
      c.sent = version;
      const v = pk.seats[c.id],
        owe = pk.bet > v.bet;
      const [action, amount] = choose(c, pk, v) ?? [owe ? "call" : "check"];
      c.send(action, { amount });
    }
  }
  throw Error("Hand did not finish");
}
const leave = (list) => list.forEach((c) => c.send("leave"));
const allIn = (c, k, v) =>
  k.stage === "preflop" && v.faced === undefined && v.bet + v.stack > k.bet
    ? ["raise", v.bet + v.stack]
    : undefined;
const tests = {
  async "hands follow each other and wallets match"() {
    const coins = [60, 60, 60, 260],
      list = await table(coins);
    await start(list);
    for (let n = 1; n <= 3; n++) {
      await until(() => list.every((c) => c.state.pk.number === n));
      await until(() => list.every((c) => c.hand?.length === 2));
      assert(list[3].state.pk.seats[list[3].id].start <= 200);
      assert(
        list.every((c) =>
          c.state.players.every((p) => p.id === c.id || !p.coins),
        ),
      );
      assert.equal(new Set(list.flatMap((c) => c.hand)).size, 8);
      await finish(list, (c, k, v) =>
        n === 2 && v.faced === undefined && k.stage === "flop" && !k.bet
          ? ["raise", 4]
          : undefined,
      );
      for (const c of list) assert.equal(await balance(c.g), c.me().coins);
      assert.equal(
        list.reduce((n, c) => n + c.me().coins, 0),
        440,
      );
      if (n < 3) await until(() => list[0].state.pk.number === n + 1, 15000);
    }
    await finish(list);
    await audit(list.map((c) => c.g));
    for (const c of list) assert.equal(c.leak, undefined);
    leave(list);
  },
  async "all-in hands with side pots"() {
    const list = await table([6, 14, 30]);
    await start(list);
    // Ties can prolong a match, so a few hands are enough here.
    for (let n = 1; n <= 4; n++) {
      await until(
        () => list.every((c) => c.state.pk.number === n && c.state.active),
        15000,
      );
      await finish(
        list.filter((c) => c),
        allIn,
      );
      await audit(list.map((c) => c.g));
      if (list[0].state.pk.over) break;
    }
    const left = await Promise.all(list.map((c) => balance(c.g)));
    assert.equal(
      left.reduce((a, b) => a + b),
      50,
    );
    list[0].send("reset");
    await until(() => list[0].state.phase === "waiting");
    leave(list);
  },
  async "one wallet at two tables"() {
    const g = await guest(20);
    const a = await table([g, 20]),
      b = await table([g, 20]);
    a[0].send("start");
    b[0].send("start");
    await until(() => [a, b].some(([c]) => c.state.pk?.notice?.includes("Ví")));
    const [win, lose] = a[0].state.pk.notice ? [b, a] : [a, b];
    assert.equal(lose[0].me().delta, 0);
    await finish(win);
    await audit([g, win[1].g, lose[1].g]);
    leave([...a, ...b]);
  },
  async "leaving folds and the rest play on"() {
    const list = await table([40, 40, 40]);
    await start(list);
    await until(() => list.every((c) => c.state.active));
    const first = list.find((c) => c.state.active === c.id),
      rest = list.filter((c) => c !== first);
    first.send("leave");
    await until(() => rest[0].state.pk.seats[first.id].folded);
    await finish(rest);
    await until(() => rest[0].state.players.length === 2);
    assert.equal(await balance(first.g), 40);
    // Then the small or big blind leaves and loses only that blind.
    await until(
      () => rest.every((c) => c.state.pk.number === 2 && c.state.active),
      15000,
    );
    rest[0].send("leave");
    await until(() => done(rest[1]));
    await audit(list.map((c) => c.g));
    assert(rest[1].state.pk.over);
    assert.equal((await balance(rest[1].g)) + (await balance(rest[0].g)), 80);
    leave([rest[1]]);
  },
  async "a slow database keeps the hold once"() {
    const list = await table([50, 50]),
      [a] = list;
    const lock = sql.transaction([
      sql`SELECT 1 FROM public.gh_players WHERE guest_hash=${a.g.hash} FOR UPDATE`,
      sql`SELECT pg_sleep(14)`,
    ]);
    await sleep(400);
    await start(list);
    await until(() => a.state.pk.notice);
    a.send("fold");
    await until(() => a.error);
    await lock;
    await until(() => a.state.active, 20000);
    const [{ n }] =
      await sql`SELECT count(*)::int AS n FROM public.gh_results WHERE guest_hash=${a.g.hash} AND game='poker-hold'`;
    assert.equal(n, 1);
    await finish(list);
    await audit(list.map((c) => c.g));
    leave(list);
  },
  async "empty wallets and missing guests"() {
    const list = await table([1, 30]);
    assert.match(list[0].state.walletMessage, /2 người/);
    list[0].send("start");
    await until(() => list[0].error);
    assert.match((await enter(code(), null, "QA", "create")).error, /Cần ví/);
    leave(list);
  },
};
const results = await Promise.allSettled(
  Object.entries(tests)
    .filter(([name]) => name.includes(process.argv[2] ?? ""))
    .map(async ([name, run]) => {
      await run();
      console.log("OK", name);
    }),
);
for (const r of results) if (r.reason) console.log("FAILED", r.reason);
process.exit(results.some((r) => r.reason) ? 1 : 0);
