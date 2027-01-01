import WebSocket from "ws";
import { once } from "node:events";
import { setTimeout as wait } from "node:timers/promises";
import assert from "node:assert/strict";
const timings = [];
const clients = [];
for (let i = 0; i < 100; i++) {
  const client = new WebSocket("ws://127.0.0.1:8789");
  let seq = 0;
  client.on("message", (msg) => {
    const { at, n } = JSON.parse(msg);
    assert.equal(n, ++seq);
    timings.push(Date.now() - at);
  });
  clients.push(client);
  await once(client, "open");
}
for (let i = 1; i <= 90; i++) {
  clients[0].send(JSON.stringify({ n: i, at: Date.now() }));
  await wait(50);
}
await wait(500);
clients.forEach((c) => c.close());
assert.equal(timings.length, 9000);
console.log(
  "100 local sockets, 90 broadcasts, received",
  timings.length,
  "p95 ms",
  timings.sort((a, b) => a - b)[8549],
);
