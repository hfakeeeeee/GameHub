import { useEffect, useRef, useState, type CSSProperties } from "react";
import { cells, hotel, size, walkTime, type Happening } from "./tycoon";
import {
  cellAt,
  half,
  lane,
  middle,
  paint,
  rim,
  span,
  stand,
  teams,
} from "./tycoon-art";
import type { Look, TycoonScene } from "./tycoon-scene";
import { Die } from "./HorseBoard";
import "./tycoon.css";

export type Stage = Pick<
  TycoonScene,
  "play" | "win" | "home" | "watchCell" | "ambience"
>;
// One picture from the sheet: 0 to 31 are cells, then pieces and houses.
export const Pic = ({
  n,
  className = "",
}: {
  n: number;
  className?: string;
}) => (
  <i
    className={"tyPic " + className}
    aria-hidden
    style={
      {
        "--x": ((n % 8) / 7) * 100 + "%",
        "--y": ((n >> 3) / 4) * 100 + "%",
        backgroundImage: `url(${import.meta.env.BASE_URL}tycoon.webp)`,
      } as CSSProperties
    }
  />
);
export const piecePic = 32;
const all = (half + rim) * 2;
const put = ([x, z]: number[], w: number, h = w) => ({
  left: ((x - w / 2) / all + 0.5) * 100 + "%",
  top: ((z - h / 2) / all + 0.5) * 100 + "%",
  width: (w / all) * 100 + "%",
  height: (h / all) * 100 + "%",
});
// Walks cell by cell when the piece moves ahead.
function useSteps(at: number) {
  const [now, go] = useState(at);
  useEffect(() => {
    if (now === at) return;
    const far = (at - now + size) % size;
    const t = setTimeout(
      () => go(far > 12 ? at : (now + 1) % size),
      far > 12 ? 0 : walkTime(1),
    );
    return () => clearTimeout(t);
  }, [now, at]);
  return now;
}
function Token({ look, id }: { look: Look; id: string }) {
  const me = look.seats.find((v) => v.id === id)!,
    at = useSteps(me.at),
    mates = look.seats.filter((v) => v.at === me.at && !v.out),
    k = mates.indexOf(me),
    [x, z] = lane(at),
    near = at === me.at && mates.length > 1;
  return (
    <span
      className="tyToken"
      style={{
        ...put(
          near ? [x + ((k % 3) - 1) * 0.36, z + (k > 2 ? 0.25 : -0.1)] : [x, z],
          0.72,
        ),
        background: teams[me.piece],
      }}
    >
      <Pic n={piecePic + me.piece} />
    </span>
  );
}
// The same board seen from above, without 3D.
export function FlatBoard({
  look,
  dice,
  chosen = -1,
  onPick,
  crop,
}: {
  look: Look;
  dice?: number[];
  chosen?: number;
  onPick?: (cell: number) => void;
  // Middle of a part to enlarge, and how many times.
  crop?: [number, number];
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const draw = () => ref.current && paint(ref.current, 1280);
    draw();
    document.fonts
      ?.load('900 30px "Nunito Variable"', "Vịnh Hạ Long ở Đà Lạt tỉ ũ ễ")
      .then(draw, () => {});
  }, []);
  // Stay on the board when enlarging a cell near its edge. Pictures are
  // wider than high, so they may move further up and down.
  const zoom =
    crop &&
    middle(crop[0]).map((v, axis) => {
      const edge = (all / 2) * (1 - 1 / (crop[1] * (axis ? 1.28 : 1)));
      return Math.max(-edge, Math.min(edge, v));
    });
  return (
    <div className="tyFlat">
      <div
        className="tySheet"
        style={
          zoom && {
            transform: `scale(${crop[1]}) translate(${(-zoom[0] / all) * 100}%, ${(-zoom[1] / all) * 100}%)`,
          }
        }
        onClick={(e) => {
          const b = e.currentTarget.getBoundingClientRect();
          onPick?.(
            cellAt(
              ((e.clientX - b.left) / b.width - 0.5) * all,
              ((e.clientY - b.top) / b.height - 0.5) * all,
            ),
          );
        }}
      >
        <canvas ref={ref} />
        {cells.map((_, i) => {
          const o = look.own[i],
            [w, h] = span(i),
            who = o && look.seats.find((v) => v.id === o.id)!.piece;
          return (
            <div key={i}>
              <span className="tySpot" style={put(stand(i), i & 7 ? 0.9 : 1.3)}>
                <Pic n={i} />
              </span>
              {o && (
                <span
                  className="tyOwner"
                  style={{ ...put(middle(i), w, h), borderColor: teams[who] }}
                >
                  {o.level > 0 && (
                    <b style={{ background: teams[who] }}>
                      {o.level === hotel ? "★" : o.level}
                    </b>
                  )}
                </span>
              )}
            </div>
          );
        })}
        {chosen >= 0 && (
          <span
            className="tyChosen"
            style={put(middle(chosen), ...(span(chosen) as [number, number]))}
          />
        )}
        {look.seats.map(
          (s) => !s.out && <Token key={s.id} look={look} id={s.id} />,
        )}
        {dice && dice[0] > 0 && (
          <div className="tyDice" key={dice.join() + dice.length}>
            {dice.map((n, i) => (
              <Die key={i} n={n} rolling />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
export function TycoonBoard({
  look,
  dice,
  chosen,
  flat,
  stage,
  onPick,
  onFail,
  onFree,
  calm,
}: {
  look: Look;
  dice: number[];
  chosen: number;
  flat: boolean;
  calm: boolean;
  stage: { current: Stage | null };
  onPick: (cell: number) => void;
  onFail: () => void;
  onFree: (yes: boolean) => void;
}) {
  const host = useRef<HTMLDivElement>(null),
    scene = useRef<TycoonScene>(null),
    pick = useRef(onPick),
    latest = useRef({ look, dice, chosen });
  const [ready, done] = useState(false),
    [loaded, part] = useState(0);
  pick.current = onPick;
  latest.current = { look, dice, chosen };
  useEffect(() => {
    if (flat) return;
    let gone = false;
    import("./tycoon-scene")
      .then(({ TycoonScene }) => {
        if (gone) return;
        const s = new TycoonScene(
          host.current!,
          {
            pick: (c) => pick.current(c),
            fail: onFail,
            free: onFree,
            load: part,
          },
          calm,
        );
        scene.current = stage.current = s;
        s.look(latest.current.look);
        s.dices(latest.current.dice);
        s.select(latest.current.chosen);
        s.ambience(true);
        done(true);
      })
      .catch(() => !gone && onFail());
    return () => {
      gone = true;
      scene.current?.dispose();
      scene.current = stage.current = null;
      done(false);
      part(0);
    };
  }, [flat]);
  useEffect(() => scene.current?.look(look), [look]);
  useEffect(() => scene.current?.select(chosen), [chosen]);
  return (
    <>
      <div ref={host} className="tyHost" hidden={flat} />
      {!flat && ready && loaded < 1 && (
        <p className="tyLoad" role="status">
          Đang dựng cảnh 3D
          <progress value={loaded} />
        </p>
      )}
      {(flat || !ready) && (
        <FlatBoard look={look} dice={dice} chosen={chosen} onPick={onPick} />
      )}
    </>
  );
}
export type { Happening, Look };
