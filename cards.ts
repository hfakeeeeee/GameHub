import type { State } from "./shared";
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
  const hands: Hands = {};
  for (const p of s.players) {
    hands[p.id] = deck.splice(0, 13).sort(sort);
    p.count = 13;
  }
  s.first = Math.min(...Object.values(hands).map((h) => h[0]));
  s.active = s.players.find((p) => hands[p.id][0] === s.first)!.id;
  s.deadline = Date.now() + 30000;
  return hands;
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
  const index = s.players.findIndex((p) => p.id === id);
  const p = s.players[index];
  if (!cards.length) {
    if (!s.table.length) return false;
    p.skipped = true;
  } else {
    if (cards.some((c) => !hand.includes(c))) return false;
    cards.sort(sort);
    if (
      (s.first !== null && !cards.includes(s.first)) ||
      !beats(cards, s.table)
    )
      return false;
    s.table = cards;
    s.last = id;
    s.first = null;
    hands[id] = hand.filter((c) => !cards.includes(c));
    p.count = hands[id].length;
    if (!p.count) {
      s.phase = "result";
      s.deadline = 0;
      s.active = "";
      return true;
    }
  }
  const next = [
    ...s.players.slice(index + 1),
    ...s.players.slice(0, index + 1),
  ].find((v) => !v.skipped)!;
  if (next.id === s.last) {
    s.table = [];
    s.last = "";
    for (const v of s.players) v.skipped = false;
  }
  s.active = next.id;
  s.deadline = Date.now() + 30000;
  return true;
}
