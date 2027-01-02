export const boards = {
  all: "Tổng",
  "tien-len": "Tiến lên",
  loto: "Lô tô",
  blackjack: "Blackjack",
  poker: "Poker",
  "ca-ngua": "Cờ cá ngựa",
  "co-ti-phu": "Cờ tỉ phú",
  memory: "Lật hình Tết",
};
export type Board = keyof typeof boards;
export type Standing = {
  nickname: string;
  avatar: number;
  coins: number;
  rank: number;
  mine: boolean;
};

export type Rules = {
  seconds: number;
  instant: boolean;
  penalties: boolean;
  chains: boolean;
};
export type Result = {
  name: string;
  place: number;
  delta: number;
  total: number;
  notes: string[];
};
export type Round = { number: number; rows: Result[]; reason: string };
export const frames = [
  { name: "Cơ bản", cost: 0 },
  { name: "Cực quang", cost: 2 },
  { name: "Hoàng kim", cost: 5 },
  { name: "Hỏa long", cost: 10 },
];
// A wallet may owe up to this much. Playing on stays possible and free.
export const lowest = -10;
export function pay(p: Player, coins: number) {
  const before = p.coins;
  p.coins = Math.max(lowest, before + coins);
  p.earned = p.coins - before;
}
// Daily coins on the home page.
export const pairs = 8;
export const checkinCoins = 2;
// Given once, when a guest profile is created.
export const welcomeCoins = 50;
export const dailyCap = 10;
// Finish within these seconds to earn 3, 2 or 1 coins.
export const goals = [30, 45, 60];
export const reward = (seconds: number) => {
  const i = goals.findIndex((g) => seconds <= g);
  return i < 0 ? 0 : 3 - i;
};
export const wallet = () => ({ coins: 0, earned: 0, frame: 0, owned: [0] });
export type Player = ReturnType<typeof wallet> & {
  bot: boolean;
  place: number;
  total: number;
  delta: number;
  notes: string[];

  id: string;
  name: string;
  avatar: number;
  ready: boolean;
  sheets: number;
  // Coins put in the pot for this round's sheets.
  paid: number;
  away: number;
  roll: number;
  count: number;
  skipped: boolean;
};
export type State = {
  winner: string;
  trick: number[][];
  buried: number;
  cut: null | {
    id: number;
    from: string;
    to: string;
    label: string;
    at: number;
  };
  host: string;
  rules: Rules;
  history: Round[];
  round: number;
  chain: number;
  event: string;
  seq: number;
  chat: { id: string; name: string; text: string; at: number }[];

  game: "cards" | "dice" | "loto" | "blackjack" | "poker" | "horse" | "tycoon";
  walletMessage?: string;
  bjMode?: "vn" | "international";
  bj?: import("./blackjack").Blackjack;
  pk?: import("./poker").Poker;
  // Horses per player, chosen in the lobby.
  horses?: 2 | 4;
  horse?: import("./horse").Horse;
  // Minutes of play, chosen in the lobby.
  minutes?: 15 | 25 | 40;
  ty?: import("./tycoon").Tycoon;
  loto?: import("./loto").Loto;
  active: string;
  first: number | null;
  last: string;
  table: number[];
  players: Player[];
  version: number;
  phase: "waiting" | "playing" | "result";
  deadline: number;
  locked: boolean;
};
export const avatars = ["🦊", "🐼", "🐯", "🐸", "🐵", "🐨", "🐱", "🐧"];
export function turn(s: State) {
  return s.players.find((p) => !p.roll);
}
export const minBet = 2;
// Games that bet coins from the GameHub wallet.
export const betting = (game: State["game"]) =>
  game === "blackjack" || game === "poker";
export const seatLimit = (game: State["game"]) =>
  ({ cards: 4, dice: 4, loto: 100, blackjack: 7, poker: 9, horse: 4, tycoon: 6 })[game];
export function walletIssue(s: State) {
  if (!betting(s.game)) return "";
  if (s.walletMessage !== undefined) return s.walletMessage;
  const ready = s.players.filter((p) => p.coins >= minBet);
  if (!ready.length)
    return "Cần ít nhất 2 xu. Điểm danh hoặc lật hình ở trang chủ để nhận xu.";
  if (s.game === "poker" || s.bjMode === "vn") {
    if (ready.length < 2) return "Cần 2 người có ít nhất 2 xu mỗi người.";
    if (s.game === "poker") return "";
    const required = (ready.length - 1) * minBet;
    if (!ready.some((p) => p.coins >= required))
      return "Cần một người có ít nhất " + required + " xu để cầm cái.";
  }
  return "";
}
export function canStart(s: State) {
  if (walletIssue(s)) return false;
  return (
    s.players.length >= (s.game === "blackjack" && s.bjMode !== "vn" ? 1 : 2) &&
    s.players.every((p) => !p.away && (p.id === s.host || p.ready))
  );
}
export function player(name: string, avatar: number, bot = false): Player {
  return {
    ...wallet(),
    id: crypto.randomUUID(),
    name,
    avatar,
    bot,
    ready: bot,
    sheets: 1,
    paid: 0,
    away: 0,
    roll: 0,
    count: 0,
    skipped: false,
    total: 0,
    delta: 0,
    notes: [],
    place: 0,
  };
}
export const defaults: Rules = {
  seconds: 30,
  instant: true,
  penalties: true,
  chains: true,
};
export const reactions = ["👏", "😂", "🔥", "😎", "🤯", "💔"];
