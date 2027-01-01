import WebSocket from "ws";
import assert from "node:assert/strict";
import { setTimeout as wait } from "node:timers/promises";
const url = "ws://127.0.0.1:8787/rooms/";
async function until(f) {
  for (let i = 0; i < 500; i++) {
    if (f()) return;
    await wait(10);
  }
  throw Error("Timed out " + f);
}
async function room(game) {
  const code = Array.from(
    crypto.getRandomValues(new Uint8Array(6)),
    (v) => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[v % 32],
  ).join("");
  const clients = [];
  async function join(i, token) {
    const ws = new WebSocket(url + code);
    const c = {
      ws,
      send: (action, extra = {}) =>
        ws.send(
          JSON.stringify({ action, version: c.state?.version, ...extra }),
        ),
    };
    ws.on("message", (raw) => {
      const m = JSON.parse(raw);
      assert(!m.state || (!m.state.sessions && !m.state.hands));
      Object.assign(c, m);
    });
    ws.on("open", () =>
      c.send(token ? "resume" : i ? "join" : "create", {
        name: "Guest" + i,
        avatar: i,
        game,
        token,
      }),
    );
    await until(() => c.state || c.error);
    return c;
  }
  for (let i = 0; i < 4; i++) clients.push(await join(i));
  assert((await join(4)).error);
  const host = clients[0];
  async function sync() {
    await until(() =>
      clients.every((c) => c.state.version === host.state.version),
    );
  }
  await sync();
  async function act(c, name, extra = {}) {
    if (name === "play") await wait(40);
    c.error = null;
    const v = host.state.version;
    c.send(name, extra);
    await until(() => host.state.version > v || c.error);
    assert(!c.error, c.error);
    await sync();
  }
  if (game === "cards")
    await act(host, "rules", {
      rules: { ...host.state.rules, instant: false },
    });
  for (let round = 0; round < (game === "cards" ? 10 : 1); round++) {
    for (const c of clients.slice(1)) await act(c, "ready");
    const previous = host.state.winner;
    await act(host, "start");
    if (game === "cards") {
      assert.equal(new Set(clients.flatMap((c) => c.hand)).size, 52);
      if (round === 0)
        assert.equal(clients.find((c) => c.state.active === c.id).hand[0], 0);
      else {
        assert.equal(host.state.active, previous);
        assert.equal(host.state.first, null);
      }
      const old = clients[1];
      old.ws.close();
      await until(() => host.state.players[1].away);
      clients[1] = await join(1, old.token);
      await sync();
      assert.deepEqual(clients[1].hand, old.hand);
      const other = clients.find((c) => c.id !== host.state.active);
      other.error = null;
      other.send("play", { cards: [other.hand[0]] });
      await until(() => other.error);
      assert.equal(
        host.state.players.reduce((n, p) => n + p.count, 0),
        52,
      );
      host.error = null;
      host.send("play", { cards: [], version: host.state.version - 1 });
      await until(() => host.error);
      assert.match(host.error, /cập nhật/);
      while (host.state.phase === "playing") {
        const c = clients.find((c) => c.id === host.state.active);
        await act(c, "play", {
          cards: host.state.table.length ? [] : [c.hand[0]],
        });
      }
      assert.equal(new Set(host.state.players.map((p) => p.place)).size, 4);
      assert.equal(host.state.history.length, round + 1);
      assert.equal(
        host.state.players.reduce((t, p) => t + p.total, 0),
        0,
      );
      assert(clients.some((c) => !c.hand.length));
    } else for (const c of clients) await act(c, "roll");
    assert.equal(host.state.phase, "result");
    if (game === "cards" && round === 0) {
      const winner = clients.find((c) => c.id === host.state.winner);
      const amount = winner.state.players.find((p) => p.id === winner.id).coins;
      await act(winner, "frame", { index: 1 });
      await act(winner, "frame", { index: 1 });
      assert.equal(
        winner.state.players.find((p) => p.id === winner.id).coins,
        amount - 2,
      );
    }
    await act(host, "reset");
    assert(clients.every((c) => !c.hand.length && c.state.phase === "waiting"));
  }
  for (const c of clients) c.send("leave");
  console.log(game, "4 players OK");
}
await Promise.all([room("cards"), room("dice")]);