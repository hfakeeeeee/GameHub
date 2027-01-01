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
import { column, complete, speeds } from "./loto";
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
        Đủ 5 số trên một hàng ngang, bấm Báo kinh. Máy dừng 12 giây và ghi nhận
        tất cả vé cùng thắng, kể cả khi chưa kịp báo.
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
                {t} giây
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
function numberWords(n: number) {
  const a = ["", "một", "hai", "ba", "bốn", "năm", "sáu", "bảy", "tám", "chín"];
  const tens = Math.floor(n / 10),
    unit = n % 10;
  if (!tens) return a[unit];
  const end = unit === 5 ? "lăm" : tens > 1 && unit === 1 ? "mốt" : a[unit];
  return (tens === 1 ? "mười" : a[tens] + " mươi") + " " + end;
}
function speak(n: number) {
  if (!("speechSynthesis" in window)) return false;
  const voice = speechSynthesis
    .getVoices()
    .find((v) => v.lang.toLowerCase().startsWith("vi"));
  if (!voice && speechSynthesis.getVoices().length) return false;
  const msg = new SpeechSynthesisUtterance("Số " + numberWords(n));
  msg.lang = "vi-VN";
  if (voice) msg.voice = voice;
  speechSynthesis.cancel();
  speechSynthesis.speak(msg);
  return true;
}
export function Lottery({ room: r, sound }: { room: Room; sound: boolean }) {
  const { state: s, slip, offset } = r.data!,
    l = s.loto!,
    host = s.host === r.id;
  const [time, tick] = useState(Date.now()),
    [history, open] = useState(false);
  const [voice, toggle] = useState(localStorage["gamehub.voice"] !== "off");
  const [missing, notice] = useState(false);
  const modal = useRef<HTMLDialogElement>(null);
  const latest = l.called.at(-1);
  const remaining = Math.max(0, s.deadline - time - (offset ?? 0));
  const seconds = Math.ceil(remaining / 1000);
  useEffect(() => {
    const id = setInterval(() => tick(Date.now()), 200);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    if (voice && sound && latest) notice(!speak(latest));
    return () => window.speechSynthesis?.cancel();
  }, [latest, voice, sound]);
  useEffect(() => {
    if (history) modal.current?.showModal();
    else modal.current?.close();
  }, [history]);
  useEffect(() => {
    if (l.checking) open(false);
  }, [l.checking]);
  if (!slip) return <p>Đang nhận vé…</p>;
  const { ticket, marks } = slip;
  const win = ticket.some((row) => complete(row, marks));
  const eligible = ticket.some((row) => complete(row, l.called));
  const status = l.checking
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
  const muted = !sound || !voice;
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
            <AudioLines />{" "}
            {muted ? "Bật đọc số" : missing ? "Thiếu giọng Việt" : "Đọc số"}
          </button>
        </div>
        <div className="machine">
          <Cage moving={!l.paused && !l.checking} draw={l.called.length} />
          <div className="lotoball" key={latest ?? 0} aria-live="polite">
            {latest ?? "?"}
          </div>
        </div>
        <div className="drawStatus">
          {status} {s.deadline > 0 && " · " + seconds + "s"}
        </div>
        <div className="meter">
          <div
            style={{
              width:
                (s.deadline
                  ? Math.min(
                      100,
                      remaining / (l.checking ? 120 : l.seconds * 10),
                    )
                  : 0) + "%",
            }}
          />
        </div>
        {host && !l.checking && (
          <button
            className="lead"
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
            <History /> Đã gọi {l.called.length}/90
          </span>
          <span>
            {l.called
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
                  called = l.called.includes(n);
                return (
                  <button
                    key={j}
                    className={n === latest ? "fresh" : ""}
                    aria-label={"Số " + n}
                    aria-pressed={checked}
                    disabled={!called}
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
            disabled={!win || !l.checking}
            onClick={() => r.send("claim")}
          >
            Báo kinh
          </button>
        </div>
      </section>
      <dialog ref={modal} className="numbers" onCancel={() => open(false)}>
        <section>
          <div className="line">
            <h3>Đã gọi · {l.called.length}/90</h3>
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
                    : l.called.includes(i + 1)
                      ? "called"
                      : ""
                }
              >
                {i + 1}
              </span>
            ))}
          </div>
          <p>{[...l.called].reverse().join(" · ") || "Chưa rút số nào"}</p>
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
