import { ranks } from "./cards.ts";
import { minBet, type State } from "./shared.ts";

export const pokerLength = 15;
export const maxStack = 200;
export const blinds = [
  [1, 2],
  [2, 4],
  [3, 6],
];
export const turnSeconds = 25;
export type PokerSeat = {
  start: number;
  stack: number;
  // Coins bet on this street, and during the whole hand.
  bet: number;
  put: number;
  folded: boolean;
  // The bet to match when this seat last acted on this street.
  faced?: number;
  left?: boolean;
  status: string;
  // Only set when the hand is shown to everyone.
  cards?: number[];
  label?: string;
  won?: number;
};
export type Pot = { amount: number; ids: string[]; won?: string[] };
// Hole cards and the deck never enter this public state.
export type Poker = {
  stage:
    "funding" | "preflop" | "flop" | "turn" | "river" | "runout" | "settled";
  order: string[];
  seats: Record<string, PokerSeat>;
  board: number[];
  button: string;
  small: string;
  big: string;
  blinds: number[];
  bet: number;
  raise: number;
  pots: Pot[];
  // Cards of the hands that won the main pot.
  best: number[];
  number: number;
  over: boolean;
  syncing?: boolean;
  notice?: string;
};
type Holes = Record<string, number[]>;

const names = [
  "Mậu thầu",
  "Đôi",
  "Hai đôi",
  "Sám cô",
  "Sảnh",
  "Thùng",
  "Cù lũ",
  "Tứ quý",
  "Thùng phá sảnh",
];
// Card order starts at 3 and ends with A, 2.
const height = (c: number) => {
  const r = Math.floor(c / 4);
  return r === 12 ? 2 : r + 3;
};
const face = (n: number) => (n === 2 ? "2" : ranks[n - 3]);
function five(cards: number[]) {
  const high = cards.map(height).sort((a, b) => b - a),
    count = (n: number) => high.filter((v) => v === n).length;
  const grouped = [...new Set(high)].sort(
    (a, b) => count(b) - count(a) || b - a,
  );
  const [x, y = 0] = grouped.map(count);
  const full = cards.length === 5;
  const flush = full && cards.every((c) => c % 4 === cards[0] % 4);
  const wheel = grouped.join() === "14,5,4,3,2";
  const straight =
    full && grouped.length === 5 && (wheel || high[0] - high[4] === 4);
  const kind =
    straight && flush
      ? 8
      : x === 4
        ? 7
        : x === 3 && y === 2
          ? 6
          : flush
            ? 5
            : straight
              ? 4
              : x === 3
                ? 3
                : x === 2 && y === 2
                  ? 2
                  : x === 2
                    ? 1
                    : 0;
  return [kind, ...(straight ? [wheel ? 5 : high[0]] : grouped)];
}
export function compare(a: number[], b: number[]) {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const d = (a[i] ?? 0) - (b[i] ?? 0);
    if (d) return d;
  }
  return 0;
}
// Best five of up to seven cards. Fewer cards describe an unfinished hand.
export function evaluate(cards: number[]) {
  let value: number[] = [],
    best: number[] = [];
  const visit = (from: number, pick: number[]) => {
    if (pick.length === Math.min(5, cards.length)) {
      const v = five(pick);
      if (!value.length || compare(v, value) > 0) {
        value = v;
        best = pick;
      }
      return;
    }
    for (let i = from; i < cards.length; i++) visit(i + 1, [...pick, cards[i]]);
  };
  visit(0, []);
  const [kind, top] = value;
  const label =
    kind === 8 && top === 14
      ? "Thùng phá sảnh lớn"
      : names[kind] + ([0, 1, 3, 7].includes(kind) ? " " + face(top) : "");
  return { value, best, label };
}

