import assert from "node:assert/strict";
import { instant, rotten, beats, moves, play, deal, group } from "./cards.ts";
import { player, defaults } from "./shared.ts";
assert.equal(instant(Array.from({ length: 13 }, (_, i) => i * 4)), "Sảnh rồng");
assert.equal(instant([48, 49, 50, 51]), "Tứ quý heo");
assert.equal(
  instant([0, 1, 4, 5, 8, 9, 12, 13, 16, 17, 20, 21, 24]),
  "Sáu đôi",
);
assert(!group([40, 44, 48]));
assert(!beats([0, 0], []));
assert(beats([0, 1, 4, 5, 8, 9], [51]));
assert(beats([12, 13, 14, 15], [0, 1, 4, 5, 8, 9]));
assert(beats([16, 17, 20, 21, 24, 25, 28, 29], [12, 13, 14, 15]));
assert.deepEqual(
  rotten([0, 1, 2, 3, 4, 5, 8, 9, 12, 13, 48, 50]).map((v) => v[0]),
  [1, 2, 4, 3],
);
function start(n) {
  const players = Array.from({ length: n }, (_, i) => player("test" + i, i));
  return {
    phase: "playing",
    round: 0,
    winner: "",
    trick: [],
    buried: 0,
    cut: null,
    players,
    active: players[0].id,
    table: [],
    first: null,
    last: "",
    history: [],
    chain: 0,
    seq: 0,
    rules: defaults,
  };
}
function arrange(hands) {
  const s = start(hands.length);
  const h = Object.fromEntries(
    hands.map((cards, i) => {
      s.players[i].count = cards.length;
      return [s.players[i].id, cards];
    }),
  );
  return { s, act: (i, cards) => assert(play(s, h, s.players[i].id, cards)) };
}
{
  const { s, act } = arrange([
    [1, 51],
    [2, 4, 5, 8, 9, 12, 13],
    [3, 16, 17, 18, 19],
  ]);
  act(0, [51]);
  act(1, [4, 5, 8, 9, 12, 13]);
  act(2, [16, 17, 18, 19]);
  assert.deepEqual(
    s.players.map((v) => v.delta),
    [-2, -3, 5],
  );
  assert.deepEqual(s.trick, [[51], [4, 5, 8, 9, 12, 13]]);
  assert.equal(s.cut.to, s.players[1].name);
  act(0, []);
  act(1, []);
  assert.equal(s.buried, 11);
  assert.deepEqual(s.trick, []);
  act(2, [3]);
  act(0, []);
  act(1, []);
  assert.equal(s.active, s.players[0].id);
  act(0, [1]);
  assert.deepEqual(
    s.players.map((v) => v.place),
    [2, 3, 1],
  );
}
{
  const { s, act } = arrange([
    [0],
    Array.from({ length: 13 }, (_, i) => i * 3 + 1),
  ]);
  act(0, [0]);
  assert(s.players[1].notes.some((v) => v.includes("Cóng")));
}
for (let i = 0; i < 100; i++) {
  const s = start(2 + (i % 3)),
    hands = deal(s);
  assert(Object.values(hands).flat().includes(0));
  let turns = 0;
  while (s.phase === "playing") {
    const hand = hands[s.active],
      choices = moves(hand, s);
    assert(play(s, hands, s.active, choices[0] ?? []));
    assert(++turns <= 208);
  }
  assert.equal(
    s.players.reduce((t, p) => t + p.total, 0),
    0,
  );
  assert.equal(s.players.filter((p) => p.place === 1).length, 1);
}
for (const n of [2, 3, 4]) {
  const s = start(n);
  s.rules = { ...defaults, instant: false };
  s.winner = s.players[n - 1].id;
  const hands = deal(s);
  assert.equal(s.active, s.winner);
  assert.equal(s.first, null);
  assert(play(s, hands, s.active, [hands[s.active][12]]));
  const next = start(n);
  next.rules = s.rules;
  next.winner = s.winner;
  const fresh = deal(next);
  assert.equal(fresh[next.active][0], 0);
}
console.log("Rules and 100 simulated games OK");
