import assert from "node:assert/strict";
import { player } from "./shared.ts";
import * as T from "./tycoon.ts";
const real = Date.now;
function table(n = 2, bots = 0) {
  const players = Array.from({ length: n }, (_, i) =>
    Object.assign(player("P" + i, 0, i >= n - bots), {
      id: "p" + i,
      coins: 50,
    }),
  );
  const s = { game: "tycoon", players, history: [], round: 0, winner: "" };
  T.startTycoon(s, 25);
  return s;
}
const seat = (s, id) => s.ty.seats[id];
const own = (s, id, list, level = 0) => {
  for (const c of list) s.ty.own[c] = { id, level };
};
const kinds = (s) => s.ty.events.map((e) => e.kind);
// The board
{
  assert.equal(T.cells.length, 32);
  for (let g = 0; g < 6; g++) assert.equal(T.inGroup(g).length, 3);
  assert.deepEqual(
    [0, 8, 16, 24].map((c) => T.cells[c].kind),
    ["start", "jam", "rest", "fine"],
  );
  for (const [i, c] of T.cells.entries())
    if (c.kind === "land") {
      const r = T.rents(i);
      assert(r.every((v, k) => !k || v > r[k - 1]));
    }
}
// Buying, skipping, and building on a later visit
{
  const s = table();
  assert(!T.rollTycoon(s, "p1", [1, 1]), "not your turn");
  assert(T.rollTycoon(s, "p0", [2, 3]));
  assert.equal(s.ty.stage, "buy");
  assert(!T.rollTycoon(s, "p0", [2, 3]));
  assert(!T.buyLand(s, "p1", true));
  assert(T.buyLand(s, "p0", true));
  assert.equal(seat(s, "p0").cash, 1500 - 90);
  assert.equal(s.active, "p1");
  T.rollTycoon(s, "p1", [1, 2]); // a card
  while (s.active === "p1") T.advanceTycoon(s);
  seat(s, "p0").at = 0;
  s.ty.stage = "roll";
  T.rollTycoon(s, "p0", [1, 4]);
  assert.equal(s.ty.stage, "build");
  assert(!T.build(s, "p0", 5), "a hotel needs four houses first");
  assert(!T.build(s, "p0", "4"));
  assert(!T.build(s, "p0", -1));
  assert(T.build(s, "p0", 4));
  assert.equal(s.ty.own[5].level, 4);
  assert.equal(T.canBuild(s.ty, 5), 1);
  s.active = "p0";
  seat(s, "p0").at = 0;
  T.rollTycoon(s, "p0", [1, 4]);
  assert(T.build(s, "p0", 1));
  assert.equal(s.ty.own[5].level, T.hotel);
  assert.equal(T.canBuild(s.ty, 5), 0);
  // Skipping leaves the land with nobody.
  s.active = "p0";
  seat(s, "p0").at = 0;
  T.rollTycoon(s, "p0", [2, 4]);
  assert(T.buyLand(s, "p0", false));
  assert.equal(s.ty.own[6], undefined);
}
// Rent, whole regions and stations
{
  const s = table();
  own(s, "p1", [1, 2]);
  T.rollTycoon(s, "p0", [1, 1]);
  assert.equal(seat(s, "p0").cash, 1500 - T.rents(2)[0]);
  assert.equal(seat(s, "p1").cash, 1500 + T.rents(2)[0]);
  assert.equal(s.active, "p0", "a pair plays again");
  assert.equal(T.rent(s.ty, 1), T.rents(1)[0]);
  own(s, "p1", [5]);
  assert.equal(T.rent(s.ty, 1), T.rents(1)[0] * 2);
  own(s, "p1", [4]);
  assert.equal(T.rent(s.ty, 4), 50);
  own(s, "p1", [12, 20, 28]);
  assert.equal(T.rent(s.ty, 4), 400);
}
// Salary, traffic jams and three pairs
{
  const s = table();
  seat(s, "p0").at = 30;
  T.rollTycoon(s, "p0", [6, 4]);
  assert.equal(seat(s, "p0").at, 8);
  assert.equal(seat(s, "p0").cash, 1700);
  assert.equal(seat(s, "p0").jam, 0, "just visiting");
  s.active = "p0";
  seat(s, "p0").at = 20;
  T.rollTycoon(s, "p0", [2, 2]);
  assert.equal(seat(s, "p0").at, 8);
  assert.equal(seat(s, "p0").jam, 3);
  assert.equal(s.active, "p1", "the jam ends the turn, pair or not");
  s.active = "p0";
  T.rollTycoon(s, "p0", [1, 2]);
  assert.equal(seat(s, "p0").at, 8);
  s.active = "p0";
  T.rollTycoon(s, "p0", [4, 4]);
  assert.equal(seat(s, "p0").at, 16);
  assert.equal(s.active, "p1", "leaving on a pair does not roll again");
  const jammed = (jam) => {
    s.active = "p0";
    s.ty.stage = "roll";
    Object.assign(seat(s, "p0"), { at: 8, jam, cash: 500 });
  };
  jammed(1);
  T.rollTycoon(s, "p0", [3, 5]);
  assert.equal(seat(s, "p0").at, 16);
  assert.equal(seat(s, "p0").cash, 450, "the third try pays");
  jammed(3);
  assert(!T.leaveJam(s, "p0", "pass"));
  assert(T.leaveJam(s, "p0", "fee"));
  assert(!T.leaveJam(s, "p0", "fee"));
  assert.equal(seat(s, "p0").cash, 450);
  assert.equal(s.ty.stage, "roll");
  jammed(3);
  seat(s, "p0").passes = 1;
  assert(T.leaveJam(s, "p0", "pass"));
  assert.equal(seat(s, "p0").passes, 0);
  const t = table();
  own(t, "p0", [2, 4, 6].concat([12]));
  for (const d of [1, 1]) {
    T.rollTycoon(t, "p0", [d, d]);
    if (t.ty.stage === "build") T.build(t, "p0", 0);
  }
  T.rollTycoon(t, "p0", [1, 1]);
  assert.equal(seat(t, "p0").at, 8);
  assert.equal(seat(t, "p0").jam, 3);
}
// Debts: sell to the bank, or go broke
{
  const s = table(3);
  own(s, "p1", [31], 5);
  own(s, "p0", [1, 27]);
  const due = T.rent(s.ty, 31);
  Object.assign(seat(s, "p0"), { at: 26, cash: due - 170 });
  T.rollTycoon(s, "p0", [2, 3]);
  assert.equal(s.ty.stage, "debt");
  assert.equal(s.active, "p0");
  assert(!T.sell(s, "p1", 31));
  assert(!T.sell(s, "p0", 31));
  assert(T.sell(s, "p0", 1));
  assert.equal(s.ty.stage, "debt");
  assert(T.sell(s, "p0", 27));
  assert.equal(s.ty.debt, undefined);
  assert.equal(seat(s, "p0").cash, 20);
  assert.equal(seat(s, "p1").cash, 1500 + due);
  assert.equal(s.active, "p1");
  s.active = "p2";
  own(s, "p2", [1]);
  Object.assign(seat(s, "p2"), { at: 26, cash: 10 });
  T.rollTycoon(s, "p2", [2, 3]);
  assert.equal(seat(s, "p2").out, 1);
  assert.equal(s.ty.own[1], undefined);
  assert.equal(seat(s, "p1").cash, 1500 + due + 40);
  assert.equal(s.phase, "playing");
  s.active = "p0";
  Object.assign(seat(s, "p0"), { at: 26, cash: 10 });
  T.rollTycoon(s, "p0", [2, 3]);
  assert.equal(s.phase, "result");
  assert.deepEqual(
    s.players.map((p) => [p.place, p.delta, p.coins]),
    [
      [2, -2, 48],
      [1, 6, 56],
      [3, -4, 46],
    ],
  );
}
// Trades
{
  const s = table(3);
  own(s, "p0", [1, 2]);
  own(s, "p1", [5]);
  own(s, "p2", [6], 2);
  const m = (o) => ({ target: "p1", give: [], get: [5], cash: 200, ...o });
  assert(!T.offer(s, "p1", m({})), "not your turn");
  for (const bad of [
    { target: "p0" },
    { target: "nobody" },
    { target: "toString" },
    { get: [] },
    { get: [6] },
    { get: [5, 5] },
    { give: [5] },
    { cash: 1501 },
    { cash: -1501 },
    { cash: 1.5 },
    { cash: "9" },
    { get: "5" },
    { target: "p2", get: [6] },
  ])
    assert(!T.offer(s, "p0", m(bad)), JSON.stringify(bad));
  assert(T.offer(s, "p0", m({})));
  assert(!T.rollTycoon(s, "p0"), "wait for the answer");
  assert(!T.answer(s, "p2", true));
  assert(!T.answer(s, "p0", true));
  assert(T.answer(s, "p1", true));
  assert.equal(s.ty.own[5].id, "p0");
  assert(T.whole(s.ty, 1));
  assert.equal(seat(s, "p0").cash, 1300);
  assert.equal(seat(s, "p1").cash, 1700);
  assert.equal(s.ty.stage, "roll");
  assert(T.offer(s, "p0", { target: "p1", give: [1], get: [], cash: -100 }));
  assert(T.answer(s, "p0", false), "take it back");
  assert(!T.offer(s, "p0", m({ give: [1], get: [] })), "two offers a turn");
  // A person who does not answer refuses.
  const t = table();
  own(t, "p1", [5]);
  T.offer(t, "p0", m({}));
  T.advanceTycoon(t);
  assert.equal(t.ty.own[5].id, "p1");
}
// Every card does what it says, and money only moves where it should.
for (const [d, deck] of T.decks.entries())
  for (const [i, card] of deck.entries()) {
    const before = crypto.getRandomValues;
    crypto.getRandomValues = (a) => (a.fill(i), a);
    const s = table();
    own(s, "p0", [1], 5);
    own(s, "p0", [2], 2);
    seat(s, "p0").at = d ? 9 : 0;
    try {
      T.rollTycoon(s, "p0", d ? [1, 3] : [1, 2]);
    } finally {
      crypto.getRandomValues = before;
    }
    assert(kinds(s).includes("card"), card.title);
    const me = seat(s, "p0");
    if (card.cash) assert.equal(me.cash, 1500 + card.cash);
    if (card.each) assert.equal(me.cash, 1500 + card.each);
    if (card.pass) assert.equal(me.passes, 1);
    if (card.repair) assert.equal(me.cash, 1500 - 90 - 50);
    if (card.back) assert.equal(me.at, 10);
    if (card.to === T.jamCell) assert.equal(me.jam, 3);
    else if (card.to !== undefined) assert.equal(me.at, card.to);
  }
