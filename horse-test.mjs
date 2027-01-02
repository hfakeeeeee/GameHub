import assert from "node:assert/strict";
import { player } from "./shared.ts";
import {
  startHorse,
  rollHorse,
  moveHorse,
  advanceHorse,
  legal,
  cell,
  door,
  arrived,
  travel,
  last,
  lap,
} from "./horse.ts";
function table(n, count = 4, bots = 0) {
  const players = Array.from({ length: n }, (_, i) =>
    Object.assign(player("P" + i, 0, i >= n - bots), {
      id: "p" + i,
      coins: 50,
    }),
  );
  const s = { game: "horse", players, history: [], round: 0, winner: "" };
  startHorse(s, count);
  return s;
}
const put = (s, pieces) => Object.assign(s.horse.pieces, pieces);
const moves = (s, id, ...dice) =>
  legal(s.horse, id, dice).map((m) => [m.piece, m.to, m.use]);
// Leaving the stable needs a pair or a 1 with a 6, and an empty gate.
{
  const s = table(2);
  for (let a = 1; a < 7; a++)
    for (let b = 1; b < 7; b++)
      assert.deepEqual(
        moves(s, "p0", a, b),
        a === b || [a, b].sort().join() === "1,6" ? [[0, 0, 2]] : [],
      );
  assert(!rollHorse(s, "p1", [6, 6]), "not your turn");
  assert(rollHorse(s, "p0", [3, 3]));
  assert(!rollHorse(s, "p0", [3, 3]), "one roll at a time");
  assert.equal(s.horse.stage, "one");
  advanceHorse(s);
  assert.equal(s.horse.pieces.p0[0], 0);
  assert.equal(s.active, "p0", "a pair rolls again");
  assert.deepEqual(moves(s, "p0", 6, 1), [[0, 7, 2]], "own horse on the gate");
  rollHorse(s, "p0", [6, 1]);
  advanceHorse(s);
  assert.deepEqual(s.horse.pieces.p0, [7, -1, -1, -1]);
  assert.equal(s.active, "p0", "1 and 6 rolls again");
  rollHorse(s, "p0", [2, 2]);
  assert.equal(s.horse.stage, "pick");
  assert(!moveHorse(s, "p1", 0, 2));
  assert(!moveHorse(s, "p0", 3, 2));
  assert(!moveHorse(s, "p0", "0", 2));
  assert(!moveHorse(s, "p0", 0));
  assert(moveHorse(s, "p0", 1, 2));
  assert.equal(s.active, "p0");
  rollHorse(s, "p0", [5, 4]);
  assert(moveHorse(s, "p0", 0, 2));
  assert.equal(s.active, "p1");
  rollHorse(s, "p1", [3, 5]);
  assert.equal(s.horse.stage, "pass");
  advanceHorse(s);
  assert.equal(s.active, "p0");
}
// A horse takes the total. Only a pair may count as one die.
{
  const s = table(2);
  put(s, { p0: [10, 30, -1, -1] });
  assert.deepEqual(moves(s, "p0", 2, 5), [
    [0, 17, 2],
    [1, 37, 2],
  ]);
  assert.deepEqual(moves(s, "p0", 5, 5), [
    [2, 0, 2],
    [0, 20, 2],
    [0, 15, 1],
    [1, 40, 2],
    [1, 35, 1],
  ]);
  rollHorse(s, "p0", [5, 5]);
  assert(moveHorse(s, "p0", 0, 1));
  assert.deepEqual(s.horse.pieces.p0, [15, 30, -1, -1]);
  assert.equal(s.active, "p0", "the pair rolls again");
  assert.equal(s.horse.stage, "roll");
}
// Exact landings kick. Nobody jumps over a horse, not even their own.
{
  const s = table(2);
  put(s, { p0: [10, -1, -1, -1], p1: [lap / 2 + 13, -1, -1, -1] });
  assert.equal(cell(0, 13), cell(2, lap / 2 + 13));
  assert.deepEqual(moves(s, "p0", 3, 5), [], "no single die without a pair");
  assert.deepEqual(moves(s, "p0", 3, 3), [
    [1, 0, 2],
    [0, 13, 1],
  ]);
  rollHorse(s, "p0", [1, 2]);
  advanceHorse(s);
  assert.deepEqual(s.horse.pieces, {
    p0: [13, -1, -1, -1],
    p1: [-1, -1, -1, -1],
  });
  assert.deepEqual(s.horse.move.kicked, { id: "p1", piece: 0, from: 41 });
  assert.equal(s.active, "p1");
  // An opponent waiting on the gate is kicked by a horse leaving the stable.
  put(s, { p0: [lap / 2, -1, -1, -1] });
  rollHorse(s, "p1", [1, 6]);
  advanceHorse(s);
  assert.equal(s.horse.pieces.p0[0], -1);
  put(s, { p0: [3, 5, -1, -1] });
  assert(!moves(s, "p0", 4, 3).some((m) => m[0] === 0));
}
// Stop on the door, go up by the points, then climb one cell for each pair.
{
  const s = table(2);
  const only = (at) => put(s, { p0: [at, last, -1, -1] });
  const first = (...dice) => moves(s, "p0", ...dice).filter((m) => m[0] === 0);
  only(door - 5);
  assert.deepEqual(first(5, 6), [], "past the door");
  assert.deepEqual(first(2, 3), [[0, door, 2]]);
  assert.deepEqual(first(5, 5), [[0, door, 1]]);
  only(door);
  assert.deepEqual(first(1, 3), [[0, door + 4, 2]]);
  assert.deepEqual(first(4, 4), [[0, door + 4, 1]]);
  assert.deepEqual(first(2, 2), [
    [0, door + 4, 2],
    [0, door + 2, 1],
  ]);
  assert.deepEqual(first(3, 4), [], "over the last home cell");
  assert.deepEqual(first(2, 4), [], "home 6 is taken");
  only(door + 4);
  assert.deepEqual(first(1, 2), []);
  assert.deepEqual(first(6, 1), []);
  for (let n = 1; n < 7; n++)
    assert.deepEqual(first(n, n), [[0, door + 5, 2]], "any pair climbs one");
  only(door + 5);
  assert.deepEqual(first(3, 3), [], "blocked by the horse above");
  put(s, { p0: [60, last, 59, 57] });
  rollHorse(s, "p0", [6, 6]);
  assert.equal(s.horse.stage, "one");
  advanceHorse(s);
  assert.equal(s.phase, "result");
  assert.equal(s.winner, "p0");
  assert.deepEqual(
    s.players.map((p) => p.delta),
    [2, -2],
  );
}
// Whole games: every state is legal, games end, and coins balance.
const length = {};
for (const count of [2, 4])
  for (const n of [2, 3, 4]) {
    const turns = [];
    let time = 0;
    for (let game = 0; game < 250; game++) {
      const s = table(n, count, game % 2);
      let steps = 0;
      while (s.phase === "playing") {
        assert(++steps < 20000, "endless game");
        const h = s.horse,
          seq = h.move?.seq;
        if (h.stage === "pick" && Math.random() < 0.5) {
          const m = h.moves[Math.floor(Math.random() * h.moves.length)];
          assert(moveHorse(s, s.active, m.piece, m.use));
        } else advanceHorse(s);
        if (h.move?.seq !== seq) time += travel(h.move) + 950;
        else if (h.stage === "pass") time += 1500;
        else time += 1200;
        const cells = Object.entries(h.pieces).flatMap(([id, list]) => [
          ...list
            .filter((v) => v >= 0)
            .map((v) => (v < lap ? cell(h.color[id], v) : id + v)),
        ]);
        assert.equal(new Set(cells).size, cells.length, "one horse per cell");
      }
      turns.push(s.horse.rolls);
      assert.equal(
        s.players.reduce((n, p) => n + p.delta, 0),
        0,
      );
      const coins = s.players.reduce((n, p) => n + p.coins, 0);
      assert.equal(coins, 50 * n);
      if (game % 2) assert(s.players.every((p) => p.coins === 50));
      assert.equal(arrived(s.horse.pieces[s.winner]), count);
    }
    length[count + " ngựa, " + n + " người"] =
      Math.round(turns.reduce((a, b) => a + b) / turns.length) +
      " lượt, ~" +
      Math.round(time / 250 / 60000) +
      " phút";
  }
console.log(length);
console.log(
  "Horse race: two dice, stable, kicks, blocks, home and 1500 games OK",
);
