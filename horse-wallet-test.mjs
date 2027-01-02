// Plays a whole game through the Worker. Takes about three minutes.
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
async function table(n) {
  const room = Array.from(
    crypto.getRandomValues(new Uint8Array(6)),
    (v) => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[v % 32],
  ).join("");
  const list = [];
  for (let i = 0; i < n; i++) {
    const c = { g: await guest(20) },
      ws = new WebSocket("ws://127.0.0.1:8787/rooms/" + room);
    c.send = (action, data = {}) => {
      c.error = null;
      ws.send(JSON.stringify({ action, version: c.state?.version, ...data }));
    };
    c.me = () => c.state.players.find((p) => p.id === c.id);
    ws.on("message", (raw) => {
      Object.assign(c, JSON.parse(raw));
      const { horse: h, active, version } = c.state ?? {};
      if (!h || active !== c.id || c.sent === version) return;
      assert(!c.error, c.error);
      c.sent = version;
      if (h.stage === "roll") c.send("roll");
      if (h.stage === "pick")
        c.send("move", { piece: h.moves[0].piece, use: h.moves[0].use });
    });
    await once(ws, "open");
    c.send(i ? "join" : "create", {
      game: "horse",
      guest: c.g.key,
      name: "QA-" + i,
      avatar: 0,
    });
    await until(() => c.state || c.error);
    assert(c.state, c.error);
    list.push(c);
  }
  for (const c of list.slice(1)) {
    await until(() => c.state.version === list[0].state.version);
    c.send("ready");
    await until(() => list[0].state.players.find((p) => p.id === c.id).ready);
  }
  list[0].send("start");
  await until(() => list.every((c) => c.state.horse));
  return list;
}
const rows = (g) =>
  sql`SELECT game,earned FROM public.gh_results WHERE guest_hash=${g.hash}`;
await Promise.all([
  (async () => {
    // Leaving pays like the last place, and a computer takes the seat.
    const [a, b, c] = await table(3);
    c.send("leave");
    await until(() => a.state.players.find((p) => p.id === c.id).bot);
    await until(async () => (await balance(c.g)) === 16);
    assert.deepEqual(await rows(c.g), [{ game: "ca-ngua", earned: -4 }]);
    a.send("leave");
    b.send("leave");
    await until(async () => (await balance(b.g)) === 16);
    await audit([a.g, b.g, c.g]);
    console.log("Leaving a race OK");
  })(),
  (async () => {
    const list = await table(2);
    await until(() => list.every((c) => c.state.phase === "result"), 900000);
    await until(() => list.every((c) => !c.profile.pending));
    for (const c of list) {
      const won = c.state.winner === c.id;
      assert.equal(await balance(c.g), won ? 22 : 18);
      assert.deepEqual(await rows(c.g), [
        { game: "ca-ngua", earned: won ? 2 : -2 },
      ]);
    }
    await audit(list.map((c) => c.g));
    console.log("A whole race and both wallets OK");
  })(),
]);
process.exit(0);