// Whole games against a clock that jumps from one deadline to the next
let now = 1e12;
Date.now = () => now;
const length = {};
for (const n of [2, 3, 4, 5, 6])
  for (const minutes of T.lengths) {
    let time = 0;
    for (let game = 0; game < 60; game++) {
      const s = table(n, game % 2 ? n - 1 : 0);
      T.startTycoon(s, minutes);
      const from = now;
      let steps = 0;
      while (s.phase === "playing") {
        assert(++steps < 20000, "endless game");
        now = Math.max(now, s.deadline);
        const t = s.ty,
          id = s.active;
        // Half of the people choose at random, the others run out of time.
        const any = Math.random() < 0.5;
        if (any && t.stage === "buy") T.buyLand(s, id, Math.random() < 0.8);
        else if (any && t.stage === "build")
          T.build(
            s,
            id,
            Math.floor(Math.random() * (1 + T.canBuild(t, t.seats[id].at))),
          );
        else T.advanceTycoon(s);
        for (const [k, v] of Object.entries(t.seats)) {
          assert(v.cash >= 0 && Number.isInteger(v.cash), "cash " + v.cash);
          if (v.out) assert.equal(T.owned(t, k).length, 0);
        }
        if (s.phase === "playing") assert(!t.seats[s.active].out);
        for (const o of Object.values(t.own))
          assert(o.level >= 0 && o.level <= 5);
        assert(t.events.length <= 24);
      }
      time += now - from;
      assert.deepEqual(
        s.players.map((p) => p.place).sort(),
        Array.from({ length: n }, (_, i) => i + 1),
      );
      assert.equal(
        s.players.reduce((v, p) => v + p.coins, 0),
        50 * n,
      );
      if (game % 2) assert(s.players.every((p) => p.coins === 50));
    }
    length[n + " người, " + minutes + " phút"] = Math.round(time / 60 / 6e4);
  }
Date.now = real;
console.log(length);
console.log("Tycoon: buying, rent, jams, debts, trades, cards, 900 games OK");
