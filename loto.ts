import { lowest, pay, type State } from "./shared.ts";
import { calls, openers } from "./loto-calls.ts";
export { calls, openers };
export type Ticket = number[][];
export type Winner = { id: string; name: string; line: number[] };
export type Loto = {
  // "ho" sings a rhyme over music. "doc" only reads the number.
  mode: "ho" | "doc";
  auto: boolean;
  // Time between draws in "doc". A rhyme sets its own pace.
  seconds: number;
  // The ticket points out called numbers and wins are detected for everyone.
  assist: boolean;
  called: number[];
  // Server time and rhyme of the latest draw, so every device sings the same.
  at: number;
  verse: number;
  usedVerses?: Record<number, number[]>;
  near: number;
  cue: "close" | "crowd" | "long" | null;
  paused: boolean;
  checking: boolean;
  claims: string[];
  // After a wrong claim, a player waits until this many numbers are called.
  // Coins paid for all sheets, shared by the winners.
  pot: number;
  locks: Record<string, number>;
  miss: { name: string; at: number } | null;
  winners: Winner[];
};
// A mark is the sheet index times 100 plus the number.
export type Slip = {
  tickets: Ticket[];
  colors: number[];
  marks: number[];
  claimedLine?: number[];
};
export type Slips = Record<string, Slip>;
export const settings = (old?: Loto): Loto => ({
  mode: old?.mode ?? "ho",
  auto: old?.auto ?? true,
  seconds: old?.seconds ?? 5,
  assist: old?.assist ?? false,
  called: [],
  at: 0,
  verse: 0,
  usedVerses: old?.usedVerses ?? {},
  near: 0,
  cue: null,
  paused: false,
  checking: false,
  claims: [],
  pot: 0,
  locks: {},
  miss: null,
  winners: [],
});
export const speeds = [3, 5, 7, 10];
export const colors = 8;
// Seconds for others to claim after a valid one, and after the last number.
export const claimTime = 8;
export const lastTime = 30;
const penalty = 3;
// Seconds from the draw to each part of the call.
export function timeline(l: Loto) {
  const c = calls[l.called[l.called.length - 1] - 1];
  if (l.mode === "doc") return { verse: 0, call: 0, heard: 0.4, end: c.plain };
  const verse = openers[l.called.length % openers.length][1];
  const call = verse + c.verses[l.verse][2];
  return { verse, call, heard: call + c.heard, end: call + c.length };
}
// Leave time for Web Audio to align to the next beat.
export function callEndsAt(l: Loto) {
  return l.called.length ? l.at + timeline(l).end * 1000 + 500 : 0;
}
export function pickVerse(l: Loto, n: number) {
  const history = (l.usedVerses ??= {});
  const used = history[n] ?? [];
  const choices = calls[n - 1].verses.map((_, i) => i);
  const cycle = used.length >= choices.length ? [] : used;
  const available = choices.filter(
    (i) => !cycle.includes(i) && (choices.length === 1 || i !== used.at(-1)),
  );
  const verse = available[random(available.length)];
  history[n] = [...cycle, verse];
  return verse;
}
export const checkTime = (l: Loto) =>
  l.assist ? Math.round(timeline(l).heard) + 10 : claimTime;
// When the next draw is due, never before the current call has ended.
export function nextDraw(l: Loto, now = Date.now()) {
  if (!l.called.length) return now + (l.mode === "ho" ? 6000 : 2000);
  if (l.mode === "doc") return Math.max(now + 1500, l.at + l.seconds * 1000);
  return Math.max(
    now + 1500,
    l.at + timeline(l).end * 1000 + (l.cue ? 3000 : 2100),
  );
}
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
  const l = (s.loto = settings(s.loto));
  s.round++;
  const slips: Slips = {};
  for (const p of s.players) {
    // One coin per sheet. At the lowest balance a single sheet is free.
    const credit = p.coins - lowest;
    p.sheets = Math.min(p.sheets, Math.max(1, credit));
    p.paid = Math.min(p.sheets, credit);
    l.pot += p.paid;
    slips[p.id] = {
      tickets: Array.from({ length: p.sheets }, ticket),
      colors: shuffle(Array.from({ length: colors }, (_, i) => i)).slice(
        0,
        p.sheets,
      ),
      marks: [],
    };
  }
  // Leave room for the opening call before the first draw.
  s.deadline = l.auto ? nextDraw(l) : 0;
  return slips;
}
export function complete(row: number[], numbers: number[]) {
  return row.every((n) => numbers.includes(n));
}
// The numbers placed on one sheet.
export function placed(slip: Slip, sheet: number) {
  return slip.marks
    .filter((m) => Math.floor(m / 100) === sheet)
    .map((m) => m % 100);
}
// Rows the player has filled, whether or not every number was called.
export const filled = (slip: Slip) =>
  slip.tickets.flatMap((t, i) => {
    const marks = placed(slip, i);
    return t.filter((row) => complete(row, marks));
  });