const wallets = (s: State) => s.players.filter((p) => p.coins >= minBet);
const eligible = (s: State) => wallets(s).filter((p) => !p.away);
// Players who lost their connection may return before the next hand.
export const canDeal = (s: State) => eligible(s).length >= 2;
const finished = (s: State) =>
  s.pk!.number >= pokerLength || wallets(s).length < 2;

export function beginPoker(s: State, previous?: Poker) {
  const order = previous?.order ?? s.players.map((p) => p.id);
  const ready = eligible(s),
    ids = order.filter((id) => ready.some((p) => p.id === id));
  const from = previous ? order.indexOf(previous.button) + 1 : 0;
  const button = [...order.slice(from), ...order.slice(0, from)].find((id) =>
    ids.includes(id),
  )!;
  const number = (previous?.number ?? 0) + 1;
  for (const p of s.players) {
    Object.assign(p, { earned: 0, delta: 0, place: 0, notes: [] });
    if (!previous) p.total = 0;
  }
  s.round++;
  s.phase = "playing";
  s.active = "";
  s.deadline = Date.now() + 10;
  const [small, big] = [1, 2].map(
    (n) =>
      ids[(ids.indexOf(button) + (ids.length === 2 ? n - 1 : n)) % ids.length],
  );
  s.pk = {
    stage: "funding",
    order,
    seats: Object.fromEntries(
      ids.map((id) => {
        const { coins } = ready.find((p) => p.id === id)!;
        const stack = Math.min(coins, maxStack);
        return [
          id,
          { start: stack, stack, bet: 0, put: 0, folded: false, status: "" },
        ];
      }),
    ),
    board: [],
    button,
    small,
    big,
    blinds: blinds[Math.min(blinds.length - 1, Math.floor((number - 1) / 5))],
    bet: 0,
    raise: 0,
    pots: [],
    best: [],
    number,
    over: false,
  };
}
export const pokerHolds = (k: Poker) =>
  Object.entries(k.seats).map(([id, v]) => ({ id, amount: v.start }));

