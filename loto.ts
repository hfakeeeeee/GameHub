import type { State } from "./shared";
export type Ticket = number[][];
export type Loto = {
  auto: boolean;
  seconds: number;
  called: number[];
  paused: boolean;
  checking: boolean;
  winners: { id: string; name: string; line: number[] }[];
};
export type Slips = Record<string, { ticket: Ticket; marks: number[] }>;
export const settings = (): Loto => ({
  auto: true,
  seconds: 10,
  called: [],
  paused: false,
  checking: false,
  winners: [],
});
export const speeds = [3, 5, 7, 10];
// A full rhyme lasts about eight seconds. Faster draws only call the number.
export const verses = (l: Loto) => !l.auto || l.seconds >= 10;
// Winners need time to mark and claim after the rhyme reaches the number.
export const checkTime = (l: Loto) => (verses(l) ? 18 : 12);
function random(n: number) {
  let v;
  do {
    v = crypto.getRandomValues(new Uint8Array(1))[0];
  } while (v >= 256 - (256 % n));
  return v % n;
}
function shuffle<T>(items: T[]) {
  for (let i = items.length - 1; i > 0; i--) {
    const j = random(i + 1);
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}
export function column(n: number) {
  return Math.min(8, Math.floor(n / 10));
}
// Every strip has three rows. Partition nine columns over those rows, then
// spread two extra numbers per row without using a column twice in a row.
export function ticket(): Ticket {
  const columns = Array.from({ length: 9 }, (_, i) =>
    shuffle(
      Array.from({ length: 90 }, (_, j) => j + 1).filter(
        (n) => column(n) === i,
      ),
    ),
  );
  const rows: Ticket = [];
  for (let strip = 0; strip < 3; strip++) {
    const order = shuffle([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    const lines = Array.from({ length: 3 }, () => [] as number[]);
    for (let i = 0; i < 9; i++) {
      const pool = columns[order[i]],
        a = pool.pop()!;
      lines[i % 3].push(a);
      if (i < 6) lines[(i + 1) % 3].push(pool.pop()!);
    }
    // Within a strip, lower values appear above higher values in a column.
    for (let c = 0; c < 9; c++) {
      const values = lines
        .flat()
        .filter((n) => column(n) === c)
        .sort((a, b) => b - a);
      for (const row of lines) {
        const i = row.findIndex((n) => column(n) === c);
        if (i >= 0) row[i] = values.pop()!;
      }
    }
    rows.push(...lines.map((row) => row.sort((a, b) => a - b)));
  }
  return rows;
}

export function startLoto(s: State) {
  const { auto, seconds } = s.loto!;
  s.loto = { ...settings(), auto, seconds };
  s.round++;
  const slips: Slips = {};
  for (const p of s.players) slips[p.id] = { ticket: ticket(), marks: [] };
  // Leave room for the opening call before the first draw.
  s.deadline = auto ? Date.now() + (verses(s.loto) ? 6000 : 2000) : 0;
  return slips;
}
export function complete(row: number[], numbers: number[]) {
  return row.every((n) => numbers.includes(n));
}
export function draw(s: State, slips: Slips) {
  const l = s.loto!;
  if (s.phase !== "playing" || l.checking || l.paused || l.called.length >= 90)
    return false;
  const left = Array.from({ length: 90 }, (_, i) => i + 1).filter(
    (n) => !l.called.includes(n),
  );
  l.called.push(left[random(left.length)]);
  l.checking = s.players.some((p) =>
    slips[p.id].ticket.some((row) => complete(row, l.called)),
  );
  s.deadline = l.checking
    ? Date.now() + checkTime(l) * 1000
    : l.auto
      ? Date.now() + l.seconds * 1000
      : 0;
  return true;
}
export function finishLoto(s: State, slips: Slips, claim?: string) {
  const l = s.loto!;
  if (s.phase !== "playing" || !l.checking) return false;
  if (
    claim &&
    !slips[claim]?.ticket.some(
      (row) => complete(row, l.called) && complete(row, slips[claim].marks),
    )
  )
    return false;
  l.winners = s.players.flatMap((p) => {
    const line = slips[p.id].ticket.find((row) => complete(row, l.called));
    return line ? [{ id: p.id, name: p.name, line }] : [];
  });
  l.checking = false;
  if (!l.winners.length) {
    s.deadline = l.auto ? Date.now() + l.seconds * 1000 : 0;
    return true;
  }
  for (const p of s.players) {
    const win = l.winners.some((v) => v.id === p.id);
    p.place = win ? 1 : 2;
    p.delta = win ? 3 : 0;
    p.earned = 1 + p.delta;
    p.coins += p.earned;
    p.total += p.delta;
    p.notes = [win ? "Kinh +3" : "Tham gia"];
  }
  s.history = [
    {
      number: s.round,
      reason: "Lô tô · " + l.called.length + " số",
      rows: s.players
        .filter((p) => p.place === 1)
        .map(({ name, place, total, delta, notes }) => ({
          name,
          place,
          total,
          delta,
          notes,
        }))
        .sort((a, b) => a.place - b.place),
    },
    ...s.history,
  ].slice(0, 20);
  s.phase = "result";
  s.deadline = 0;
  return true;
}
