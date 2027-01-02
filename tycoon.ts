import { pay, type State } from "./shared.ts";

// A trip around Vietnam. 32 cells, clockwise, with the corners at 0, 8, 16, 24.
export type Kind =
  "start" | "jam" | "rest" | "fine" | "land" | "station" | "luck" | "tax";
export type Cell = {
  kind: Kind;
  name: string;
  group?: number;
  price?: number;
  deck?: 0 | 1;
};
export const regions = [
  "Miền Tây",
  "Tây Nguyên",
  "Duyên hải",
  "Miền Trung",
  "Miền Bắc",
  "Phố lớn",
];
const land = (group: number, name: string, price: number): Cell => ({
  kind: "land",
  group,
  name,
  price,
});
const station = (name: string): Cell => ({
  kind: "station",
  name,
  price: 150,
});
const luck = (deck: 0 | 1): Cell => ({
  kind: "luck",
  deck,
  name: deck ? "Xin xăm" : "Lì xì",
});
export const cells: Cell[] = [
  { kind: "start", name: "Xuất phát" },
  land(0, "Mũi Cà Mau", 60),
  land(0, "Chợ nổi Cái Răng", 70),
  luck(0),
  station("Ga Sài Gòn"),
  land(0, "Phú Quốc", 90),
  land(1, "Buôn Ma Thuột", 110),
  land(1, "Biển Hồ", 120),
  { kind: "jam", name: "Kẹt xe" },
  land(1, "Đà Lạt", 140),
  { kind: "tax", name: "Tiền điện", price: 100 },
  land(2, "Mũi Né", 160),
  station("Ga Đà Nẵng"),
  luck(1),
  land(2, "Tháp Chàm", 170),
  land(2, "Nha Trang", 190),
  { kind: "rest", name: "Quán trà đá" },
  land(3, "Hội An", 210),
  land(3, "Cầu Vàng", 220),
  luck(0),
  station("Ga Huế"),
  land(3, "Cố đô Huế", 240),
  land(4, "Tràng An", 260),
  land(4, "Sa Pa", 270),
  { kind: "fine", name: "Bị thổi phạt" },
  land(4, "Vịnh Hạ Long", 290),
  luck(1),
  land(5, "Chợ Bến Thành", 320),
  station("Ga Hà Nội"),
  land(5, "Landmark 81", 350),
  { kind: "tax", name: "Sắm Tết", price: 150 },
  land(5, "Hồ Gươm", 400),
];
export const size = cells.length;
export const jamCell = 8;
// Money inside the game, in millions of dong. It never touches the xu wallet.
export const startCash = 1500;
export const salary = 200;
export const jamFee = 50;
export const hotel = 5;
// Coins paid to the winner for finishing 2nd, 3rd and so on.
export const tycoonStake = 2;
export const lengths = [15, 25, 40] as const;
export const pieces = [
  "Nón lá",
  "Xe máy",
  "Xích lô",
  "Con trâu",
  "Bánh chưng",
  "Gà Đông Hồ",
];
const five = (n: number) => Math.round(n / 5) * 5;
// Rent for the land alone, 1 to 4 houses and a hotel.
const rates = [0.14, 0.55, 1.3, 2.4, 3.1, 4.2];
export const rents = (at: number) =>
  rates.map((r) => Math.max(5, five(cells[at].price! * r)));
export const buildCost = (at: number) => 50 * (1 + (cells[at].group! >> 1));

