import assert from "node:assert/strict";
import { player } from "./shared.ts";
import { newShoe, formatCard } from "./blackjack.ts";
import {
  evaluate,
  compare,
  beginPoker,
  dealPoker,
  actPoker,
  advancePoker,
  leavePoker,
  pokerOptions,
  pokerHolds,
  canDeal,
  maxStack,
} from "./poker.ts";
const card = Object.fromEntries(
  Array.from({ length: 52 }, (_, c) => [formatCard(c), c]),
);
const cards = (text) =>
  text
    .split(" ")
    .map(
      (v) =>
        card[v.slice(0, -1) + { s: "♠", c: "♣", d: "♦", h: "♥" }[v.at(-1)]],
    );
// Every five-card hand, against the known number of hands of each kind.
{
  const count = Array(9).fill(0);
  for (let a = 0; a < 48; a++)
    for (let b = a + 1; b < 49; b++)
      for (let c = b + 1; c < 50; c++)
        for (let d = c + 1; d < 51; d++)
          for (let e = d + 1; e < 52; e++)
            count[evaluate([a, b, c, d, e]).value[0]]++;
  assert.deepEqual(
    count,
    [1302540, 1098240, 123552, 54912, 10200, 5108, 3744, 624, 40],
  );
}
{
  const v = (t) => evaluate(cards(t)).value;
  const order = [
    "As Kd 9c 7h 5s 3c 2d",
    "2s 2d Kc Qh 9s 7c 4d",
    "As Ad 9c 7h 5s 3c 2d",
    "As Ad 9c 9h 5s 3c Kd",
    "3s 3d 3c 9h 5s Kc Jd",
    "As 2d 3c 4h 5s Kc Kd",
    "6s 2d 3c 4h 5s Kc Kd",
    "As Kd Qc Jh 10s Kc Ks",
    "2s 4s 6s 8s 10s Kc Kd",
    "3s 3d 3c 2h 2s Kc Jd",
    "3s 3d 3c 3h 2s Kc Jd",
    "As 2s 3s 4s 5s Kc Kd",
    "As Ks Qs Js 10s Kc Kd",
  ].map(v);
  for (let i = 1; i < order.length; i++)
    assert(compare(order[i], order[i - 1]) > 0, "hand " + i);
  // The board plays, and kickers decide.
  const board = " Ah Kh Qh Jh 10h";
  assert.equal(compare(v("2s 2d" + board), v("9h 8h" + board)), 0);
  assert(compare(v("As Kd Ah 9c 7d 5s 3c"), v("Ac Qd Ah 9c 7d 5s 3c")) > 0);
  assert.equal(
    compare(v("As 3d Ah Kc Qd Js 9c"), v("Ac 2d Ah Kc Qd Js 9c")),
    0,
  );
}
function table(coins) {
  const players = coins.map((n, i) =>
    Object.assign(player("P" + i, 0), { id: "p" + i, coins: n }),
  );
  return { game: "poker", players, history: [], round: 0, phase: "waiting" };
}
function deal(s, holes, board) {
  beginPoker(s, s.pk);
  let deck = newShoe(1);
  if (holes) {
    const ids = s.pk.order.filter((id) => s.pk.seats[id]),
      at = ids.indexOf(s.pk.button) + 1,
      seats = [...ids.slice(at), ...ids.slice(0, at)];
    const own = Object.fromEntries(
      holes.map((h, i) => ["p" + i, h ? cards(h) : null]),
    );
    const used = new Set([...holes.flatMap(cards), ...cards(board)]);
    const rest = deck.filter((c) => !used.has(c)),
      b = cards(board);
    const draw = [0, 1].flatMap((i) => seats.map((id) => own[id][i]));
    draw.push(rest.pop(), ...b.slice(0, 3), rest.pop(), b[3], rest.pop(), b[4]);
    deck = [...rest, ...draw.reverse()];
  }
  return { deck, hands: dealPoker(s, deck) };
}
const act = (s, t, action, amount) =>
  actPoker(s, t.deck, t.hands, s.active, action, amount);
