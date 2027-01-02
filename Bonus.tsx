import { useCallback, useEffect, useRef, useState } from "react";
import {
  CalendarCheck,
  Check,
  Coins,
  LayoutGrid,
  RotateCcw,
  X,
} from "lucide-react";
import { guestKey } from "./connection";
import { checkinCoins, dailyCap, goals, pairs } from "./shared";
import type { Reply } from "./solo";
import type { Wallet } from "./profiles";
import "./bonus.css";

export async function ask(
  action: string,
  extra: Record<string, unknown> = {},
): Promise<Reply> {
  const offline: Reply = { error: "Không kết nối được. Hãy thử lại." };
  if (!window.isSecureContext)
    return { error: "Mở trang bằng HTTPS để dùng ví xu." };
  try {
    const base = (import.meta.env.VITE_ROOM_URL || "").replace(/^ws/, "http");
    // Plain text keeps this a simple request, without a preflight per card.
    const res = await fetch(base + "/solo", {
      method: "POST",
      body: JSON.stringify({ ...extra, action, guest: guestKey() }),
      signal: AbortSignal.timeout(12000),
    });
    return res.ok ? ((await res.json()) as Reply) : offline;
  } catch {
    return offline;
  }
}
const names = [
  "Bánh chưng",
  "Lì xì",
  "Hoa đào",
  "Hoa mai",
  "Dưa hấu",
  "Lồng đèn",
  "Pháo hoa",
  "Quất",
];
const emoji = ["", "🧧", "🌸", "", "🍉", "🏮", "🎆", "🍊"];
export function Picture({ symbol }: { symbol: number }) {
  if (symbol === 3)
    return (
      <svg viewBox="0 0 40 40" aria-hidden>
        {[0, 72, 144, 216, 288].map((a) => (
          <circle
            key={a}
            cx="20"
            cy="11"
            r="8"
            fill="#ffc81f"
            stroke="#e39a00"
            transform={`rotate(${a} 20 20)`}
          />
        ))}
        <circle cx="20" cy="20" r="4.5" fill="#d9600f" />
      </svg>
    );
  if (symbol) return <span aria-hidden>{emoji[symbol]}</span>;
  return (
    <svg viewBox="0 0 40 40" aria-hidden>
      <rect x="4" y="4" width="32" height="32" rx="4" fill="#2f8f4e" />
      <path d="M4 12 12 4M4 36 36 4M28 36l8-8" stroke="#53b56f" />
      <path
        d="M14 4v32M26 4v32M4 14h32M4 26h32"
        stroke="#e8c66a"
        strokeWidth="2.4"
      />
    </svg>
  );
}
const size = pairs * 2;
function Memory({
  paid,
  beep,
}: {
  paid: (wallet: Wallet) => void;
  beep: (kind: string) => void;
}) {
  const [game, begin] = useState("");
  const [seen, show] = useState<Record<number, number>>({});
  const [found, keep] = useState<number[]>([]);
  const [done, finish] = useState<NonNullable<Reply["flip"]>["done"]>();
  const [late, warn] = useState(false);
  const [added, setAdded] = useState(0);
  const [error, fail] = useState("");
  const [now, tick] = useState(0);
  const started = useRef(0);
  const first = useRef<number | null>(null);
  // One request at a time. Cards cannot be turned while two are compared.
  const busy = useRef(false);
  const live = useRef(true);
  const start = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    const r = await ask("start");
    busy.current = false;
    if (!live.current) return;
    if (!r.game) return fail(r.error ?? "Chưa mở được ván.");
    fail("");
    started.current = 0;
    first.current = null;
    show({});
    keep([]);
    finish(undefined);
    warn(false);
    begin(r.game);
  }, []);
  useEffect(() => {
    live.current = true;
    void start();
    const id = setInterval(() => tick(Date.now()), 200);
    return () => {
      live.current = false;
      clearInterval(id);
    };
  }, []);
  async function turn(card: number) {
    if (busy.current || done || !game || card in seen) return;
    busy.current = true;
    started.current ||= Date.now();
    const r = await ask("flip", { game, card });
    if (!live.current) return;
    const f = r.flip;
    if (!f) {
      busy.current = false;
      return fail(r.error ?? "Hãy thử lại.");
    }
    fail("");
    show((v) => ({ ...v, [card]: f.symbol }));
    const other = first.current;
    if (f.match === null || other === null) {
      first.current = card;
      busy.current = false;
      return;
    }
    first.current = null;
    if (f.match) {
      keep((v) => [...v, other, card]);
      beep(f.done ? "win" : "play");
      if (f.done) {
        finish(f.done);
        if (r.wallet) paid(r.wallet);
        else warn(f.done.coins > 0);
        if (r.wallet) setAdded(r.wallet.added);
      }
    } else {
      await new Promise((r) => setTimeout(r, 650));
      if (!live.current) return;
      show((v) => {
        const { [card]: _a, [other]: _b, ...rest } = v;
        return rest;
      });
    }
    busy.current = false;
  }
  const time = done
    ? done.seconds
    : started.current
      ? Math.max(0, Math.floor((now - started.current) / 1000))
      : 0;
  return (
    <div className="memory">
      <h2>Lật hình Tết</h2>
      <p>
        Tìm đủ {pairs} cặp. Trong {goals[0]} giây được 3 xu, {goals[1]} giây
        được 2 xu, {goals[2]} giây được 1 xu.
      </p>
      <div className="memoryBar">
        <strong>{time}s</strong>
        <span>
          {found.length / 2}/{pairs} cặp
        </span>
      </div>
      <div className="cards">
        {Array.from({ length: size }, (_, i) => {
          const up = i in seen;
          return (
            <button
              key={i}
              className={(up ? "up" : "") + (found.includes(i) ? " found" : "")}
              aria-label={
                "Thẻ " + (i + 1) + (up ? ": " + names[seen[i]] : ", đang úp")
              }
              onClick={() => void turn(i)}
            >
              {up ? <Picture symbol={seen[i]} /> : <i aria-hidden>Tết</i>}
            </button>
          );
        })}
      </div>
      <p role="status" className="memoryEnd">
        {error ||
          (!done
            ? "Giờ tính từ lúc lật thẻ đầu tiên."
            : late
              ? "Xong trong " + done.seconds + " giây! Xu sẽ được cộng sau."
              : added
                ? "Xong trong " + done.seconds + " giây! +" + added + " xu"
                : done.coins
                  ? "Xong trong " +
                    done.seconds +
                    " giây! Hôm nay bạn đã nhận đủ " +
                    dailyCap +
                    " xu."
                  : "Xong trong " +
                    done.seconds +
                    " giây. Nhanh hơn chút nữa!")}
      </p>
      <button className={done ? "primary" : ""} onClick={() => void start()}>
        <RotateCcw /> {done ? "Chơi lại" : "Ván mới"}
      </button>
    </div>
  );
}
export function Bonus({
  name,
  avatar,
  beep,
}: {
  name: string;
  avatar: number;
  beep: (kind: string) => void;
}) {
  const [wallet, set] = useState<Wallet>();
  const [error, fail] = useState("");
  const [busy, wait] = useState(false);
  const [playing, play] = useState(false);
  const modal = useRef<HTMLDialogElement>(null);
  const load = async (action: "wallet" | "checkin") => {
    wait(true);
    const r = await ask(action, { name, avatar });
    wait(false);
    if (r.wallet) set(r.wallet);
    fail(r.error ?? "");
  };
  useEffect(() => void load("wallet"), []);
  useEffect(() => {
    if (playing) modal.current?.showModal();
  }, [playing]);
  return (
    <section className="bonus">
      <div className="bonusCoins">
        <Coins size={30} />
        <div>
          <strong>{wallet ? wallet.coins + " xu" : "… xu"}</strong>
          <small role="status" className={error ? "walletError" : undefined}>
            {error || "Dùng chung cho mọi trò, mở khung avatar"}
          </small>
        </div>
      </div>
      {error && !wallet ? (
        <button disabled={busy} onClick={() => void load("wallet")}>
          <RotateCcw /> Thử lại
        </button>
      ) : (
        <button
          disabled={busy || !wallet || wallet.checkin > 0}
          onClick={() => void load("checkin")}
        >
          {wallet?.checkin ? <Check /> : <CalendarCheck />}
          {wallet?.checkin
            ? "Đã điểm danh hôm nay"
            : "Điểm danh +" + checkinCoins + " xu"}
        </button>
      )}
      <button className="primary" onClick={() => play(true)}>
        <LayoutGrid /> Lật hình Tết
        <small>
          {wallet?.memory ?? 0}/{dailyCap} xu hôm nay
        </small>
      </button>
      {playing && (
        <dialog ref={modal} className="memoryBox" onClose={() => play(false)}>
          <section>
            <button
              className="icon close"
              aria-label="Đóng"
              onClick={() => play(false)}
            >
              <X />
            </button>
            <Memory paid={set} beep={beep} />
          </section>
        </dialog>
      )}
    </section>
  );
}