export type Card = {
  title: string;
  text: string;
  cash?: number;
  each?: number;
  to?: number;
  back?: number;
  pass?: true;
  repair?: [number, number];
};
export const decks: Card[][] = [
  [
    { title: "Bà ngoại lì xì", text: "Chúc con hay ăn chóng lớn.", cash: 100 },
    { title: "Thưởng Tết", text: "Sếp vui nên thưởng đậm.", cash: 150 },
    { title: "Trúng lô tô", text: "Kinh rồi, kinh rồi!", cash: 80 },
    {
      title: "Mừng tuổi cả nhà",
      text: "Mỗi người mừng tuổi bạn.",
      each: 30,
    },
    {
      title: "Lì xì cho cháu",
      text: "Bạn mừng tuổi mỗi người.",
      each: -30,
    },
    {
      title: "Rành đường hẻm",
      text: "Giữ thẻ này để thoát kẹt xe một lần.",
      pass: true,
    },
    {
      title: "Xuất hành đầu năm",
      text: "Về thẳng ô Xuất phát và lĩnh lương.",
      to: 0,
    },
    { title: "Bán hết hoa mai", text: "Chợ hoa đông nghịt khách.", cash: 120 },
  ],
  [
    { title: "Quẻ thượng thượng", text: "Tài lộc đầy nhà.", cash: 100 },
    {
      title: "Quẻ trung bình",
      text: "Đi lễ quên ví, lùi lại 3 ô.",
      back: 3,
    },
    {
      title: "Quẻ hạ hạ",
      text: "Cao tốc đông nghẹt, kẹt xe rồi.",
      to: jamCell,
    },
    { title: "Hỏng xe máy", text: "Thay bugi, thay nhớt.", cash: -50 },
    { title: "Khao trà sữa", text: "Cả công ty gọi ly lớn.", cash: -100 },
    {
      title: "Du xuân Hồ Gươm",
      text: "Đi thẳng tới Hồ Gươm.",
      to: 31,
    },
    {
      title: "Săn mây Sa Pa",
      text: "Đi thẳng tới Sa Pa.",
      to: 23,
    },
    {
      title: "Sửa nhà đón Tết",
      text: "Trả 25tr mỗi nhà, 90tr mỗi khách sạn.",
      repair: [25, 90],
    },
  ],
];

// What the page replays, one after another.
export type Happening = { seq: number; id: string } & (
  | { kind: "dice"; dice: number[] }
  | { kind: "walk"; from: number; steps: number }
  | { kind: "jam" }
  | { kind: "free" }
  | { kind: "pay"; to: string; amount: number; why: string }
  | { kind: "gain"; amount: number; why: string }
  | { kind: "buy"; cell: number }
  | { kind: "build"; cell: number; level: number }
  | { kind: "sell"; cell: number; level: number }
  | { kind: "card"; deck: number; card: number }
  | { kind: "trade"; to: string; give: number[]; get: number[]; cash: number }
  | { kind: "out" }
);
type Fresh = Happening extends infer H
  ? H extends Happening
    ? Omit<H, "seq">
    : never
  : never;
// The crane and the scaffold come and go.
export const buildTime = 2400;
export const lasts = (e: Happening) =>
  e.kind === "dice"
    ? 1150
    : e.kind === "walk"
      ? Math.abs(e.steps) * walkTime(e.steps) + 200
      : e.kind === "card"
        ? 2400
        : e.kind === "jam" || e.kind === "out"
          ? 1300
          : e.kind === "build"
            ? buildTime
            : 850;
// Long trips from a card go faster.
export const walkTime = (steps: number) => (Math.abs(steps) > 12 ? 90 : 190);

export type Seat = {
  piece: number;
  at: number;
  cash: number;
  // Turns left in the traffic jam.
  jam: number;
  passes: number;
  // Order of going broke, 0 while still playing.
  out: number;
};
export type Trade = {
  from: string;
  to: string;
  give: number[];
  get: number[];
  // Paid by the one who offers. Negative asks for money.
  cash: number;
};
export type Tycoon = {
  seats: Record<string, Seat>;
  own: Record<number, { id: string; level: number }>;
  stage: "roll" | "buy" | "build" | "debt" | "trade";
  dice: number[];
  doubles: number;
  offers: number;
  turns: number;
  ends: number;
  over: boolean;
  trade?: Trade;
  debt?: { to: string; amount: number; why: string };
  events: Happening[];
  seq: number;
  // Offers that computer players already tried.
  tried: string[];
  coins: boolean;
};
const clock = (s: State) => s.ty!.seats[s.active];
export const owned = (t: Tycoon, id: string) =>
  Object.keys(t.own)
    .map(Number)
    .filter((c) => t.own[c].id === id);
