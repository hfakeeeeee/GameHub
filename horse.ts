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
export type Horse = {
  color: Record<string, number>;
  pieces: Record<string, number[]>;
  // "one" has a single legal move, played without waiting for a choice.
  stage: "roll" | "pick" | "one" | "pass";
  die: number;
  rolls: number;
  // Horses that may move with this die, and where they would land.
  moves: { piece: number; to: number }[];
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
// Horses never jump over another one. An exact landing kicks an opponent.
export function legal(h: Horse, id: string, die: number) {
  const moves: Horse["moves"] = [];
  h.pieces[id].forEach((from, piece) => {
    if (from < 0) {
      if ((die === 1 || die === 6) && occupant(h, id, 0)?.id !== id)
        if (!moves.some((m) => m.to === 0)) moves.push({ piece, to: 0 });
      return;
    }
    const to = from + die;
    if (to > last) return;
    for (let at = from + 1; at < to; at++) if (occupant(h, id, at)) return;
    if (occupant(h, id, to)?.id !== id) moves.push({ piece, to });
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
    die: 0,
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
export function rollHorse(s: State, id: string, die = dice()) {
  const h = s.horse;
  if (!h || s.phase !== "playing" || s.active !== id || h.stage !== "roll")
    return false;
  h.die = die;
  h.rolls++;
  h.moves = legal(h, id, die);
  h.stage = !h.moves.length ? "pass" : h.moves.length === 1 ? "one" : "pick";
  // Leave time to see the die stop.
  if (h.stage === "pick") schedule(s, think, 800, 700);
  else s.deadline = Date.now() + (h.stage === "one" ? 950 : 1500);
  return true;
}
export function moveHorse(s: State, id: string, piece: unknown) {
  const h = s.horse;
  if (!h || s.phase !== "playing" || s.active !== id) return false;
  if (h.stage !== "pick" && h.stage !== "one") return false;
  const m = h.moves.find((v) => v.piece === piece);
  if (!m) return false;
  const from = h.pieces[id][m.piece],
    hit = occupant(h, id, m.to);
  h.move = { seq: (h.move?.seq ?? 0) + 1, id, ...m, from };
  if (hit) {
    h.move.kicked = { ...hit, from: h.pieces[hit.id][hit.piece] };
    h.pieces[hit.id][hit.piece] = -1;
  }
  h.pieces[id][m.piece] = m.to;
  h.moves = [];
  if (arrived(h.pieces[id]) === h.pieces[id].length) finish(s, id);
  else next(s, h.die === 6, travel(h.move));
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
    if (from < 0) return 300;
    return from >= goal(size) ? from - last : to;
  };
  return [...h.moves].sort((a, b) => score(b) - score(a))[0].piece;
}
export function advanceHorse(s: State) {
  const h = s.horse!;
  if (h.stage === "roll") rollHorse(s, s.active);
  else if (h.stage === "pass") next(s, h.die === 6);
  else moveHorse(s, s.active, best(s));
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
