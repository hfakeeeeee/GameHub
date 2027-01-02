import { useEffect, useRef, useState } from "react";
import { Clock3, Dices } from "lucide-react";
import { avatars } from "./shared";
import { arrived, lap, lucky, stake, stepTime } from "./horse";
import { Die, Head, HorseBoard } from "./HorseBoard";
import type { Room } from "./connection";
import "./blackjack.css";

export function HorseRace({
  room: r,
  beep,
}: {
  room: Room;
  beep: (kind: string) => void;
}) {
  const { state: s, offset = 0 } = r.data!,
    h = s.horse!;
  const [now, tick] = useState(Date.now);
  const [shown, show] = useState(h.pieces);
  const [walking, walk] = useState(false);
  const [rolling, spin] = useState(false);
  // One command per state: a double tap must not send a second one.
  const [sent, mark] = useState(-1);
  const waiting = sent === s.version;
  const act = (action: string, data?: Record<string, unknown>) => {
    if (waiting) return;
    mark(s.version);
    r.send(action, undefined, data);
  };
  const seen = useRef(h.move?.seq ?? 0),
    rolls = useRef(h.rolls);
  const mine = s.active === r.id,
    active = s.players.find((p) => p.id === s.active),
    name = (id: string) =>
      id === r.id ? "Bạn" : (s.players.find((p) => p.id === id)?.name ?? "");
  useEffect(() => {
    const t = setInterval(() => tick(Date.now()), 200);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    if (h.rolls === rolls.current) return;
    rolls.current = h.rolls;
    spin(true);
    beep("play");
    const t = setTimeout(() => spin(false), 620);
    return () => clearTimeout(t);
  }, [h.rolls]);
  // Walk the last move cell by cell, then send a kicked horse home.
  const seq = h.move?.seq ?? 0;
  useEffect(() => {
    const m = h.move;
    if (!m || seq === seen.current) return;
    seen.current = seq;
    const target = h.pieces;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      show(target);
      return;
    }
    walk(true);
    let at = m.from;
    const t = setInterval(() => {
      if (at === m.to) {
        clearInterval(t);
        show(target);
        walk(false);
        beep(m.kicked ? "cut" : m.to >= lap ? "win" : "deal");
        return;
      }
      at++;
      show((v) => ({
        ...v,
        [m.id]: v[m.id].map((x, i) => (i === m.piece ? at : x)),
      }));
    }, stepTime);
    return () => {
      clearInterval(t);
      show(target);
      walk(false);
    };
  }, [seq]);
  useEffect(() => {
    if (mine && h.stage === "roll") beep("turn");
  }, [mine, h.stage]);
  const busy = walking || rolling;
  const seconds = Math.max(0, Math.ceil((s.deadline - now - offset) / 1000));
  const open = mine && h.stage === "pick" && !busy ? h.moves : [];
  // First how far to go (a pair may count as one die), then which horse.
  const ways = ([2, 1] as const).filter((u) => open.some((m) => m.use === u));
  const [wanted, want] = useState<1 | 2>(2);
  useEffect(() => want(2), [h.rolls]);
  const use = ways.includes(wanted) ? wanted : ways[0];
  const picks = open.filter((m) => m.use === use);
  const pick = (piece: number) => act("move", { piece, use });
  const both = h.dice.join(" + ");
  // What a move does, so the choice does not depend on reading the board.
  const effect = (m: { piece: number; to: number }) => {
    if (h.pieces[r.id][m.piece] < 0) return "Ra quân";
    if (m.to >= lap) return "Lên ô " + (m.to - lap + 1);
    const where = (m.to + h.color[r.id] * 14) % lap;
    const hit = s.players.find(
      (p) =>
        p.id !== r.id &&
        h.pieces[p.id].some(
          (v) => v >= 0 && v < lap && (v + h.color[p.id] * 14) % lap === where,
        ),
    );
    return hit
      ? "Đá " + hit.name
      : "Đi " + (m.to - h.pieces[r.id][m.piece]) + " ô";
  };
  const m = h.move;
  const status = rolling
    ? name(s.active) + " tung xúc xắc"
    : walking && m
      ? m.kicked
        ? name(m.id) + " đá ngựa của " + name(m.kicked.id)
        : m.from < 0
          ? name(m.id) + " ra quân"
          : name(m.id) + " đi " + (m.to - m.from) + " ô"
      : h.stage === "pass"
        ? "Ra " + both + " · Không có nước đi"
        : h.stage === "one"
          ? "Ra " + both
          : mine
            ? h.stage === "pick"
              ? "Ra " + both + " · Chọn ngựa"
              : lucky(h.dice) && m?.id === r.id
                ? "Được " + both + " · Tung thêm"
                : "Lượt của bạn"
            : "Lượt của " + active?.name;
  const size = h.pieces[r.id].length;
  return (
    <div className="bj hs">
      <div className="hsField">
        <HorseBoard
          color={h.color}
          pieces={shown}
          turn={(7 - h.color[r.id]) % 4}
          active={s.active}
          picks={picks}
          onPick={pick}
        />
      </div>
      <div className="hsPanel">
        <div className="hsPlayers">
          {s.players.map((p) => (
            <div
              key={p.id}
              className={
                "hsPlayer c" +
                h.color[p.id] +
                (p.id === s.active ? " turn" : "")
              }
            >
              <span>{avatars[p.avatar]}</span>
              <div>
                <strong>{p.id === r.id ? "Bạn" : p.name}</strong>
                <small>
                  {p.away ? "Mất mạng" : p.bot ? "Máy" : "Về"}{" "}
                  {arrived(h.pieces[p.id])}/{size}
                </small>
              </div>
              <svg viewBox="-5 -5 10 10" aria-hidden>
                <Head color={h.color[p.id]} />
              </svg>
            </div>
          ))}
        </div>
        <div className="hsTurn">
          <div className="hsDice">
            {h.dice.map((n, i) => (
              <Die key={i} n={n} rolling={rolling} />
            ))}
          </div>
          <div>
            <strong role="status">{status}</strong>
            {ways.length > 1 && (
              <div className="hsWays" role="group" aria-label="Số ô muốn đi">
                {ways.map((u) => (
                  <button
                    key={u}
                    aria-pressed={u === use}
                    aria-label={
                      u === 2
                        ? `Dùng cả hai viên, ${both}`
                        : `Chỉ tính một viên ${h.dice[0]}`
                    }
                    onClick={() => want(u)}
                  >
                    {u === 2 ? h.dice.join("+") : "Chỉ " + h.dice[0]}
                  </button>
                ))}
              </div>
            )}
            <small>
              {mine && (h.stage === "roll" || h.stage === "pick") && !busy ? (
                <span className={seconds <= 5 ? "negative" : ""}>
                  <Clock3 size={14} /> {seconds}s, hết giờ máy đi
                </span>
              ) : h.coins ? (
                "Nhất nhận xu của cả bàn"
              ) : (
                "Có máy chơi cùng, không tính xu"
              )}
            </small>
          </div>
        </div>
        <div className="hsActions">
          {picks.length ? (
            picks.map((m) => (
              <button
                key={m.piece}
                className="primary"
                disabled={waiting}
                onClick={() => pick(m.piece)}
              >
                Ngựa {m.piece + 1} <small>{effect(m)}</small>
              </button>
            ))
          ) : (
            <button
              className="primary"
              disabled={!mine || h.stage !== "roll" || busy || waiting}
              onClick={() => act("roll")}
            >
              <Dices /> Tung xúc xắc
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
export function HorseSettings({ room: r }: { room: Room }) {
  const s = r.data!.state;
  return (
    <label className="line">
      Số ngựa
      <select
        disabled={s.host !== r.id}
        value={s.horses ?? 2}
        onChange={(e) =>
          r.send("horses", undefined, { count: +e.target.value })
        }
      >
        <option value={2}>2 ngựa, 10–20 phút</option>
        <option value={4}>4 ngựa, 30–60 phút</option>
      </select>
    </label>
  );
}
export const horseStakes = (bots: boolean) =>
  bots
    ? "Có máy chơi cùng nên không tính xu."
    : `Về sau trả người nhất ${stake}, ${stake * 2}, ${stake * 3} xu.`;