export const reached = (slip: Slip, called: number[]) =>
  slip.tickets.flat().find((row) => complete(row, called));
// Count players, not sheets. Never broadcast the waiting number or player.
export function nearCount(s: State, slips: Slips) {
  const seen = new Set(s.loto!.called);
  return s.players.filter((p) => {
    const rows = slips[p.id].tickets.flat();
    return (
      !rows.some((row) => row.every((n) => seen.has(n))) &&
      rows.some((row) => row.filter((n) => seen.has(n)).length === 4)
    );
  }).length;
}
export function draw(s: State, slips: Slips) {
  const l = s.loto!;
  if (s.phase !== "playing" || l.checking || l.paused || l.called.length >= 90)
    return false;
  const left = Array.from({ length: 90 }, (_, i) => i + 1).filter(
    (n) => !l.called.includes(n),
  );
  const n = left[random(left.length)];
  l.called.push(n);
  l.at = Date.now();
  l.verse = l.mode === "ho" ? pickVerse(l, n) : 0;
  const previous = l.near ?? 0;
  l.near = nearCount(s, slips);
  l.cue =
    l.near >= 5 && previous < 5
      ? "crowd"
      : l.near && !previous
        ? "close"
        : l.called.length === 35 && !l.near
          ? "long"
          : null;
  l.checking =
    l.assist && s.players.some((p) => reached(slips[p.id], l.called));
  s.deadline = l.checking
    ? l.at + checkTime(l) * 1000
    : l.called.length === 90
      ? l.at + (timeline(l).end + lastTime) * 1000
      : l.auto
        ? nextDraw(l)
        : 0;
  return true;
}
// Returns what went wrong, or an empty string for a valid claim.
export function claim(s: State, slips: Slips, id: string) {
  const l = s.loto!,
    slip = slips[id];
  if (s.phase !== "playing" || !slip) return "Ván này đã kết thúc";
  const rows = filled(slip);
  if (!rows.length) return "Hãy đánh dấu đủ 5 số trên cùng một hàng";
  if (l.assist) {
    if (!l.checking || !rows.some((row) => complete(row, l.called)))
      return "Hàng này còn số chưa gọi";
    slip.claimedLine = rows.find((row) => complete(row, l.called));
    finishLoto(s, slips);
    return "";
  }
  if (l.claims.includes(id)) return "";
  const wait = (l.locks[id] ?? 0) - l.called.length;
  if (wait > 0) return "Bạn vừa kinh hụt. Chờ thêm " + wait + " số nữa";
  // A number still being sung does not count yet. Allow for clock drift.
  const unheard =
    !l.checking &&
    l.called.length > 0 &&
    Date.now() < l.at + (timeline(l).heard - 1) * 1000;
  const heard = unheard ? l.called.slice(0, -1) : l.called;
  const line = rows.find((row) => complete(row, heard));
  if (!line) {
    l.locks[id] = l.called.length + penalty;
    l.miss = {
      name: s.players.find((p) => p.id === id)!.name,
      at: Date.now(),
    };
    return "Kinh hụt! Hàng này có số chưa gọi";
  }
  slip.claimedLine = line;
  l.claims.push(id);
  if (!l.checking) {
    l.called = heard;
    l.checking = true;
    l.paused = false;
    s.deadline = Date.now() + claimTime * 1000;
  }
  // Nobody else can win, so there is nothing to wait for.
  if (
    s.players.every(
      (p) => l.claims.includes(p.id) || !reached(slips[p.id], l.called),
    )
  )
    finishLoto(s, slips);
  return "";
}
// Ends the round. Nobody wins when all 90 numbers pass without a claim.
export function finishLoto(s: State, slips: Slips) {
  const l = s.loto!;
  if (s.phase !== "playing") return;
  l.winners = s.players.flatMap((p) => {
    const line = slips[p.id].claimedLine ?? reached(slips[p.id], l.called);
    return line && (l.assist || l.claims.includes(p.id))
      ? [{ id: p.id, name: p.name, line }]
      : [];
  });
  l.checking = false;
  const share = l.winners.length ? Math.ceil(l.pot / l.winners.length) : 0;
  for (const p of s.players) {
    const win = l.winners.some((v) => v.id === p.id);
    p.ready = false;
    p.place = win ? 1 : 2;
    p.delta = win ? 3 : 0;
    // The sheets are paid back when nobody wins.
    pay(p, l.winners.length ? (win ? share : 0) - p.paid : 0);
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
}