function runout(s, t) {
  for (let i = 0; i < 9 && s.phase === "playing"; i++) {
    assert.equal(s.pk.stage, "runout");
    advancePoker(s, t.deck, t.hands);
  }
}
// Three unequal all-ins make two side pots, and the unmatched part returns.
{
  const s = table([10, 30, 100]);
  const t = deal(s, ["As Ad", "Ks Kd", "Qs Qd"], "2c 7h 9s 4d 3c");
  assert.equal(s.active, "p0");
  assert(act(s, t, "raise", 10));
  assert(act(s, t, "raise", 30));
  assert(act(s, t, "raise", 100) === false, "nobody can answer a raise");
  assert(act(s, t, "call"));
  assert(s.pk.seats.p1.cards, "all-in hands are shown");
  runout(s, t);
  assert.deepEqual(
    s.pk.pots.map((p) => p.amount),
    [30, 40],
  );
  assert.deepEqual(
    s.players.map((p) => p.coins),
    [30, 40, 70],
  );
  // Only the hand that took the main pot is highlighted.
  assert.deepEqual(
    s.pk.pots.map((p) => p.won),
    [["p0"], ["p1"]],
  );
  assert(s.pk.best.includes(card["A♠"]) && !s.pk.best.includes(card["K♠"]));
}
// Blinds, heads-up order, the big blind option and turn order.
{
  const s = table([50, 50]);
  const t = deal(s);
  assert.equal(s.pk.small, s.pk.button);
  assert.equal(s.active, s.pk.button);
  assert(!act(s, t, "check"));
  assert(!act(s, t, "raise", 3), "below the minimum raise");
  assert(!act(s, t, "raise", 51));
  assert(!act(s, t, "raise", 4.5));
  assert(!actPoker(s, t.deck, t.hands, s.pk.big, "fold"));
  assert(act(s, t, "call"));
  assert.equal(s.active, s.pk.big);
  assert(pokerOptions(s.pk, s.pk.big).raise);
  assert(act(s, t, "check"));
  assert.equal(s.pk.stage, "flop");
  assert.equal(s.pk.board.length, 3);
  assert.equal(s.active, s.pk.big);
  assert(act(s, t, "raise", 10));
  assert.equal(pokerOptions(s.pk, s.active).min, 20);
  assert(act(s, t, "fold"));
  assert.equal(s.players.find((p) => p.id === s.pk.big).delta, 2);
  const button = s.pk.button;
  deal(s);
  assert.notEqual(s.pk.button, button);
}
// A short all-in does not reopen raising for a player who already acted.
{
  const s = table([100, 14, 100, 100]);
  const t = deal(s);
  assert.equal(s.active, "p3");
  assert(act(s, t, "raise", 10));
  assert(act(s, t, "call"));
  assert(act(s, t, "raise", 14));
  assert(act(s, t, "fold"));
  assert.equal(s.active, "p3");
  assert.equal(pokerOptions(s.pk, "p3").raise, false);
  assert(!act(s, t, "raise", 40));
  assert(act(s, t, "call"));
}
// Split pots give the odd coin to the first seat after the button.
{
  const s = table([20, 20, 20]);
  const t = deal(s, ["2s 3d", "2c 3h", "4s 5s"], "Ah Kh Qh Jh 10h");
  act(s, t, "call");
  act(s, t, "call");
  act(s, t, "check");
  act(s, t, "raise", 3);
  act(s, t, "fold");
  act(s, t, "call");
  while (s.phase === "playing") assert(act(s, t, "check"));
  assert.equal(s.pk.best.length, 5);
  assert.deepEqual(s.players.map((p) => p.delta).sort(), [-2, 1, 1]);
}
// Leaving folds at the turn of that seat. Time runs out as a check or a fold.
{
  const s = table([40, 40, 40]);
  const t = deal(s);
  leavePoker(s, t.deck, t.hands, "p1");
  assert.equal(s.active, "p0");
  act(s, t, "call");
  assert(s.pk.seats.p1.folded);
  assert.equal(s.active, "p2");
  advancePoker(s, t.deck, t.hands);
  assert.equal(s.pk.stage, "flop");
  act(s, t, "raise", 2);
  advancePoker(s, t.deck, t.hands);
  assert.equal(s.phase, "result");
  s.players[0].away = s.players[1].away = 1;
  assert(!canDeal(s));
}
// Random tables. Payouts are checked coin by coin, without using the pots.
const rnd = (n) => Math.floor(Math.random() * n);
let side = 0,
  shown = 0;
