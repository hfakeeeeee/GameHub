import WebSocket from "ws";
import assert from "node:assert/strict";
import { once } from "node:events";
import { setTimeout as sleep } from "node:timers/promises";
import {
  settings,
  ticket,
  column,
  draw,
  complete,
  finishLoto,
} from "./loto.ts";
import { player } from "./shared.ts";
for (let i = 0; i < 300; i++) {
  const t = ticket();
  assert.equal(t.length, 9);
  assert.equal(new Set(t.flat()).size, 45);
  for (const row of t) {
    assert.equal(row.length, 5);
    assert.equal(new Set(row.map(column)).size, 5);
    assert(row.every((n) => n > 0 && n <= 90));
  }
}
{
  const s = {
    players: [player("A", 0), player("B", 1)],
    loto: settings(),
    round: 1,
    history: [],
    phase: "playing",
  };
  const slips = {},
    t = ticket();
  for (const p of s.players) slips[p.id] = { ticket: t, marks: [] };
  while (!s.loto.checking) assert(draw(s, slips));
  assert.equal(s.loto.called.length, new Set(s.loto.called).size);
  assert(!draw(s, slips));
  assert(!finishLoto(s, slips, s.players[0].id));
  slips[s.players[0].id].marks = s.loto.called;
  assert(finishLoto(s, slips, s.players[0].id));
  assert.equal(s.loto.winners.length, 2);
  assert(!finishLoto(s, slips));
}
const count = Number(process.argv[2] || 4);
const code = Array.from(
  crypto.getRandomValues(new Uint8Array(6)),
  (v) => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[v % 32],
).join("");
const url = "ws://127.0.0.1:8787/rooms/" + code;
const clients = [];
async function until(f) {
  for (let i = 0; i < 1500; i++) {
    if (f()) return;
    await sleep(10);
  }
  throw Error("Timeout " + f);
}
async function enter(i, token) {
  const ws = new WebSocket(url);
  const c = {
    ws,
    send(action, extra = {}) {
      c.error = null;
      ws.send(
        JSON.stringify({
          action,
          version: c.state?.version,
          round: c.state?.round,
          ...extra,
        }),
      );
    },
  };
  ws.on("message", (raw) => {
    const m = JSON.parse(raw);
    assert(!m.state?.slips && !m.state?.accounts);
    if (m.marks) c.slip.marks = m.marks;
    else Object.assign(c, m);
  });
  await once(ws, "open");
  c.send(token ? "resume" : i ? "join" : "create", {
    game: "loto",
    avatar: i % 8,
    name: "QA-" + i,
    token,
  });
  await until(() => c.state || c.error);
  assert(!c.error, c.error);
  return c;
}
const host = await enter(0);
clients.push(host);
assert(host.state.loto.auto);
const started = Date.now();
for (let i = 1; i < count; i += 5)
  clients.push(
    ...(await Promise.all(
      Array.from({ length: Math.min(5, count - i) }, (_, j) => enter(i + j)),
    )),
  );
await until(() => host.state.players.length === count);
console.log("Joined", count, "in", Date.now() - started, "ms");
if (count === 100) {
  const ws = new WebSocket(url);
  await once(ws, "open");
  ws.send(JSON.stringify({ action: "join", name: "extra", avatar: 1 }));
  assert.match(JSON.parse((await once(ws, "message"))[0]).error, /100/);
}
async function ready() {
  await until(() =>
    clients.every((c) => c.state.version === host.state.version),
  );
  for (const c of clients.slice(1)) c.send("ready", { ready: true });
  await until(() => host.state.players.slice(1).every((p) => p.ready));
  host.send("start");
  await until(() => clients.every((c) => c.state.phase === "playing"));
}
if (count < 10) {
  await ready();
  host.send("pause");
  await until(() => host.state.loto.paused);
  await sleep(2100);
  assert.equal(host.state.loto.called.length, 0);
  host.send("pause");
  await until(() => !host.state.loto.paused);
  host.ws.close();
  await until(() => clients[1].state.loto.called.length === 1);
  const copy = await enter(0, host.token);
  assert.deepEqual(copy.slip.ticket, host.slip.ticket);
  clients[0] = copy;
  console.log("Automatic draw, pause and host reconnect OK");
} else {
  host.send("lotoSettings", { auto: false, seconds: 3 });
  await until(() => !host.state.loto.auto);
  await ready();
  const guest = clients[1];
  guest.send("draw");
  await until(() => guest.error);
  guest.send("claim");
  await until(() => guest.error);
  assert.equal(host.state.loto.called.length, 0);
  assert.equal(
    new Set(clients.map((c) => JSON.stringify(c.slip.ticket))).size,
    count,
  );
  let slow = 0;
  while (!host.state.loto.checking) {
    const n = host.state.loto.called.length;
    const t = Date.now();
    host.send("draw");
    await until(() =>
      clients.every((c) => c.state.loto.called.length === n + 1),
    );
    slow = Math.max(slow, Date.now() - t);
    await sleep(85);
  }
  const called = host.state.loto.called;
  const wins = clients.filter((c) =>
    c.slip.ticket.some((row) => complete(row, called)),
  );
  const winner = wins[0];
  const row = winner.slip.ticket.find((v) => complete(v, called));
  for (const number of row) winner.send("mark", { number, selected: true });
  await until(() => winner.slip.marks.length === 5);
  if (process.argv.includes("--timeout")) {
    const deadline = host.state.deadline;
    await until(() => host.state.phase === "result");
    assert(Date.now() >= deadline - 150);
    console.log("Automatic settlement OK");
  } else winner.send("claim");
  await until(() => clients.every((c) => c.state.phase === "result"));
  assert.equal(host.state.loto.winners.length, wins.length);
  console.log(
    "All",
    count,
    "received",
    called.length,
    "draws, max local fanout ms",
    slow,
    "winners",
    wins.length,
  );
  host.send("reset");
  await until(() => clients.every((c) => c.state.phase === "waiting"));
  assert.equal(host.state.loto.called.length, 0);
}
for (const c of clients) c.send("leave");