export const inGroup = (group: number) =>
  cells.flatMap((c, i) => (c.group === group ? [i] : []));
export const whole = (t: Tycoon, at: number) => {
  const id = t.own[at]?.id,
    g = cells[at].group;
  return (
    !!id && g !== undefined && inGroup(g).every((c) => t.own[c]?.id === id)
  );
};
export function rent(t: Tycoon, at: number) {
  const o = t.own[at];
  if (!o) return 0;
  if (cells[at].kind === "station") {
    const n = owned(t, o.id).filter((c) => cells[c].kind === "station").length;
    return 25 * 2 ** n;
  }
  return rents(at)[o.level] * (whole(t, at) ? 2 : 1);
}
// The bank buys everything back at half price, one house level at a time.
export const resale = (t: Tycoon, at: number) =>
  t.own[at].level ? buildCost(at) / 2 : cells[at].price! / 2;
const liquid = (t: Tycoon, id: string) =>
  owned(t, id).reduce(
    (n, c) =>
      n +
      cells[c].price! / 2 +
      (t.own[c].level ? (t.own[c].level * buildCost(c)) / 2 : 0),
    0,
  );
export const worth = (t: Tycoon, id: string) =>
  t.seats[id].cash +
  owned(t, id).reduce(
    (n, c) =>
      n +
      cells[c].price! +
      (t.own[c].level ? t.own[c].level * buildCost(c) : 0),
    0,
  );
// Houses that may be added on this visit. The hotel needs four from before.
export function canBuild(t: Tycoon, at: number) {
  const o = t.own[at];
  if (!o || cells[at].kind !== "land" || o.level === hotel) return 0;
  const room = o.level === 4 ? 1 : 4 - o.level;
  return Math.min(room, Math.floor(t.seats[o.id].cash / buildCost(at)));
}

const say = (t: Tycoon, e: Fresh) => {
  t.events.push({ ...e, seq: ++t.seq } as Happening);
  t.events = t.events.slice(-24);
};
const seconds = { roll: 20, buy: 20, build: 20, debt: 40, trade: 30 };
function schedule(s: State, since: number) {
  if (s.phase !== "playing") return;
  const t = s.ty!,
    id = t.stage === "trade" ? t.trade!.to : s.active,
    p = s.players.find((v) => v.id === id)!;
  const show = t.events
    .filter((e) => e.seq > since)
    .reduce((n, e) => n + lasts(e), 0);
  s.deadline =
    Date.now() + show + (p.bot ? 900 : p.away ? 2500 : seconds[t.stage] * 1000);
}
const draw = (n: number) => {
  let v;
  const max = 256 - (256 % n);
  do v = crypto.getRandomValues(new Uint8Array(1))[0];
  while (v >= max);
  return v % n;
};

