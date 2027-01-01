import { useState, useEffect, useRef, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import {
  Gamepad2,
  Plus,
  LogIn,
  UsersRound,
  X,
  ArrowRight,
  Copy,
  Lock,
  LockOpen,
  Crown,
  LogOut,
  Dices,
  Volume2,
  VolumeX,
  CircleHelp,
  Check,
  ChevronRight,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import "@fontsource-variable/nunito";

import "./style.css";
import { avatars, canStart, turn } from "./shared";
import { beats, ranks, suits, sort } from "./cards";
import { useRoom, initialCode, type Room } from "./connection";

const games = [
  ["Tiến lên miền Nam", "2–4", "Đánh hết 13 lá bài trước đối thủ."],
  [
    "Lô tô",
    "2–100",
    "Máy tự động gọi số. Đánh dấu trên vé và báo kinh khi đủ hàng.",
  ],
  ["Blackjack", "1–7", "Rút hoặc dừng để tiến gần 21 điểm mà không vượt quá."],
  ["Cờ cá ngựa", "2–4", "Tung xúc xắc, đưa cả đội ngựa về đích."],
  ["Poker", "2–9", "Texas Hold’em với chip miễn phí, đặt lại sau mỗi trận."],
  [
    "Cờ tỉ phú",
    "2–6",
    "Khám phá bản đồ văn phòng, giao dịch và tích lũy tài sản.",
  ],
];
const art = (i: number) => ({
  backgroundPosition: (i % 3) * 50 + "% " + Math.floor(i / 3) * 100 + "%",
});
function Modal({
  close,
  children,
}: {
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current!.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <section>
        <button className="icon close" aria-label="Đóng" onClick={close}>
          <X />
        </button>
        {children}
      </section>
    </dialog>
  );
}
function Rules() {
  return (
    <div className="rules">
      <p>
        Ai hết bài trước sẽ thắng. Người giữ lá thấp nhất phải đánh lá đó trong
        lượt đầu.
      </p>
      <p>
        Thứ tự từ 3 đến 2, cùng số thì ♠ &lt; ♣ &lt; ♦ &lt; ♥. Đánh lẻ, đôi, sám
        hoặc sảnh từ 3 lá, không có 2. Đỡ bằng bộ cùng loại, cùng độ dài và lá
        cao nhất lớn hơn.
      </p>
      <p>
        Ba đôi thông chặt một lá 2. Tứ quý chặt một hoặc đôi 2, ba đôi thông.
        Bốn đôi thông chặt được cả tứ quý. Các bộ này đều phải đúng lượt và
        không dùng 2 trong đôi thông.
      </p>
      <p>
        Bỏ lượt phải chờ vòng mới. Hết 30 giây máy tự bỏ hoặc đánh lá thấp nhất
        nếu mở vòng. Chưa áp dụng tới trắng và tính thối.
      </p>
    </div>
  );
}
function App() {
  const r = useRoom();
  const [modal, show] = useState(
    initialCode && sessionStorage.room !== initialCode ? "join" : "",
  );
  const [name, setName] = useState(localStorage.nickname || "");
  const [avatar, pick] = useState(Number(localStorage.avatar) || 0);
  const [code, type] = useState(initialCode);
  const [game, choose] = useState("cards");
  const [index, info] = useState(0);
  const [filter, select] = useState(0);
  const [sound, toggle] = useState(localStorage.sound !== "off");
  const audio = useRef<AudioContext | null>(null);
  function beep() {
    if (!sound || !window.AudioContext) return;
    const a = (audio.current ??= new AudioContext());
    const osc = a.createOscillator(),
      g = a.createGain();
    osc.frequency.setValueAtTime(610, a.currentTime);
    osc.frequency.exponentialRampToValueAtTime(980, a.currentTime + 0.07);
    g.gain.setValueAtTime(0.04, a.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + 0.13);
    osc.connect(g).connect(a.destination);
    osc.start();
    osc.stop(a.currentTime + 0.14);
  }
  useEffect(() => {
    if (r.data) show("");
  }, [r.data]);
  const close = () => {
    if (!r.data) {
      setName(localStorage.nickname || "");
      pick(Number(localStorage.avatar) || 0);
    }
    show("");
    r.warn("");
  };
  const create = () => {
    choose("cards");
    show("create");
  };
  const error = r.error && <p role="alert">{r.error}</p>;
  return (
    <div
      onClick={(e) => {
        if ((e.target as HTMLElement).closest("button")) beep();
      }}
    >
      <header>
        <nav>
          <div className="brand">
            <Gamepad2 size={36} strokeWidth={2.7} />
            Game<span>Hub</span>
          </div>
          <button
            className="icon"
            aria-label={sound ? "Tắt âm thanh" : "Bật âm thanh"}
            onClick={() => {
              localStorage.sound = sound ? "off" : "on";
              toggle(!sound);
            }}
          >
            {sound ? <Volume2 /> : <VolumeX />}
          </button>
          <button
            className="icon"
            aria-label="Hướng dẫn"
            onClick={() => show("help")}
          >
            <CircleHelp />
          </button>
          {!r.data && (
            <button
              className="profile"
              aria-label="Hồ sơ"
              onClick={() => show("profile")}
            >
              <b>{avatars[avatar]}</b>
              {name || "Khách"}
            </button>
          )}
        </nav>
      </header>
      <main>
        {!modal && error}
        {r.data ? (
          <Table room={r} leave={() => show("leave")} />
        ) : (
          <>
            <div className="hero">
              <div className="scene" />
              <div className="intro">
                <div className="eyebrow">
                  <i /> PHÒNG CHƠI TRỰC TUYẾN
                </div>
                <h1>
                  Vào bàn,
                  <br />
                  <em>vui hết mình!</em>
                </h1>
                <div className="actions">
                  <button className="primary" onClick={create}>
                    <Plus />
                    Tạo phòng
                  </button>
                  <button className="glass" onClick={() => show("join")}>
                    <LogIn />
                    Nhập mã phòng
                  </button>
                </div>
              </div>
            </div>
            <div className="heading">
              <h2>Kho trò chơi</h2>
              <div className="tabs">
                {["Tất cả", "Bài", "Cờ", "Khác"].map((v, i) => (
                  <button
                    key={v}
                    className={i === filter ? "selected" : ""}
                    onClick={() => select(i)}
                  >
                    {v}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid">
              {games.map(([title, size], i) =>
                !filter || filter === [1, 3, 1, 2, 1, 2][i] ? (
                  <button
                    className="tile"
                    key={title}
                    onClick={() => {
                      info(i);
                      show("info");
                    }}
                  >
                    <div className="cover">
                      <div className="art" style={art(i)} />
                      <span className={i ? "tag" : "tag live"}>
                        {i ? "Sắp ra mắt" : "Chơi ngay"}
                      </span>
                    </div>
                    <div className="desc">
                      <strong>{title}</strong>
                      <span>
                        <UsersRound size={15} />
                        {size} người
                        <ChevronRight size={17} />
                      </span>
                    </div>
                  </button>
                ) : null,
              )}
            </div>
          </>
        )}
      </main>
      {r.busy && <div className="connecting">Đang kết nối…</div>}
      {modal && (
        <Modal close={close}>
          {modal === "leave" ? (
            <>
              <h2>Rời phòng?</h2>
              <p>
                Nếu bạn rời giữa ván Tiến lên, cả bàn sẽ quay lại phòng chờ.
              </p>
              <button
                className="primary"
                onClick={() => {
                  r.send("leave");
                  close();
                }}
              >
                Rời phòng
              </button>
            </>
          ) : modal === "help" ? (
            <>
              <h2>Hướng dẫn</h2>
              <p>
                Tạo phòng rồi gửi liên kết, mã hoặc QR cho bạn bè. Khi mọi người
                sẵn sàng, chủ phòng bắt đầu ván.
              </p>
              <h3>Tiến lên miền Nam</h3>
              <Rules />
            </>
          ) : modal === "info" ? (
            <>
              <div className="art preview" style={art(index)} />
              <h2>{games[index][0]}</h2>
              <p>
                {games[index][1]} người · {games[index][2]}
              </p>
              {index === 0 ? (
                <>
                  <button className="primary" onClick={create}>
                    Tạo phòng <ArrowRight />
                  </button>
                  <Rules />
                </>
              ) : (
                <strong>Sắp ra mắt</strong>
              )}
            </>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!name.trim()) return r.warn("Hãy nhập tên của bạn.");
                localStorage.nickname = name.trim();
                localStorage.avatar = avatar;
                setName(name.trim());
                if (modal === "profile") return close();
                const letters = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
                const key = Array.from(
                  crypto.getRandomValues(new Uint8Array(6)),
                  (v) => letters[v % 32],
                ).join("");
                r.open(modal === "create" ? key : code, {
                  action: modal,
                  name: name.trim(),
                  avatar,
                  game,
                });
              }}
            >
              <h2>
                {modal === "profile"
                  ? "Hồ sơ của bạn"
                  : modal === "join"
                    ? "Vào phòng"
                    : "Tạo phòng"}
              </h2>
              {modal === "create" && (
                <label>
                  Trò chơi
                  <select value={game} onChange={(e) => choose(e.target.value)}>
                    <option value="cards">Tiến lên miền Nam</option>
                    <option value="dice">Tung xúc xắc · Chơi thử</option>
                  </select>
                </label>
              )}
              {modal === "join" && (
                <label>
                  Mã phòng
                  <input
                    autoFocus
                    required
                    minLength={6}
                    maxLength={6}
                    placeholder="6 ký tự"
                    value={code}
                    onChange={(e) =>
                      type(
                        e.target.value.toUpperCase().replace(/[^A-Z2-9]/g, ""),
                      )
                    }
                  />
                </label>
              )}
              <label>
                Tên hiển thị
                <input
                  autoFocus={modal !== "join"}
                  value={name}
                  required
                  maxLength={20}
                  placeholder="Nhập tên của bạn"
                  onChange={(e) => setName(e.target.value)}
                />
              </label>
              <label>Chọn avatar</label>
              <div className="avatars">
                {avatars.map((v, i) => (
                  <button
                    type="button"
                    key={v}
                    className={i === avatar ? "selected" : ""}
                    onClick={() => pick(i)}
                  >
                    {v}
                  </button>
                ))}
              </div>
              {error}
              <button className="primary" disabled={r.busy}>
                {modal === "profile"
                  ? "Lưu"
                  : modal === "join"
                    ? "Vào phòng"
                    : "Tạo phòng"}
                <ArrowRight />
              </button>
            </form>
          )}
        </Modal>
      )}
    </div>
  );
}

function Card({ c }: { c: number }) {
  return (
    <span className={"card " + (c % 4 >= 2 ? "red" : "")}>
      {ranks[Math.floor(c / 4)]}
      <br />
      {suits[c % 4]}
    </span>
  );
}
function Table({ room: r, leave }: { room: Room; leave: () => void }) {
  const { state: s, hand } = r.data!;
  const me = s.players.find((p) => p.id === r.id)!;
  const host = me === s.players[0];
  const [copied, copy] = useState(false);
  const [chosen, pick] = useState<number[]>([]);
  const [now, tick] = useState(Date.now());
  const cards = s.game === "cards";
  const waiting = s.phase === "waiting",
    done = s.phase === "result";
  const current = cards ? s.players.find((p) => p.id === s.active) : turn(s);
  const myTurn = current === me;
  const invite = new URL(location.href);
  if (
    import.meta.env.DEV &&
    import.meta.env.DEV_LAN &&
    ["localhost", "127.0.0.1"].includes(invite.hostname)
  )
    invite.hostname = import.meta.env.DEV_LAN;
  const link = invite.href;
  useEffect(() => {
    const t = setInterval(() => tick(Date.now()), 500);
    return () => clearInterval(t);
  }, []);
  useEffect(() => pick([]), [s.active, s.phase]);
  const winning = cards
    ? s.players.filter((p) => !p.count)
    : s.players.filter(
        (p) => p.roll === Math.max(...s.players.map((v) => v.roll)),
      );
  return (
    <>
      <div className="heading">
        <h2>{cards ? "Tiến lên miền Nam" : "Tung xúc xắc"}</h2>
        <button onClick={leave}>
          <LogOut />
          Rời phòng
        </button>
      </div>
      <div className="room">
        <section className="seats">
          <h3>Người chơi · {s.players.length}/4</h3>
          {s.players.map((p, i) => (
            <div
              key={p.id}
              className={
                "seat " + (!waiting && !done && p === current ? "active" : "")
              }
            >
              <b>{avatars[p.avatar]}</b>
              <div>
                {p.name}
                {p === me ? " (bạn)" : ""}
                <small>
                  {p.away
                    ? "Mất kết nối"
                    : waiting
                      ? !i
                        ? "Chủ phòng"
                        : p.ready
                          ? "Sẵn sàng"
                          : "Đang chờ"
                      : cards
                        ? p.skipped
                          ? "Bỏ lượt"
                          : p.count + " lá"
                        : p.roll
                          ? p.roll + " điểm"
                          : "Chờ tung"}
                </small>
              </div>
              {!i && <Crown color="#ffcf54" />}
            </div>
          ))}
          {waiting && host && (
            <button onClick={() => r.send("lock")}>
              {s.locked ? <Lock /> : <LockOpen />}
              {s.locked ? "Mở khóa" : "Khóa phòng"}
            </button>
          )}
        </section>
        <section className="board">
          {waiting ? (
            <>
              <h3>Mã phòng</h3>
              <h2 className="code">{r.code}</h2>
              {!s.locked && (
                <>
                  <QRCodeSVG value={link} size={144} marginSize={2} />
                  <button
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(link);
                        copy(true);
                        setTimeout(() => copy(false), 2000);
                      } catch {
                        prompt("Sao chép liên kết", link);
                      }
                    }}
                  >
                    {copied ? <Check /> : <Copy />}
                    {copied ? "Đã sao chép" : "Sao chép liên kết"}
                  </button>
                </>
              )}
              <p>
                {s.players.length < 2
                  ? "Cần ít nhất 2 người để bắt đầu."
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
            </>
          ) : done ? (
            <>
              <Crown color="gold" size={56} />
              <h2>{winning.map((p) => p.name).join(", ")} thắng!</h2>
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
              <h2>
                {myTurn ? "Lượt của bạn" : "Lượt của " + current?.name} ·{" "}
                {Math.max(0, Math.ceil((s.deadline - now) / 1000))}s
              </h2>
              {cards ? (
                <>
                  <p>
                    {s.last
                      ? "Bài của " +
                        s.players.find((v) => v.id === s.last)?.name
                      : s.first !== null
                        ? "Mở vòng bằng bộ chứa " +
                          ranks[Math.floor(s.first / 4)] +
                          suits[s.first % 4]
                        : "Vòng mới"}
                  </p>
                  <div className="hand">
                    {s.table.map((c) => (
                      <Card key={c} c={c} />
                    ))}
                  </div>
                  <h3>Bài của bạn</h3>
                  <div className="hand">
                    {hand.map((c) => (
                      <button
                        key={c}
                        aria-pressed={chosen.includes(c)}
                        onClick={() =>
                          pick(
                            chosen.includes(c)
                              ? chosen.filter((v) => v !== c)
                              : [...chosen, c].sort(sort),
                          )
                        }
                      >
                        <Card c={c} />
                      </button>
                    ))}
                  </div>
                  <div className="actions">
                    <button
                      disabled={!myTurn || !s.table.length}
                      onClick={() => r.send("play", [])}
                    >
                      Bỏ lượt
                    </button>
                    <button
                      className="primary"
                      disabled={
                        !myTurn ||
                        !beats(chosen, s.table) ||
                        (s.first !== null && !chosen.includes(s.first))
                      }
                      onClick={() => r.send("play", chosen)}
                    >
                      Đánh bài
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <Dices size={76} />
                  <p>Mỗi người tung một lần. Điểm cao nhất thắng.</p>
                  <button
                    disabled={!myTurn}
                    className="primary"
                    onClick={() => r.send("roll")}
                  >
                    Tung xúc xắc
                  </button>
                </>
              )}
            </>
          )}
        </section>
      </div>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
