import { pay, type State } from "./shared.ts";

// Each side of the track has 14 cells. A horse counts cells from its own gate:
// -1 in the stable, 0-55 on the track, then 56-61 for home cells 1-6.
export const side = 14;
export const lap = side * 4;
export const last = lap + 5;
export const turnSeconds = 15;
// Coins paid to the winner for finishing 2nd, 3rd and 4th.
export const stake = 2;
export const colors = ["Đỏ", "Xanh lá", "Vàng", "Xanh dương"];
export type Move = {
  seq: number;
  id: string;
  piece: number;
  from: number;
  to: number;
  kicked?: { id: string; piece: number; from: number };
};
// How many dice a move counts.
export type Choice = { piece: number; to: number; use: 1 | 2 };
export type Horse = {
  color: Record<string, number>;
  pieces: Record<string, number[]>;
  // "one" has a single legal move, played without waiting for a choice.
  stage: "roll" | "pick" | "one" | "pass";
  dice: number[];
  rolls: number;
  moves: Choice[];
  move?: Move;
  // Rounds with computer players do not change any wallet.
  coins: boolean;
};
export const cell = (color: number, at: number) => (at + color * side) % lap;
const goal = (n: number) => last - n + 1;
export const arrived = (pieces: number[]) =>
  pieces.filter((v) => v >= goal(pieces.length)).length;
const progress = (pieces: number[]) => pieces.reduce((n, v) => n + v + 1, 0);

function occupant(h: Horse, id: string, at: number) {
  const own = h.pieces[id].indexOf(at);
  if (own >= 0) return { id, piece: own };
  if (at >= lap) return;
  const where = cell(h.color[id], at);
  for (const [o, list] of Object.entries(h.pieces)) {
    if (o === id) continue;
    const piece = list.findIndex(
      (v) => v >= 0 && v < lap && cell(h.color[o], v) === where,
    );
    if (piece >= 0) return { id: o, piece };
  }
}
// A pair, or a 1 with a 6, brings a horse out and gives another roll.
export const lucky = ([a, b]: number[]) =>
  a === b || (a + b === 7 && Math.abs(a - b) === 5);
// The last track cell, where a horse has to stop before its home.
export const door = lap - 1;
// Where a horse on the board lands. Horses never jump over another one, and an
// exact landing kicks an opponent.
function landing(h: Horse, id: string, piece: number, steps: number) {
  const from = h.pieces[id][piece],
    to = from + steps;
  if (from < 0 || to > (from < door ? door : last)) return;
  for (let at = from + 1; at < to; at++) if (occupant(h, id, at)) return;
  if (occupant(h, id, to)?.id !== id) return to;
}
// One horse takes both dice. A pair may also count as a single die. Inside the
// home any pair climbs one cell, and nothing else moves the horse.
export function legal(h: Horse, id: string, dice: number[]) {
  const moves: Choice[] = [],
    mine = h.pieces[id],
    pair = dice[0] === dice[1];
  const stable = mine.indexOf(-1);
  if (lucky(dice) && stable >= 0 && occupant(h, id, 0)?.id !== id)
    moves.push({ piece: stable, to: 0, use: 2 });
  const add = (piece: number, steps: number, use: 1 | 2) => {
    const to = landing(h, id, piece, steps);
    if (to !== undefined) moves.push({ piece, to, use });
  };
  mine.forEach((at, piece) => {
    if (at > door) {
      if (pair) add(piece, 1, 2);
      return;
    }
    add(piece, dice[0] + dice[1], 2);
    if (pair) add(piece, dice[0], 1);
  });
  return moves;
}
function schedule(s: State, human: number, bot: number, wait = 0) {
  const p = s.players.find((v) => v.id === s.active)!;
  s.deadline = Date.now() + wait + (p.bot ? bot : p.away ? 2500 : human);
}
const think = turnSeconds * 1000;
export function startHorse(s: State, count = s.horses ?? 2) {
  const color: Horse["color"] = {},
    seats = s.players.length === 2 ? [0, 2] : [0, 1, 2, 3];
  s.players.forEach((p, i) => {
    color[p.id] = seats[i];
    Object.assign(p, { place: 0, delta: 0, earned: 0, notes: [] });
  });
  s.round++;
  s.phase = "playing";
  s.horse = {
    color,
    pieces: Object.fromEntries(
      s.players.map((p) => [p.id, Array<number>(count).fill(-1)]),
    ),
    stage: "roll",
    dice: [0, 0],
    rolls: 0,
    moves: [],
    coins: s.players.every((p) => !p.bot),
  };
  const first = s.players.find((p) => p.id === s.winner) ?? s.players[0];
  s.active = first.id;
  schedule(s, think, 900, 600);
}
export function dice() {
  let n;
  do n = crypto.getRandomValues(new Uint8Array(1))[0];
  while (n >= 252);
  return (n % 6) + 1;
}
export function rollHorse(s: State, id: string, roll = [dice(), dice()]) {
  const h = s.horse;
  if (!h || s.phase !== "playing" || s.active !== id || h.stage !== "roll")
    return false;
  h.dice = roll;
  h.rolls++;
  h.moves = legal(h, id, roll);
  h.stage = !h.moves.length ? "pass" : h.moves.length === 1 ? "one" : "pick";
  // Leave time to see the die stop.
  if (h.stage === "pick") schedule(s, think, 800, 700);
  else s.deadline = Date.now() + (h.stage === "one" ? 950 : 1500);
  return true;
}
export function moveHorse(s: State, id: string, piece: unknown, use: unknown) {
  const h = s.horse;
  if (!h || s.phase !== "playing" || s.active !== id) return false;
  if (h.stage !== "pick" && h.stage !== "one") return false;
  const m = h.moves.find((v) => v.piece === piece && v.use === use);
  if (!m) return false;
  const from = h.pieces[id][m.piece],
    hit = occupant(h, id, m.to);
  h.move = { seq: (h.move?.seq ?? 0) + 1, id, piece: m.piece, from, to: m.to };
  if (hit) h.move.kicked = { ...hit, from: h.pieces[hit.id][hit.piece] };
  if (hit) h.pieces[hit.id][hit.piece] = -1;
  h.pieces[id][m.piece] = m.to;
  h.moves = [];
  if (arrived(h.pieces[id]) === h.pieces[id].length) finish(s, id);
  else next(s, lucky(h.dice), travel(h.move));
  return true;
}
// How long the page needs to walk a horse to its cell.
export const stepTime = 170;
export const travel = (m: Move) =>
  (m.from < 0 ? 1 : m.to - m.from) * stepTime + (m.kicked ? 550 : 200);
