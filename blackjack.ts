import type { State } from "./shared.ts";
import { ranks, suits } from "./cards.ts";

import { minBet } from "./shared.ts";
export { minBet };
export const matchLength = 5;
export type Hand = {
  cards: number[];
  bet: number;
  done: boolean;
  net?: number;
  against?: number[];
  result?: string;
};
export type Seat = {
  reserved?: number;
  available: number;
  hands: Hand[];
  bet: number;
  status: string;
};
export type Blackjack = {
  wallet?: boolean;
  syncing?: boolean;
  notice?: string;
  stage: "funding" | "bets" | "turn" | "reveal" | "dealer" | "settled";
  seats: Record<string, Seat>;
  dealer: number[];
  number: number;
  banker?: string;
  limit?: number;
  activeHand: number;
  over: boolean;
};
export const formatCard = (c: number) =>
  ranks[Math.floor(c / 4)] + suits[c % 4];
export function score(cards: number[]) {
  let total = 0,
    aces = 0;
  for (const c of cards) {
    const rank = ranks[Math.floor(c / 4)];
    if (rank === "A") {
      aces++;
      total++;
    } else total += Number(rank) || 10;
  }
  const soft = aces > 0 && total <= 11;
  return { total: total + (soft ? 10 : 0), soft };
}
const natural = (h: Hand, seat: Seat) =>
  seat.hands.length === 1 &&
  h.cards.length === 2 &&
  score(h.cards).total === 21;
