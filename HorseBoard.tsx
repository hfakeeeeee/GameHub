import { cell, lap, last, side } from "./horse";
import "./horse.css";

const size = 10;
// Centers of the 14 cells on the first side, then turned for the other sides.
const first = [
  ...Array.from({ length: 7 }, (_, i) => [i, 6]),
  ...Array.from({ length: 6 }, (_, i) => [6, 5 - i]),
  [7, 0],
];
function spin([x, y]: number[], times: number) {
  for (let i = 0; i < times % 4; i++) [x, y] = [14 - y, x];
  return [x, y];
}
const center = ([x, y]: number[]) => [(x + 0.5) * size, (y + 0.5) * size];
const track = (at: number, turn: number) =>
  center(spin(first[at % side], Math.floor(at / side) + turn));
// Stable places sit in the corner next to each gate.
const spots = [
  [1.5, 1.5],
  [3.5, 1.5],
  [1.5, 3.5],
  [3.5, 3.5],
];
function place(color: number, at: number, piece: number, turn: number) {
  if (at < 0) return center(spin(spots[piece], color + turn));
  if (at < lap) return track(cell(color, at), turn);
  return center(spin([at - lap + 1, 7], color + turn));
}
export function Head({ color, n }: { color: number; n?: number }) {
  return (
    <g className={"hsPiece c" + color}>
      <circle r="4.6" className="hsBase" />
      <path
        transform="translate(-4.3 -4.5) scale(.37)"
        d="M7 21h11c0-5 2.4-7.4 1.3-12C18.3 5 15 3 11.8 3L10.5 1 9.3 3.800C6.4 5.8 4.3 8.8 3.7 11.700c.1 1.8 1.6 2.5 3.1 1.900L10.6 11.500c.4 3.4-4 5-3.6 9.500z"
      />
      {n !== undefined && (
        <text x="3.2" y="4.6">
          {n}
        </text>
      )}
    </g>
  );
}
export function HorseBoard({
  color,
  pieces,
  turn = 0,
  view = "0 0 150 150",
  active,
  picks = [],
  onPick,
  label,
}: {
  color: Record<string, number>;
  pieces: Record<string, number[]>;
  // Quarter turns, so that everyone sees their own stable at the bottom left.
  turn?: number;
  view?: string;
  active?: string;
  picks?: { piece: number; to: number }[];
  onPick?: (piece: number) => void;
  label?: string;
}) {
  const used = new Set(Object.values(color));
  const tokens = Object.entries(pieces).flatMap(([id, list]) =>
    list.map((at, piece) => ({ id, at, piece })),
  );
  return (
    <svg
      className="hsBoard"
      viewBox={view}
      role="img"
      aria-label={label ?? "Bàn cờ cá ngựa"}
    >
      <rect width="150" height="150" rx="7" className="hsWood" />
      {[0, 1, 2, 3].map((c) => {
        const [x, y] = center(spin([2.5, 2.5], c + turn));
        return (
          <g
            key={c}
            className={"hsStable c" + c + (used.has(c) ? "" : " empty")}
          >
            <rect x={x - 26} y={y - 26} width="52" height="52" rx="9" />
            {spots.map((s, i) => {
              const [a, b] = center(spin(s, c + turn));
              return <circle key={i} cx={a} cy={b} r="6.6" />;
            })}
          </g>
        );
      })}
      {Array.from({ length: lap }, (_, at) => {
        const [x, y] = track(at, turn),
          c = Math.floor(at / side);
        return (
          <circle
            key={at}
            cx={x}
            cy={y}
            r="4.5"
            className={"hsCell" + (at % side ? "" : " gate c" + c)}
          />
        );
      })}
      {[0, 1, 2, 3].map((c) =>
        Array.from({ length: last - lap + 1 }, (_, i) => {
          const [x, y] = place(c, lap + i, 0, turn);
          return (
            <g key={c + "-" + i} className={"hsHome c" + c}>
              <rect x={x - 4.5} y={y - 4.5} width="9" height="9" rx="2" />
              <text x={x} y={y + 2}>
                {i + 1}
              </text>
            </g>
          );
        }),
      )}
      <path
        d="M75 69l1.8 4 4.2.5-3.1 2.9.9 4.2-3.8-2.1-3.8 2.1.9-4.2-3.1-2.9 4.2-.5z"
        className="hsStar"
      />
      {active !== undefined &&
        picks.map((m) => {
          const [x, y] = place(color[active], m.to, m.piece, turn);
          return (
            <circle
              key={m.piece}
              cx={x}
              cy={y}
              r="5.4"
              className="hsTarget"
              onClick={() => onPick?.(m.piece)}
            />
          );
        })}
      {tokens.map(({ id, at, piece }) => {
        const [x, y] = place(color[id], at, piece, turn),
          can = id === active && picks.some((m) => m.piece === piece);
        return (
          <g
            key={id + piece}
            className={"hsToken" + (can ? " can" : "")}
            style={{ transform: `translate(${x}px, ${y}px)` }}
            onClick={can ? () => onPick?.(piece) : undefined}
          >
            {can && <circle r="8" className="hsTouch" />}
            <Head color={color[id]} n={id === active ? piece + 1 : undefined} />
          </g>
        );
      })}
    </svg>
  );
}
const dots = [
  [],
  [[0, 0]],
  [
    [-1, -1],
    [1, 1],
  ],
  [
    [-1, -1],
    [0, 0],
    [1, 1],
  ],
  [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ],
  [
    [-1, -1],
    [1, -1],
    [0, 0],
    [-1, 1],
    [1, 1],
  ],
  [
    [-1, -1],
    [1, -1],
    [-1, 0],
    [1, 0],
    [-1, 1],
    [1, 1],
  ],
];
export function Die({ n, rolling }: { n: number; rolling?: boolean }) {
  return (
    <svg
      className={"hsDie" + (rolling ? " rolling" : "")}
      viewBox="-12 -12 24 24"
      role="img"
      aria-label={n ? "Xúc xắc " + n : "Xúc xắc"}
    >
      <rect x="-11" y="-11" width="22" height="22" rx="5.5" />
      {(dots[n] ?? []).map(([x, y], i) => (
        <circle
          key={i}
          cx={x * 5.5}
          cy={y * 5.5}
          r={n === 1 ? 3.4 : 2.1}
          className={n === 1 || n === 4 ? "red" : undefined}
        />
      ))}
      {!n && <text y="5">?</text>}
    </svg>
  );
}