export function startTycoon(s: State, minutes: number = s.minutes ?? 25) {
  for (const p of s.players)
    Object.assign(p, { place: 0, delta: 0, earned: 0, notes: [] });
  s.round++;
  s.phase = "playing";
  s.ty = {
    seats: Object.fromEntries(
      s.players.map((p, piece) => [
        p.id,
        { piece, at: 0, cash: startCash, jam: 0, passes: 0, out: 0 },
      ]),
    ),
    own: {},
    stage: "roll",
    dice: [0, 0],
    doubles: 0,
    offers: 0,
    turns: 1,
    ends: Date.now() + minutes * 60000,
    over: false,
    events: [],
    seq: 0,
    tried: [],
    coins: s.players.every((p) => !p.bot),
  };
  s.active = (s.players.find((p) => p.id === s.winner) ?? s.players[0]).id;
  s.first = s.players.findIndex((p) => p.id === s.active);
  schedule(s, 0);
}
function pass(s: State) {
  const t = s.ty!,
    n = s.players.length;
  let i = s.players.findIndex((p) => p.id === s.active);
  t.doubles = t.offers = 0;
  t.stage = "roll";
  do {
    i = (i + 1) % n;
    // A full round: everybody had the same number of turns.
    if (i === s.first) {
      t.turns++;
      if (Date.now() >= t.ends) return finish(s);
    }
  } while (t.seats[s.players[i].id].out);
  s.active = s.players[i].id;
}
// After the cell is dealt with: the same player again on a pair, or the next.
function settle(s: State) {
  const t = s.ty!,
    me = clock(s);
  if (s.phase !== "playing") return;
  if (!me.out && t.doubles && !me.jam) {
    t.stage = "roll";
    t.offers = 0;
  } else pass(s);
}
function jam(s: State) {
  const t = s.ty!,
    me = clock(s);
  me.at = jamCell;
  me.jam = 3;
  t.doubles = 0;
  say(t, { kind: "jam", id: s.active });
}
function broke(s: State, to: string) {
  const t = s.ty!,
    id = s.active,
    me = t.seats[id];
  // The creditor gets what is left. The land returns to the bank.
  const left = me.cash + liquid(t, id);
  if (to) t.seats[to].cash += left;
  if (left) say(t, { kind: "pay", id, to, amount: left, why: "Phá sản" });
  for (const c of owned(t, id)) delete t.own[c];
  me.cash = 0;
  me.out = 1 + Object.values(t.seats).filter((v) => v.out).length;
  delete t.debt;
  say(t, { kind: "out", id });
  if (Object.values(t.seats).filter((v) => !v.out).length < 2) finish(s);
  else {
    t.doubles = 0;
    settle(s);
  }
}
// True when paid at once. Otherwise the player has to sell, or goes broke.
function charge(s: State, amount: number, to: string, why: string) {
  const t = s.ty!,
    me = clock(s);
  if (me.cash >= amount) {
    me.cash -= amount;
    if (to) t.seats[to].cash += amount;
    say(t, { kind: "pay", id: s.active, to, amount, why });
    return true;
  }
  if (me.cash + liquid(t, s.active) < amount) broke(s, to);
  else {
    t.debt = { to, amount, why };
    t.stage = "debt";
  }
  return false;
}
function walk(s: State, steps: number) {
  const t = s.ty!,
    me = clock(s),
    from = me.at;
  me.at = (from + steps + size) % size;
  say(t, { kind: "walk", id: s.active, from, steps });
  if (steps > 0 && from + steps >= size) {
    me.cash += salary;
    say(t, { kind: "gain", id: s.active, amount: salary, why: "Lĩnh lương" });
  }
}
function visit(s: State): void {
  const t = s.ty!,
    id = s.active,
    me = clock(s),
    c = cells[me.at],
    o = t.own[me.at];
  if (c.kind === "fine") jam(s);
  else if (c.kind === "tax") {
    if (!charge(s, c.price!, "", c.name)) return;
  } else if (c.kind === "luck") {
    const i = draw(decks[c.deck!].length),
      card = decks[c.deck!][i];
    say(t, { kind: "card", id, deck: c.deck!, card: i });
    return use(s, card);
  } else if (c.price) {
    if (!o) {
      if (me.cash >= c.price) {
        t.stage = "buy";
        return;
      }
    } else if (o.id === id) {
      if (canBuild(t, me.at)) {
        t.stage = "build";
        return;
      }
    } else if (!charge(s, rent(t, me.at), o.id, c.name)) return;
  }
  settle(s);
}
function use(s: State, card: Card): void {
  const t = s.ty!,
    id = s.active,
    me = clock(s);
  if (card.pass) me.passes++;
  if (card.cash && card.cash > 0) {
    me.cash += card.cash;
    say(t, { kind: "gain", id, amount: card.cash, why: card.title });
  }
  if (card.cash && card.cash < 0 && !charge(s, -card.cash, "", card.title))
    return;
  if (card.each) {
    const others = s.players.filter((p) => p.id !== id && !t.seats[p.id].out);
    for (const o of others) {
      // Gifts never put anybody in debt.
      const [from, to] = card.each > 0 ? [o.id, id] : [id, o.id];
      const amount = Math.min(Math.abs(card.each), t.seats[from].cash);
      if (!amount) continue;
      t.seats[from].cash -= amount;
      t.seats[to].cash += amount;
      say(t, { kind: "pay", id: from, to, amount, why: card.title });
    }
  }
  if (card.repair) {
    const cost = owned(t, id).reduce((n, c) => {
      const level = t.own[c].level;
      return n + (level === hotel ? card.repair![1] : level * card.repair![0]);
    }, 0);
    if (cost && !charge(s, cost, "", card.title)) return;
  }
  if (card.to === jamCell) jam(s);
  else if (card.to !== undefined) {
    walk(s, (card.to - me.at + size) % size || size);
    return visit(s);
  }
  if (card.back) {
    walk(s, -card.back);
    return visit(s);
  }
  settle(s);
}
const turnOf = (s: State, id: string, stage: Tycoon["stage"]) =>
  !!s.ty && s.phase === "playing" && s.active === id && s.ty.stage === stage;

