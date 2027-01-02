import { useState, useEffect } from "react";
import { Trophy, RefreshCw, Coins } from "lucide-react";
import { ask } from "./Bonus";
import { avatars, boards, type Standing, type Board } from "./shared";
import "./ranking.css";

export function Rankings() {
  const [board, choose] = useState<Board>("all");
  const [rev, reload] = useState(0);
  const [rows, set] = useState<Standing[]>();
  const [error, fail] = useState("");
  useEffect(() => {
    let active = true;
    set(undefined);
    fail("");
    void ask("ranking", { board }).then((r) => {
      if (!active) return;
      if (r.ranking) set(r.ranking);
      else fail(r.error ?? "Không thể tải bảng xếp hạng.");
    });
    return () => {
      active = false;
    };
  }, [board, rev]);
  const me = rows?.find((r) => r.mine);
  return (
    <div className="standings">
      <h2>
        <Trophy /> Bảng xếp hạng
      </h2>
      <div className="tabs" aria-label="Chọn bảng xếp hạng">
        {(Object.keys(boards) as Board[]).map((k) => (
          <button
            key={k}
            className={k === board ? "selected" : ""}
            aria-pressed={k === board}
            onClick={() => choose(k)}
          >
            {boards[k]}
          </button>
        ))}
      </div>
      <small>
        {board === "all"
          ? "Xu đang có trong ví, tính cả điểm danh và mua khung."
          : board === "memory"
            ? "Xu đã nhận từ Lật hình Tết, không tính điểm danh."
            : "Tổng xu thắng trừ xu thua qua tất cả các phòng."}
      </small>
      <div className="myRank">
        <div>
          <small>Hạng của bạn</small>
          <strong>
            {me
              ? "#" + me.rank + " · " + me.coins + " xu"
              : rows
                ? "Chưa xếp hạng"
                : "—"}
          </strong>
        </div>
        <button
          className="icon"
          aria-label="Tải lại bảng xếp hạng"
          disabled={!rows && !error}
          onClick={() => reload(rev + 1)}
        >
          <RefreshCw />
        </button>
      </div>
      <div className="rankList" aria-live="polite">
        {error ? (
          <p role="alert">{error}</p>
        ) : !rows ? (
          <p>Đang tải…</p>
        ) : !rows.length ? (
          <p>Chưa có người chơi được xếp hạng.</p>
        ) : (
          rows.slice(0, 20).map((r, i) => (
            <div key={i} className={"rankItem" + (r.mine ? " self" : "")}>
              <span>{["🥇", "🥈", "🥉"][r.rank - 1] ?? "#" + r.rank}</span>
              <b>{avatars[r.avatar]}</b>
              <strong>
                {r.nickname}
                {r.mine ? " (bạn)" : ""}
              </strong>
              <span>
                {r.coins.toLocaleString("vi-VN")} <Coins size={16} />
              </span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
