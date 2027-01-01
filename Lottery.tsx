import { useState, useEffect, useRef } from "react";
import {
  AudioLines,
  Pause,
  Play,
  Settings2,
  UsersRound,
  History,
  Check,
  X,
} from "lucide-react";
import { column, complete, speeds, verses, checkTime } from "./loto";
import { createCaller, type Caller } from "./caller";
import { Cage } from "./Cage";
import type { Room } from "./connection";
import "./loto.css";

export function LotoRules() {
  return (
    <div className="rules">
      <h3>Lô tô · 1–90</h3>
      <p>
        Mỗi người nhận một vé 9 hàng. Chạm vào số đã gọi trên vé để đánh dấu.
        Chạm lần nữa để bỏ dấu.
      </p>
      <p>
        Đủ 5 số trên một hàng ngang, bấm Báo kinh. Máy dừng rút tối đa 18 giây
        và ghi nhận tất cả vé cùng thắng, kể cả khi chưa kịp báo.
      </p>
      <p>
        Mỗi người nhận 1 xu khi hoàn thành ván. Người thắng được thêm 3 điểm và
        3 xu.
      </p>
    </div>
  );
}
export function LotoSettings({ room: r }: { room: Room }) {
  const s = r.data!.state,
    l = s.loto!,
    host = s.host === r.id;
  const update = (auto: boolean, seconds: number) =>
    r.send("lotoSettings", undefined, { auto, seconds });
  return (
    <>
      <h3>
        <Settings2 size={19} /> Cách gọi số
      </h3>
      <label className="line">
        Người dẫn
        <select
          value={l.auto ? "machine" : "person"}
          disabled={!host}
          onChange={(e) => update(e.target.value === "machine", l.seconds)}
        >
          <option value="machine">Máy tự gọi</option>
          <option value="person">Chủ phòng</option>
        </select>
      </label>
      {l.auto ? (
        <label className="line">
          Mỗi lần rút
          <select
            disabled={!host}
            value={l.seconds}
            onChange={(e) => update(true, Number(e.target.value))}
          >
            {speeds.map((t) => (
              <option key={t} value={t}>
                {t} giây · {t >= 10 ? "Hô đủ câu vè" : "Hô nhanh"}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <p>Chủ phòng bấm rút từng số và vẫn chơi bằng vé của mình.</p>
      )}
      <p>Đánh dấu đủ 5 số một hàng ngang để báo kinh. Mỗi ván nhận vé mới.</p>
    </>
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
  const total = l.called.length;
  const muted = !sound || !voice;
  // The ball and ticket wait for the caller to reach the number.
  const [shown, reveal] = useState(total);
  const [lines, caption] = useState<string[]>([]);
  const caller = useRef<Caller | null>(null);
  const quiet = useRef(muted);
  quiet.current = muted;
  const revealed = shown >= total;
  const called = revealed ? l.called : l.called.slice(0, -1);
  const checking = l.checking && revealed;
  const latest = called.at(-1);
  const remaining = Math.max(0, s.deadline - time - (offset ?? 0));
  const seconds = Math.ceil(remaining / 1000);
  useEffect(() => {
    const id = setInterval(() => tick(Date.now()), 200);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    if (!("AudioContext" in window)) return;
    const c = (caller.current = createCaller());
    if (!total && !quiet.current) void c.intro();
    return () => {
      caller.current = null;
      c.close();
    };
  }, []);
  useEffect(() => {
    caller.current?.volume(!muted, !l.paused);
    if (muted) {
      reveal(total);
      caption([]);
    }
  }, [muted, l.paused]);
  useEffect(() => {
    if (shown >= total) return;
    let live = true;
    const timers: number[] = [];
    const show = () => live && reveal(total);
    if (quiet.current || !caller.current) show();
    else
      void caller.current
        .call(
          l.called[total - 1],
          verses(l),
          l.seconds,
          () => live && !quiet.current,
        )
        .then((c) => {
          if (!live) return;
          if (!c) return show();
          caption(c.lines);
          timers.push(
            window.setTimeout(show, c.reveal * 1000),
            window.setTimeout(() => caption([]), c.end * 1000),
          );
        });
    return () => {
      live = false;
      timers.forEach(clearTimeout);
      caption([]);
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
  const { ticket, marks } = slip;
  const win = ticket.some((row) => complete(row, marks));
  const eligible = ticket.some((row) => complete(row, called));
  const status = checking
    ? eligible
      ? "Vé bạn đã đủ hàng!"
      : "Đang dò vé"
    : l.paused
      ? "Đã tạm dừng"
      : l.auto
        ? "Máy đang gọi"
        : host
          ? "Bạn đang dẫn"
          : "Chủ phòng gọi";
  const lit = latest && ticket.some((row) => row.includes(latest));
  return (
    <div className="lottery">
      <section className="drawPanel">
        <div className="line">
          <span>
            <UsersRound size={17} /> {s.players.length} người
          </span>
          <button
            className="readOut"
            disabled={!sound}
            aria-pressed={!muted}
            onClick={() => {
              localStorage["gamehub.voice"] = voice ? "off" : "on";
              toggle(!voice);
            }}
          >
            <AudioLines /> {muted ? "Bật hô số" : "Hô số"}
          </button>
        </div>
        <div className="machine">
          <Cage moving={!l.paused && !checking} draw={total} />
          <div className="lotoball" key={latest ?? 0} aria-live="polite">
            {latest ?? "?"}
          </div>
        </div>
        <div className="drawStatus">
          {lines.length ? (
            <span>
              {lines[0]}
              <br />
              {lines[1]}
            </span>
          ) : (
            <span>
              {status} {s.deadline > 0 && revealed && " · " + seconds + "s"}
            </span>
          )}
        </div>
        <div className="meter">
          <div
            style={{
              width:
                (s.deadline && revealed
                  ? Math.min(
                      100,
                      remaining / ((checking ? checkTime(l) : l.seconds) * 10),
                    )
                  : 0) + "%",
            }}
          />
        </div>
        {host && !checking && (
          <button
            className="lead"
            disabled={l.checking}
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
        <div className="line">
          <h3>Vé của bạn</h3>
          <span>{marks.length} / 45 số đã đánh dấu</span>
        </div>
        <div className="paper">
          {ticket.map((row, i) => (
            <div
              key={i}
              className={"strip" + (complete(row, marks) ? " bingo" : "")}
            >
              {Array.from({ length: 9 }, (_, j) => {
                const n = row.find((v) => column(v) === j);
                if (!n) return <span key={j} aria-hidden />;
                const checked = marks.includes(n),
                  ready = called.includes(n);
                return (
                  <button
                    key={j}
                    className={n === latest ? "fresh" : ""}
                    aria-label={"Số " + n}
                    aria-pressed={checked}
                    disabled={!ready}
                    onClick={() =>
                      r.send("mark", undefined, {
                        number: n,
                        selected: !checked,
                      })
                    }
                  >
                    {n}
                    {checked && <Check />}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
        <div className="ticketActions">
          <small role="status">
            {win
              ? "Đã đủ hàng ngang!"
              : eligible
                ? "Chạm các số sáng để báo kinh"
                : !latest
                  ? "Chờ số đầu tiên"
                  : lit
                    ? marks.includes(latest)
                      ? "Đã đánh dấu " + latest
                      : "Chạm số " + latest + " trên vé"
                    : "Vé không có số " + latest}
          </small>
          <button
            className="primary"
            disabled={!win || !checking}
            onClick={() => r.send("claim")}
          >
            Báo kinh
          </button>
        </div>
      </section>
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
export function LotoResults({ room: r }: { room: Room }) {
  const s = r.data!.state,
    l = s.loto!;
  return (
    <article className="scores">
      <h3>
        {l.winners.length} người thắng · Đã gọi {l.called.length} số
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