export function rollTycoon(
  s: State,
  id: string,
  dice = [draw(6) + 1, draw(6) + 1],
) {
  if (!turnOf(s, id, "roll")) return false;
  const t = s.ty!,
    me = clock(s),
    since = t.seq,
    pair = dice[0] === dice[1];
  t.dice = dice;
  say(t, { kind: "dice", id, dice });
  if (me.jam) {
    if (!pair && --me.jam) {
      pass(s);
      schedule(s, since);
      return true;
    }
    // A pair leaves for free. After three tries the fee is due.
    t.doubles = 0;
    me.jam = 0;
    say(t, { kind: "free", id });
    if (!pair && !charge(s, jamFee, "", "Ra khỏi kẹt xe")) {
      // Selling something first uses up the turn.
      schedule(s, since);
      return true;
    }
    walk(s, dice[0] + dice[1]);
    visit(s);
  } else {
    t.doubles = pair ? t.doubles + 1 : 0;
    if (t.doubles === 3) {
      jam(s);
      settle(s);
    } else {
      walk(s, dice[0] + dice[1]);
      visit(s);
    }
  }
  schedule(s, since);
  return true;
}
// Leave the jam before rolling, with a card or for the fee.
export function leaveJam(s: State, id: string, how: unknown) {
  if (!turnOf(s, id, "roll")) return false;
  const t = s.ty!,
    me = clock(s),
    since = t.seq;
  if (!me.jam) return false;
  if (how === "pass" && me.passes) me.passes--;
  else if (how === "fee" && me.cash >= jamFee)
    charge(s, jamFee, "", "Ra khỏi kẹt xe");
  else return false;
  me.jam = 0;
  say(t, { kind: "free", id });
  schedule(s, since);
  return true;
}
export function buyLand(s: State, id: string, yes: unknown) {
  if (!turnOf(s, id, "buy")) return false;
  const t = s.ty!,
    me = clock(s),
    since = t.seq;
  if (yes) {
    me.cash -= cells[me.at].price!;
    t.own[me.at] = { id, level: 0 };
    say(t, { kind: "buy", id, cell: me.at });
  }
  settle(s);
  schedule(s, since);
  return true;
}
export function build(s: State, id: string, count: unknown) {
  if (!turnOf(s, id, "build")) return false;
  const t = s.ty!,
    me = clock(s),
    since = t.seq;
  if (
    !Number.isInteger(count) ||
    (count as number) < 0 ||
    (count as number) > canBuild(t, me.at)
  )
    return false;
  if (count) {
    const o = t.own[me.at];
    me.cash -= (count as number) * buildCost(me.at);
    o.level += count as number;
    say(t, { kind: "build", id, cell: me.at, level: o.level });
  }
  settle(s);
  schedule(s, since);
  return true;
}
// Selling to the bank, to pay a debt or before rolling.
export function sell(s: State, id: string, at: unknown) {
  const t = s.ty;
  if (!t || (!turnOf(s, id, "roll") && !turnOf(s, id, "debt"))) return false;
  const since = t.seq,
    c = at as number;
  if (!Number.isInteger(c) || t.own[c]?.id !== id) return false;
  t.seats[id].cash += resale(t, c);
  if (t.own[c].level) t.own[c].level--;
  else delete t.own[c];
  say(t, { kind: "sell", id, cell: c, level: t.own[c]?.level ?? -1 });
  if (t.debt && t.seats[id].cash >= t.debt.amount) {
    const { amount, to, why } = t.debt;
    delete t.debt;
    charge(s, amount, to, why);
    settle(s);
  }
  schedule(s, since);
  return true;
}
const clean = (list: unknown): list is number[] =>
  Array.isArray(list) &&
  list.length <= 8 &&
  new Set(list).size === list.length &&
  list.every(Number.isInteger);
