import assert from "node:assert/strict";
import { once } from "node:events";
import { setTimeout as sleep } from "node:timers/promises";
import WebSocket from "ws";
import { guest, balance, audit, sql } from "./qa-wallet.mjs";
async function until(f, ms = 9000) {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(15))
    if (await f()) return;
  throw Error("Timeout " + f);
}
const code = () =>
  Array.from(
    crypto.getRandomValues(new Uint8Array(6)),
    (v) => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[v % 32],
  ).join("");
async function enter(room, g, name, bjMode) {
  const ws = new WebSocket("ws://127.0.0.1:8787/rooms/" + room);
  const c = {
    ws,
    g,
    send(action, data = {}) {
      c.error = null;
      ws.send(
        JSON.stringify({
          action,
          version: c.state?.version,
          round: c.state?.round,
          ...data,
        }),
      );
    },
    me: () => c.state.players.find((p) => p.id === c.id),
  };
  ws.on("message", (raw) => Object.assign(c, JSON.parse(raw)));
  await once(ws, "open");
  c.send(bjMode ? "create" : "join", {
    game: "blackjack",
    bjMode,
    guest: g?.key,
    name,
    avatar: 0,
  });
  await until(() => c.state || c.error);
  return c;
}
async function table(mode, coins) {
  const room = code(),
    list = [];
  for (const [i, n] of coins.entries())
    list.push(
      await enter(
        room,
        typeof n === "number" ? await guest(n) : n,
        "QA-" + i,
        i ? undefined : mode,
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
  await until(() => list.every((c) => c.state.bj?.stage === "bets"));
}
const done = (c) => c.state.phase === "result" && !c.state.bj.syncing;
// Plays by asking for cards below 16, and stands otherwise.
async function finish(list, ms = 15000) {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(40)) {
    if (list.every(done)) return;
    for (const c of list) {
      const { bj, active, version } = c.state;
      if (bj?.stage !== "turn" || active !== c.id || c.sent === version)
        continue;
      c.sent = version;
      c.send("stand");
      await sleep(40);
      if (c.error) c.send("hit");
    }
  }
  throw Error("Round did not finish");
}
const leave = (list) => list.forEach((c) => c.send("leave"));
const tests = {
  async "a match in each mode"() {
    for (const mode of ["international", "vn"]) {
      const list = await table(mode, [60, 60, 60]);
      await start(list);
      for (let round = 1; round <= 3; round++) {
        for (const c of list)
          if (c.state.bj.banker !== c.id) c.send("bet", { amount: 4 });
        await until(() =>
          list.every((c) => !["bets", "funding"].includes(c.state.bj.stage)),
        );
        for (const c of list)
          for (const p of c.state.players)
            if (p.id !== c.id) {
              assert.equal(p.coins, 0);
              assert.equal(c.state.bj.seats[p.id].available, 0);
            }
        await finish(list);
        for (const c of list) {
          assert.equal(await balance(c.g), c.me().coins);
          assert.equal(c.state.bj.seats[c.id].available, c.me().coins);
        }
        if (mode === "vn")
          assert.equal(
            list.reduce((n, c) => n + c.me().coins, 0),
            180,
          );
        if (round < 3) {
          list[0].send("next");
          await until(() => list.every((c) => c.state.bj.stage === "bets"));
        }
      }
      await audit(list.map((c) => c.g));
      leave(list);
    }
  },
  async "one wallet at two tables"() {
    const g = await guest(6);
    const [a] = await table("international", [g]);
    const [b] = await table("international", [g]);
    await start([a]);
    await start([b]);
    a.send("bet", { amount: 6 });
    await until(() => !["bets", "funding"].includes(a.state.bj.stage));
    if (a.state.phase === "playing") assert.equal(await balance(g), 0);
    b.send("bet", { amount: 6 });
    await until(() => !["bets", "funding"].includes(b.state.bj.stage));
    if (b.state.bj.notice) {
      assert.match(b.state.bj.notice, /hủy/);
      assert.equal(b.me().delta, 0);
    }
    await finish([a]);
    await finish([b]);
    assert((await balance(g)) >= 0);
    await audit([g]);
    leave([a, b]);
  },
  async "leaving after the bet still settles"() {
    const list = await table("international", [40, 40]);
    await start(list);
    for (const c of list) c.send("bet", { amount: 10 });
    await until(() => list[0].state.bj.stage !== "bets");
    leave(list);
    // Both seats time out after 20 seconds each at most.
    await until(
      async () =>
        (
          await sql`SELECT 1 FROM public.gh_results WHERE game='blackjack' AND guest_hash=ANY(${list.map((c) => c.g.hash)})`
        ).length === 2,
      50000,
    );
    await audit(list.map((c) => c.g));
  },
  async "leaving before the deal is free"() {
    const list = await table("vn", [40, 40, 40]);
    await start(list);
    const bank = list.find((c) => c.state.bj.banker === c.id);
    const [x, y] = list.filter((c) => c !== bank);
    x.send("bet", { amount: 6 });
    await until(() => y.state.bj.seats[x.id].bet === 6);
    bank.send("leave");
    await until(() => x.state.phase === "result" && y.state.phase === "result");
    assert.equal(x.me().coins, 40);
    for (const c of list) assert.equal(await balance(c.g), 40);
    leave([x, y]);
  },
  async "a slow database keeps the bet once"() {
    const [a, b] = await table("international", [50, 50]);
    await start([a, b]);
    b.send("bet", { amount: 10 });
    await until(() => a.state.bj.seats[b.id].bet === 10);
    // Another connection holds the wallet longer than one request may take.
    const lock = sql.transaction([
      sql`SELECT 1 FROM public.gh_players WHERE guest_hash=${a.g.hash} FOR UPDATE`,
      sql`SELECT pg_sleep(14)`,
    ]);
    await sleep(400);
    a.send("bet", { amount: 10 });
    await until(() => a.state.bj.stage === "funding");
    // The room keeps answering, but the round can no longer be changed.
    for (const [action, data] of [["bet", { amount: 2 }], ["hit"], ["reset"]]) {
      a.send(action, data);
      await until(() => a.error);
    }
    b.send("leave");
    await until(() => a.state.bj.notice, 12000);
    await lock;
    await until(() => !["bets", "funding"].includes(a.state.bj.stage), 20000);
    const [{ n }] =
      await sql`SELECT count(*)::int AS n FROM public.gh_results WHERE guest_hash=${a.g.hash} AND game='blackjack-hold'`;
    assert.equal(n, 1);
    await finish([a], 40000);
    await audit([a.g, b.g]);
    assert.equal(
      (
        await sql`SELECT 1 FROM public.gh_results WHERE game='blackjack' AND guest_hash=${b.g.hash}`
      ).length,
      1,
    );
    leave([a]);
  },
  async "empty wallets and missing guests"() {
    const poor = await table("international", [1]);
    poor[0].send("start");
    await until(() => poor[0].error);
    assert.match(poor[0].state.walletMessage, /ít nhất 2 xu/);
    const pair = await table("vn", [-10, 30]);
    assert.match(pair[0].state.walletMessage, /2 người/);
    assert.match(
      (await enter(code(), null, "QA", "vn")).error,
      /Cần ví xu GameHub/,
    );
    leave([...poor, ...pair]);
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
results.forEach((r) => {
  if (r.reason) console.log("FAILED", r.reason);
});
process.exit(results.some((r) => r.reason) ? 1 : 0);
