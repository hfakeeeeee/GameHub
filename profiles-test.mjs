import { randomBytes } from "node:crypto";
import { once } from "node:events";
import assert from "node:assert/strict";
import { setTimeout as wait } from "node:timers/promises";
import WebSocket from "ws";
import { guestHash, loadProfile, settle, equip } from "./profiles.ts";
import { welcomeCoins as gift } from "./shared.ts";
const url = process.env.DATABASE_URL;
assert(url, "Run against the development branch with --env-file=.dev.vars");
const key = () => randomBytes(32).toString("hex");
const hash = await guestHash(key());
await loadProfile(url, hash, "QA-atomic", 0);
const batch = {
  match: crypto.randomUUID(),
  at: new Date().toISOString(),
  rows: [{ guest_hash: hash, place: 1, delta: 4, earned: 5 }],
};
await Promise.all([settle(url, batch), settle(url, batch)]);
const row = await loadProfile(url, hash, "QA-atomic", 0);
assert.equal(row.coins, gift + 5);
assert.equal(row.games, 1);
await Promise.all([equip(url, hash, 1, 2), equip(url, hash, 1, 2)]);
assert.equal((await loadProfile(url, hash, "QA-atomic", 0)).coins, gift + 3);
assert.equal(await equip(url, hash, 2, gift + 50), undefined);
console.log("Replay and concurrent unlock OK");
async function until(fn) {
  for (let i = 0; i < 800; i++) {
    if (fn()) return;
    await wait(15);
  }
  throw Error("Timeout: " + fn);
}
const code = () =>
  Array.from(
    randomBytes(6),
    (v) => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[v % 32],
  ).join("");
async function open(room, action, guest, name) {
  const ws = new WebSocket("ws://127.0.0.1:8787/rooms/" + room);
  const c = {
    ws,
    guest,
    send(action, extra = {}) {
      ws.send(JSON.stringify({ ...extra, action, version: c.state?.version }));
    },
  };
  ws.on("message", (raw) => {
    const data = JSON.parse(raw);
    assert(!raw.toString().includes(guest) && !data.state?.accounts);
    Object.assign(c, data);
  });
  await once(ws, "open");
  c.send(action, { guest, name, avatar: 0 });
  await until(() => c.state || c.error);
  if (c.error) throw Error(c.error);
  assert(c.profile, "Missing Neon binding");
  return c;
}
const room = code();
const a = await open(room, "create", key(), "QA-A"),
  b = await open(room, "join", key(), "QA-B");
async function act(c, name, extra = {}) {
  await until(() => a.state.version === b.state.version);
  const version = c.state.version;
  c.send(name, extra);
  await until(
    () => c.error || (a.state.version > version && b.state.version > version),
  );
  assert(!c.error, c.error);
}
await act(a, "rules", { rules: { ...a.state.rules, instant: false } });
await act(b, "ready");
await act(a, "start");
while (a.state.phase === "playing") {
  const c = a.state.active === a.id ? a : b;
  await act(c, "play", { cards: c.state.table.length ? [] : [c.hand[0]] });
  await wait(80);
}
await until(() => !a.profile.pending && !b.profile.pending);
const winner = a.state.winner === a.id ? a : b,
  me = () => winner.state.players.find((p) => p.id === winner.id);
assert.equal(winner.profile.games, 1);
assert.equal(winner.profile.wins, 1);
const coins = me().coins;
assert.equal(coins, gift + me().delta);
await act(winner, "frame", { index: 1 });
assert.equal(me().coins, coins - 2);
a.send("leave");
b.send("leave");
const fresh = await open(code(), "create", winner.guest, "QA-Renamed");
assert.equal(fresh.profile.wins, 1);
assert.equal(fresh.state.players[0].coins, coins - 2);
assert.equal(fresh.state.players[0].frame, 1);
fresh.send("leave");
const other = await open(code(), "create", key(), "QA-Renamed");
assert.equal(other.profile.games, 0);
assert.equal(other.state.players[0].coins, gift);
other.send("leave");
console.log("Neon room persistence, renamed guest and namesake isolation OK");