// Land with houses stays put.
export const tradable = (t: Tycoon, id: string) =>
  owned(t, id).filter((c) => !t.own[c].level);
const fits = (t: Tycoon, o: Trade) => {
  const a = t.seats[o.from],
    b = t.seats[o.to];
  return (
    !!a &&
    !!b &&
    !a.out &&
    !b.out &&
    a !== b &&
    o.give.every((c) => tradable(t, o.from).includes(c)) &&
    o.get.every((c) => tradable(t, o.to).includes(c)) &&
    a.cash >= o.cash &&
    b.cash >= -o.cash
  );
};
export function offer(s: State, id: string, m: Record<string, unknown>) {
  if (!turnOf(s, id, "roll")) return false;
  const t = s.ty!,
    since = t.seq;
  const { target, give, get, cash } = m;
  if (
    t.offers >= 2 ||
    typeof target !== "string" ||
    !clean(give) ||
    !clean(get) ||
    !Number.isInteger(cash) ||
    !(give.length + get.length)
  )
    return false;
  const o = { from: id, to: target, give, get, cash: cash as number };
  if (!Object.hasOwn(t.seats, target) || !fits(t, o)) return false;
  t.offers++;
  t.trade = o;
  t.stage = "trade";
  schedule(s, since);
  return true;
}
export function answer(s: State, id: string, yes: unknown) {
  const t = s.ty;
  if (!t || s.phase !== "playing" || t.stage !== "trade") return false;
  const o = t.trade!,
    since = t.seq;
  // The one who offered may take it back.
  if (id !== o.to && !(id === o.from && !yes)) return false;
  if (yes && fits(t, o)) {
    for (const c of o.give) t.own[c].id = o.to;
    for (const c of o.get) t.own[c].id = o.from;
    t.seats[o.from].cash -= o.cash;
    t.seats[o.to].cash += o.cash;
    const { from, ...rest } = o;
    say(t, { kind: "trade", id: from, ...rest });
  }
  delete t.trade;
  t.stage = "roll";
  schedule(s, since);
  return true;
}

