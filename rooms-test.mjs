import { once } from "node:events";
import WebSocket from "ws";
import assert from "node:assert/strict";
import { setTimeout as wait } from "node:timers/promises";
const url =
  "ws://127.0.0.1:8787/rooms/" +
  Array.from(
    crypto.getRandomValues(new Uint8Array(6)),
    (v) => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[v % 32],
  ).join("");
async function until(f) {
  for (let i = 0; i < 300; i++) {
    if (f()) return;
    await wait(10);
  }
  throw Error("Timed out " + f);
}
async function enter(name, action = "join") {
  const ws = new WebSocket(url);
  const c = {
    ws,
    send: (action, extra = {}) => {
      c.error = null;
      ws.send(JSON.stringify({ ...extra, action, version: c.state?.version }));
    },
  };
  ws.on("message", (raw) => Object.assign(c, JSON.parse(raw)));
  await once(ws, "open");
  c.send(action, { name, avatar: 0 });
  await until(() => c.state || c.error);
  return c;
}
const a = await enter("A", "create");
a.send("lock");
await until(() => a.state.locked);
assert((await enter("B")).error);
a.send("lock");
await until(() => !a.state.locked);
const b = await enter("B");
await until(() => a.state.players.length === 2);
b.send("kick", { target: a.id });
await until(() => b.error);
a.send("transfer", { target: b.id });
await until(() => b.state.host === b.id);
const c = await enter("C");
await until(() => b.state.players.length === 3);
const closed = once(c.ws, "close");
b.send("kick", { target: c.id });
assert.equal((await closed)[0], 4002);
await until(() => b.state.players.length === 2);
for (let i = 0; i < 5; i++) b.send("chat", { text: "👏" });
await until(() => b.error);
assert.equal(b.state.chat.length, 4);
b.send("rules", { rules: { ...b.state.rules, instant: false } });
await until(() => !a.state.rules.instant);
a.send("ready");
await until(() => b.state.players[0].ready);
b.send("start");
await until(() => b.state.phase === "playing");
b.send("leave");
await until(() => a.state.host === a.id);
assert(a.state.players[1].bot);
assert.equal(a.state.phase, "playing");
a.send("leave");
console.log("Lock, host transfer, kick, rate limiting and replacement OK");
