import {
  useEffect,
  useRef,
  useState,
  useMemo,
  type CSSProperties,
} from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  Crown,
  LogOut,
  Lock,
  LockOpen,
  Copy,
  Check,
  Bot,
  History,
  MessageCircle,
  Send,
  X,
  Lightbulb,
  ArrowDownWideNarrow,
  UserMinus,
  Trophy,
  Dices,
  Settings2,
} from "lucide-react";
import {
  avatars,
  canStart,
  turn,
  reactions,
  type Round,
  type State,
  type Player,
} from "./shared";
import { beats, grouped, moves, ranks, suits, sort } from "./cards";
import type { Room } from "./connection";
import "./table.css";
type Props = { room: Room; leave: () => void; beep: (kind: string) => void };
const label = (c: number) => ranks[Math.floor(c / 4)] + suits[c % 4];
const signed = (x: number) => (x > 0 ? "+" + x : x);
function Face({ c }: { c: number }) {
  const glyph = suits[c % 4];
  return (
    <span className={"face " + (c % 4 >= 2 ? "ruby" : "")}>
      <span>
        {ranks[Math.floor(c / 4)]}
        <br />
        {glyph}
      </span>
      <strong>
        {c >= 32 && c < 44 ? ["♞", "♛", "♚"][Math.floor(c / 4) - 8] : glyph}
      </strong>
      <span>
        {ranks[Math.floor(c / 4)]}
        <br />
        {glyph}
      </span>
    </span>
  );
}
function Scores({ round }: { round: Round }) {
  return (
    <article className="scores">
      <h3>
        Ván {round.number} {round.reason && " · " + round.reason}
      </h3>
      {round.rows.map((v, i) => (
        <details key={i}>
          <summary>
            <b>{v.place}</b>
            <strong>{v.name}</strong>
            <span>{signed(v.delta)}</span>
            <small>Tổng {v.total}</small>
          </summary>
          <p>{v.notes.join(" · ")}</p>
        </details>
      ))}
    </article>
  );
}
function Invite({ r }: { r: Room }) {
  const [copied, copy] = useState(false);
  const url = new URL(location.href);
  if (
    import.meta.env.DEV &&
    import.meta.env.DEV_LAN &&
    ["localhost", "127.0.0.1"].includes(url.hostname)
  )
    url.hostname = import.meta.env.DEV_LAN;
  return (
    <div className="invite">
      <div>
        <small>MÃ PHÒNG</small>
        <h2 className="code">{r.code}</h2>
        <button
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(url.href);
              copy(true);
              setTimeout(() => copy(false), 2000);
            } catch {
              prompt("Sao chép liên kết", url.href);
            }
          }}
        >
          {copied ? <Check /> : <Copy />}
          {copied ? "Đã sao chép" : "Sao chép liên kết"}
        </button>
      </div>
      <QRCodeSVG value={url.href} size={128} marginSize={2} />
    </div>
  );
}
function Lobby({ r }: { r: Room }) {
  const s = r.data!.state,
    host = s.host === r.id,
    me = s.players.find((v) => v.id === r.id)!,
    cards = s.game === "cards";
  function change(key: string, value: boolean | number) {
    r.send("rules", undefined, { rules: { ...s.rules, [key]: value } });
  }
  return (
    <div className="waiting">
      <section>
        <div className="line">
          <h3>Người chơi · {s.players.length}/4</h3>
          {host && (
            <button onClick={() => r.send("lock")}>
              {s.locked ? <Lock /> : <LockOpen />}
              {s.locked ? "Mở khóa" : "Khóa phòng"}
            </button>
          )}
        </div>
        {s.players.map((p) => (
          <div className="guest" key={p.id}>
            <b>{avatars[p.avatar]}</b>
            <div>
              {p.name}
              {p === me ? " (bạn)" : ""}
              <small>
                {p.away
                  ? "Mất kết nối"
                  : s.host === p.id
                    ? "Chủ phòng"
                    : p.bot
                      ? "Máy"
                      : p.ready
                        ? "Sẵn sàng"
                        : "Đang chờ"}{" "}
                · {p.total} điểm
              </small>
            </div>
            {s.host === p.id ? (
              <Crown color="gold" />
            ) : (
              host && (
                <>
                  {!p.away && !p.bot && (
                    <button
                      title="Chuyển chủ phòng"
                      aria-label={"Chuyển quyền cho " + p.name}
                      onClick={() => {
                        if (
                          confirm("Chuyển quyền chủ phòng cho " + p.name + "?")
                        )
                          r.send("transfer", undefined, { target: p.id });
                      }}
                    >
                      <Crown />
                    </button>
                  )}
                  <button
                    title="Mời ra"
                    aria-label={"Mời " + p.name + " ra"}
                    onClick={() => {
                      if (p.bot || confirm("Mời " + p.name + " ra khỏi phòng?"))
                        r.send("kick", undefined, { target: p.id });
                    }}
                  >
                    <UserMinus />
                  </button>
                </>
              )
            )}
          </div>
        ))}
        {host && cards && s.players.length < 4 && (
          <button className="add" onClick={() => r.send("bot")}>
            <Bot />
            Thêm máy
          </button>
        )}
        {!s.locked && <Invite r={r} />}
      </section>
      <section>
        {cards ? (
          <>
            <h3>
              <Settings2 size={19} /> Luật bàn chơi
            </h3>
            <label className="line">
              Thời gian mỗi lượt
              <select
                disabled={!host}
                value={s.rules.seconds}
                onChange={(e) => change("seconds", +e.target.value)}
              >
                {[15, 30, 45, 60].map((v) => (
                  <option key={v} value={v}>
                    {v} giây
                  </option>
                ))}
              </select>
            </label>
            {(["instant", "penalties", "chains"] as const).map((k, i) => (
              <label className="line" key={k}>
                {
                  [
                    "Tới trắng",
                    "Phạt cóng, thối và chặt",
                    "Cộng dồn chặt chồng",
                  ][i]
                }
                <input
                  type="checkbox"
                  checked={s.rules[k]}
                  disabled={!host || (k === "chains" && !s.rules.penalties)}
                  onChange={(e) => change(k, e.target.checked)}
                />
              </label>
            ))}
          </>
        ) : (
          <Dices size={44} />
        )}
        <p>
          {s.players.length < 2
            ? host && cards
              ? "Thêm máy để chơi ngay hoặc mời bạn bè."
              : "Cần ít nhất 2 người."
            : canStart(s)
              ? "Cả bàn đã sẵn sàng."
              : "Đợi mọi người sẵn sàng."}
        </p>
        <button
          className="primary"
          disabled={host && !canStart(s)}
          onClick={() => r.send(host ? "start" : "ready")}
        >
          {host ? "Bắt đầu" : me.ready ? "Hủy sẵn sàng" : "Sẵn sàng"}
        </button>
      </section>
    </div>
  );
}
function Seat({
  p,
  s,
  now,
  pos,
}: {
  p: Player;
  s: State;
  now: number;
  pos: string;
}) {
  const active = s.active === p.id;
  const percent = Math.min(
    100,
    Math.max(
      0,
      ((s.deadline - now) / (p.bot ? 1350 : s.rules.seconds * 1000)) * 100,
    ),
  );
  const last = s.chat.filter((m) => m.id === p.id).at(-1);
  return (
    <div className={"person " + pos + (active ? " current" : "")}>
      {last && now - last.at < 3400 && (
        <div key={last.at} className="bubble">
          {last.text}
        </div>
      )}
      <div className="ring" style={{ "--pct": percent + "%" } as CSSProperties}>
        <b>{avatars[p.avatar]}</b>
        {active && (
          <small>{Math.max(0, Math.ceil((s.deadline - now) / 1000))}</small>
        )}
      </div>
      <div className="identity">
        <strong>
          {p.bot ? "⚙ " : ""}
          {p.name}
        </strong>
        <small>
          {p.place
            ? "Hạng " + p.place
            : p.away
              ? "Mất mạng"
              : p.skipped
                ? "Bỏ lượt"
                : p.count + " lá"}{" "}
          · {signed(p.total)} đ
        </small>
      </div>
    </div>
  );
}
function Felt({ room: r, beep }: Props) {
  const { state: s, hand } = r.data!,
    mine = s.active === r.id;
  const [now, tick] = useState(Date.now()),
    [chosen, pick] = useState<number[]>([]),
    [sets, toggle] = useState(false);
  const [hint, suggest] = useState(0);
  const dragging = useRef<{
    start: number;
    initial: number[];
    add: boolean;
  } | null>(null);
  const bySeat = s.players.findIndex((p) => p.id === r.id);
  const seats = [...s.players.slice(bySeat), ...s.players.slice(0, bySeat)];
  const positions =
    seats.length === 2
      ? ["south", "north"]
      : seats.length === 3
        ? ["south", "west", "east"]
        : ["south", "west", "north", "east"];
  const order = sets ? grouped(hand) : hand;
  const tips = useMemo(() => (mine ? moves(hand, s) : []), [mine, s.seq]);
  const legal =
    mine &&
    beats(chosen, s.table) &&
    (s.first === null || chosen.includes(s.first));
  useEffect(() => {
    const id = setInterval(() => tick(Date.now()), 200);
    return () => clearInterval(id);
  }, []);
  const special = /Chặt|Tứ quý|đôi thông/.test(s.event);
  const previous = useRef<number[]>([]);
  const [taken, take] = useState<number[]>([]);
  useEffect(() => {
    if (previous.current.length && !s.table.length) {
      take(previous.current);
      const id = setTimeout(() => take([]), 450);
      previous.current = [];
      return () => clearTimeout(id);
    }
    previous.current = s.table;
    take([]);
  }, [s.table.join(",")]);
  useEffect(() => {
    pick([]);
    suggest(0);
    dragging.current = null;
    beep(
      special
        ? "cut"
        : s.event.includes("bỏ lượt")
          ? "pass"
          : s.event === "Chia bài"
            ? "deal"
            : "play",
    );
  }, [s.seq]);
  const self = seats[0];
  function range(end: number) {
    const d = dragging.current;
    if (!d) return;
    const slice = order.slice(
      Math.min(d.start, end),
      Math.max(d.start, end) + 1,
    );
    pick(
      (d.add
        ? [...new Set([...d.initial, ...slice])]
        : d.initial.filter((c) => !slice.includes(c))
      ).sort(sort),
    );
  }
  return (
    <div className="arena">
      <div className="felt">
        {!s.table.length && (
          <div className="stamp">♠ &nbsp; GAMEHUB &nbsp; ♥</div>
        )}
        {seats.map((p, i) => (
          <Seat key={p.id} p={p} pos={positions[i]} s={s} now={now} />
        ))}
        <div className="pot">
          {taken.length > 0 && (
            <div className="pile taken">
              {taken.map((c) => (
                <Face c={c} key={c} />
              ))}
            </div>
          )}
          {s.table.length > 0 ? (
            <>
              <small>{s.players.find((v) => v.id === s.last)?.name}</small>
              <div className="pile" key={s.table.join("-")}>
                {s.table.map((c) => (
                  <Face key={c} c={c} />
                ))}
              </div>
            </>
          ) : (
            <div className="empty">
              {s.first === null ? "Vòng mới" : "Mở vòng với " + label(s.first)}
            </div>
          )}
          <span key={s.seq} className={special ? "effect" : "actionText"}>
            {s.event}
          </span>
        </div>
      </div>
      <div className="console">
        <div className="line">
          <h2>
            {self.place
              ? "Bạn về hạng " + self.place
              : mine
                ? "Lượt của bạn"
                : "Lượt của " + s.players.find((v) => v.id === s.active)?.name}
          </h2>
          <button onClick={() => toggle(!sets)}>
            <ArrowDownWideNarrow />
            {sets ? "Xếp theo số" : "Xếp theo bộ"}
          </button>
        </div>
        {hand.length > 0 && (
          <div
            className={"hand rack " + (s.event === "Chia bài" ? "dealing" : "")}
            onPointerMove={(e) => {
              if (!dragging.current) return;
              const target = document
                .elementFromPoint(e.clientX, e.clientY)
                ?.closest<HTMLElement>("[data-index]");
              if (target) range(Number(target.dataset.index));
            }}
            onPointerUp={() => (dragging.current = null)}
            onPointerCancel={() => (dragging.current = null)}
          >
            {order.map((c, i) => (
              <button
                aria-label={label(c)}
                data-index={i}
                key={c}
                aria-pressed={chosen.includes(c)}
                style={{ "--i": i } as CSSProperties}
                onPointerDown={(e) => {
                  if (!e.isPrimary || e.button !== 0) return;
                  e.currentTarget.setPointerCapture(e.pointerId);
                  dragging.current = {
                    start: i,
                    initial: chosen,
                    add: !chosen.includes(c),
                  };
                  range(i);
                  beep("click");
                }}
                onClick={(e) => {
                  if (e.detail === 0)
                    pick(
                      chosen.includes(c)
                        ? chosen.filter((v) => v !== c)
                        : [...chosen, c].sort(sort),
                    );
                }}
              >
                <Face c={c} />
              </button>
            ))}
          </div>
        )}
        {!self.place && (
          <div className="controls">
            <button
              disabled={!mine || !tips.length}
              onClick={() => {
                pick(tips[hint % tips.length]);
                suggest(hint + 1);
              }}
            >
              <Lightbulb />
              {mine && !tips.length ? "Không đỡ được" : "Gợi ý"}
            </button>
            <button
              disabled={!mine || !s.table.length}
              onClick={() => r.send("play", [])}
            >
              Bỏ lượt
            </button>
            <button
              className="primary"
              disabled={!legal}
              onClick={() => r.send("play", chosen)}
            >
              Đánh bài
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export function Table(props: Props) {
  const { room: r, leave, beep } = props;
  const s = r.data!.state,
    cards = s.game === "cards",
    host = s.host === r.id;
  const [panel, open] = useState(""),
    [text, setText] = useState("");
  const [seen, read] = useState(0);
  const log = useRef<HTMLDivElement>(null);
  const recent = s.chat.at(-1)?.at || 0;
  useEffect(() => {
    if (panel === "chat" && log.current) {
      log.current.scrollTop = log.current.scrollHeight;
      read(recent);
    }
  }, [panel, recent]);
  useEffect(() => {
    if (s.phase === "result") {
      open("");
      beep("win");
    }
  }, [s.phase]);
  const send = (value: string) => {
    if (value.trim()) r.send("chat", undefined, { text: value });
    setText("");
  };
  const current = turn(s);
  const result = s.history[0];
  return (
    <div className="game">
      <div className="tools">
        <div>
          <h2>{cards ? "Tiến lên miền Nam" : "Tung xúc xắc"}</h2>
          <small>
            Phòng {r.code} {s.round > 0 ? " · Ván " + s.round : ""}
          </small>
        </div>
        {cards && (
          <button
            className="icon"
            title="Lịch sử"
            aria-label="Lịch sử"
            onClick={() => open("history")}
          >
            <History />
          </button>
        )}
        <button
          className={"icon " + (recent > seen ? "unread" : "")}
          title="Trò chuyện"
          aria-label="Trò chuyện"
          onClick={() => open("chat")}
        >
          <MessageCircle />
        </button>
        <button aria-label="Rời phòng" onClick={leave}>
          <LogOut />
          <span>Rời phòng</span>
        </button>
      </div>
      {s.phase === "waiting" ? (
        <Lobby r={r} />
      ) : cards && s.phase === "playing" ? (
        <Felt {...props} />
      ) : (
        <section className="finale">
          {s.phase === "result" ? (
            <>
              <div className="confetti" aria-hidden>
                {Array.from({ length: 30 }, (_, i) => (
                  <span
                    key={i}
                    style={{
                      left: ((i * 37) % 100) + "%",
                      animationDelay: (i % 7) * 0.11 + "s",
                      background: ["#ffca42", "#53f1bc", "#fa7294"][i % 3],
                    }}
                  />
                ))}
              </div>
              <Trophy size={54} color="gold" />
              <h2>
                {cards
                  ? result.rows[0].name
                  : s.players
                      .filter(
                        (p) =>
                          p.roll === Math.max(...s.players.map((v) => v.roll)),
                      )
                      .map((v) => v.name)
                      .join(", ")}{" "}
                thắng!
              </h2>
              {cards && <Scores round={result} />}
              {host ? (
                <button className="primary" onClick={() => r.send("reset")}>
                  Về phòng chờ
                </button>
              ) : (
                <p>Chờ chủ phòng mở ván mới.</p>
              )}
            </>
          ) : (
            <>
              <Dices size={64} />
              <h2>Lượt của {current?.name}</h2>
              <button
                className="primary"
                onClick={() => r.send("roll")}
                disabled={current?.id !== r.id}
              >
                Tung xúc xắc
              </button>
            </>
          )}
          {!cards &&
            s.players.map((p) => (
              <p key={p.id}>
                {p.name} · {p.roll || "Chưa tung"}
              </p>
            ))}
        </section>
      )}
      {panel && (
        <div
          className="shade"
          onClick={(e) => {
            if (e.target === e.currentTarget) open("");
          }}
        >
          <section
            className="drawer"
            role="dialog"
            onKeyDown={(e) => {
              if (e.key === "Escape") open("");
            }}
          >
            <div className="line">
              <h3>{panel === "chat" ? "Trò chuyện" : "Lịch sử phòng"}</h3>
              <button
                className="icon"
                aria-label="Đóng"
                onClick={() => open("")}
              >
                <X />
              </button>
            </div>
            {panel === "chat" ? (
              <>
                <div className="messages" ref={log}>
                  {!s.chat.length && <p>Gửi lời chào tới cả bàn!</p>}
                  {s.chat.map((m, i) => (
                    <p key={i}>
                      <strong>{m.name}</strong> {m.text}
                    </p>
                  ))}
                </div>
                <div className="reactions">
                  {reactions.map((v) => (
                    <button
                      key={v}
                      onClick={() => {
                        send(v);
                        open("");
                      }}
                    >
                      {v}
                    </button>
                  ))}
                </div>
                <form
                  className="line"
                  onSubmit={(e) => {
                    e.preventDefault();
                    send(text);
                  }}
                >
                  <input
                    autoFocus
                    maxLength={160}
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    placeholder="Nhắn cả bàn…"
                  />
                  <button aria-label="Gửi">
                    <Send />
                  </button>
                </form>
              </>
            ) : s.history.length ? (
              s.history.map((round) => (
                <Scores key={round.number} round={round} />
              ))
            ) : (
              <p>Chưa có ván nào kết thúc.</p>
            )}
          </section>
        </div>
      )}
    </div>
  );
}