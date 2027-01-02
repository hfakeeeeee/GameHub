import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { player, pay, reward, welcomeCoins as gift } from "./shared.ts";
import { newGame, flip } from "./solo.ts";
import { guestHash, loadProfile, settle, bonus } from "./profiles.ts";
const url = process.env.DATABASE_URL;
assert.deepEqual([12, 30, 31, 45, 60, 60.1].map(reward), [3, 3, 2, 2, 1, 0]);
{
  const p = player("A", 0);
  pay(p, -4);
  assert.deepEqual([p.coins, p.earned], [-4, -4]);
  pay(p, -9);
  assert.deepEqual([p.coins, p.earned], [-10, -6]);
  pay(p, 3);
  assert.equal(p.coins, -7);
}
{
  const g = newGame();
  const at = (s) => g.cards.flatMap((v, i) => (v === s ? [i] : []));
  for (let s = 0; s < 8; s++) assert.equal(at(s).length, 2);
  for (const bad of [-1, 16, 1.5, "1", null])
    assert.equal(flip(g, bad, 1), null);
  const [a, b] = at(0),
    [c] = at(1);
  assert.deepEqual(flip(g, a, 1000), { symbol: 0, match: null });
  assert.equal(flip(g, a, 1000), null);
  assert.equal(flip(g, c, 1000).match, false);
  let last;
  for (let s = 0; s < 8; s++)
    for (const i of at(s)) last = flip(g, i, 1000 + 44000);
  assert.equal(flip(g, b, 1), null);
  assert.deepEqual(last.done, { seconds: 44, coins: 2 });
}
console.log("Coin and card rules OK");
assert(url, "Run against the development branch with --env-file=.dev.vars");
const key = () => randomBytes(32).toString("hex");
// The database keeps the daily caps and the lowest balance.
{
  const hash = await guestHash(key());
  await loadProfile(url, hash, "QA-bonus", 0);
  const got = await Promise.all(
    Array.from({ length: 5 }, () => bonus(url, hash, "memory", 3, 10)),
  );
  assert.equal(
    got.reduce((n, w) => n + w.added, 0),
    10,
  );
  const again = await Promise.all([
    bonus(url, hash, "checkin", 2, 2),
    bonus(url, hash, "checkin", 2, 2),
  ]);
  assert.equal(again[0].added + again[1].added, 2);
  const lose = (earned) => ({
    match: crypto.randomUUID(),
    at: new Date().toISOString(),
    rows: [{ guest_hash: hash, place: 4, delta: earned, earned }],
  });
  assert.equal((await settle(url, lose(-5)))[0].coins, gift + 7);
  assert.equal((await settle(url, lose(-gift - 40)))[0].coins, -10);
}
// A whole game through the Worker.
const guest = key();
const ask = async (action, extra = {}) =>
  (
    await fetch("http://127.0.0.1:8787/solo", {
      method: "POST",
      body: JSON.stringify({
        guest,
        name: "QA-solo",
        avatar: 1,
        action,
        ...extra,
      }),
    })
  ).json();
const standing = async () =>
  (await ask("ranking", { board: "all" })).ranking.find((r) => r.mine);
// The gift comes once, and opening the page alone does not enter the ranking.
assert.equal((await ask("wallet")).wallet.coins, gift);
assert.equal((await ask("wallet")).wallet.coins, gift);
assert.equal(await standing(), undefined);
assert.equal((await ask("checkin")).wallet.coins, gift + 2);
assert.equal((await ask("checkin")).wallet.coins, gift + 2);
assert.equal((await standing()).coins, gift + 2);
for (let round = 1; round <= 4; round++) {
  const start = await ask("start");
  assert.deepEqual(Object.keys(start), ["game"]);
  const { game } = start;
  const known = new Map();
  let end;
  const turn = async (card) => {
    const r = await ask("flip", { game, card });
    assert(r.flip, r.error);
    end = r;
    return r.flip;
  };
  const open = new Set(Array.from({ length: 16 }, (_, i) => i));
  while (open.size) {
    const unknown = [...open].filter((i) => ![...known.values()].includes(i));
    const a = unknown[0];
    const first = await turn(a);
    const mate = known.get(first.symbol);
    const b = mate ?? unknown[1];
    const second = await turn(b);
    if (second.match) {
      open.delete(a);
      open.delete(b);
      known.delete(first.symbol);
    } else {
      known.set(first.symbol, a);
      // Finish a pair that this turn revealed.
      const pair = known.get(second.symbol);
      if (pair === undefined) known.set(second.symbol, b);
      else {
        await turn(pair);
        assert((await turn(b)).match);
        open.delete(pair);
        open.delete(b);
        known.delete(second.symbol);
      }
    }
  }
  assert.equal(end.flip.done.coins, 3);
  assert.equal(end.wallet.memory, Math.min(10, round * 3));
  assert.equal(end.wallet.added, round < 4 ? 3 : 1);
  assert((await ask("flip", { game, card: 0 })).error);
}
assert.equal((await ask("wallet")).wallet.coins, gift + 12);
const bad = await fetch("http://127.0.0.1:8787/solo", {
  method: "POST",
  headers: { Origin: "https://example.com" },
  body: JSON.stringify({ guest, action: "wallet" }),
});
assert(bad.status === 403 || bad.headers.get("access-control-allow-origin"));
assert.equal(
  (await fetch("http://127.0.0.1:8787/solo", { method: "POST", body: "{}" }))
    .status,
  400,
);
console.log("Daily coins, debt limit and memory game OK");
