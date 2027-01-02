import assert from "node:assert/strict";
import { player, canStart } from "./shared.ts";
import { ranks } from "./cards.ts";
import {
  vnHand,
  advanceBlackjack,
  begin,
  bet,
  move,
  view,
  removeSeat,
  options,
  score,
  newShoe,
} from "./blackjack.ts";
const cards = (text) => text.split(" ").map((rank) => ranks.indexOf(rank) * 4);
const game = (n = 1) => {
  const players = Array.from({ length: n }, (_, i) => ({
    ...player("Guest" + i, i),
    coins: 1000,
    id: "id" + i,
    ready: true,
  }));
  return {
    players,
    phase: "waiting",
    game: "blackjack",
    history: [],
    round: 0,
    host: players[0].id,
  };
};
const end = (s, deck) => {
  for (let i = 0; i < 60 && s.phase === "playing"; i++)
    advanceBlackjack(s, deck);
  assert.equal(s.phase, "result");
};
function play(text, actions = [], amount = 100) {
  const s = game(),
    shoe = cards(text).reverse();
  begin(s);
  assert(bet(s, shoe, "id0", amount));
  for (const action of actions) assert(move(s, shoe, "id0", action), action);
  end(s, shoe);
  const seat = s.bj.seats.id0;
  assert.equal(s.players[0].total, seat.available - 1000);
  assert.equal(s.players[0].coins, seat.available);
  return seat;
}
assert(canStart(game()));
assert.deepEqual(score(cards("A A 5")), { total: 17, soft: true });
assert.deepEqual(score(cards("A A 9 K")), { total: 21, soft: false });
assert.equal(play("A 10 K 8").available, 1150);
assert.equal(play("A A Q K").available, 1000);
assert.equal(play("10 A 10 6").available, 1100);
assert.equal(play("10 A 8 J").available, 900);
assert.equal(play("10 10 8 8").available, 1000);
assert.equal(play("10 6 6 10 K", ["hit"]).available, 900);
assert.equal(play("5 10 6 8 Q", ["double"]).available, 1200);
assert.equal(play("10 6 8 10 10").available, 1100);
assert.equal(play("A 10 A 8 K 6", ["split"]).available, 1000);
assert.equal(
  play("8 10 8 7 3 10 10", ["split", "double", "stand"]).available,
  1300,
);
assert.equal(play("2 10 9 8 K", ["hit"]).available, 1100);
{
  const s = game(2),
    shoe = cards("9 5 10 9 5 7 Q").reverse();
  begin(s);
  for (const amount of [5, -10, 0, 1100, 1.2, "10", NaN])
    assert(!bet(s, shoe, "id0", amount));
  assert(bet(s, shoe, "id0", 1000));
  assert(!bet(s, shoe, "id0", 10));
  assert(bet(s, shoe, "id1", 100));
  assert(!move(s, shoe, "id1", "hit"));
  assert(!move(s, shoe, "id0", "double"));
  assert(!move(s, shoe, "id0", "split"));
  assert.deepEqual(view(s.bj, "id0").seats.id1.hands[0].cards, [-1, -1]);
  assert.equal(s.bj.dealer.length, 1);
  s.players.shift();
  removeSeat(s, shoe, "id0");
  assert.equal(s.active, "id1");
  end(s, shoe);
}
{
  const s = game(2);
  let d = begin(s);
  advanceBlackjack(s, d);
  assert.equal(s.bj.number, 0);
  d = begin(s, s.bj);
  bet(s, d, "id0", 100);
  end(s, d);
  assert.equal(s.bj.seats.id1.available, 1000);
}
const vn = (n) => ({ ...game(n), bjMode: "vn" });
assert(!canStart(vn(1)));
assert(canStart(vn(2)));
const power = (t) => vnHand(cards(t)).rank;
assert(power("A A") > power("A J") && power("A J") > power("2 3 4 5 6"));
assert(
  power("2 3 4 5 6") > power("2 3 4 5 7") &&
    power("2 3 4 5 7") > power("K 5 6"),
);
{
  const s = vn(3),
    d = cards("10 8 9 9 10 6 4").reverse();
  begin(s);
  assert(!bet(s, d, "id0", 100));
  assert(!bet(s, d, "id1", 510));
  for (const id of ["id1", "id2"]) assert(bet(s, d, id, 100));
  assert.deepEqual(view(s.bj, "id1").dealer, [-1, -1]);
  assert.deepEqual(view(s.bj, "id0").seats.id1.hands[0].cards, [-1, -1]);
  assert(!move(s, d, "id1", "double"));
  assert(!move(s, d, "id1", "inspect", "id2"));
  for (const id of ["id1", "id2"]) assert(move(s, d, id, "stand"));
  assert(move(s, d, "id0", "inspect", "id2"));
  assert(!move(s, d, "id0", "inspect", "id2"));
  assert.equal(s.bj.seats.id2.available, 1100);
  assert(move(s, d, "id0", "hit"));
  assert(move(s, d, "id0", "stand"));
  assert.deepEqual(
    s.players.map((p) => p.delta),
    [0, -100, 100],
  );
  assert.equal(score(s.bj.seats.id2.hands[0].against).total, 16);
  assert.equal(score(s.bj.seats.id1.hands[0].against).total, 20);
  begin(s, s.bj);
  assert.equal(s.bj.banker, "id1");
}
{
  const s = vn(2),
    d = cards("10 4 J 6 K Q").reverse();
  begin(s);
  bet(s, d, "id1", 100);
  assert(!move(s, d, "id1", "stand"));
  advanceBlackjack(s, d);
  assert(move(s, d, "id0", "hit"));
  assert.equal(s.players[1].delta, -100);
}
{
  const s = vn(3),
    d = cards("10 8 9 9 10 6").reverse();
  begin(s);
  bet(s, d, "id1", 100);
  bet(s, d, "id2", 100);
  s.players.shift();
  removeSeat(s, d, "id0");
  assert.equal(s.phase, "result");
  assert.equal(s.bj.seats.id1.available, 1000);
}
for (let i = 0; i < 100; i++) {
  const s = vn(2 + (i % 6));
  for (let j = 0; j < 5; j++) {
    const d = begin(s, s.bj);
    assert.equal(d.length, 52);
    for (const p of s.players)
      if (p.id !== s.bj.banker) assert(bet(s, d, p.id, 10));
    end(s, d);
    assert.equal(
      s.players.reduce((sum, p) => sum + p.delta, 0),
      0,
    );
    for (const p of s.players)
      assert.equal(1000 + p.total, s.bj.seats[p.id].available);
  }
}
console.log(
  "Xì Dách: rankings, inspections, privacy, rotation, refunds and 500 rounds OK",
);
const deck = newShoe();
for (let c = 0; c < 52; c++)
  assert.equal(deck.filter((x) => x === c).length, 6);