// Seats in this hand, starting after the given one.
function after(k: Poker, id: string) {
  const ids = k.order.filter((v) => k.seats[v]),
    i = ids.indexOf(id) + 1;
  return [...ids.slice(i), ...ids.slice(0, i)];
}
const live = (k: Poker) => after(k, k.button).filter((v) => !k.seats[v].folded);
const able = (k: Poker) => live(k).filter((id) => k.seats[id].stack > 0);
function pay(v: PokerSeat, n: number) {
  const x = Math.min(n, v.stack);
  v.stack -= x;
  v.bet += x;
  v.put += x;
}
export function dealPoker(s: State, deck: number[]) {
  const k = s.pk!,
    hands: Holes = {};
  for (let i = 0; i < 2; i++)
    for (const id of after(k, k.button)) (hands[id] ??= []).push(deck.pop()!);
  const [small, big] = k.blinds;
  pay(k.seats[k.small], small);
  pay(k.seats[k.big], big);
  k.bet = k.raise = big;
  k.stage = "preflop";
  next(s, hands, k.big);
  proceed(s, deck, hands);
  return hands;
}
export function pokerOptions(k: Poker, id: string) {
  const v = k.seats[id],
    max = v.bet + v.stack,
    full = k.bet + k.raise;
  // A short all-in does not let players who already acted raise again.
  const open = v.faced === undefined || k.bet - v.faced >= k.raise;
  return {
    owe: Math.min(v.stack, Math.max(0, k.bet - v.bet)),
    raise: open && max > k.bet && able(k).some((o) => o !== id),
    min: Math.min(max, full),
    max,
  };
}
function next(s: State, hands: Holes, from: string) {
  const k = s.pk!;
  for (;;) {
    const alive = live(k);
    if (alive.length === 1) return finish(s, hands);
    const id = after(k, from).find((id) => {
      const v = k.seats[id];
      if (v.folded || !v.stack) return false;
      const others = alive.filter((o) => o !== id);
      // Nobody is left to bet against, and every bet is matched.
      if (
        others.every((o) => !k.seats[o].stack) &&
        others.every((o) => k.seats[o].bet <= v.bet)
      )
        return false;
      return v.faced === undefined || v.bet < k.bet;
    });
    if (!id) return close(s, hands);
    if (k.seats[id].left) {
      fold(k.seats[id], "Rời bàn");
      from = id;
      continue;
    }
    s.active = id;
    const away = s.players.find((p) => p.id === id)?.away;
    s.deadline = Date.now() + (away ? 6 : turnSeconds) * 1000;
    return;
  }
}
function fold(v: PokerSeat, status = "Bỏ bài") {
  v.folded = true;
  v.status = status;
}
// The part of a bet nobody matched goes back before the pots are counted.
function collect(k: Poker) {
  const seats = Object.values(k.seats),
    [top, second] = [...seats].sort((a, b) => b.put - a.put);
  if (top.put > second.put) {
    top.stack += top.put - second.put;
    top.put = second.put;
  }
  const levels = [...new Set(live(k).map((id) => k.seats[id].put))].sort(
    (a, b) => a - b,
  );
  let from = 0;
  k.pots = [];
  for (const level of levels) {
    const to = level === levels.at(-1) ? Infinity : level;
    const amount = seats.reduce(
      (n, v) => n + Math.min(v.put, to) - Math.min(v.put, from),
      0,
    );
    if (amount)
      k.pots.push({
        amount,
        ids: live(k).filter((id) => k.seats[id].put >= level),
      });
    from = level;
  }
  for (const v of seats) {
    v.bet = 0;
    delete v.faced;
  }
  k.bet = 0;
  k.raise = k.blinds[1];
}
function show(k: Poker, hands: Holes) {
  for (const id of live(k)) k.seats[id].cards = hands[id];
}
function close(s: State, hands: Holes) {
  const k = s.pk!;
  collect(k);
  if (k.board.length === 5) return finish(s, hands);
  if (able(k).length < 2) {
    // No more bets are possible. Show the hands and turn the cards slowly.
    show(k, hands);
    k.stage = "runout";
    s.active = "";
    s.deadline = Date.now() + 1700;
    return;
  }
  k.stage = (["flop", "turn", "river"] as const)[
    Math.max(0, k.board.length - 2)
  ];
  for (const id of able(k)) k.seats[id].status = "";
  s.active = "";
}
function street(k: Poker, deck: number[]) {
  deck.pop();
  for (let n = k.board.length ? 1 : 3; n; n--) k.board.push(deck.pop()!);
}
// Deals the next street once the bets are closed.
function proceed(s: State, deck: number[], hands: Holes) {
  const k = s.pk!;
  while (s.phase === "playing" && !s.active && k.stage !== "runout") {
    street(k, deck);
    next(s, hands, k.button);
  }
}
export function actPoker(
  s: State,
  deck: number[],
  hands: Holes,
  id: string,
  action: string,
  amount?: unknown,
) {
  const k = s.pk;
  if (!k || s.phase !== "playing" || !id || s.active !== id) return false;
  const v = k.seats[id],
    o = pokerOptions(k, id);
  if (action === "fold") fold(v);
  else if (action === "check" && !o.owe) v.status = "Xem";
  else if (action === "call" && o.owe) {
    pay(v, o.owe);
    v.status = v.stack ? "Theo" : "Tất tay";
  } else if (action === "raise" && o.raise) {
    if (
      typeof amount !== "number" ||
      !Number.isInteger(amount) ||
      amount < o.min ||
      amount > o.max
    )
      return false;
    const first = !k.bet;
    if (amount - k.bet >= k.raise) k.raise = amount - k.bet;
    pay(v, amount - v.bet);
    k.bet = amount;
    v.status = !v.stack ? "Tất tay" : first ? "Cược" : "Tố";
  } else return false;
  v.faced = k.bet;
  s.active = "";
  next(s, hands, id);
  proceed(s, deck, hands);
  return true;
}
// Called when the deadline passes during a hand.
export function advancePoker(s: State, deck: number[], hands: Holes) {
  const k = s.pk!;
  if (s.active) {
    const id = s.active;
    const { owe } = pokerOptions(k, id);
    actPoker(s, deck, hands, id, owe ? "fold" : "check");
    if (owe) k.seats[id].status = "Hết giờ";
  } else if (k.stage === "runout") {
    if (k.board.length === 5) return finish(s, hands);
    street(k, deck);
    s.deadline = Date.now() + (k.board.length === 5 ? 2000 : 1500);
  }
}
// Bets already made stay in the pot. An all-in hand still plays to the end.
export function leavePoker(s: State, deck: number[], hands: Holes, id: string) {
  const v = s.pk?.seats[id];
  if (!v) return;
  v.left = true;
  if (s.active === id) {
    actPoker(s, deck, hands, id, "fold");
    v.status = "Rời bàn";
  }
}
export function removePoker(s: State, id: string) {
  const k = s.pk;
  if (!k) return;
  delete k.seats[id];
  if (finished(s)) stop(s);
}
// Nothing can be dealt yet. Checked again shortly, the wallets may have changed.
export function waitPoker(s: State) {
  s.deadline = Date.now() + 1500;
  if (finished(s)) stop(s);
}
function stop(s: State) {
  s.pk!.over = true;
  s.deadline = 0;
}
// The coins moved elsewhere before the hand could start.
export function cancelPoker(s: State) {
  const k = s.pk!;
  k.seats = {};
  k.number--;
  k.stage = "settled";
  k.notice = "Ví đã thay đổi · Chia lại ván";
  s.phase = "result";
  s.deadline = Date.now() + 3000;
  if (finished(s)) stop(s);
}
function finish(s: State, hands: Holes) {
  const k = s.pk!;
  // Counted again because players may have folded since the last street.
  collect(k);
  const alive = live(k),
    shown = alive.length > 1;
  const results = Object.fromEntries(
    alive.map((id) => [id, evaluate([...hands[id], ...k.board])]),
  );
  for (const pot of k.pots) {
    const ranked = [...pot.ids].sort((a, b) =>
      shown ? compare(results[b].value, results[a].value) : 0,
    );
    const won = pot.ids.filter(
      (id) =>
        !shown || compare(results[id].value, results[ranked[0]].value) === 0,
    );
    pot.won = won;
    // Odd coins go to the first winners after the dealer button.
    won.forEach((id, i) => {
      const v = k.seats[id],
        n =
          Math.floor(pot.amount / won.length) +
          (i < pot.amount % won.length ? 1 : 0);
      v.stack += n;
      v.won = (v.won ?? 0) + n;
    });
  }
  if (shown) {
    show(k, hands);
    for (const id of alive) k.seats[id].label = results[id].label;
    k.best = [...new Set(k.pots[0].won!.flatMap((id) => results[id].best))];
  }
  const played = s.players.filter((p) => k.seats[p.id]);
  for (const p of played) {
    const v = k.seats[p.id];
    p.delta = p.earned = v.stack - v.start;
    p.coins += p.delta;
    p.total += p.delta;
    p.notes = [v.label ?? (v.folded ? v.status : "Cả bàn bỏ bài")];
  }
  for (const p of played)
    p.place = 1 + played.filter((o) => o.delta > p.delta).length;
  s.history = [
    {
      number: s.round,
      rows: [...played]
        .sort((a, b) => a.place - b.place)
        .map(({ name, place, delta, total, notes }) => ({
          name,
          place,
          delta,
          total,
          notes,
        })),
      reason: "Poker",
    },
    ...s.history,
  ].slice(0, 20);
  k.stage = "settled";
  s.phase = "result";
  s.active = "";
  s.deadline = Date.now() + (shown ? 9000 : 4500);
  if (finished(s)) stop(s);
}