function next(s: State, again: boolean, wait = 0) {
  const h = s.horse!;
  if (!again) {
    const i = s.players.findIndex((p) => p.id === s.active);
    s.active = s.players[(i + 1) % s.players.length].id;
  }
  h.stage = "roll";
  h.moves = [];
  schedule(s, think, 900, wait);
}
// Prefer finishing, kicking, leaving the stable, then the horse furthest on.
function best(s: State) {
  const h = s.horse!,
    id = s.active,
    size = h.pieces[id].length;
  const score = ({ piece, to }: Horse["moves"][number]) => {
    const from = h.pieces[id][piece],
      hit = occupant(h, id, to);
    if (hit) return 500 + h.pieces[hit.id][hit.piece];
    if (to >= goal(size) && from < goal(size)) return 400 + to;
    if (to === door) return 350;
    if (from < 0) return 300;
    if (from >= goal(size)) return from - last;
    // Entering low means many pairs later, so move another horse if possible.
    if (from === door) return to - lap;
    if (from > door) return 200;
    // One or two cells before the door hardly any roll fits.
    return door - to < 3 ? 1 : 10 + to;
  };
  return [...h.moves].sort((a, b) => score(b) - score(a))[0];
}
export function advanceHorse(s: State) {
  const h = s.horse!;
  if (h.stage === "roll") rollHorse(s, s.active);
  else if (h.stage === "pass") next(s, lucky(h.dice));
  else {
    const { piece, use } = best(s);
    moveHorse(s, s.active, piece, use);
  }
}
// The seat plays on as a computer. Called again when its turn is running.
export function hurryHorse(s: State) {
  if (s.phase === "playing" && s.horse!.stage !== "pass") schedule(s, 900, 900);
}
function finish(s: State, winner: string) {
  const h = s.horse!,
    steps = (id: string) => (id === winner ? Infinity : progress(h.pieces[id]));
  for (const p of s.players) {
    p.place = 1 + s.players.filter((o) => steps(o.id) > steps(p.id)).length;
    p.delta = -stake * (p.place - 1);
  }
  const first = s.players.find((p) => p.id === winner)!;
  first.delta = -s.players.reduce((n, p) => n + p.delta, 0);
  for (const p of s.players) {
    p.total += p.delta;
    pay(p, h.coins && !p.bot ? p.delta : 0);
    p.notes = [
      arrived(h.pieces[p.id]) + "/" + h.pieces[p.id].length + " ngựa về chuồng",
    ];
  }
  const rows = [...s.players]
    .sort((a, b) => a.place - b.place)
    .map(({ name, place, delta, total, notes }) => ({
      name,
      place,
      delta,
      total,
      notes,
    }));
  s.history = [
    { number: s.round, reason: "Cờ cá ngựa", rows },
    ...s.history,
  ].slice(0, 20);
  s.winner = winner;
  s.phase = "result";
  s.active = "";
  s.deadline = 0;
}
