export type Player = {
  id: string;
  name: string;
  avatar: number;
  ready: boolean;
  away: number;
  roll: number;
  count: number;
  skipped: boolean;
};
export type State = {
  game: "cards" | "dice";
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
export function canStart(s: State) {
  return (
    s.players.length >= 2 &&
    s.players.every((p, i) => !p.away && (!i || p.ready))
  );
}