// Computer players. What a list of land is worth to one of them.
function value(t: Tycoon, id: string, list: number[], gained: boolean) {
  return list.reduce((n, c) => {
    const g = cells[c].group;
    const mates =
      g === undefined
        ? 0
        : inGroup(g).filter((v) => v !== c && t.own[v]?.id === id).length;
    const fee = cells[c].price!;
    return n + fee * (mates === 2 ? 2.2 : mates ? 1.4 : gained ? 1 : 1.1);
  }, 0);
}
export function goodTrade(t: Tycoon, o: Trade) {
  const gain = value(t, o.to, o.give, true) + o.cash,
    loss = value(t, o.to, o.get, false);
  // Do not complete somebody else's region for small change.
  const helps = o.get.some((c) => {
    const g = cells[c].group;
    return (
      g !== undefined &&
      inGroup(g).every((v) => o.get.includes(v) || t.own[v]?.id === o.from)
    );
  });
  return (
    gain >= loss * (helps ? 1.5 : 1.05) && t.seats[o.to].cash + o.cash >= 0
  );
}
function idea(s: State): Record<string, unknown> | undefined {
  const t = s.ty!,
    id = s.active,
    cash = t.seats[id].cash;
  for (let g = regions.length - 1; g >= 0; g--) {
    const list = inGroup(g),
      missing = list.filter((c) => t.own[c]?.id !== id);
    if (missing.length !== 1) continue;
    const [c] = missing,
      o = t.own[c],
      price = Math.round(cells[c].price! * 1.7);
    const key = id + c;
    if (!o || o.level || t.tried.includes(key) || cash < price + 200) continue;
    t.tried.push(key);
    return { target: o.id, give: [], get: [c], cash: price };
  }
}
// Plays for computers and for people who ran out of time.
export function advanceTycoon(s: State) {
  const t = s.ty!,
    id = s.active,
    me = clock(s),
    bot = s.players.find((p) => p.id === id)!.bot;
  if (t.stage === "trade") {
    const o = t.trade!,
      to = s.players.find((p) => p.id === o.to)!;
    return answer(s, o.to, to.bot && goodTrade(t, o));
  }
  if (t.stage === "buy")
    return buyLand(s, id, me.cash - cells[me.at].price! >= 120);
  if (t.stage === "build") {
    const fee = buildCost(me.at);
    return build(
      s,
      id,
      Math.min(
        canBuild(t, me.at),
        Math.max(0, Math.floor((me.cash - 200) / fee)),
      ),
    );
  }
  if (t.stage === "debt") {
    // Land that completes nothing goes first, then houses, cheapest first.
    const list = owned(t, id).sort(
      (a, b) =>
        t.own[a].level - t.own[b].level ||
        +whole(t, a) - +whole(t, b) ||
        cells[a].price! - cells[b].price!,
    );
    return sell(s, id, list[0]);
  }
  if (me.jam && me.passes) return leaveJam(s, id, "pass");
  if (me.jam && me.cash > 600 && Object.keys(t.own).length < 18)
    return leaveJam(s, id, "fee");
  if (bot && !t.offers) {
    const m = idea(s);
    if (m && offer(s, id, m)) return true;
  }
  return rollTycoon(s, id);
}
// The seat plays on as a computer. Called when somebody leaves.
export function hurryTycoon(s: State, id: string) {
  const t = s.ty!;
  if (s.phase !== "playing") return;
  if ((t.stage === "trade" ? t.trade!.to : s.active) === id)
    s.deadline = Math.min(s.deadline, Date.now() + 2000);
}
function finish(s: State) {
  const t = s.ty!;
  const order = [...s.players].sort((a, b) => {
    const x = t.seats[a.id],
      y = t.seats[b.id];
    if (x.out || y.out) return !x.out ? -1 : !y.out ? 1 : y.out - x.out;
    return worth(t, b.id) - worth(t, a.id) || y.cash - x.cash;
  });
  order.forEach((p, i) => {
    p.place = i + 1;
    p.delta = -tycoonStake * i;
  });
  order[0].delta = -order.reduce((n, p) => n + p.delta, 0);
  for (const p of order) {
    p.total += p.delta;
    pay(p, t.coins && !p.bot ? p.delta : 0);
    p.notes = [
      t.seats[p.id].out
        ? "Phá sản"
        : money(worth(t, p.id)) + " · " + owned(t, p.id).length + " ô đất",
    ];
  }
  s.history = [
    {
      number: s.round,
      reason: "Cờ tỉ phú",
      rows: order.map(({ name, place, delta, total, notes }) => ({
        name,
        place,
        delta,
        total,
        notes,
      })),
    },
    ...s.history,
  ].slice(0, 20);
  s.winner = order[0].id;
  s.phase = "result";
  s.active = "";
  s.deadline = 0;
  t.over = true;
  delete t.debt;
  delete t.trade;
}
// 1500 is written 1,5 tỉ and 60 is written 60tr.
export const money = (n: number) => {
  const v = Math.abs(n),
    sign = n < 0 ? "−" : "";
  return v >= 1000
    ? sign + String(v / 1000).replace(".", ",") + " tỉ"
    : sign + v + "tr";
};
