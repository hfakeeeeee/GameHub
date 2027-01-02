import { useState, useEffect, useRef } from "react";
import {
  AudioLines,
  SlidersHorizontal,
  SmilePlus,
  Pause,
  Play,
  Settings2,
  Music,
  Megaphone,
  UsersRound,
  History,
  X,
} from "lucide-react";
import {
  calls,
  openers,
  column,
  complete,
  placed,
  filled,
  reached,
  speeds,
  timeline,
  checkTime,
  callEndsAt,
  claimTime,
  lastTime,
  type Loto,
} from "./loto";
import { lowest, avatars, reactions, canStart } from "./shared";
import { createCaller, getMix, type Mix, type Caller } from "./caller";
import { Cage } from "./Cage";
import type { Room } from "./connection";
import "@fontsource/anton/400.css";
import "./loto.css";
import "./stage.css";

export function LotoRules() {
  return (
    <div className="rules">
      <h3>Lô tô · 1–90</h3>
      <p>
        Mỗi người chơi 1 đến 3 tờ, chọn ở phòng chờ. Nghe số nào thì chạm số đó
        trên tờ để đặt hạt. Chạm lần nữa để bỏ hạt. Máy không nhắc, nên nhớ lắng
        nghe.
      </p>
      <p>
        Đủ 5 số trên một hàng ngang, bấm Kinh. Người khác cũng đủ hàng có{" "}
        {claimTime} giây để kinh theo. Lỡ đặt hạt vào số chưa gọi mà bấm Kinh là
        kinh hụt, phải chờ thêm 3 số.
      </p>
      <p>
        Mỗi tờ tốn 1 xu, gom vào hũ cho những người kinh chia nhau. Không ai
        kinh thì hoàn lại xu. Ví chạm −10 xu vẫn được chơi 1 tờ miễn phí. Người
        thắng được thêm 3 điểm.
      </p>
    </div>
  );
}
const modes = [
  {
    id: "ho",
    icon: Music,
    name: "Hò lô tô",
    about: "Có nhạc, rao và hò câu vui trước khi ra số",
  },
  {
    id: "doc",
    icon: Megaphone,
    name: "Đọc số",
    about: "Chỉ đọc số, không nhạc, chơi nhanh",
  },
] as const;
export function LotoSettings({ room: r }: { room: Room }) {
  const s = r.data!.state,
    { mode, auto, seconds, assist } = s.loto!,
    host = s.host === r.id,
    me = s.players.find((p) => p.id === r.id)!;
  const update = (change: Partial<Loto>) =>
    r.send("lotoSettings", undefined, {
      mode,
      auto,
      seconds,
      assist,
      ...change,
    });
  return (
    <>
      <h3>Bạn chơi mấy tờ?</h3>
      <div className="sheetPick" role="group" aria-label="Số tờ của bạn">
        {[1, 2, 3].map((count) => (
          <button
            key={count}
            aria-pressed={me.sheets === count}
            onClick={() => r.send("sheets", undefined, { count })}
          >
            <span aria-hidden>
              {Array.from({ length: count }, (_, i) => (
                <i key={i} className={"ink-" + i} />
              ))}
            </span>
            {count} tờ
          </button>
        ))}
      </div>
      <p>
        {me.coins <= lowest
          ? "Ví đang ở mức thấp nhất nên bạn chơi 1 tờ miễn phí."
          : "Mỗi tờ 1 xu, người kinh chia nhau cả hũ. Ví của bạn: " +
            me.coins +
            " xu."}
      </p>
      <h3>
        <Settings2 size={19} /> Cách gọi số
      </h3>
      <div className="modePick" role="group" aria-label="Cách gọi số">
        {modes.map(({ id, icon: Icon, name, about }) => (
          <button
            key={id}
            disabled={!host}
            aria-pressed={mode === id}
            onClick={() => update({ mode: id })}
          >
            <Icon />
            <span>
              {name}
              <small>{about}</small>
            </span>
          </button>
        ))}
      </div>
      <label className="line">
        Người dẫn
        <select
          value={auto ? "machine" : "person"}
          disabled={!host}
          onChange={(e) => update({ auto: e.target.value === "machine" })}
        >
          <option value="machine">Máy tự gọi</option>
          <option value="person">Chủ phòng bấm rút</option>
        </select>
      </label>
      {auto && mode === "doc" && (
        <label className="line">
          Mỗi lần rút
          <select
            disabled={!host}
            value={seconds}
            onChange={(e) => update({ seconds: Number(e.target.value) })}
          >
            {speeds.map((t) => (
              <option key={t} value={t}>
                {t} giây
              </option>
            ))}
          </select>
        </label>
      )}
      <label className="line">
        <span>
          Máy nhắc số trên tờ
          <small className="hint">
            {assist
              ? "Số đã gọi sáng lên, máy tự báo khi có người đủ hàng"
              : "Tắt: tự nghe, tự đặt hạt, tự bấm Kinh"}
          </small>
        </span>
        <input
          type="checkbox"
          checked={assist}
          disabled={!host}
          onChange={(e) => update({ assist: e.target.checked })}
        />
      </label>
    </>
  );
}
function Sheet({
  ticket,
  ink,
  marks,
  called,
  latest,
  place,
}: {
  ticket: number[][];
  ink: number;
  marks: number[];
  // Only set when the machine points out called numbers.
  called: number[] | null;
  latest?: number;
  place: (number: number, selected: boolean) => void;
}) {
  return (
    <div className={"sheet ink-" + ink}>
      <div className="sheetTitle">Lô tô GameHub</div>
      <div className="blocks">
        {ticket.map((row, i) => (
          <div
            key={i}
            className={"strip" + (complete(row, marks) ? " bingo" : "")}
          >
            {Array.from({ length: 9 }, (_, j) => {
              const n = row.find((v) => column(v) === j);
              if (!n) return <span key={j} aria-hidden />;
              const checked = marks.includes(n),
                open = !called || called.includes(n);
              return (
                <button
                  key={j}
                  className={
                    called && open ? (n === latest ? "lit fresh" : "lit") : ""
                  }
                  aria-label={"Số " + n}
                  aria-pressed={checked}
                  disabled={!open}
                  onClick={() => place(n, !checked)}
                >
                  {n}
                </button>
              );
            })}
          </div>
        ))}
      </div>
      <div className="sheetTitle">Vui xuân · Đủ hàng là kinh</div>
    </div>
  );
}
export function Lottery({ room: r, sound }: { room: Room; sound: boolean }) {
  const { state: s, slip, offset } = r.data!,
    l = s.loto!,
    host = s.host === r.id;
  const [time, tick] = useState(Date.now()),
    [history, open] = useState(false);
  const [voice, toggle] = useState(localStorage["gamehub.voice"] !== "off");
  const modal = useRef<HTMLDialogElement>(null);
  const mixer = useRef<HTMLDialogElement>(null);
  const [mix, adjust] = useState(getMix);
  const [picker, pick] = useState(false);
  const lastMiss = useRef(0);
  const lastCue = useRef(0);
  const lastRoll = useRef(0);
  const near = useRef(0);
  const total = l.called.length;
  const muted = !sound || !voice;
  // The ball and ticket wait for the caller to reach the number.
  const serverTime = Date.now() + (offset ?? 0);
  const [shown, reveal] = useState(() =>
    total && serverTime < l.at + timeline(l).heard * 1000 ? total - 1 : total,
  );
  const [lines, caption] = useState<string[]>([]);
  const caller = useRef<Caller | null>(null);
  const quiet = useRef(muted);
  quiet.current = muted;
  const revealed = shown >= total;
  const called = revealed ? l.called : l.called.slice(0, -1);
  const checking = l.checking && (revealed || !l.assist);
  const latest = called.at(-1);
  const waiting = revealed ? l.near : near.current;
  const hot = !!waiting && !checking;
  useEffect(() => {
    if (revealed) near.current = l.near;
  }, [revealed, l.near]);
  const remaining = Math.max(0, s.deadline - time - (offset ?? 0));
  const seconds = Math.ceil(remaining / 1000);
  useEffect(() => {
    const id = setInterval(() => tick(Date.now()), 200);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    if (!("AudioContext" in window)) return;
    const c = (caller.current = createCaller(l.mode));
    if (!total && !quiet.current && l.mode === "ho") void c.intro();
    return () => {
      caller.current = null;
      c.close();
    };
  }, []);
  useEffect(() => {
    caller.current?.volume(!muted, !l.paused, mix, hot);
  }, [muted, l.paused, mix, hot]);
  useEffect(() => {
    if (!picker) return;
    const handle = setTimeout(() => pick(false), 4000);
    return () => clearTimeout(handle);
  }, [picker]);
  useEffect(() => {
    if (
      !l.miss ||
      l.miss.at === lastMiss.current ||
      serverTime - l.miss.at > 3000
    )
      return;
    lastMiss.current = l.miss.at;
    if (!muted) caller.current?.effect("miss");
  }, [l.miss?.at]);
  useEffect(() => {
    if (muted || l.paused || checking) return;
    const ends = callEndsAt(l);
    const untilNumber = total
      ? l.at + timeline(l).heard * 1000 - serverTime
      : 0;
    if (
      hot &&
      !revealed &&
      untilNumber > 0 &&
      untilNumber < 850 &&
      lastRoll.current !== l.at
    ) {
      lastRoll.current = l.at;
      caller.current?.effect("roll");
    }
    if (l.mode !== "ho" || serverTime < ends || !total) return;
    const available = s.deadline ? s.deadline - serverTime : Infinity;
    if (
      l.miss &&
      serverTime - l.miss.at < 12000 &&
      lastCue.current < l.miss.at
    ) {
      lastCue.current = l.miss.at;
      void caller.current?.comment(
        available > 2300 ? "miss" : "oops",
        available,
      );
    } else if (l.cue && lastCue.current < l.at && serverTime - ends < 600) {
      lastCue.current = l.at;
      void caller.current?.comment(l.cue, available);
    }
  }, [time, muted, l.paused, checking, total]);
  useEffect(() => {
    if (shown >= total) return;
    let live = true;
    const timers: number[] = [];
    const late = Date.now() + (offset ?? 0) - l.at;
    const t = timeline(l),
      verse = calls[l.called[total - 1] - 1].verses[l.verse];
    // Muted or late devices follow the same schedule in silence, so nobody
    // learns the number before the others hear it.
    function follow(wait: number) {
      const at = (sec: number, run: () => void) =>
        timers.push(window.setTimeout(run, Math.max(0, (wait + sec) * 1000)));
      at(t.heard, () => reveal(total));
      if (l.mode !== "ho") return;
      at(0, () => caption([openers[total % openers.length][0]]));
      at(t.verse, () => caption([verse[0], verse[1]]));
      at(t.end, () => caption([]));
    }
    // Network and decoding time must never postpone the reveal.
    follow(-late / 1000);
    if (!quiet.current && caller.current && late <= 1500)
      void caller.current.call(l, () => live && !quiet.current, late / 1000);
    return () => {
      live = false;
      timers.forEach(clearTimeout);
      caption([]);
      caller.current?.hush();
    };
  }, [total]);
  useEffect(() => {
    if (history) modal.current?.showModal();
    else modal.current?.close();
  }, [history]);
  useEffect(() => {
    if (checking) open(false);
  }, [checking]);
  if (!slip) return <p>Đang nhận vé…</p>;
  const win = filled(slip).length > 0;
  const eligible = l.assist && reached(slip, called);
  const claimed = l.claims.includes(r.id);
  const locked = Math.max(0, (l.locks[r.id] ?? 0) - total);
  const missed = l.miss && time + (offset ?? 0) - l.miss.at < 4000;
  const first = s.players.find((p) => p.id === l.claims[0]);
  const finished = total === 90 && revealed;
  const status = checking
    ? l.assist
      ? eligible
        ? "Tờ của bạn đã đủ hàng!"
        : "Đang dò vé"
      : (first?.name ?? "Có người") + " vừa kinh!"
    : missed
      ? l.miss!.name + " kinh hụt!"
      : finished
        ? "Hết số rồi, ai đủ hàng thì kinh đi!"
        : l.paused
          ? "Đã tạm dừng"
          : l.auto
            ? "Máy đang gọi"
            : host
              ? "Bạn đang dẫn"
              : "Chủ phòng gọi";
  const counting = s.deadline > 0 && revealed && !lines.length;
  const span = checking
    ? checkTime(l)
    : finished
      ? lastTime
      : l.mode === "doc"
        ? l.seconds
        : 2;
  const lit =
    latest && slip.tickets.some((t) => t.some((row) => row.includes(latest)));
  const tip = claimed
    ? "Bạn đã kinh! Chờ chốt ván"
    : locked
      ? "Kinh hụt! Chờ thêm " + locked + " số"
      : win
        ? "Đủ hàng rồi, kinh thôi!"
        : !l.assist
          ? checking
            ? "Ai đủ hàng thì kinh ngay"
            : "Nghe số nào, đặt hạt số đó"
          : eligible
            ? "Chạm các số sáng để kinh"
            : !latest
              ? "Chờ số đầu tiên"
              : lit
                ? "Chạm số " + latest + " trên tờ"
                : "Không có số " + latest;
  return (
    <div
      className={
        "lottery sheets-" + slip.tickets.length + (hot ? " highStakes" : "")
      }
    >
      <div aria-hidden className="airReactions">
        {r.data?.reactions
          ?.filter((v) => serverTime - v.at < 2600)
          .map((v, i) => (
            <div
              className="rise"
              key={v.id}
              style={{ left: 12 + ((i * 19) % 76) + "%" }}
            >
              {v.emoji}
              <small>{v.name}</small>
            </div>
          ))}
      </div>
      {missed && !checking && (
        <div className="falseCall" key={l.miss!.at} role="status">
          <b>
            {
              avatars[
                s.players.find((p) => p.name === l.miss!.name)?.avatar ?? 0
              ]
            }
          </b>
          <div>
            <strong>{l.miss!.name} kinh hụt!</strong>
            <small>Khoan, chưa tới mà!</small>
          </div>
          <span>×</span>
        </div>
      )}
      <section className="drawPanel">
        <div className="line">
          <span>
            <UsersRound size={17} /> {s.players.length} người · Hũ {l.pot} xu
          </span>
          <button
            aria-label={muted ? "Bật tiếng" : "Có tiếng"}
            className="readOut"
            disabled={!sound}
            aria-pressed={!muted}
            onClick={() => {
              localStorage["gamehub.voice"] = voice ? "off" : "on";
              toggle(!voice);
            }}
          >
            <AudioLines />
            <span>{muted ? "Bật tiếng" : "Có tiếng"}</span>
          </button>
        </div>
        <div className="machine">
          {hot && (
            <div className="onDeck" role="status">
              🔥 {waiting} người chờ
            </div>
          )}
          <Cage moving={!l.paused && !checking} draw={total} />
          <div className="lotoball" key={latest ?? 0} aria-live="polite">
            {latest ?? "?"}
          </div>
        </div>
        <div className="drawStatus">
          {lines.length && !missed && !checking ? (
            <span>
              {lines[0]}
              {lines[1] && <br />}
              {lines[1]}
            </span>
          ) : (
            <span>
              {status} {counting && " · " + seconds + "s"}
            </span>
          )}
        </div>
        <div className="meter">
          <div
            style={{
              width:
                (counting ? Math.min(100, remaining / (span * 10)) : 0) + "%",
            }}
          />
        </div>
        {host && !checking && (
          <button
            className="lead"
            disabled={
              l.checking ||
              total === 90 ||
              (!l.auto && serverTime < callEndsAt(l))
            }
            onClick={() => r.send(l.auto ? "pause" : "draw")}
          >
            {!l.auto ? (
              "Rút số"
            ) : l.paused ? (
              <>
                <Play /> Tiếp tục
              </>
            ) : (
              <>
                <Pause /> Tạm dừng
              </>
            )}
          </button>
        )}
        <button className="recent" onClick={() => open(true)}>
          <span>
            <History /> Đã gọi {called.length}/90
          </span>
          <span>
            {called
              .slice(-5)
              .reverse()
              .map((v) => (
                <b key={v}>{v}</b>
              ))}
          </span>
        </button>
      </section>
      <section className="ticketPanel">
        <div className="sheets">
          {slip.tickets.map((ticket, i) => (
            <Sheet
              key={i}
              ticket={ticket}
              ink={slip.colors[i]}
              marks={placed(slip, i)}
              called={l.assist ? called : null}
              latest={l.assist ? latest : undefined}
              place={(number, selected) =>
                r.send("mark", undefined, { sheet: i, number, selected })
              }
            />
          ))}
        </div>
        <div className="ticketActions">
          <div className="funTools">
            <button
              aria-label="Âm lượng"
              onClick={() => mixer.current?.showModal()}
            >
              <SlidersHorizontal />
            </button>
            <button
              aria-label="Thả cảm xúc"
              aria-expanded={picker}
              onClick={() => pick(!picker)}
            >
              <SmilePlus />
            </button>
            {picker && (
              <div className="emojiTray">
                {reactions.map((emoji) => (
                  <button
                    key={emoji}
                    onClick={() => {
                      r.send("react", undefined, { emoji });
                      pick(false);
                    }}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            )}
          </div>
          <small role="status">{tip}</small>
          <button
            className="primary"
            disabled={!win || claimed || locked > 0 || (l.assist && !checking)}
            onClick={() => r.send("claim")}
          >
            Kinh!
          </button>
        </div>
      </section>
      <dialog ref={mixer} className="soundMix">
        <section>
          <h3>Âm lượng</h3>
          <button
            className="icon close"
            aria-label="Đóng"
            onClick={() => mixer.current?.close()}
          >
            <X />
          </button>
          {muted && <p>Âm thanh đang tắt.</p>}
          {(["music", "voice", "effects"] as (keyof Mix)[]).map((k) => (
            <label key={k}>
              <span>
                {
                  { music: "Nhạc nền", voice: "Giọng MC", effects: "Hiệu ứng" }[
                    k
                  ]
                }{" "}
                <output>{mix[k]}%</output>
              </span>
              <input
                type="range"
                min="0"
                max="100"
                value={mix[k]}
                onChange={(e) => {
                  adjust({ ...mix, [k]: Number(e.target.value) });
                  localStorage.setItem("loto." + k, e.target.value);
                }}
              />
            </label>
          ))}
        </section>
      </dialog>
      <dialog ref={modal} className="numbers" onCancel={() => open(false)}>
        <section>
          <div className="line">
            <h3>Đã gọi · {called.length}/90</h3>
            <button
              className="icon"
              aria-label="Đóng"
              onClick={() => open(false)}
            >
              <X />
            </button>
          </div>
          <div>
            {Array.from({ length: 90 }, (_, i) => (
              <span
                key={i}
                className={
                  latest === i + 1
                    ? "last"
                    : called.includes(i + 1)
                      ? "called"
                      : ""
                }
              >
                {i + 1}
              </span>
            ))}
          </div>
          <p>{[...called].reverse().join(" · ") || "Chưa rút số nào"}</p>
        </section>
      </dialog>
    </div>
  );
}
export function PlayAgain({ room: r }: { room: Room }) {
  const s = r.data!.state,
    me = s.players.find((p) => p.id === r.id)!;
  const host = me.id === s.host;
  const ready = s.players.filter(
    (p) => !p.away && (p.id === s.host || p.ready),
  ).length;
  const cost = Math.min(me.sheets, Math.max(0, me.coins - lowest));
  return (
    <div className="replay">
      <small>
        Ván mới · {Math.max(1, cost)} tờ · {cost} xu · {ready}/
        {s.players.length} sẵn sàng
      </small>
      <div>
        {host && <button onClick={() => r.send("reset")}>Về phòng chờ</button>}
        <button
          className="primary"
          disabled={host && !canStart(s)}
          onClick={() =>
            r.send("again", undefined, host ? {} : { ready: !me.ready })
          }
        >
          {host
            ? "Chơi tiếp"
            : me.ready
              ? "Hủy sẵn sàng"
              : "Sẵn sàng chơi tiếp"}
        </button>
      </div>
    </div>
  );
}
export function LotoResults({
  room: r,
  sound,
}: {
  room: Room;
  sound: boolean;
}) {
  const s = r.data!.state,
    l = s.loto!;
  const winnerCount = l.winners.length;
  useEffect(() => {
    if (
      !winnerCount ||
      !sound ||
      localStorage["gamehub.voice"] === "off" ||
      !window.AudioContext
    )
      return;
    const c = createCaller("doc");
    c.volume(true, false, getMix());
    c.effect("win");
    if (l.mode === "ho") void c.comment(winnerCount > 1 ? "tie" : "win");
    return () => c.close();
  }, [sound]);
  return (
    <article className="scores">
      {!!winnerCount && (
        <div className="fireworks" aria-hidden>
          {Array.from({ length: 6 }, (_, i) => (
            <div
              key={i}
              style={{
                left: 10 + i * 16 + "%",
                top: 12 + ((i * 31) % 55) + "%",
                animationDelay: i * 0.21 + "s",
              }}
            />
          ))}
        </div>
      )}
      <h3>
        {l.winners.length
          ? l.winners.length + " người thắng"
          : "Không ai kinh ván này"}{" "}
        · Đã gọi {l.called.length} số
      </h3>
      {l.winners.map((v) => (
        <div className="winningLine" key={v.id}>
          <strong>{v.name}</strong>
          <span>{v.line.join(" · ")}</span>
        </div>
      ))}
      <p>
        {s.players.find((p) => p.id === r.id)?.place === 1
          ? "Bạn được cộng 3 điểm."
          : "Chúc bạn may mắn ván sau!"}
      </p>
    </article>
  );
}
