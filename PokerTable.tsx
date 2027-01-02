import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Clock3, Coins, Trophy, X } from "lucide-react";
import { Face } from "./Face";
import { avatars } from "./shared";
import { formatCard } from "./blackjack";
import {
  blinds,
  evaluate,
  maxStack,
  pokerLength,
  pokerOptions,
  turnSeconds,
} from "./poker";
import type { Room } from "./connection";
import "./blackjack.css";
import "./poker.css";

const signed = (n: number) => (n > 0 ? "+" + n : String(n));
const tone = (n: number) => (n > 0 ? "positive" : n < 0 ? "negative" : "");
export function PokerRules() {
  return (
    <div className="rules bjRules">
      <h3>Poker Texas Hold’em · 2–9 người</h3>
      <p>
        Mỗi người có 2 lá riêng, cả bàn dùng chung 5 lá. Ai ghép được 5 lá mạnh
        nhất thì ăn pot, hoặc ăn luôn khi mọi người khác bỏ bài.
      </p>
      <p>
        Có 4 vòng cược: trước khi mở bài, sau 3 lá đầu, sau lá thứ 4 và sau lá
        thứ 5. Đến lượt thì Bỏ, Xem, Theo hoặc Tố. Mỗi lượt có {turnSeconds}{" "}
        giây, hết giờ tự Xem nếu không phải trả thêm, còn lại thì bỏ bài.
      </p>
      <p>
        Cược bằng xu trong ví GameHub, cần ít nhất 2 xu và mang tối đa{" "}
        {maxStack} xu mỗi ván. Hai người sau nút D phải đặt trước{" "}
        {blinds.map((b) => b.join("/")).join(", rồi ")} xu, tăng sau mỗi 5 ván.
        Trận có tối đa {pokerLength} ván.
      </p>
      <p>
        Tất tay khi thiếu xu thì chỉ tranh phần pot mình theo được, phần còn lại
        thành pot phụ. Bài bằng nhau thì chia đều.
      </p>
      <p>
        Từ yếu đến mạnh: mậu thầu, đôi, hai đôi, sám cô, sảnh, thùng, cù lũ, tứ
        quý, thùng phá sảnh. Chất bài không phân cao thấp.
      </p>
    </div>
  );
}
function Card({
  c,
  win,
  dim,
  delay = 0,
}: {
  c: number;
  win?: boolean;
  dim?: boolean;
  delay?: number;
}) {
  return (
    <div
      className={"pkCard" + (win ? " win" : dim ? " dim" : "")}
      style={{ "--delay": delay + "ms" } as CSSProperties}
      role="img"
      aria-label={c < 0 ? "Bài úp" : formatCard(c)}
    >
      {c < 0 ? <span className="bjBack">♠</span> : <Face c={c} />}
    </div>
  );
}
export function Poker({
  room: r,
  beep,
}: {
  room: Room;
  beep: (kind: string) => void;
}) {
  const { state: s, offset = 0, hand } = r.data!,
    k = s.pk!,
    me = k.seats[r.id],
    mine = s.players.find((p) => p.id === r.id)!,
    host = s.host === r.id;
  const [now, tick] = useState(Date.now);
  const [target, aim] = useState(0);
  const board = useRef<HTMLDialogElement>(null);
  const result = k.stage === "settled",
    myTurn = !!me && s.active === r.id;
  const o = myTurn ? pokerOptions(k, r.id) : null;
  const amount = o ? Math.max(o.min, Math.min(o.max, target)) : 0;
  const seconds = Math.max(0, Math.ceil((s.deadline - now - offset) / 1000));
  const bets = Object.values(k.seats).reduce((n, v) => n + v.bet, 0);
  // Returned coins and folded bets are already counted in the pots.
  const pot = k.pots.reduce((n, p) => n + p.amount, 0) + bets;
  const cards = me && k.stage !== "funding" ? hand : [];
  const label =
    me && !me.folded && cards.length
      ? (me.label ?? evaluate([...cards, ...k.board]).label)
      : "";
  const active = s.players.find((p) => p.id === s.active);
  const winners = s.players.filter((p) => k.seats[p.id]?.won);
  const called = (id: string) =>
    id === r.id
      ? "Bạn"
      : (s.players.find((p) => p.id === id)?.name ?? "Đã rời");
  const status =
    k.notice ??
    (k.stage === "funding"
      ? "Đang chia ván " + k.number
      : result
        ? winners.length === 1
          ? called(winners[0].id) + " ăn " + k.seats[winners[0].id].won + " xu"
          : k.pots.length > 1
            ? "Chia theo từng pot"
            : "Bằng bài · Chia đều pot"
        : k.stage === "runout"
          ? "Tất tay · Lật bài"
          : myTurn
            ? o!.owe
              ? "Lượt của bạn · Theo " + o!.owe + " xu"
              : "Lượt của bạn"
            : active
              ? "Lượt của " + active.name
              : "");
  const at = s.players.findIndex((p) => p.id === r.id);
  const others = [...s.players.slice(at + 1), ...s.players.slice(0, at)];
  const ordered = [...s.players].sort((a, b) => b.total - a.total);
  // Bets that raise by a share of the pot after calling.
  const share = (x: number) =>
    k.bet + Math.max(k.raise, Math.floor((pot + (o?.owe ?? 0)) * x));
  useEffect(() => {
    const t = setInterval(() => tick(Date.now()), 200);
    return () => clearInterval(t);
  }, []);
  useEffect(() => aim(0), [myTurn, k.bet, k.stage]);
  useEffect(() => {
    if (myTurn) beep("turn");
  }, [myTurn]);
  useEffect(() => {
    if (result && me) beep(mine.delta > 0 ? "win" : "pass");
  }, [result]);
  useEffect(() => {
    if (cards.length && !result) beep("deal");
  }, [k.number, k.board.length, cards.length]);
  const marks = (id: string) => (
    <>
      {id === k.button && (
        <i className="pkMark dealer" title="Nút chia bài">
          D
        </i>
      )}
      {!result && id === k.small && (
        <i className="pkMark" title="Đặt trước mức nhỏ">
          {k.blinds[0]}
        </i>
      )}
      {!result && id === k.big && (
        <i className="pkMark" title="Đặt trước mức lớn">
          {k.blinds[1]}
        </i>
      )}
    </>
  );
  return (
    <div className="bj pk">
      <div className="bjRail">
        <strong>
          <Coins size={18} />
          {(me && !result ? me.stack : mine.coins).toLocaleString("vi-VN")} xu
        </strong>
        <span>
          Ván {k.number || 1}/{pokerLength} · Cược {k.blinds.join("/")}
        </span>
        <button onClick={() => board.current?.showModal()}>
          <Trophy size={16} /> Bảng bàn
        </button>
      </div>
      <div
        className={
          "bjFelt pkFelt" +
          (result ? " shown" : "") +
          (k.pots.length > 1 ? " split" : "")
        }
      >
        <div className="bjPattern" />
        <div className={"pkSeats n" + others.length}>
          {others.map((p, i) => {
            const v = k.seats[p.id],
              turn = p.id === s.active;
            return (
              <div
                key={p.id}
                className={
                  "pkSeat" +
                  (turn ? " turn" : "") +
                  (!v || v.folded ? " out" : "") +
                  (result && v?.won ? " won" : "")
                }
                style={
                  {
                    "--lift": Math.abs(i - (others.length - 1) / 2),
                  } as CSSProperties
                }
              >
                <div className="pkHole">
                  {v && !v.folded && k.stage !== "funding" ? (
                    (v.cards ?? [-1, -1]).map((c, i) => (
                      <Card
                        key={i + "-" + c}
                        c={c}
                        win={result && k.best.includes(c)}
                      />
                    ))
                  ) : (
                    <span className="pkFace">{avatars[p.avatar]}</span>
                  )}
                </div>
                <div className="pkName">
                  <strong>{p.name}</strong>
                  {marks(p.id)}
                </div>
                <div className="pkStack">
                  {!v ? (
                    "Đang xem"
                  ) : result ? (
                    <span className={tone(p.delta)}>{signed(p.delta)} xu</span>
                  ) : (
                    v.stack + " xu"
                  )}
                </div>
                <small>
                  {p.away
                    ? "Mất mạng"
                    : !v
                      ? "Chờ ván sau"
                      : (v.label ?? (v.status || (turn ? "Đang nghĩ" : "")))}
                  {v && v.bet > 0 && <span> {v.bet}</span>}
                </small>
                {turn && (
                  <em
                    style={{
                      width: Math.min(100, (seconds / turnSeconds) * 100) + "%",
                    }}
                  />
                )}
              </div>
            );
          })}
        </div>
        <div className="pkMiddle">
          <div className="pkPot">
            {k.pots.length > 1 && !bets ? (
              k.pots.map((p, i) => (
                <span className="bjPill" key={i}>
                  {i ? "Pot phụ" : "Pot chính"} <strong>{p.amount}</strong>
                  {p.won && <span>{p.won.map(called).join(", ")}</span>}
                </span>
              ))
            ) : (
              <span className="bjPill">
                Pot <strong>{pot} xu</strong>
              </span>
            )}
          </div>
          <div className="pkBoard">
            {Array.from({ length: 5 }, (_, i) =>
              k.board[i] === undefined ? (
                <div className="pkSlot" key={i} />
              ) : (
                <Card
                  key={i + "-" + k.board[i]}
                  c={k.board[i]}
                  delay={i < 3 ? i * 110 : 0}
                  win={result && k.best.includes(k.board[i])}
                  dim={
                    result && !!k.best.length && !k.best.includes(k.board[i])
                  }
                />
              ),
            )}
          </div>
          <div className="bjMessage" role="status">
            {status}
          </div>
        </div>
        <div className={"pkMine" + (me?.folded ? " out" : "")}>
          {cards.length > 0 && (
            <div className="pkOwn">
              {cards.map((c, i) => (
                <Card
                  key={k.number + "-" + c}
                  c={c}
                  delay={i * 90}
                  win={result && k.best.includes(c) && !!me?.won}
                />
              ))}
            </div>
          )}
          <div className="pkInfo">
            <span>Bạn {marks(r.id)}</span>
            <strong>
              {!me
                ? mine.coins < 2
                  ? "Hết xu · Đang xem"
                  : "Chờ ván sau"
                : me.folded
                  ? me.status
                  : label || "Chờ chia bài"}
            </strong>
            {me && !result && me.bet > 0 && <small>Đã cược {me.bet} xu</small>}
            {me && result && (
              <small className={tone(mine.delta)}>
                {signed(mine.delta)} xu
              </small>
            )}
          </div>
        </div>
      </div>
      <div className="bjDock pkDock">
        {o ? (
          <>
            {o.raise && (
              <div className="pkRaise">
                <div className={"bjTimer" + (seconds <= 5 ? " negative" : "")}>
                  <Clock3 size={17} />
                  {seconds}s
                </div>
                <input
                  type="range"
                  aria-label="Số xu muốn tố"
                  min={o.min}
                  max={o.max}
                  value={amount}
                  onChange={(e) => aim(+e.target.value)}
                />
                {[
                  ["½ pot", share(0.5)],
                  ["Pot", share(1)],
                  ["Hết", o.max],
                ].map(([name, n]) => (
                  <button
                    key={name}
                    aria-label={name === "Hết" ? "Chọn hết xu" : "Chọn " + name}
                    onClick={() => aim(+n)}
                  >
                    {name}
                  </button>
                ))}
              </div>
            )}
            <div className="bjRow moves">
              {!o.raise && (
                <div className={"bjTimer" + (seconds <= 5 ? " negative" : "")}>
                  <Clock3 size={17} />
                  {seconds}s
                </div>
              )}
              <button className="stopHand" onClick={() => r.send("fold")}>
                Bỏ bài
              </button>
              <button
                className={o.raise ? "" : "primary"}
                onClick={() => r.send(o.owe ? "call" : "check")}
              >
                {!o.owe
                  ? "Xem"
                  : (o.owe === me!.stack ? "Tất tay " : "Theo ") + o.owe}
              </button>
              {o.raise && (
                <button
                  className="primary"
                  onClick={() => r.send("raise", undefined, { amount })}
                >
                  {amount === o.max ? "Tất tay " : k.bet ? "Tố lên " : "Cược "}
                  {amount}
                </button>
              )}
            </div>
          </>
        ) : result ? (
          <>
            <strong>
              {k.over
                ? "Hết trận · " + ordered[0].name + " dẫn đầu"
                : k.syncing
                  ? "Đang lưu xu…"
                  : "Ván sau trong " + seconds + "s"}
            </strong>
            <div className="bjRow">
              {host && !k.syncing && (
                <button onClick={() => r.send("reset")}>Về phòng chờ</button>
              )}
              {k.over && (
                <button
                  className="primary"
                  onClick={() => board.current?.showModal()}
                >
                  <Trophy /> Tổng kết
                </button>
              )}
            </div>
          </>
        ) : (
          <>
            {active && (
              <div className="bjTimer">
                <Clock3 size={17} />
                {seconds}s
              </div>
            )}
            <strong>
              {!me
                ? "Bạn đang xem ván này"
                : me.folded
                  ? "Bạn đã bỏ bài"
                  : k.stage === "runout" || !me.stack
                    ? "Chờ lật hết bài"
                    : "Chờ đến lượt bạn"}
            </strong>
          </>
        )}
      </div>
      <dialog ref={board} className="bjBoard">
        <section>
          <button
            className="icon close"
            aria-label="Đóng"
            onClick={() => board.current?.close()}
          >
            <X />
          </button>
          <h2>{k.over ? "Tổng kết trận" : "Bảng bàn"}</h2>
          <p>
            Ván {k.number || 1}/{pokerLength} · Xu thắng thua trong trận
          </p>
          {ordered.map((p) => (
            <div className="bjRank" key={p.id}>
              <span>{avatars[p.avatar]}</span>
              <strong>
                {p.name}
                {p.id === r.id ? " (bạn)" : ""}
              </strong>
              <small>{k.seats[p.id]?.label ?? k.seats[p.id]?.status}</small>
              <strong>{signed(p.total)} xu</strong>
            </div>
          ))}
        </section>
      </dialog>
    </div>
  );
}
