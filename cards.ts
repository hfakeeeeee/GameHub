import type { State, Player } from "./shared";
export const ranks = [
  "3",
  "4",
  "5",
  "6",
  "7",
  "8",
  "9",
  "10",
  "J",
  "Q",
  "K",
  "A",
  "2",
];
export const suits = ["♠", "♣", "♦", "♥"];
const rank = (c: number) => Math.floor(c / 4);
export const sort = (a: number, b: number) => a - b;
export type Hands = Record<string, number[]>;
export function group(cards: number[]) {
  const n = cards.length;
  if (!n || new Set(cards).size !== n) return "";
  const r = cards.map(rank);
  if (r.every((v) => v === r[0])) return ["", "Lẻ", "Đôi", "Sám", "Tứ quý"][n];
  if (r.includes(12)) return "";
  if (n >= 3 && r.every((v, i) => v === r[0] + i)) return "Sảnh";
  if ((n === 6 || n === 8) && r.every((v, i) => v === r[0] + Math.floor(i / 2)))
    return n === 6 ? "Ba đôi thông" : "Bốn đôi thông";
  return "";
}
export function beats(cards: number[], prev: number[]) {
  const a = group(cards),
    b = group(prev);
  if (!a) return false;
  if (!prev.length) return true;
  if (a === b && cards.length === prev.length)
    return cards.at(-1)! > prev.at(-1)!;
  const singleTwo = prev.length === 1 && prev[0] >= 48;
  const pairTwo = prev.length === 2 && prev[0] >= 48;
  if (a === "Ba đôi thông") return singleTwo;
  if (a === "Tứ quý") return singleTwo || pairTwo || b === "Ba đôi thông";
  if (a === "Bốn đôi thông")
    return singleTwo || pairTwo || b === "Ba đôi thông" || b === "Tứ quý";
  return false;
}
export function deal(s: State) {
  const deck = Array.from({ length: 52 }, (_, i) => i);
  for (let i = 51; i > 0; i--) {
    let r;
    do {
      r = crypto.getRandomValues(new Uint8Array(1))[0];
    } while (r >= 256 - (256 % (i + 1)));
    const j = r % (i + 1);
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  const lead = s.players.find((p) => p.id === s.winner);
  // Condition the opening deal on 3♠ being in play, even with empty seats.
  const size = s.players.length * 13,
    three = deck.indexOf(0);
  if (!lead && three >= size) {
    let j;
    do {
      j = crypto.getRandomValues(new Uint8Array(1))[0];
    } while (j >= 256 - (256 % size));
    j %= size;
    [deck[three], deck[j]] = [deck[j], deck[three]];
  }
  s.trick = [];
  s.buried = 0;
  s.cut = null;
  const hands: Hands = {};
  for (const p of s.players) {
    hands[p.id] = deck.splice(0, 13).sort(sort);
    p.count = 13;
  }
  s.first = lead ? null : 0;
  s.active = lead?.id ?? s.players.find((p) => hands[p.id][0] === 0)!.id;

  s.round++;
  s.seq++;
  s.event = "Chia bài";
  s.chain = 0;
  const wins = s.players
    .map((p) => ({ p, reason: instant(hands[p.id]) }))
    .filter((v) => v.reason);
  if (s.rules.instant && wins.length) {
    const winner = wins.sort((a, b) => hands[a.p.id][0] - hands[b.p.id][0])[0];
    winner.p.place = 1;
    for (const p of s.players) if (!p.place) p.place = 2;
    finish(s, hands, "Tới trắng · " + winner.reason);
  } else schedule(s);
  return hands;
}
export function schedule(s: State) {
  const p = s.players.find((v) => v.id === s.active);
  s.deadline = Date.now() + (p?.bot ? 1350 : s.rules.seconds * 1000);
}
function piles(hand: number[]) {
  const sets = Array.from({ length: 13 }, () => [] as number[]);
  for (const c of hand) sets[rank(c)].push(c);
  return sets;
}
export function instant(hand: number[]) {
  const sets = piles(hand);
  if (sets.every((a) => a.length)) return "Sảnh rồng";
  if (sets[12].length === 4) return "Tứ quý heo";
  if (sets.filter((a) => a.length === 4).length >= 3) return "Ba tứ quý";
  if (sets.reduce((n, a) => n + Math.floor(a.length / 2), 0) >= 6)
    return "Sáu đôi";
  if (
    sets
      .slice(0, 8)
      .some((_, i) => sets.slice(i, i + 5).every((a) => a.length >= 2))
  )
    return "Năm đôi thông";
  return "";
}
// Prefer the longest available groups, then the lowest high card.
export function moves(hand: number[], s: State) {
  const order = [...hand].sort(sort),
    result: number[][] = [];
  const visit = (from: number, path: number[]) => {
    if (
      path.length &&
      (!s.table.length ||
        path.length === s.table.length ||
        [4, 6, 8].includes(path.length)) &&
      (s.first === null || path.includes(s.first)) &&
      beats(path, s.table)
    )
      result.push(path);
    for (let i = from; i < order.length; i++) visit(i + 1, [...path, order[i]]);
  };
  visit(0, []);
  return result.sort((a, b) => b.length - a.length || a.at(-1)! - b.at(-1)!);
}
export function grouped(hand: number[]) {
  const sets = piles(hand);
  return sets.sort((a, b) => b.length - a.length).flat();
}
function transfer(a: Player, b: Player, n: number, why: string) {
  a.delta -= n;
  b.delta += n;
  a.notes.push(why + " −" + n);
  b.notes.push(why + " +" + n);
}
export function rotten(hand: number[]) {
  const sets = piles(hand),
    items: [number, string][] = [];
  for (const c of sets[12]) items.push([c >= 50 ? 2 : 1, "Thối heo"]);
  for (const set of sets.slice(0, 12))
    if (set.length === 4) {
      items.push([4, "Thối tứ quý"]);
      set.length = 0;
    }
  let run = 0;
  for (const a of sets.slice(0, 12).concat([[]])) {
    if (a.length >= 2) run++;
    else {
      if (run >= 3)
        items.push(
          run >= 4 ? [5, "Thối bốn đôi thông"] : [3, "Thối ba đôi thông"],
        );
      run = 0;
    }
  }
  return items;
}
function finish(s: State, hands: Hands, reason = "") {
  const winner = s.players.find((p) => p.place === 1)!;
  for (const p of s.players) {
    if (p === winner) continue;
    transfer(
      p,
      winner,
      reason ? 4 : p.place - 1,
      reason ? "Tới trắng" : "Hạng " + p.place,
    );
    if (!reason && s.rules.penalties) {
      if (p.count === 13) transfer(p, winner, 3, "Cóng");
      for (const [n, label] of rotten(hands[p.id]))
        transfer(p, winner, n, label);
    }
  }
  s.winner = winner.id;
  for (const p of s.players) {
    p.total += p.delta;
    p.earned = p.bot ? 0 : 1 + Math.max(0, p.delta);
    p.coins += p.earned;
  }
  const rows = s.players
    .map(({ place, name, total, delta, notes }) => ({
      place,
      name,
      total,
      delta,
      notes,
    }))
    .sort((a, b) => a.place - b.place);
  s.history = [{ number: s.round, reason, rows }, ...s.history].slice(0, 20);
  s.phase = "result";
  s.active = "";
  s.deadline = 0;
  s.event = reason || "Kết thúc ván";
}
export function play(s: State, hands: Hands, id: string, cards: number[]) {
  const hand = hands[id];
  if (
    !hand ||
    id !== s.active ||
    s.phase !== "playing" ||
    !Array.isArray(cards) ||
    cards.length > 13
  )
    return false;
  const index = s.players.findIndex((p) => p.id === id),
    p = s.players[index];
  if (!cards.length) {
    if (!s.table.length) return false;
    p.skipped = true;
    s.event = p.name + " bỏ lượt";
  } else {
    if (cards.some((c) => !hand.includes(c))) return false;
    cards.sort(sort);
    if (
      (s.first !== null && !cards.includes(s.first)) ||
      !beats(cards, s.table)
    )
      return false;
    const combo = group(cards),
      prev = group(s.table);
    const chop =
      s.table.length &&
      ["Tứ quý", "Ba đôi thông", "Bốn đôi thông"].includes(combo) &&
      prev !== "Sám";
    if (chop) {
      const victim = s.players.find((v) => v.id === s.last)!;
      const cost =
        prev === "Lẻ" || prev === "Đôi"
          ? s.table.reduce((n, c) => n + (c >= 50 ? 2 : 1), 0)
          : prev === "Ba đôi thông"
            ? 3
            : prev === "Tứ quý"
              ? 4
              : 5;
      s.chain = cost + (s.rules.chains ? s.chain : 0);
      s.event =
        (prev === "Lẻ" || prev === "Đôi" ? "Chặt heo" : "Chặt chồng") +
        " · " +
        combo;
      s.cut = {
        id: s.seq + 1,
        from: p.name,
        to: victim.name,
        label: s.event,
        at: Date.now(),
      };
      if (s.rules.penalties) transfer(victim, p, s.chain, "Chặt");
    } else {
      s.chain = 0;
      s.event = combo;
    }
    if (s.table.length) s.trick.push(s.table);
    s.table = cards;
    s.last = id;
    s.first = null;
    hands[id] = hand.filter((c) => !cards.includes(c));
    p.count = hands[id].length;
    if (!p.count) p.place = s.players.filter((v) => v.place).length + 1;
  }
  s.seq++;
  const around = [
    ...s.players.slice(index + 1),
    ...s.players.slice(0, index + 1),
  ];
  const live = around.filter((v) => !v.place);
  if (live.length === 1) {
    live[0].place = s.players.length;
    finish(s, hands);
    return true;
  }
  let next = live.find((v) => !v.skipped);
  if (!next || next.id === s.last) {
    const at = s.players.findIndex((v) => v.id === s.last);
    next = [...s.players.slice(at), ...s.players.slice(0, at)].find(
      (v) => !v.place,
    )!;
    s.buried += s.table.length + s.trick.flat().length;
    s.trick = [];
    s.table = [];
    s.last = "";
    s.chain = 0;
    for (const v of s.players) v.skipped = false;
  }
  s.active = next.id;
  schedule(s);
  return true;
}
