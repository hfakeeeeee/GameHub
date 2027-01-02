import { useEffect, useState, useRef, type CSSProperties } from "react";
import {
  Plus,
  Hand,
  Split,
  CopyPlus,
  Clock3,
  Coins,
  RotateCcw,
  ChevronRight,
  Trophy,
  X,
  Check,
} from "lucide-react";
import { Face } from "./Face";
import { avatars } from "./shared";
import {
  vnHand,
  score,
  formatCard,
  options,
  minBet,
  matchLength,
} from "./blackjack";
import type { Room } from "./connection";
import "./blackjack.css";

const signed = (n: number) => (n > 0 ? "+" + n : String(n));
function Fan({ cards, hidden = false }: { cards: number[]; hidden?: boolean }) {
  const shown = hidden ? [...cards, -1] : cards;
  return (
    <div className="bjFan" style={{ "--count": shown.length } as CSSProperties}>
      {shown.map((c, i) => (
        <div
          key={i + "-" + c}
          className="bjCard"
          style={
            {
              "--tilt":
                (i - (shown.length - 1) / 2) * Math.min(5, 24 / shown.length) +
                "deg",
              "--delay": i * 65 + "ms",
            } as CSSProperties
          }
          role="img"
          aria-label={c === -1 ? "Bài úp" : formatCard(c)}
        >
          {c < 0 ? <span className="bjBack">♠</span> : <Face c={c} />}
        </div>
      ))}
    </div>
  );
}
function points(cards: number[]) {
  const { soft, total } = score(cards);
  return total + (soft && total < 21 ? " mềm" : "");
}
export function Blackjack({
  room: r,
  beep,
}: {
  room: Room;
  beep: (kind: string) => void;
}) {
  const { state: s, offset = 0 } = r.data!,
    b = s.bj!,
    me = b.seats[r.id],
    host = s.host === r.id;
  const bank = s.players.find((p) => p.id === b.banker),
    vn = !!b.banker,
    isBank = b.banker === r.id;
  const limit = Math.min(me.available, b.limit ?? Infinity);
  const [amount, choose] = useState(
    Math.min(minBet, Math.floor(limit / minBet) * minBet),
  );
  const [now, tick] = useState(Date.now);
  const [selected, select] = useState(r.id);
  const board = useRef<HTMLDialogElement>(null);
  const result = b.stage === "settled",
    bets = b.stage === "bets",
    myTurn = b.stage === "turn" && s.active === r.id;
  const pending = s.players.filter((p) => {
    const h = b.seats[p.id].hands[0];
    return h && h.net === undefined;
  });
  const target = pending.find((p) => p.id === selected) ?? pending[0];
  const watching =
    result && b.seats[selected]
      ? selected
      : isBank && target
        ? target.id
        : r.id;
  const myCards = isBank ? b.dealer : (me.hands[0]?.cards ?? []);
  const enough = score(myCards).total >= 16;
  const player = s.players.find((p) => p.id === watching)!;
  const seat = b.seats[watching],
    mine = s.players.find((p) => p.id === r.id)!;
  const active = s.players.find((p) => p.id === s.active);
  const against = seat.hands[0]?.against;
  const shownDealer = against ?? b.dealer;
  const can = myTurn && !vn ? options(me, me.hands[b.activeHand]) : null;
  const seconds = Math.max(0, Math.ceil((s.deadline - now - offset) / 1000));
  const betting = bets && !isBank && !me.bet && me.available >= minBet;
  const hidden = !vn && (b.stage === "turn" || b.stage === "reveal");
  const ordered = [...s.players].sort((a, c) => c.total - a.total);
  const isNatural =
    !vn && b.dealer.length === 2 && score(b.dealer).total === 21;
  const status =
    b.notice ??
    (b.syncing
      ? "Đang lưu xu…"
      : b.stage === "funding"
        ? "Đang giữ xu…"
        : vn && result
          ? b.over
            ? "Hết trận"
            : !bank
              ? "Cái đã rời bàn"
              : !b.dealer.length
                ? "Ván không chia bài"
                : "Kết quả ván"
          : isBank && bets
            ? "Chờ người chơi đặt xu"
            : vn && myTurn
              ? !enough
                ? "Chưa đủ 16 · Rút thêm"
                : isBank
                  ? pending.length === 1
                    ? "Rút hay xét bài?"
                    : "Chọn ghế để xét bài"
                  : "Rút hay dừng?"
              : result
                ? !b.dealer.length
                  ? "Chưa ai đặt xu"
                  : b.over
                    ? "Hết trận"
                    : isNatural
                      ? "Máy có blackjack"
                      : score(b.dealer).total > 21
                        ? "Máy quá 21"
                        : "Kết quả ván"
                : bets
                  ? betting
                    ? vn
                      ? "Tối đa " + limit + " xu"
                      : "Chọn số xu"
                    : !me.bet
                      ? "Thiếu xu · Đang xem"
                      : "Chờ cả bàn đặt xu"
                  : myTurn
                    ? "Lượt của bạn" +
                      (me.hands.length === 2
                        ? " · Tay " + (b.activeHand + 1)
                        : "")
                    : active
                      ? "Lượt của " + active.name
                      : b.stage === "reveal"
                        ? "Máy lật bài"
                        : "Máy rút bài");
  useEffect(() => {
    if (result) return;
    const t = setInterval(() => tick(Date.now()), 200);
    return () => clearInterval(t);
  }, [result]);
  useEffect(() => {
    if (result) beep(mine.delta > 0 ? "win" : "pass");
    else if (!bets) beep("deal");
  }, [b.stage, b.dealer.length, me.hands.map((h) => h.cards.length).join(",")]);
  return (
    <div className="bj">
      <div className="bjRail">
        <strong>
          <Coins size={18} />
          {me.available.toLocaleString("vi-VN")} xu
        </strong>
        <span>
          Ván {b.number || 1}/{matchLength}
        </span>
        <button onClick={() => board.current?.showModal()}>
          <Trophy size={16} /> Bảng bàn
        </button>
      </div>
      <div className="bjFelt">
        <div className="bjPattern" />
        <div className="bjDealer">
          <div className="bjPill">
            {vn
              ? against
                ? "Cái lúc xét"
                : "Cái · " + (isBank ? "Bạn" : (bank?.name ?? "Đã rời bàn"))
              : "Máy chia bài"}{" "}
            {shownDealer.length > 0 && shownDealer[0] >= 0 && (
              <strong>
                {vn ? vnHand(shownDealer).label : points(b.dealer)}
              </strong>
            )}
          </div>
          {b.dealer.length ? (
            <Fan cards={shownDealer} hidden={hidden} />
          ) : (
            <div className="bjShoe">
              <span className="bjBack">♠</span>
            </div>
          )}
        </div>
        <div className="bjBand">
          <div className="bjSign">
            {vn ? (
              "♦ XÌ DÁCH ♦"
            ) : (
              <>
                ♠ BLACKJACK <span>3 : 2</span> ♠
              </>
            )}
          </div>
          <div className="bjMessage" role="status">
            {status}
          </div>
        </div>
        <div className="bjHands">
          {seat.hands.length ? (
            seat.hands.map((h, i) => (
              <div
                key={i}
                className={
                  "bjHand" +
                  (myTurn && i === b.activeHand ? " playingHand" : "")
                }
              >
                <Fan cards={h.cards} />
                <div className="bjPill">
                  {seat.hands.length > 1 && "T" + (i + 1) + " · "}
                  <strong>
                    {h.cards[0] < 0
                      ? player.name
                      : vn
                        ? vnHand(h.cards).label
                        : points(h.cards)}
                  </strong>
                  {h.net !== undefined ? (
                    <span
                      className={
                        h.net! > 0 ? "positive" : h.net! < 0 ? "negative" : ""
                      }
                    >
                      {h.result} {signed(h.net!)}
                    </span>
                  ) : (
                    <span>
                      {h.bet} xu{h.done ? " ✓" : ""}
                    </span>
                  )}
                </div>
              </div>
            ))
          ) : isBank && bets ? (
            <div className="bjPill">
              Bạn cầm cái · Tối đa {b.limit} mỗi người
            </div>
          ) : bets ? (
            <div className="bjStake">
              <div className="bjToken">{me.bet || amount || "—"}</div>
              <small>
                {me.bet ? "Đã đặt" : betting ? "Xu đã chọn" : "Đang xem"}
              </small>
            </div>
          ) : (
            <div className="bjPill">
              {watching === b.banker ? "Nhà cái" : seat.status}
            </div>
          )}
        </div>
        {s.players.length > 1 && (
          <div className="bjSeats">
            {s.players.map((p) => {
              const v = b.seats[p.id];
              return (
                <button
                  key={p.id}
                  className={
                    (myTurn && isBank ? p === target : p.id === s.active) ||
                    (result && p === player)
                      ? "focusSeat"
                      : ""
                  }
                  disabled={
                    !result && !(myTurn && isBank && pending.includes(p))
                  }
                  onClick={() => select(p.id)}
                >
                  <span>{avatars[p.avatar]}</span>
                  <div>
                    <strong>
                      {p.id === b.banker ? "♛ " : ""}
                      {p === mine ? "Bạn" : p.name}
                    </strong>
                    <small>
                      {p.away
                        ? "Mất mạng"
                        : result
                          ? signed(p.delta)
                          : v.status}
                    </small>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
      <div className="bjDock">
        {result ? (
          <>
            <strong
              className={
                player.delta > 0
                  ? "positive"
                  : player.delta < 0
                    ? "negative"
                    : ""
              }
            >
              {watching === r.id ? "Bạn" : player.name} · {signed(player.delta)}{" "}
              xu
            </strong>
            {b.syncing ? (
              <small>Đang cập nhật ví…</small>
            ) : host ? (
              <div className="bjRow">
                <button onClick={() => r.send("reset")}>Về phòng chờ</button>
                {!b.over ? (
                  <button className="primary" onClick={() => r.send("next")}>
                    Ván tiếp <ChevronRight />
                  </button>
                ) : (
                  <button
                    className="primary"
                    onClick={() => board.current?.showModal()}
                  >
                    <Trophy /> Tổng kết
                  </button>
                )}
              </div>
            ) : (
              <small>Chờ chủ phòng mở ván mới</small>
            )}
          </>
        ) : (
          <>
            {(bets || active) && (
              <div className={"bjTimer" + (seconds <= 5 ? " negative" : "")}>
                <Clock3 size={17} />
                {seconds}s
              </div>
            )}
            {betting ? (
              <div className="bjRow bets">
                <button aria-label="Đặt lại" onClick={() => choose(0)}>
                  <RotateCcw />
                </button>
                {[2, 4, 10, 20].map((n) => (
                  <button
                    key={n}
                    className="chipAdd"
                    disabled={amount + n > limit}
                    onClick={() => choose(amount + n)}
                  >
                    +{n}
                  </button>
                ))}
                <button
                  className="primary"
                  disabled={amount < minBet || amount > limit}
                  onClick={() => r.send("bet", undefined, { amount })}
                >
                  <Check />
                  Đặt {amount}
                </button>
              </div>
            ) : vn && myTurn ? (
              <div className="bjRow moves">
                <button className="primary" onClick={() => r.send("hit")}>
                  <Plus />
                  Rút
                </button>
                {isBank && target && (
                  <button
                    className="inspect"
                    disabled={!enough}
                    onClick={() =>
                      r.send("inspect", undefined, { target: target.id })
                    }
                  >
                    <span>Xét {target.name}</span>
                  </button>
                )}
                {(!isBank || pending.length > 1) && (
                  <button disabled={!enough} onClick={() => r.send("stand")}>
                    {isBank ? "Xét hết" : "Dừng"}
                  </button>
                )}
              </div>
            ) : can ? (
              <div className="bjRow moves">
                <button className="primary" onClick={() => r.send("hit")}>
                  <Plus /> Rút
                </button>
                <button className="stopHand" onClick={() => r.send("stand")}>
                  <Hand /> Dừng
                </button>
                <button disabled={!can.double} onClick={() => r.send("double")}>
                  <CopyPlus /> Gấp đôi
                </button>
                <button disabled={!can.split} onClick={() => r.send("split")}>
                  <Split /> Tách đôi
                </button>
              </div>
            ) : (
              <strong>
                {isBank
                  ? "Bạn cầm cái"
                  : me.bet
                    ? "Đã đặt " + me.bet + " xu"
                    : "Đang xem"}{" "}
                · {me.status}
              </strong>
            )}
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
          <h2>{b.over ? "Tổng kết trận" : "Bảng bàn"}</h2>
          <p>
            Ván {b.number || 1}/{matchLength} · Xu ròng trong trận
          </p>
          {ordered.map((p) => (
            <div className="bjRank" key={p.id}>
              <span>{avatars[p.avatar]}</span>
              <strong>
                {p.name}
                {p.id === r.id ? " (bạn)" : ""}
              </strong>
              <small>{result ? signed(p.delta) : b.seats[p.id].status}</small>
              <strong>{signed(p.total)} xu</strong>
            </div>
          ))}
          <p>
            {result
              ? "Chọn người chơi trên bàn để xem từng tay bài."
              : "Chỉ tính các tay đã xét."}
          </p>
        </section>
      </dialog>
    </div>
  );
}
