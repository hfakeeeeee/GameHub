import { useState, useEffect, useRef, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import {
  Gamepad2,
  Trophy,
  Plus,
  LogIn,
  UsersRound,
  X,
  ArrowRight,
  Volume2,
  VolumeX,
  CircleHelp,
  ChevronRight,
} from "lucide-react";
import { Table } from "./Table";
import { Rankings } from "./Rankings";
import { Bonus } from "./Bonus";
import "@fontsource-variable/nunito";

import "./style.css";
import { avatars } from "./shared";

import { useRoom, initialCode } from "./connection";

import { BlackjackRules } from "./BlackjackTable";
import { PokerRules } from "./PokerTable";
import { LotoRules } from "./Lottery";
const games = [
  ["Tiến lên miền Nam", "2–4", "Đánh hết 13 lá bài trước đối thủ."],
  [
    "Lô tô",
    "2–100",
    "Nghe hò lô tô, đặt hạt lên số được gọi và hô kinh khi đủ hàng.",
  ],
  ["Blackjack", "1–7", "Xì Dách Việt Nam hoặc Blackjack quốc tế."],
  ["Cờ cá ngựa", "2–4", "Tung xúc xắc, đưa cả đội ngựa về đích."],
  ["Poker", "2–9", "Texas Hold’em cược bằng xu, tối đa 15 ván."],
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
        Ai hết bài trước sẽ thắng. Ván đầu phải mở bằng 3♠ hoặc bộ có 3♠. Từ ván
        sau, người về nhất được mở bằng bất kỳ bộ hợp lệ nào. Nếu ghế đó đã bị
        xóa, bàn trở lại luật 3♠.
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
        Bỏ lượt phải chờ vòng mới. Hết giờ máy tự bỏ hoặc đánh lá thấp nhất nếu
        mở vòng. Khi người vừa về không bị chặn, người còn bài kế tiếp mở vòng.
      </p>
      <p>
        Tới trắng với sảnh rồng, tứ quý heo, ba tứ quý, sáu đôi hoặc năm đôi
        thông. Nếu trùng, ưu tiên tay có lá thấp nhất. Người thắng nhận 4 điểm
        từ mỗi người còn lại.
      </p>
      <p>
        Ván thường, hạng 2, 3, 4 lần lượt chuyển 1, 2, 3 điểm cho hạng nhất.
        Cóng thêm 3 điểm. Thối hoặc bị chặt mất 1 cho heo đen, 2 cho heo đỏ, 3
        cho ba đôi thông, 4 cho tứ quý, 5 cho bốn đôi thông. Thối tính cho người
        cuối, ưu tiên tứ quý rồi xét dãy đôi. Chặt chồng cộng dồn mức phạt nếu
        bật. Điểm chỉ dùng trong phòng. Hết ván, xu cộng hoặc trừ đúng bằng điểm
        của bạn, thấp nhất là −10 xu. Rời giữa ván vẫn bị trừ xu. Hết xu thì
        điểm danh hoặc chơi Lật hình Tết ở trang chủ. Mở Kho xu để xem phạm vi
        lưu. Xu không thể mua, tặng hay đổi ra tiền.
      </p>
    </div>
  );
}
function App() {
  const r = useRoom();
  const [modal, show] = useState(
    initialCode && sessionStorage.room !== initialCode ? "join" : "",
  );
  const [editing, editProfile] = useState(false);
  const [name, setName] = useState(localStorage.nickname || "");
  const [avatar, pick] = useState(Number(localStorage.avatar) || 0);
  const [code, type] = useState(initialCode);
  const [bjMode, setBjMode] = useState("vn");
  const [game, choose] = useState("cards");
  const [index, info] = useState(0);
  const [filter, select] = useState(0);
  const [sound, toggle] = useState(localStorage.sound !== "off");
  const audio = useRef<AudioContext | null>(null);
  function beep(kind = "click") {
    if (!sound || !window.AudioContext) return;
    const a = (audio.current ??= new AudioContext());
    const osc = a.createOscillator(),
      g = a.createGain();
    const hz =
      kind === "deal"
        ? 320
        : kind === "pass"
          ? 240
          : kind === "win"
            ? 1100
            : kind === "cut"
              ? 150
              : kind === "play"
                ? 440
                : 610;
    osc.type = kind === "cut" ? "triangle" : "sine";
    osc.frequency.setValueAtTime(hz, a.currentTime);
    osc.frequency.exponentialRampToValueAtTime(
      kind === "pass" ? 90 : kind === "cut" ? 1200 : hz * 1.55,
      a.currentTime + 0.09,
    );
    g.gain.setValueAtTime(0.04, a.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + 0.13);
    osc.connect(g).connect(a.destination);
    osc.start();
    osc.stop(a.currentTime + 0.14);
  }
  useEffect(() => {
    if (r.data) {
      show("");
      editProfile(false);
    }
  }, [!!r.data]);
  const close = () => {
    if (!r.data) {
      setName(localStorage.nickname || "");
      pick(Number(localStorage.avatar) || 0);
    }
    editProfile(false);
    show("");
    r.warn("");
  };
  const create = () => {
    choose("cards");
    setBjMode("vn");
    show("create");
  };
  const error = r.error && <p role="alert">{r.error}</p>;
  return (
    <div
      onClick={(e) => {
        if (
          (e.target as HTMLElement).closest("button") &&
          !(e.target as HTMLElement).closest(".hand")
        )
          beep();
      }}
    >
      <header>
        <nav>
          <div className="brand">
            <Gamepad2 size={36} strokeWidth={2.7} />
            Game<span>Hub</span>
          </div>
          {!r.data && (
            <button
              className="boardOpen"
              aria-label="Bảng xếp hạng"
              title="Bảng xếp hạng"
              onClick={() => show("ranking")}
            >
              <Trophy />
              <span>BXH</span>
            </button>
          )}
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
          <Table
            sound={sound}
            beep={beep}
            room={r}
            leave={() => show("leave")}
          />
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
            <Bonus name={name} avatar={avatar} beep={beep} />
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
                      <span className={i > 2 && i !== 4 ? "tag" : "tag live"}>
                        {i > 2 && i !== 4 ? "Sắp ra mắt" : "Chơi ngay"}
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
          {modal === "ranking" ? (
            <Rankings />
          ) : modal === "leave" ? (
            <>
              <h2>Rời phòng?</h2>
              <p>
                {r.data?.state.game === "loto"
                  ? "Nếu rời giữa ván, bạn mất tờ đang chơi và số xu đã mua tờ."
                  : r.data?.state.game === "poker"
                    ? "Rời giữa ván thì bài của bạn bị bỏ và số xu đã cược ở lại pot. Nếu đã tất tay, ván vẫn tính thắng thua."
                    : r.data?.state.game === "blackjack"
                      ? "Khi đã chốt đặt xu, rời bàn vẫn tính thắng thua. Máy sẽ tự chơi phần còn lại."
                      : r.data?.state.game === "dice"
                        ? "Bạn sẽ rời bàn xúc xắc."
                        : "Nếu rời giữa ván Tiến lên, máy chơi thay bạn và bạn bị trừ xu như người về cuối."}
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
              {r.data?.state.game === "poker" ? (
                <PokerRules />
              ) : r.data?.state.game === "blackjack" ? (
                <BlackjackRules mode={r.data.state.bjMode ?? "international"} />
              ) : r.data?.state.game === "loto" ? (
                <LotoRules />
              ) : (
                <>
                  <h3>Tiến lên miền Nam</h3>
                  <Rules />
                  {!r.data && (
                    <>
                      <LotoRules />
                      <BlackjackRules />
                      <PokerRules />
                    </>
                  )}
                </>
              )}
            </>
          ) : modal === "info" ? (
            <>
              <div className="art preview" style={art(index)} />
              <h2>{games[index][0]}</h2>
              <p>
                {games[index][1]} người · {games[index][2]}
              </p>
              {index <= 2 || index === 4 ? (
                <>
                  <button
                    className="primary"
                    onClick={() => {
                      choose(
                        ["cards", "loto", "blackjack", "", "poker"][index],
                      );
                      setBjMode("vn");
                      show("create");
                    }}
                  >
                    Tạo phòng <ArrowRight />
                  </button>
                  {index === 4 ? (
                    <PokerRules />
                  ) : index === 2 ? (
                    <BlackjackRules />
                  ) : index === 1 ? (
                    <LotoRules />
                  ) : (
                    <Rules />
                  )}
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
                if (!localStorage.nickname?.trim()) editProfile(true);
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
                  bjMode,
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
                    <option value="loto">Lô tô</option>
                    <option value="blackjack">Blackjack</option>
                    <option value="poker">Poker</option>
                    <option value="dice">Tung xúc xắc · Chơi thử</option>
                  </select>
                </label>
              )}
              {modal === "create" && game === "blackjack" && (
                <label>
                  Luật chơi
                  <select
                    aria-label="Luật chơi"
                    value={bjMode}
                    onChange={(e) => setBjMode(e.target.value)}
                  >
                    <option value="vn">Xì Dách Việt Nam · 2–7 người</option>
                    <option value="international">
                      Blackjack quốc tế · 1–7 người
                    </option>
                  </select>
                  <small>
                    {bjMode === "vn"
                      ? "Chủ phòng cầm cái trước, sau đó luân phiên."
                      : "Máy cầm cái. Có thể chơi một mình."}
                  </small>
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
              {modal !== "profile" &&
              !editing &&
              localStorage.nickname?.trim() ? (
                <button
                  type="button"
                  className="roomProfile"
                  onClick={() => editProfile(true)}
                >
                  <b>{avatars[avatar]}</b>
                  <strong>{name}</strong>
                  <span>Đổi</span>
                </button>
              ) : (
                <>
                  <label>
                    Tên hiển thị
                    <input
                      autoFocus={editing || modal !== "join"}
                      value={name}
                      required
                      maxLength={20}
                      placeholder="Nhập tên của bạn"
                      onChange={(e) => setName(e.target.value)}
                    />
                  </label>
                  <small>
                    Tên và avatar sẽ hiện trên bảng xếp hạng khi bạn chơi hoặc
                    nhận xu.
                  </small>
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
                </>
              )}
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

createRoot(document.getElementById("root")!).render(<App />);
