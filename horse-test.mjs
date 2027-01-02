import assert from "node:assert/strict";
import { player } from "./shared.ts";
import {
  startHorse,
  rollHorse,
  moveHorse,
  advanceHorse,
  legal,
  cell,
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
// Leaving the stable needs a 1 or a 6, and an empty gate.
{
  const s = table(2);
  for (const die of [2, 3, 4, 5])
    assert.equal(legal(s.horse, "p0", die).length, 0);
  assert.deepEqual(legal(s.horse, "p0", 1), [{ piece: 0, to: 0 }]);
  assert(!rollHorse(s, "p1", 6), "not your turn");
  assert(rollHorse(s, "p0", 6));
  assert(!rollHorse(s, "p0", 6), "one roll at a time");
  assert.equal(s.horse.stage, "one");
  advanceHorse(s);
  assert.equal(s.horse.pieces.p0[0], 0);
  assert.equal(s.active, "p0", "a 6 rolls again");
  assert.equal(legal(s.horse, "p0", 6).length, 1, "own horse on the gate");
  rollHorse(s, "p0", 6);
  advanceHorse(s);
  assert.deepEqual(s.horse.pieces.p0, [6, -1, -1, -1]);
  rollHorse(s, "p0", 1);
  assert.equal(s.horse.stage, "pick");
  assert(!moveHorse(s, "p1", 0));
  assert(!moveHorse(s, "p0", 3));
  assert(!moveHorse(s, "p0", "0"));
  assert(moveHorse(s, "p0", 1));
  assert.equal(s.active, "p1");
  rollHorse(s, "p1", 3);
  assert.equal(s.horse.stage, "pass");
  advanceHorse(s);
  assert.equal(s.active, "p0");
}
// Exact landings kick. Nobody jumps over a horse, not even their own.
{
  const s = table(2);
  put(s, { p0: [10, -1, -1, -1], p1: [lap / 2 + 13, -1, -1, -1] });
  assert.equal(cell(0, 13), cell(2, lap / 2 + 13));
  assert.equal(legal(s.horse, "p0", 4).length, 0);
  assert.equal(legal(s.horse, "p0", 2).length, 1);
  rollHorse(s, "p0", 3);
  advanceHorse(s);
  assert.deepEqual(s.horse.pieces, {
    p0: [13, -1, -1, -1],
    p1: [-1, -1, -1, -1],
  });
  assert.deepEqual(s.horse.move.kicked, { id: "p1", piece: 0, from: 41 });
  // An opponent waiting on the gate is kicked by a horse leaving the stable.
  put(s, { p0: [lap / 2, -1, -1, -1] });
  rollHorse(s, "p1", 1);
  advanceHorse(s);
  assert.equal(s.horse.pieces.p0[0], -1);
  put(s, { p0: [3, 5, -1, -1] });
  assert(!legal(s.horse, "p0", 2).some((m) => m.piece === 0));
  assert(!legal(s.horse, "p0", 3).some((m) => m.piece === 0));
}
// Home cells need an exact roll and are safe from opponents.
{
  const s = table(2);
  put(s, { p0: [lap - 1, last, lap, -1], p1: [3, -1, -1, -1] });
  const at = (die) => legal(s.horse, "p0", die).map((m) => [m.piece, m.to]);
  assert.deepEqual(at(5), [], "blocked by the horse on home 1 and by the end");
  assert.deepEqual(at(4), [[2, 60]]);
  put(s, { p0: [lap - 1, last, 60, 59] });
  assert.deepEqual(at(4), []);
  rollHorse(s, "p0", 3);
  assert(s.phase === "playing");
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
        if (h.stage === "pick" && Math.random() < 0.5)
          moveHorse(
            s,
            s.active,
            h.moves[Math.floor(Math.random() * h.moves.length)].piece,
          );
        else advanceHorse(s);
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
console.log("Horse race: stable, kicks, blocks, home and 1500 games OK");