for (let game = 0; game < 2500; game++) {
  const s = table(
    Array.from({ length: 2 + rnd(8) }, () =>
      rnd(10) ? 2 + rnd(60) : 2 + rnd(400),
    ),
  );
  const total = s.players.reduce((n, p) => n + p.coins, 0);
  for (let steps = 0; canDeal(s) && !s.pk?.over; steps++) {
    const wallets = Object.fromEntries(s.players.map((p) => [p.id, p.coins]));
    const t = deal(s);
    for (const { id, amount } of pokerHolds(s.pk))
      assert(amount > 1 && amount <= Math.min(maxStack, wallets[id]));
    let moves = 0;
    while (s.phase === "playing") {
      assert(++moves < 400);
      const k = s.pk;
      const seats = Object.values(k.seats);
      assert.equal(
        seats.reduce((n, v) => n + v.stack + v.put - v.start, 0),
        0,
      );
      assert(seats.every((v) => v.stack >= 0));
      if (rnd(60) === 0) leavePoker(s, t.deck, t.hands, "p" + rnd(9));
      else if (!s.active || rnd(40) === 0) advancePoker(s, t.deck, t.hands);
      else {
        const o = pokerOptions(k, s.active),
          x = rnd(10);
        if (o.raise && x < 3)
          assert(
            act(s, t, "raise", rnd(3) ? o.min : o.min + rnd(o.max - o.min + 1)),
          );
        else if (x === 9) assert(act(s, t, "fold"));
        else assert(act(s, t, o.owe ? "call" : "check"));
      }
    }
    const k = s.pk,
      seats = Object.entries(k.seats),
      alive = seats.filter(([, v]) => !v.folded);
    const due = Object.fromEntries(seats.map(([id]) => [id, 0]));
    const value = {};
    if (alive.length > 1)
      for (const [id] of alive)
        value[id] = evaluate([...t.hands[id], ...k.board]).value;
    for (let c = 1; c <= Math.max(...seats.map(([, v]) => v.put)); c++) {
      const paid = seats.filter(([, v]) => v.put >= c).length;
      let fight = alive.filter(([, v]) => v.put >= c).map(([id]) => id);
      if (!fight.length) fight = alive.map(([id]) => id);
      const won = fight.filter((id) =>
        fight.every(
          (o) => alive.length < 2 || compare(value[id], value[o]) >= 0,
        ),
      );
      for (const id of won) due[id] += paid / won.length;
    }
    for (const [id, v] of seats)
      assert(Math.abs((v.won ?? 0) - due[id]) < k.pots.length + 1e-6);
    for (const [id, v] of seats)
      assert.equal(!!v.cards, alive.length > 1 && !v.folded, id);
    assert.equal(
      s.players.reduce((n, p) => n + p.coins, 0),
      total,
    );
    for (const p of s.players) assert(p.coins >= 0);
    side += k.pots.length > 1;
    shown += alive.length > 1;
    assert(k.number <= 15 && (k.number < 15 || k.over));
  }
}
assert(side > 500 && shown > 2000, side + " " + shown);
console.log(
  "Poker: 2.598.960 hands, raises, side pots and",
  shown,
  "showdowns OK",
);
