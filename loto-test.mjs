import WebSocket from "ws";
import assert from "node:assert/strict";
import { once } from "node:events";
import { setTimeout as sleep } from "node:timers/promises";
import {
  settings,
  ticket,
  column,
  calls,
  openers,
  draw,
  claim,
  complete,
  startLoto,
  timeline,
  nextDraw,
  nearCount,
  pickVerse,
  callEndsAt,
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
// Every number has its own rhymes, and a draw never cuts off a call.
assert.equal(calls.length, 90);
assert.equal(new Set(calls.flatMap((c) => c.verses.map(String))).size, 270);
for (let n = 1; n <= 90; n++)
  for (let verse = 0; verse < calls[n - 1].verses.length; verse++)
    for (let extra = 0; extra < openers.length; extra++) {
      const l = { ...settings(), called: [...Array(extra).fill(0), n], verse };
      l.at = Date.now();
      const t = timeline(l);
      assert(t.verse > 1 && t.call > t.verse + 2 && t.heard > t.call);
      assert(t.end > t.heard && t.end < 16, n + " " + t.end);
      assert(nextDraw(l) >= l.at + t.end * 1000 + 1000);
      l.mode = "doc";
      l.seconds = 3;
      assert(timeline(l).end < 2.9, "Plain " + n);
    }
function table(sheets, options = {}) {
  const s = {
    players: sheets.map((n, i) =>
      Object.assign(player("P" + i, i), { sheets: n }),
    ),
    loto: { ...settings(), mode: "doc", ...options },
    round: 0,
    history: [],
    phase: "playing",
  };
  return { s, slips: startLoto(s), ids: s.players.map((p) => p.id) };
}
const win = (slip, called) => {
  for (const [i, t] of slip.tickets.entries()) {
    const row = t.find((row) => complete(row, called));
    if (row) return row.map((n) => i * 100 + n);
  }
};
// Assisted: a full row stops the draw and everyone with one wins.
{
  const { s, slips, ids } = table([1, 2, 3], { assist: true });
  ids.forEach((id, i) => {
    assert.equal(slips[id].tickets.length, i + 1);
    assert.equal(new Set(slips[id].colors).size, i + 1);
  });
  slips[ids[1]].tickets[1] = slips[ids[0]].tickets[0];
  slips[ids[2]].tickets = [slips[ids[0]].tickets[0]];
  slips[ids[1]].tickets.shift();
  while (!s.loto.checking) assert(draw(s, slips));
  assert(!draw(s, slips));
  assert(claim(s, slips, ids[0]));
  slips[ids[0]].marks = win(slips[ids[0]], s.loto.called);
  assert.equal(claim(s, slips, ids[0]), "");
  assert.equal(s.loto.winners.length, 3);
  assert.equal(s.phase, "result");
}
// Players mark for themselves: nothing stops until somebody claims.
{
  const { s, slips, ids } = table([1, 1, 1]);
  const [a, b, c] = ids,
    l = s.loto;
  slips[b].tickets = slips[a].tickets;
  const row = slips[a].tickets[0][0];
  slips[a].marks = row;
  l.called = [1, 2, 3].filter((n) => !row.includes(n));
  l.at = 0;
  const before = l.called.length;
  assert.match(claim(s, slips, a), /hụt/);
  assert.equal(l.miss.name, "P0");
  slips[a].marks = [];
  while (!win(slips[a], l.called)) assert(draw(s, slips));
  assert(!l.checking);
  assert(l.called.length > before);
  slips[a].marks = win(slips[a], l.called);
  // The number that fills the row is still being called.
  l.locks = {};
  l.mode = "ho";
  l.at = Date.now();
  assert.match(claim(s, slips, a), /hụt/);
  assert.match(claim(s, slips, a), /Chờ thêm 3 số/);
  l.locks = {};
  l.at = 0;
  // A mark on one sheet does not count for another.
  const good = slips[a].marks;
  slips[a].marks = good.map((m) => m + 100);
  assert.match(claim(s, slips, a), /đánh dấu đủ/);
  slips[a].marks = good;
  assert.equal(claim(s, slips, a), "");
  assert(l.checking && s.phase === "playing" && !draw(s, slips));
  assert(claim(s, slips, c));
  slips[b].marks = good;
  assert.equal(claim(s, slips, b), "");
  if (s.phase === "playing") finishLoto(s, slips);
  assert.deepEqual(
    l.winners.map((v) => v.id),
    [a, b],
  );
  assert.deepEqual(
    s.players.map((p) => p.earned),
    [1, 1, -1],
  );
  // Three sheets were paid, two winners share them.
  assert.equal(l.pot, 3);
}
// Near the lowest balance, fewer sheets. At the lowest, one free sheet.
{
  const { s } = table([1]);
  const play = (coins) => {
    Object.assign(s.players[0], { coins, sheets: 3 });
    const slips = startLoto(s);
    return [
      slips[s.players[0].id].tickets.length,
      s.players[0].paid,
      s.loto.pot,
    ];
  };
  assert.deepEqual(play(5), [3, 3, 3]);
  assert.deepEqual(play(-8), [2, 2, 2]);
  assert.deepEqual(play(-10), [1, 0, 0]);
}
// All 90 numbers pass and nobody claims.
{
  const { s, slips } = table([1, 3]);
  for (let i = 0; i < 90; i++) assert(draw(s, slips));
  assert(!draw(s, slips));
  assert.equal(new Set(s.loto.called).size, 90);
  assert(s.deadline > Date.now() + 29000);
  finishLoto(s, slips);
  assert.equal(s.phase, "result");
  assert.equal(s.loto.winners.length, 0);
  assert(
    s.players.every((p) => p.place === 2 && p.earned === 0 && p.coins === 0),
  );
}
// A different row may also have been called, but only the marked row was claimed.
{
  const {
    s,
    slips,
    ids: [a, b],
  } = table([1, 2]);
  const [other, marked] = slips[b].tickets[1];
  s.loto.called = [...other, ...marked];
  slips[b].marks = marked.map((n) => 100 + n);
  slips[a].tickets = slips[b].tickets;
  assert.equal(claim(s, slips, b), "");
  slips[b].marks = [];
  finishLoto(s, slips);
  assert.deepEqual(s.loto.winners[0].line, marked);
}
{
  let l = settings();
  const verses = Array.from({ length: 12 }, () => {
    l = settings(l);
    return pickVerse(l, 33);
  });
  for (let i = 0; i < verses.length; i += 3)
    assert.equal(new Set(verses.slice(i, i + 3)).size, 3);
  assert(verses.every((v, i) => v !== verses[i - 1]));
}
// One waiting player counts once even with multiple sheets.
{
  const {
    s,
    slips,
    ids: [a, b],
  } = table([2, 1]);
  s.loto.called = [1, 2, 3, 4];
  slips[a].tickets = [[[1, 2, 3, 4, 5]], [[1, 2, 3, 4, 6]]];
  slips[b].tickets = [[[11, 12, 13, 14, 15]]];
  assert.equal(nearCount(s, slips), 1);
  s.loto.called.push(5);
  assert.equal(nearCount(s, slips), 0);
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
    if (m.reaction) c.reaction = m.reaction;
    else if (m.marks) c.slip.marks = m.marks;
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
  clients.forEach((c, i) => {
    if (i % 3) c.send("sheets", { count: (i % 3) + 1 });
  });
  await until(
    () =>
      host.state.players.every(
        (p) => (p.ready || p.id === host.id) && p.sheets,
      ) &&
      host.state.players.filter((p) => p.sheets > 1).length ===
        clients.filter((_, i) => i % 3).length,
  );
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
  assert.deepEqual(copy.slip.tickets, host.slip.tickets);
  clients[0] = copy;
  console.log("Automatic draw, pause and host reconnect OK");
} else {
  const assist = process.argv.includes("--assist");
  host.send("lotoSettings", {
    mode: "doc",
    auto: false,
    seconds: 3,
    assist,
  });
  await until(() => !host.state.loto.auto);
  await ready();
  const guest = clients[1];
  const version = host.state.version;
  guest.send("react", { emoji: "🔥" });
  await until(() => clients.every((c) => c.reaction?.emoji === "🔥"));
  assert.equal(host.state.version, version);
  assert.equal(host.state.chat.length, 0);
  guest.send("draw");
  await until(() => guest.error);
  guest.send("claim");
  await until(() => guest.error);
  assert.equal(host.state.loto.called.length, 0);
  assert.equal(
    new Set(clients.flatMap((c) => c.slip.tickets.map(String))).size,
    clients.reduce((n, _, i) => n + (i % 3) + 1, 0),
  );
  const sheet = clients[2].slip.tickets[2];
  const wrong = sheet[0].find((n) => n > 0);
  clients[2].send("mark", { sheet: 2, number: wrong, selected: true });
  if (assist) await until(() => clients[2].error);
  else {
    await until(() => clients[2].slip.marks[0] === 200 + wrong);
    for (const number of sheet[0].slice(1))
      clients[2].send("mark", { sheet: 2, number, selected: true });
    await until(() => clients[2].slip.marks.length === 5);
    clients[2].send("claim");
    await until(() => host.state.loto.miss?.name === "QA-2");
  }
  for (const sheet of [9, -1, "length", "__proto__", null]) {
    clients[2].send("mark", { sheet, number: wrong, selected: true });
    await until(() => /trên vé/.test(clients[2].error));
  }
  const has = (c) => win(c.slip, host.state.loto.called);
  let slow = 0;
  while (!clients.some(has)) {
    const n = host.state.loto.called.length;
    const t = Date.now();
    host.send("draw");
    await until(() =>
      clients.every((c) => c.state.loto.called.length === n + 1),
    );
    slow = Math.max(slow, Date.now() - t);
    if (n === 0) {
      host.send("draw");
      await until(() => host.error);
      assert.match(host.error, /Chờ gọi xong/);
      assert.equal(host.state.loto.called.length, 1);
    }
    if (!clients.some(has))
      await sleep(Math.max(0, callEndsAt(host.state.loto) - Date.now() + 30));
  }
  const called = host.state.loto.called;
  const wins = clients.filter(has);
  assert.equal(host.state.loto.checking, assist);
  // Wait until the number has been heard everywhere.
  await sleep(300);
  const mark = async (c) => {
    c.slip.marks = [];
    for (const m of has(c))
      c.send("mark", {
        sheet: Math.floor(m / 100),
        number: m % 100,
        selected: true,
      });
    await until(() => has(c).every((m) => c.slip.marks.includes(m)));
  };
  if (process.argv.includes("--timeout")) {
    if (!assist) {
      // One winner stays silent, so the window runs out.
      const n = host.state.loto.called.length;
      while (clients.filter(has).length < 2) {
        await sleep(Math.max(0, callEndsAt(host.state.loto) - Date.now() + 30));
        const k = host.state.loto.called.length;
        host.send("draw");
        await until(() =>
          clients.every((c) => c.state.loto.called.length === k + 1),
        );
        await sleep(85);
      }
      assert(host.state.loto.called.length >= n);
      await sleep(300);
      const first = clients.find(has);
      await mark(first);
      first.send("claim");
      await until(() => host.state.loto.checking);
    }
    const deadline = host.state.deadline;
    await until(() => host.state.phase === "result");
    assert(Date.now() >= deadline - 150);
    if (!assist) assert.equal(host.state.loto.winners.length, 1);
    console.log("Automatic settlement OK");
  } else {
    for (const c of assist ? [wins[0]] : wins) {
      await mark(c);
      c.send("claim");
      if (!assist)
        await until(
          () =>
            host.state.phase === "result" ||
            host.state.loto.claims.includes(c.id),
        );
    }
  }
  await until(() => clients.every((c) => c.state.phase === "result"));
  if (assist || !process.argv.includes("--timeout"))
    assert.equal(host.state.loto.winners.length, wins.length);
  console.log(
    "All",
    count,
    "received",
    host.state.loto.called.length,
    "draws, max local fanout ms",
    slow,
    "winners",
    wins.length,
  );
  if (assist) {
    const round = host.state.round;
    host.send("again");
    await until(() => host.error);
    assert.equal(host.state.phase, "result");
    for (const client of clients.slice(1))
      client.send("again", { ready: true });
    await until(() => host.state.players.slice(1).every((p) => p.ready));
    host.send("again");
    await until(() =>
      clients.every(
        (c) => c.state.phase === "playing" && c.state.round === round + 1,
      ),
    );
    assert(
      clients.every((c) => !c.slip.marks.length && !c.state.loto.called.length),
    );
    console.log("Quick replay OK");
  } else {
    host.send("reset");
    await until(() => clients.every((c) => c.state.phase === "waiting"));
    assert.equal(host.state.loto.called.length, 0);
  }
}
for (const c of clients) c.send("leave");