for (let i = 0; i < 100; i++) {
  const s = game(7);
  for (let j = 1; j <= 5; j++) {
    const d = begin(s, s.bj);
    for (const p of s.players)
      if (s.bj.seats[p.id].available >= 10) assert(bet(s, d, p.id, 10));
    for (let step = 0; step < 200 && s.phase === "playing"; step++) {
      const b = s.bj;
      if (b.stage !== "turn") {
        advanceBlackjack(s, d);
        continue;
      }
      const v = b.seats[s.active],
        h = v.hands[b.activeHand],
        o = options(v, h);
      const a = o.split
        ? "split"
        : o.double && score(h.cards).total === 11
          ? "double"
          : score(h.cards).total < 17
            ? "hit"
            : "stand";
      assert(move(s, d, s.active, a));
    }
    assert.equal(s.phase, "result");
    assert.equal(s.bj.over, j === 5);
    for (const p of s.players) {
      assert.equal(p.total + 1000, s.bj.seats[p.id].available);
      assert.equal(p.coins, s.bj.seats[p.id].available);
    }
  }
  const old = s.history.length;
  begin(s);
  assert.equal(s.history.length, old);
  assert.equal(s.bj.seats.id0.available, s.players[0].coins);
}
console.log("Blackjack: rules, privacy, timeout, departures and 500 rounds OK");