export function options(seat: Seat, h: Hand) {
  const first =
    h.cards.length === 2 &&
    !h.done &&
    seat.available >= h.bet &&
    (seat.reserved === undefined || seat.bet + h.bet <= seat.reserved);
  return {
    double: first,
    split:
      first &&
      seat.hands.length === 1 &&
      Math.floor(h.cards[0] / 4) === Math.floor(h.cards[1] / 4),
  };
}
// Six decks internationally, one for Xì Dách. Only the Durable Object holds the shoe and hole card.
export function newShoe(decks = 6) {
  const deck = Array.from({ length: decks * 52 }, (_, i) => i % 52);
  const bytes = crypto.getRandomValues(new Uint32Array(deck.length));
  for (let i = deck.length - 1; i > 0; i--) {
    const limit = 2 ** 32 - (2 ** 32 % (i + 1));
    let n = bytes[i];
    while (n >= limit) n = crypto.getRandomValues(new Uint32Array(1))[0];
    const j = n % (i + 1);
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}
export function begin(s: State, previous?: Blackjack) {
  const seats: Record<string, Seat> = {};
  for (const p of s.players) {
    const available = p.coins;
    seats[p.id] = {
      available,
      hands: [],
      bet: 0,
      status: available < minBet ? "Hết xu" : "Chọn xu",
    };
    p.earned = 0;
    p.delta = 0;
    p.place = 0;
    p.notes = [];
    if (!previous) p.total = 0;
  }
  s.round++;
  s.phase = "playing";
  s.active = "";
  s.deadline = Date.now() + 30000;
  s.bj = {
    stage: "bets",
    seats,
    dealer: [],
    number: (previous?.number ?? 0) + 1,
    activeHand: 0,
    over: false,
  };
  if (s.bjMode === "vn") {
    const banker = nextBanker(s, previous?.banker)!;
    s.bj.banker = banker;
    const others =
      Object.values(seats).filter((v) => v.available >= minBet).length - 1;
    s.bj.limit = Math.floor(seats[banker].available / others / minBet) * minBet;
    seats[banker].status = "Cầm cái";
    return newShoe(1);
  }
  return newShoe();
}
// Opponents only get hand sizes during play. The hole card stays in the private shoe.
export function view(b: Blackjack, id: string): Blackjack {
  const settled = b.stage === "settled";
  return {
    ...b,
    dealer:
      !settled && b.banker && b.banker !== id
        ? b.dealer.map(() => -1)
        : b.dealer,
    seats: Object.fromEntries(
      Object.entries(b.seats).map(([key, seat]) => [
        key,
        key === id
          ? seat
          : {
              ...seat,
              available: 0,
              reserved: undefined,
              hands:
                settled || seat.hands[0]?.net !== undefined
                  ? seat.hands
                  : seat.hands.map((h) => ({
                      ...h,
                      cards: h.cards.map(() => -1),
                    })),
            },
      ]),
    ),
  };
}
function setTurn(s: State) {
  const b = s.bj!;
  for (const p of s.players) {
    const seat = b.seats[p.id],
      i = seat.hands.findIndex((h) => !h.done);
    if (i < 0) continue;
    s.active = p.id;
    b.activeHand = i;
    b.stage = "turn";
    seat.status = b.banker
      ? "Đang rút"
      : seat.hands.length > 1
        ? "Tay " + (i + 1)
        : "Đang chọn";
    s.deadline = Date.now() + 20000;
    return;
  }
  if (b.banker) {
    s.active = b.banker;
    b.seats[b.banker].status = "Xét bài";
    s.deadline = Date.now() + 20000;
    b.stage = "turn";
    return;
  }
  s.active = "";
  b.stage = "reveal";
  s.deadline = Date.now() + 1100;
}
function take(shoe: number[]) {
  return shoe.pop()!;
}
function readyToDeal(b: Blackjack) {
  return Object.entries(b.seats).every(
    ([id, v]) => id === b.banker || v.bet || v.available < minBet,
  );
}
function nextBanker(s: State, previous?: string) {
  const seats = s.bj!.seats;
  const start = previous
    ? s.players.findIndex((p) => p.id === previous) + 1
    : s.players.findIndex((p) => p.id === s.host);
  const eligible = s.players.filter((p) => seats[p.id].available >= minBet);
  if (eligible.length < 2) return;
  return [...s.players.slice(start), ...s.players.slice(0, start)].find(
    (p) => seats[p.id].available >= (eligible.length - 1) * minBet,
  )?.id;
}
export function vnHand(cards: number[]) {
  const { total } = score(cards);
  if (total > 21) return { rank: -1, label: "Quắc" };
  if (
    cards.length === 2 &&
    cards.every((c) => ranks[Math.floor(c / 4)] === "A")
  )
    return { rank: 102, label: "Xì bàn" };
  if (cards.length === 2 && total === 21)
    return { rank: 101, label: "Xì dách" };
  if (cards.length === 5) return { rank: 100 - total, label: "Ngũ linh" };
  return { rank: total, label: String(total) };
}
function dealVN(s: State, shoe: number[]) {
  const b = s.bj!;
  const playing = Object.values(b.seats).filter((v) => v.bet);
  if (!playing.length) return finishRound(s, "Chưa ai đặt xu");
  for (const v of playing) {
    const cards = [take(shoe), take(shoe)];
    v.hands = [{ cards, bet: v.bet, done: vnHand(cards).rank > 100 }];
    v.status = "Chờ cái";
  }
  b.dealer = [take(shoe), take(shoe)];
  if (vnHand(b.dealer).rank > 100) return compareVN(s);
  setTurn(s);
}
// Each comparison uses the banker's hand at that moment, even if they draw again.
function compareVN(s: State, target?: string) {
  const b = s.bj!,
    bank = s.players.find((p) => p.id === b.banker)!,
    house = vnHand(b.dealer);
  for (const p of s.players) {
    const v = b.seats[p.id],
      h = v.hands[0];
    if (!h || h.net !== undefined || (target && target !== p.id)) continue;
    const hand = vnHand(h.cards);
    const net =
      hand.rank < 0 ? -h.bet : Math.sign(hand.rank - house.rank) * h.bet;
    h.against = [...b.dealer];
    h.net = net;
    h.done = true;
    h.result = net > 0 ? "Thắng" : net < 0 ? "Thua" : "Hòa";
    v.status = h.result;
    v.available += h.bet + net;
    b.seats[bank.id].available -= net;
    p.delta += net;
    p.total += net;
    bank.delta -= net;
    bank.total -= net;
    const note =
      h.cards.map(formatCard).join(" ") +
      " (" +
      hand.label +
      ") · Cái " +
      b.dealer.map(formatCard).join(" ") +
      " (" +
      house.label +
      ")";
    p.notes.push(note + " · " + h.result);
    bank.notes.push(p.name + " · " + note);
  }
  if (
    Object.values(b.seats).some((v) => v.bet && v.hands[0].net === undefined)
  ) {
    s.deadline = Date.now() + 20000;
  } else finishRound(s, "Cái " + bank.name + " · " + house.label);
}
function moveVN(
  s: State,
  shoe: number[],
  id: string,
  action: string,
  target?: string,
) {
  const b = s.bj!,
    isBank = id === b.banker,
    v = b.seats[id],
    h = v.hands[0];
  const cards = isBank ? b.dealer : h.cards;
  const points = score(cards).total;
  if (action === "inspect") {
    if (
      !isBank ||
      points < 16 ||
      typeof target !== "string" ||
      !s.players.some((p) => p.id === target)
    )
      return false;
    const other = b.seats[target].hands[0];
    if (!other || other.net !== undefined) return false;
    compareVN(s, target);
    return true;
  }
  if (action === "stand") {
    if (points < 16) return false;
  } else if (action === "hit") {
    cards.push(take(shoe));
    if (cards.length < 5 && score(cards).total < 21) {
      s.deadline = Date.now() + 20000;
      return true;
    }
  } else return false;
  if (isBank) compareVN(s);
  else {
    h.done = true;
    v.status = "Chờ cái";
    setTurn(s);
  }
  return true;
}
export function holds(b: Blackjack) {
  const total = Object.values(b.seats).reduce((n, v) => n + v.bet, 0);
  return Object.entries(b.seats).flatMap(([id, v]) => {
    // Two split hands can each be doubled. Unused amounts return on settlement.
    const amount =
      id === b.banker
        ? total
        : b.banker
          ? v.bet
          : Math.min(v.available + v.bet, 4 * v.bet);
    return amount > 0 ? [{ id, amount }] : [];
  });
}
function deal(s: State, shoe: number[]) {
  const b = s.bj!;
  if (b.wallet && Object.values(b.seats).some((v) => v.bet)) {
    b.stage = "funding";
    s.deadline = Date.now() + 10;
    return;
  }
  dealFunded(s, shoe);
}
export function dealFunded(s: State, shoe: number[]) {
  const b = s.bj!;
  if (b.banker) return dealVN(s, shoe);
  const playing = Object.values(b.seats).filter((v) => v.bet);
  if (!playing.length) {
    settle(s);
    return;
  }
  for (const v of playing)
    v.hands = [{ bet: v.bet, cards: [take(shoe)], done: false }];
  b.dealer = [take(shoe)];
  for (const v of playing) {
    const h = v.hands[0];
    h.cards.push(take(shoe));
    h.done = natural(h, v);
    v.status = h.done ? "Blackjack" : "Chờ lượt";
  }
  // Peek before anyone can double or split. Keep the reserved card at index zero.
  shoe.unshift(take(shoe));
  if (score([b.dealer[0], shoe[0]]).total === 21) {
    b.stage = "reveal";
    s.deadline = Date.now() + 1300;
  } else setTurn(s);
}
export function bet(s: State, shoe: number[], id: string, amount: number) {
  const b = s.bj!,
    seat = b.seats[id];
  if (
    s.phase !== "playing" ||
    b.stage !== "bets" ||
    id === b.banker ||
    amount > (b.limit ?? Infinity) ||
    !seat ||
    seat.bet ||
    !Number.isSafeInteger(amount) ||
    amount < minBet ||
    amount % minBet !== 0 ||
    amount > seat.available
  )
    return false;
  seat.bet = amount;
  seat.available -= amount;
  seat.status = "Đã đặt";
  if (readyToDeal(b)) deal(s, shoe);
  return true;
}
export function move(
  s: State,
  shoe: number[],
  id: string,
  action: string,
  target?: string,
) {
  const b = s.bj!;
  if (s.phase !== "playing" || b.stage !== "turn" || s.active !== id)
    return false;
  if (b.banker) return moveVN(s, shoe, id, action, target);
  const seat = b.seats[id],
    h = seat.hands[b.activeHand],
    can = options(seat, h);
  if (action === "split" && can.split) {
    seat.available -= h.bet;
    seat.bet += h.bet;
    const aces = ranks[Math.floor(h.cards[0] / 4)] === "A";
    seat.hands = h.cards.map((c) => {
      const cards = [c, take(shoe)];
      return { bet: h.bet, cards, done: aces || score(cards).total === 21 };
    });
    seat.status = "Đã tách";
  } else if (action === "stand") {
    h.done = true;
    seat.status = "Dừng";
  } else if (action === "hit" || (action === "double" && can.double)) {
    if (action === "double") {
      seat.available -= h.bet;
      seat.bet += h.bet;
      h.bet *= 2;
    }
    h.cards.push(take(shoe));
    const n = score(h.cards).total;
    h.done = action === "double" || n >= 21;
    seat.status =
      n > 21
        ? "Quá 21"
        : n === 21
          ? "21 điểm"
          : action === "double"
            ? "Gấp đôi"
            : "Đã rút";
  } else return false;
  setTurn(s);
  return true;
}
function settle(s: State) {
  const b = s.bj!,
    dealer = score(b.dealer).total;
  const dealerBJ = dealer === 21 && b.dealer.length === 2;
  for (const p of s.players) {
    const v = b.seats[p.id];
    if (!v.bet) {
      v.status = v.available < minBet ? "Hết xu" : "Bỏ lượt";
      continue;
    }
    for (const h of v.hands) {
      const points = score(h.cards).total;
      const bj = natural(h, v);
      const won =
        (bj && !dealerBJ) ||
        (!dealerBJ && points <= 21 && (dealer > 21 || points > dealer));
      const tie = bj
        ? dealerBJ
        : !dealerBJ && points === dealer && points <= 21;
      h.net = won ? h.bet * (bj ? 1.5 : 1) : tie ? 0 : -h.bet;
      h.result =
        points > 21
          ? "Quá 21"
          : tie
            ? "Hòa"
            : bj
              ? "Blackjack"
              : won
                ? "Thắng"
                : "Thua";
      h.done = true;
      v.available += h.bet + h.net;
      p.delta += h.net;
      p.notes.push(
        h.cards.map(formatCard).join(" ") +
          " · " +
          points +
          " · " +
          h.result +
          " " +
          (h.net > 0 ? "+" : "") +
          h.net,
      );
    }
    p.total += p.delta;
    v.status =
      v.hands.length === 1
        ? v.hands[0].result!
        : p.delta > 0
          ? "Thắng"
          : p.delta < 0
            ? "Thua"
            : "Hòa";
  }
  finishRound(s, "Máy " + dealer + " · xu");
}
function finishRound(s: State, reason: string) {
  const b = s.bj!;
  const played = s.players
    .filter((p) => b.seats[p.id].bet || (p.id === b.banker && b.dealer.length))
    .sort((a, c) => c.delta - a.delta);
  if (played.length) {
    const rows = played.map(({ name, delta, total, notes }) => ({
      name,
      delta,
      total,
      notes,
      place: played.findIndex((p) => p.delta === delta) + 1,
    }));
    s.history = [{ number: s.round, reason, rows }, ...s.history].slice(0, 20);
  } else b.number--;
  b.over =
    b.number >= matchLength ||
    (b.banker
      ? !nextBanker(s, b.banker)
      : Object.values(b.seats).every((v) => v.available < minBet));
  for (const p of s.players) {
    p.coins = b.seats[p.id].available;
    p.earned = p.delta;
  }
  s.phase = "result";
  b.stage = "settled";
  s.deadline = 0;
  s.active = "";
}
export function advanceBlackjack(s: State, shoe: number[]) {
  const b = s.bj!;
  if (b.stage === "bets") {
    for (const v of Object.values(b.seats))
      if (!v.bet && v.available >= minBet && v !== b.seats[b.banker ?? ""])
        v.status = "Bỏ lượt";
    deal(s, shoe);
  } else if (b.stage === "turn")
    move(
      s,
      shoe,
      s.active,
      b.banker &&
        score(
          s.active === b.banker ? b.dealer : b.seats[s.active].hands[0].cards,
        ).total < 16
        ? "hit"
        : "stand",
    );
  else if (b.stage === "reveal" || b.stage === "dealer") {
    if (b.stage === "reveal") {
      b.dealer.push(shoe.shift()!);
      b.stage = "dealer";
    } else b.dealer.push(take(shoe));
    const live = Object.values(b.seats).some((v) =>
      v.hands.some((h) => !natural(h, v) && score(h.cards).total <= 21),
    );
    if (live && score(b.dealer).total < 17) s.deadline = Date.now() + 850;
    else settle(s);
  }
}
export function removeSeat(s: State, shoe: number[], id: string) {
  const b = s.bj;
  if (!b) return;
  delete b.seats[id];
  const seats = Object.values(b.seats);
  if (!seats.length) return;
  if (b.banker) {
    if (b.stage === "settled") {
      b.over ||= !nextBanker(s, b.banker);
      return;
    }
    if (
      id === b.banker ||
      seats.length < 2 ||
      (b.stage === "turn" &&
        !seats.some((v) => v.bet && v.hands[0].net === undefined))
    ) {
      for (const v of seats)
        if (v.bet && v.hands[0]?.net === undefined) {
          v.available += v.bet;
          v.status = "Hoàn xu";
          if (v.hands.length)
            Object.assign(v.hands[0], { net: 0, result: v.status, done: true });
        }
      return finishRound(s, "Người chơi rời bàn · hoàn tay chưa xét");
    }
  }
  if (b.stage === "bets" && readyToDeal(b)) deal(s, shoe);
  else if (b.stage === "turn" && s.active === id) setTurn(s);
  else if (b.stage === "settled" && seats.every((v) => v.available < minBet))
    b.over = true;
}
