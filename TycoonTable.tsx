import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  ArrowLeftRight,
  Box,
  Building2,
  Clock3,
  Dices,
  Map as MapIcon,
  Maximize,
  X,
} from "lucide-react";
import {
  buildCost,
  canBuild,
  cells,
  decks,
  hotel,
  inGroup,
  jamCell,
  jamFee,
  lasts,
  lengths,
  money,
  owned,
  pieces,
  regions,
  rent,
  rents,
  resale,
  startCash,
  tradable,
  tycoonStake,
  whole,
  worth,
  type Happening,
  type Trade,
  type Tycoon,
} from "./tycoon";
import { colors, teams } from "./tycoon-art";
import { Pic, piecePic, TycoonBoard, type Stage } from "./TycoonBoard";
import type { Room } from "./connection";
import "./blackjack.css";

// What is on screen. It trails the real game while events are replayed.
type Shown = Pick<Tycoon, "seats" | "own" | "dice">;
const real = (t: Tycoon): Shown => ({
  seats: t.seats,
  own: t.own,
  dice: t.dice,
});
function after(v: Shown, e: Happening): Shown {
  const seats = { ...v.seats },
    own = { ...v.own };
  const pay = (id: string, n: number) =>
    (seats[id] = { ...seats[id], cash: seats[id].cash + n });
  if (e.kind === "dice") return { ...v, dice: [...e.dice] };
  if (e.kind === "walk")
    seats[e.id] = { ...seats[e.id], at: (e.from + e.steps + 32) % 32 };
  if (e.kind === "jam") seats[e.id] = { ...seats[e.id], at: jamCell, jam: 3 };
  if (e.kind === "free") seats[e.id] = { ...seats[e.id], jam: 0 };
  if (e.kind === "gain") pay(e.id, e.amount);
  if (e.kind === "pay") {
    pay(e.id, -e.amount);
    if (e.to) pay(e.to, e.amount);
  }
  if (e.kind === "buy") {
    pay(e.id, -cells[e.cell].price!);
    own[e.cell] = { id: e.id, level: 0 };
  }
  if (e.kind === "build") {
    pay(e.id, -(e.level - (own[e.cell]?.level ?? 0)) * buildCost(e.cell));
    own[e.cell] = { id: e.id, level: e.level };
  }
  if (e.kind === "sell") {
    if (e.level < 0) {
      pay(e.id, cells[e.cell].price! / 2);
      delete own[e.cell];
    } else {
      pay(e.id, buildCost(e.cell) / 2);
      own[e.cell] = { id: e.id, level: e.level };
    }
  }
  if (e.kind === "trade") {
    pay(e.id, -e.cash);
    pay(e.to, e.cash);
    for (const c of e.give) own[c] = { ...own[c], id: e.to };
    for (const c of e.get) own[c] = { ...own[c], id: e.id };
  }
  if (e.kind === "out") {
    seats[e.id] = { ...seats[e.id], out: 1, cash: 0 };
    for (const c in own) if (own[c].id === e.id) delete own[c];
  }
  return { seats, own, dice: v.dice };
}
const sounds: Partial<Record<Happening["kind"], string>> = {
  dice: "dice",
  walk: "steps",
  jam: "pass",
  free: "win",
  pay: "pay",
  gain: "coin",
  buy: "coin",
  build: "build",
  sell: "pay",
  card: "deal",
  trade: "coin",
  out: "pass",
};
function useReplay(t: Tycoon, calm: boolean, cue: (e: Happening) => void) {
  const [shown, show] = useState(() => real(t)),
    [now, play] = useState<Happening | null>(null);
  const truth = useRef(t),
    seen = useRef(t.seq),
    queue = useRef<Happening[]>([]),
    timer = useRef<ReturnType<typeof setTimeout>>(undefined),
    hear = useRef(cue);
  truth.current = t;
  hear.current = cue;
  const next = () => {
    const e = queue.current.shift();
    if (!e) {
      timer.current = undefined;
      play(null);
      show(real(truth.current));
      return;
    }
    play(e);
    hear.current(e);
    show((v) => after(v, e));
    timer.current = setTimeout(
      next,
      calm && e.kind !== "card" ? Math.min(600, lasts(e)) : lasts(e),
    );
  };
  useEffect(() => {
    const fresh = t.events.filter((e) => e.seq > seen.current),
      lost = t.seq > seen.current && fresh[0]?.seq !== seen.current + 1;
    seen.current = t.seq;
    queue.current.push(...fresh);
    // Back from another tab: skip to the present.
    if (lost || queue.current.length > 18) {
      queue.current = [];
      clearTimeout(timer.current);
      next();
    } else if (!timer.current) next();
  }, [t]);
  useEffect(() => () => clearTimeout(timer.current), []);
  return { shown, now, busy: !!now };
}
const Land = ({ n }: { n: number }) => (
  <span className="tyLand">
    <i
      style={{
        background:
          cells[n].group === undefined ? "#dfe7ee" : colors[cells[n].group!],
      }}
    />
    {cells[n].name}
  </span>
);
// Everything about one cell, large enough to read on a phone.
function CellInfo({
  n,
  v,
  owner,
  children,
}: {
  n: number;
  v: Shown;
  owner: string;
  children?: ReactNode;
}) {
  const c = cells[n],
    o = v.own[n],
    t = v as Tycoon,
    full = whole(t, n),
    list = c.kind === "land" ? rents(n) : [];
  const text: Partial<Record<typeof c.kind, string>> = {
    start: "Đi qua hoặc dừng ở đây đều lĩnh 200tr.",
    jam: "Chỉ ghé chơi thì không sao. Bị kẹt thì cần ra đôi, trả 50tr hoặc dùng thẻ.",
    rest: "Nghỉ chân uống trà đá, không mất gì.",
    fine: "Tới đây là bị đưa thẳng vào Kẹt xe.",
    luck: c.deck
      ? "Rút một quẻ. Hên xui."
      : "Mở một bao lì xì. Thường là được tiền.",
    tax: `Trả ${money(c.price ?? 0)} cho ngân hàng.`,
    station: "Tiền vé tăng gấp đôi theo mỗi ga chủ có thêm.",
  };
  return (
    <div className="tyInfo">
      <Pic n={n} />
      <div>
        <h3>{c.name}</h3>
        <small>
          {c.group !== undefined ? regions[c.group] : ""}
          {c.group !== undefined ? " · " : ""}
          {c.price && c.kind !== "tax"
            ? o
              ? "Của " + owner
              : "Giá " + money(c.price)
            : ""}
        </small>
      </div>
      {c.kind === "land" ? (
        <ul>
          {["Đất", "1 nhà", "2 nhà", "3 nhà", "4 nhà", "Khách sạn"].map(
            (name, i) => (
              <li key={name} className={o?.level === i ? "on" : ""}>
                <small>{name}</small>
                <strong>{money(list[i] * (full ? 2 : 1))}</strong>
              </li>
            ),
          )}
        </ul>
      ) : c.kind === "station" ? (
        <ul className="four">
          {[1, 2, 3, 4].map((k) => (
            <li key={k} className={o && rent(t, n) === 25 * 2 ** k ? "on" : ""}>
              <small>{k} ga</small>
              <strong>{money(25 * 2 ** k)}</strong>
            </li>
          ))}
        </ul>
      ) : null}
      <p>
        {c.kind === "land"
          ? `Mỗi nhà ${money(buildCost(n))}. ${full ? "Đủ vùng nên tiền thuê đã gấp đôi." : "Đủ 3 ô " + regions[c.group!] + " thì tiền thuê gấp đôi."}`
          : text[c.kind]}
      </p>
      {children}
    </div>
  );
}
function Drawer({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return (
    <div
      className="shade"
      onClick={(e) => e.target === e.currentTarget && close()}
    >
      <section
        ref={ref}
        className="drawer tyDrawer"
        role="dialog"
        aria-label={title}
        tabIndex={-1}
        onKeyDown={(e) => e.key === "Escape" && close()}
      >
        <div className="line">
          <h3>{title}</h3>
          <button className="icon" aria-label="Đóng" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </section>
    </div>
  );
}
function Deal({
  t,
  me,
  people,
  send,
}: {
  t: Tycoon;
  me: string;
  people: { id: string; name: string }[];
  send: (v: Omit<Trade, "from" | "to"> & { target: string }) => void;
}) {
  const [to, choose] = useState(
    () => (people.find((p) => tradable(t, p.id).length) ?? people[0])?.id ?? "",
  );
  const [give, setGive] = useState<number[]>([]),
    [get, setGet] = useState<number[]>([]),
    [cash, setCash] = useState(0);
  const low = -t.seats[to].cash,
    high = t.seats[me].cash;
  const pay = (n: number) => setCash(Math.max(low, Math.min(high, cash + n)));
  const other = people.find((p) => p.id === to)!.name;
  const lands = (
    id: string,
    list: number[],
    set: (v: number[]) => void,
    label: string,
  ) => (
    <fieldset>
      <legend>{label}</legend>
      <div className="tyChips">
        {tradable(t, id).map((c) => (
          <button
            key={c}
            aria-pressed={list.includes(c)}
            disabled={!list.includes(c) && list.length === 8}
            onClick={() =>
              set(list.includes(c) ? list.filter((v) => v !== c) : [...list, c])
            }
          >
            <Land n={c} />
          </button>
        ))}
        {!tradable(t, id).length && <p>Chưa có ô nào trao đổi được.</p>}
      </div>
    </fieldset>
  );
  return (
    <div className="tyDeal">
      <div className="tyChips" role="group" aria-label="Đổi với ai">
        {people.map((p) => (
          <button
            key={p.id}
            aria-pressed={p.id === to}
            onClick={() => {
              choose(p.id);
              setGet([]);
              setCash(0);
            }}
          >
            {p.name}
          </button>
        ))}
      </div>
      {lands(to, get, setGet, "Bạn nhận từ " + other)}
      {lands(me, give, setGive, "Bạn đưa")}
      <div className="tyCash">
        <button aria-label="Bớt 50 triệu" onClick={() => pay(-50)}>
          −50
        </button>
        <button aria-label="Bớt 10 triệu" onClick={() => pay(-10)}>
          −10
        </button>
        <output>
          <small>
            {cash < 0 ? other + " trả thêm" : cash ? "Bạn trả thêm" : "Tiền"}
          </small>
          <strong>{money(Math.abs(cash))}</strong>
        </output>
        <button aria-label="Thêm 10 triệu" onClick={() => pay(10)}>
          +10
        </button>
        <button aria-label="Thêm 50 triệu" onClick={() => pay(50)}>
          +50
        </button>
      </div>
      <button
        className="primary"
        disabled={!give.length && !get.length}
        onClick={() => send({ target: to, give, get, cash })}
      >
        Gửi đề nghị
      </button>
      <p>Đất đã xây nhà thì không trao đổi được. Mỗi lượt đề nghị 2 lần.</p>
    </div>
  );
}

export function TycoonGame({
  room: r,
  beep,
  onEnd,
}: {
  room: Room;
  beep: (kind: string, count?: number) => void;
  onEnd: () => void;
}) {
  const { state: s, offset = 0 } = r.data!,
    t = s.ty!;
  const [clock, tick] = useState(Date.now);
  const calm = useMemo(
    () => matchMedia("(prefers-reduced-motion: reduce)").matches,
    [],
  );
  const [flat, flatten] = useState(localStorage.tycoonFlat === "1"),
    [loose, loosen] = useState(false),
    [chosen, choose] = useState(-1),
    [panel, open] = useState<"" | "book" | "deal">("");
  const stage = useRef<Stage>(null);
  const [sent, mark] = useState(-1);
  const waiting = sent === s.version;
  const act = (action: string, data?: Record<string, unknown>) => {
    if (waiting) return;
    mark(s.version);
    r.send(action, undefined, data);
  };
  const { shown, now, busy } = useReplay(t, calm, (e) => {
    stage.current?.play(e);
    const kind = sounds[e.kind];
    if (kind) beep(kind, e.kind === "walk" ? Math.abs(e.steps) : 1);
  });
  const name = (id: string) =>
    id === r.id ? "Bạn" : (s.players.find((p) => p.id === id)?.name ?? "");
  const me = shown.seats[r.id],
    playing = s.phase === "playing",
    actor = t.stage === "trade" ? (t.trade?.to ?? "") : s.active,
    ready = playing && !busy,
    mine = ready && s.active === r.id,
    asked = ready && t.stage === "trade" && t.trade!.to === r.id,
    at = t.seats[s.active]?.at ?? 0;
  useEffect(() => {
    const k = setInterval(() => tick(Date.now()), 250);
    return () => clearInterval(k);
  }, []);
  const look = useMemo(
    () => ({
      seats: s.players.map((p) => ({
        id: p.id,
        piece: shown.seats[p.id].piece,
        at: shown.seats[p.id].at,
        out: !!shown.seats[p.id].out,
      })),
      own: shown.own,
    }),
    [shown],
  );
  useEffect(() => {
    if (mine || asked) beep("turn");
    if (ready && t.stage === "roll") stage.current?.home();
  }, [ready, mine, asked, t.stage]);
  // An open drawer about an old turn only gets in the way.
  useEffect(() => {
    if (panel === "deal" && !(mine && t.stage === "roll")) open("");
  }, [mine, t.stage]);
  useEffect(() => {
    if (!mine || t.stage !== "debt") return;
    open("book");
    return () => open((v) => (v === "book" ? "" : v));
  }, [mine, t.stage]);
  useEffect(() => {
    if (playing || busy) return;
    open("");
    choose(-1);
    beep("win");
    stage.current?.win(s.winner);
    const k = setTimeout(onEnd, calm ? 1800 : 5200);
    return () => clearTimeout(k);
  }, [playing, busy]);
  const seconds = Math.max(0, Math.ceil((s.deadline - clock - offset) / 1000)),
    left = Math.max(0, Math.ceil((t.ends - clock - offset) / 1000));
  const jammed = mine && t.stage === "roll" && t.seats[r.id].jam > 0;
  const many = mine && t.stage === "build" ? canBuild(t, at) : 0;
  const card = now?.kind === "card" ? decks[now.deck][now.card] : null;
  const who = now ? name(now.id) : "";
  const status = !playing
    ? name(s.winner) + " thắng!"
    : now
      ? now.kind === "dice"
        ? `${who} tung được ${now.dice.join(" + ")}`
        : now.kind === "walk"
          ? now.steps < 0
            ? `${who} lùi ${-now.steps} ô`
            : `${who} đi ${now.steps} ô`
          : now.kind === "jam"
            ? `${who} bị kẹt xe`
            : now.kind === "free"
              ? `${who} thoát kẹt xe`
              : now.kind === "gain"
                ? `${who} nhận ${money(now.amount)}`
                : now.kind === "pay"
                  ? `${who} trả ${now.to ? (now.to === r.id ? "bạn" : name(now.to)) : "ngân hàng"} ${money(now.amount)}`
                  : now.kind === "buy"
                    ? `${who} mua ${cells[now.cell].name}`
                    : now.kind === "build"
                      ? now.level === hotel
                        ? `${who} xây khách sạn ở ${cells[now.cell].name}`
                        : `${who} có ${now.level} nhà ở ${cells[now.cell].name}`
                      : now.kind === "sell"
                        ? `${who} bán ${now.level < 0 ? "" : "nhà ở "}${cells[now.cell].name}`
                        : now.kind === "card"
                          ? `${who} ${now.deck ? "xin xăm" : "mở lì xì"}`
                          : now.kind === "trade"
                            ? `${who} và ${name(now.to)} đã trao đổi`
                            : `${who} phá sản`
      : asked
        ? name(t.trade!.from) + " muốn trao đổi"
        : mine
          ? t.stage === "buy"
            ? "Mua " + cells[at].name + "?"
            : t.stage === "build"
              ? "Xây ở " + cells[at].name + "?"
              : t.stage === "debt"
                ? "Cần bán bớt tài sản"
                : t.stage === "trade"
                  ? "Chờ " + name(t.trade!.to) + " trả lời"
                  : jammed
                    ? "Bạn đang kẹt xe"
                    : t.doubles
                      ? "Ra đôi, tung thêm"
                      : "Lượt của bạn"
          : t.stage === "trade"
            ? `${name(t.trade!.from)} trao đổi với ${name(t.trade!.to)}`
            : "Lượt của " + name(s.active);
  const why = now && (now.kind === "pay" || now.kind === "gain") ? now.why : "";
  const debt = t.debt;
  const hint = why
    ? why
    : debt && mine
      ? `${debt.why}: thiếu ${money(debt.amount - t.seats[r.id].cash)}`
      : mine && t.stage === "buy"
        ? `Giá ${money(cells[at].price!)}. Tiền thuê ${money(cells[at].kind === "station" ? 50 : rents(at)[0])}`
        : mine && t.stage === "build"
          ? t.own[at].level === 4
            ? `Khách sạn ${money(buildCost(at))}. Tiền thuê ${money(rents(at)[hotel] * (whole(t, at) ? 2 : 1))}`
            : `Mỗi nhà ${money(buildCost(at))}. Đang có ${t.own[at].level} nhà`
          : jammed
            ? `Ra đôi là thoát. Còn ${t.seats[r.id].jam} lần tung`
            : "";
  const picture = now
    ? "cell" in now
      ? now.cell
      : -1
    : mine && (t.stage === "buy" || t.stage === "build")
      ? at
      : -1;
  const swap = () => {
    localStorage.tycoonFlat = flat ? "0" : "1";
    loosen(false);
    flatten(!flat);
  };
  const offer = asked ? t.trade! : null;
  const people = s.players.filter((p) => p.id !== r.id && !t.seats[p.id].out);
  const canSell = mine && (t.stage === "debt" || t.stage === "roll");
  const lands = owned(t, r.id);
  const sellButton = (n: number) => (
    <button
      disabled={waiting || !canSell}
      onClick={() => act("sell", { cell: n })}
    >
      Bán {t.own[n].level ? "1 nhà" : "đất"} +{money(resale(t, n))}
    </button>
  );
  return (
    <>
      <div className="bj ty">
        <div className="tyField">
          <TycoonBoard
            look={look}
            dice={shown.dice}
            chosen={chosen}
            flat={flat}
            calm={calm}
            stage={stage}
            onPick={(c) => choose(c === chosen ? -1 : c)}
            onFail={() => flatten(true)}
            onFree={loosen}
          />
          <div className="tyView">
            {!flat && loose && (
              <button
                className="icon"
                aria-label="Xem toàn bàn"
                title="Xem toàn bàn"
                onClick={() => stage.current?.home()}
              >
                <Maximize />
              </button>
            )}
            <button
              className="icon tyMode"
              aria-label={flat ? "Xem 3D" : "Xem phẳng"}
              title={flat ? "Xem 3D" : "Xem phẳng"}
              onClick={swap}
            >
              {flat ? <Box /> : "2D"}
            </button>
          </div>
          {card && (
            <div className={"tyCard deck" + (now as { deck: number }).deck}>
              <Pic n={(now as { deck: number }).deck ? 13 : 3} />
              <strong>{card.title}</strong>
              <span>{card.text}</span>
              {card.cash && (
                <b>
                  {card.cash > 0 ? "+" : ""}
                  {money(card.cash)}
                </b>
              )}
            </div>
          )}
          {chosen >= 0 && !card && (
            <div
              className="tyPeek"
              role="dialog"
              aria-label={cells[chosen].name}
            >
              <button
                className="icon"
                aria-label="Đóng thông tin ô"
                onClick={() => choose(-1)}
              >
                <X />
              </button>
              <CellInfo
                n={chosen}
                v={shown}
                owner={shown.own[chosen] ? name(shown.own[chosen].id) : ""}
              />
            </div>
          )}
        </div>
        <div className="tyPanel">
          <div className="tyPlayers">
            {s.players.map((p) => {
              const v = shown.seats[p.id];
              return (
                <div
                  key={p.id}
                  className={
                    "tyPlayer" +
                    (p.id === s.active && playing ? " turn" : "") +
                    (v.out ? " out" : "")
                  }
                  style={{ borderColor: teams[v.piece] }}
                  title={pieces[v.piece]}
                >
                  <Pic n={piecePic + v.piece} />
                  <div>
                    <strong>{p.id === r.id ? "Bạn" : p.name}</strong>
                    <small>
                      {v.out
                        ? "Phá sản"
                        : p.away
                          ? "Mất mạng"
                          : v.jam
                            ? "Kẹt xe"
                            : owned(shown as Tycoon, p.id).length + " ô đất"}
                    </small>
                  </div>
                  <b key={v.cash}>{money(v.cash)}</b>
                </div>
              );
            })}
          </div>
          <div className="tyTurn">
            {picture >= 0 && <Pic n={picture} />}
            <div>
              <strong role="status">{status}</strong>
              {offer ? (
                <div className="tyOffer">
                  <span>
                    Bạn nhận{" "}
                    {offer.give.map((c) => (
                      <Land key={c} n={c} />
                    ))}
                    {offer.cash > 0 && <b>{money(offer.cash)}</b>}
                    {!offer.give.length && offer.cash <= 0 && "không gì cả"}
                  </span>
                  <span>
                    Bạn đưa{" "}
                    {offer.get.map((c) => (
                      <Land key={c} n={c} />
                    ))}
                    {offer.cash < 0 && <b>{money(-offer.cash)}</b>}
                    {!offer.get.length && offer.cash >= 0 && "không gì cả"}
                  </span>
                </div>
              ) : (
                hint && <small>{hint}</small>
              )}
              <small>
                {ready && actor === r.id ? (
                  <span className={seconds <= 5 ? "negative" : ""}>
                    <Clock3 size={14} /> {seconds}s, hết giờ máy chọn
                  </span>
                ) : !playing ? (
                  money(worth(t, s.winner)) + " tài sản"
                ) : left ? (
                  `Vòng ${t.turns} · còn ${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`
                ) : (
                  "Vòng cuối"
                )}
              </small>
            </div>
          </div>
          <div className="tyActions">
            {!playing && !busy ? (
              <button className="primary" onClick={onEnd}>
                Xem kết quả
              </button>
            ) : asked ? (
              <>
                <button
                  disabled={waiting}
                  onClick={() => act("answer", { yes: false })}
                >
                  Từ chối
                </button>
                <button
                  className="primary"
                  disabled={waiting}
                  onClick={() => act("answer", { yes: true })}
                >
                  Đồng ý
                </button>
              </>
            ) : mine && t.stage === "trade" ? (
              <button
                disabled={waiting}
                onClick={() => act("answer", { yes: false })}
              >
                Rút lại
              </button>
            ) : mine && t.stage === "buy" ? (
              <>
                <button
                  disabled={waiting}
                  onClick={() => act("buy", { yes: false })}
                >
                  Bỏ qua
                </button>
                <button
                  className="primary"
                  disabled={waiting}
                  onClick={() => act("buy", { yes: true })}
                >
                  Mua {money(cells[at].price!)}
                </button>
              </>
            ) : mine && t.stage === "build" ? (
              <>
                <button
                  disabled={waiting}
                  onClick={() => act("build", { count: 0 })}
                >
                  Không
                </button>
                {Array.from({ length: many }, (_, i) => (
                  <button
                    key={i}
                    className="primary"
                    disabled={waiting}
                    onClick={() => act("build", { count: i + 1 })}
                  >
                    {t.own[at].level === 4 ? (
                      <>
                        <Building2 /> Khách sạn
                      </>
                    ) : (
                      `+${i + 1} nhà`
                    )}{" "}
                    <small>{money((i + 1) * buildCost(at))}</small>
                  </button>
                ))}
              </>
            ) : mine && t.stage === "debt" ? (
              <button className="primary" onClick={() => open("book")}>
                Chọn đất để bán
              </button>
            ) : (
              <>
                <button aria-label="Sổ đất" onClick={() => open("book")}>
                  <MapIcon /> <span>Sổ đất</span>
                </button>
                {jammed ? (
                  <button
                    disabled={
                      waiting ||
                      (!t.seats[r.id].passes && t.seats[r.id].cash < jamFee)
                    }
                    onClick={() =>
                      act("exit", {
                        how: t.seats[r.id].passes ? "pass" : "fee",
                      })
                    }
                  >
                    {t.seats[r.id].passes ? "Dùng thẻ" : "Trả " + money(jamFee)}
                  </button>
                ) : (
                  <button
                    aria-label="Trao đổi"
                    disabled={
                      !mine || t.stage !== "roll" || t.offers > 1 || waiting
                    }
                    onClick={() => open("deal")}
                  >
                    <ArrowLeftRight /> <span>Trao đổi</span>
                  </button>
                )}
                <button
                  className="primary"
                  disabled={!mine || t.stage !== "roll" || waiting}
                  onClick={() => act("roll")}
                >
                  <Dices /> Tung xúc xắc
                </button>
              </>
            )}
          </div>
        </div>
      </div>
      {panel === "deal" && mine && !!people.length && (
        <Drawer title="Trao đổi đất" close={() => open("")}>
          <Deal
            t={t}
            me={r.id}
            people={people}
            send={(v) => {
              act("offer", v);
              open("");
            }}
          />
        </Drawer>
      )}
      {panel === "book" && (
        <Drawer title="Sổ đất" close={() => open("")}>
          <button className="tySwap" onClick={swap}>
            <Box /> Xem bàn {flat ? "3D" : "phẳng"}
          </button>
          {debt && mine && (
            <p role="status">
              {debt.why}: cần {money(debt.amount)}, bạn có{" "}
              {money(t.seats[r.id].cash)}. Bán lại cho ngân hàng bằng nửa giá.
            </p>
          )}
          {!!lands.length && me && !me.out && (
            <div className="tyMine">
              {lands.map((n) => (
                <div key={n}>
                  <Pic n={n} />
                  <div>
                    <strong>{cells[n].name}</strong>
                    <small>
                      Thuê {money(rent(t, n))}
                      {t.own[n].level
                        ? t.own[n].level === hotel
                          ? " · Khách sạn"
                          : ` · ${t.own[n].level} nhà`
                        : ""}
                    </small>
                  </div>
                  {sellButton(n)}
                </div>
              ))}
            </div>
          )}
          {[...regions.map((_, g) => inGroup(g)), [4, 12, 20, 28]].map(
            (list, g) => (
              <div className="tyRegion" key={g}>
                <h4>{regions[g] ?? "Nhà ga"}</h4>
                {list.map((n) => {
                  const o = shown.own[n];
                  return (
                    <button
                      key={n}
                      onClick={() => {
                        choose(n);
                        open("");
                      }}
                    >
                      <Land n={n} />
                      <small
                        style={{
                          color: o ? teams[shown.seats[o.id].piece] : undefined,
                        }}
                      >
                        {o ? name(o.id) : money(cells[n].price!)}
                      </small>
                    </button>
                  );
                })}
              </div>
            ),
          )}
        </Drawer>
      )}
    </>
  );
}
export function TycoonSettings({ room: r }: { room: Room }) {
  const s = r.data!.state;
  // Fetch the models while the room waits.
  useEffect(() => void import("./tycoon-kit").then((v) => v.preload()), []);
  return (
    <>
      <label className="line">
        Thời gian chơi
        <select
          disabled={s.host !== r.id}
          value={s.minutes ?? 25}
          onChange={(e) =>
            r.send("minutes", undefined, { count: +e.target.value })
          }
        >
          {lengths.map((n) => (
            <option key={n} value={n}>
              Khoảng {n} phút
            </option>
          ))}
        </select>
      </label>
      <small>
        <a
          href={import.meta.env.BASE_URL + "credits.html"}
          target="_blank"
          rel="noreferrer"
        >
          Tác giả mô hình 3D
        </a>
      </small>
    </>
  );
}
export const tycoonStakes = (bots: boolean) =>
  bots
    ? "Có máy chơi cùng nên không tính xu."
    : `Người thứ nhì trả ${tycoonStake} xu cho người nhất, mỗi hạng sau trả thêm ${tycoonStake} xu. Tiền trong bàn (${money(startCash)}) chỉ dùng trong ván.`;
