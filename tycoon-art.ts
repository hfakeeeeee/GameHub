// The printed board, shared by the 3D table and the flat one.
import { cells, money } from "./tycoon";

export const corner = 2.3;
export const half = (7 + corner * 2) / 2;
export const rim = 0.35;
// Half the width of the railway square and the radius of its corners
export const track = 3.2;
export const bend = 0.8;
export const colors = [
  "#8fce5a",
  "#c98b4b",
  "#4cc3e0",
  "#f2a03d",
  "#c77dea",
  "#ef4f5f",
];
export const teams = [
  "#ff5a5f",
  "#2fd3b0",
  "#ffc93f",
  "#5a95ff",
  "#b57bff",
  "#ff9a4a",
];
// Middle of a cell, clockwise from the bottom right corner.
export function middle(i: number) {
  const k = i >> 3,
    j = i & 7;
  let x = half - (j ? corner + j - 0.5 : corner / 2),
    z = half - corner / 2;
  for (let n = 0; n < k; n++) [x, z] = [-z, x];
  return [x, z];
}
// Width and depth of a cell on the board.
export const span = (i: number) =>
  i & 7 ? ((i >> 3) & 1 ? [corner, 1] : [1, corner]) : [corner, corner];
// Landmarks stand on the far side, so they never hide the name of a cell.
const ahead = (i: number, by: number) => {
  const [x, z] = middle(i);
  return [
    [x, z + by],
    [x + by, z],
    [x, z + by],
    [x - by, z],
  ][i >> 3];
};
const land = (i: number) => cells[i].kind === "land";
export function stand(i: number) {
  const [x, z] = middle(i);
  return i & 7 ? ahead(i, land(i) ? -0.69 : -0.42) : [x, z - 0.38];
}
// Width and depth of the ground under a landmark.
export const ground = (i: number) => {
  if (!(i & 7)) return [2.2, 1.5];
  const d = land(i) ? 0.88 : 1.4;
  return (i >> 3) & 1 ? [d, 0.95] : [0.95, d];
};
export function lane(i: number) {
  const [x, z] = middle(i);
  return i & 7 ? ahead(i, 0.76) : [x, z + 0.47];
}
// The four plots of a land cell, between the landmark and its name: in a row,
// or two by two on the sides, so every front faces the camera.
export const plot = (i: number, k: number) => {
  const [x, z] = ahead(i, 0.08);
  return (i >> 3) & 1
    ? [x + ((k % 2) - 0.5) * 0.28, z + (k > 1 ? -0.24 : 0.22)]
    : [x + (k - 1.5) * 0.235, z];
};
// The middle of them, for the hotel
export const yard = (i: number) => ahead(i, (i >> 3) & 1 ? 0.01 : 0.08);
export function cellAt(x: number, z: number) {
  for (let i = 0; i < 32; i++) {
    const [a, b] = middle(i),
      [w, d] = span(i);
    if (Math.abs(x - a) <= w / 2 && Math.abs(z - b) <= d / 2) return i;
  }
  return -1;
}
function drum(c: CanvasRenderingContext2D, u: number) {
  // The bronze drum: a star with 14 rays, rings and flying birds.
  const ring = (r: number, w: number, color: string) => {
    c.beginPath();
    c.arc(0, 0, r * u, 0, 7);
    c.lineWidth = w * u;
    c.strokeStyle = color;
    c.stroke();
  };
  const g = c.createRadialGradient(0, 0, 0, 0, 0, 3.1 * u);
  g.addColorStop(0, "#d79b3e");
  g.addColorStop(0.55, "#9c5a22");
  g.addColorStop(1, "#6d2b18");
  c.fillStyle = g;
  c.beginPath();
  c.arc(0, 0, 3.05 * u, 0, 7);
  c.fill();
  for (const r of [0.86, 1.0, 1.32, 1.42, 2.02, 2.12, 2.5, 2.62, 3.0])
    ring(r, 0.025, "#f6cf73");
  c.fillStyle = "#f9d77e";
  c.beginPath();
  for (let i = 0; i < 28; i++) {
    const a = (i * Math.PI) / 14,
      r = (i % 2 ? 0.26 : 0.8) * u;
    c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  c.fill();
  for (let i = 0; i < 40; i++) {
    c.save();
    c.rotate((i * Math.PI) / 20);
    c.fillRect(1.08 * u, -0.02 * u, 0.17 * u, 0.04 * u);
    c.beginPath();
    c.arc(2.31 * u, 0, 0.07 * u, 0, 7);
    c.lineWidth = 0.02 * u;
    c.strokeStyle = "#f6cf73";
    c.stroke();
    c.beginPath();
    c.moveTo(2.66 * u, -0.09 * u);
    c.lineTo(2.95 * u, 0);
    c.lineTo(2.66 * u, 0.09 * u);
    c.fill();
    c.restore();
  }
  for (let i = 0; i < 12; i++) {
    c.save();
    c.rotate((i * Math.PI) / 6);
    c.translate(0, -1.72 * u);
    c.scale(u, u);
    c.beginPath();
    c.moveTo(-0.42, 0.04);
    c.quadraticCurveTo(-0.18, -0.08, 0, 0);
    c.lineTo(-0.1, -0.22);
    c.quadraticCurveTo(0.14, -0.2, 0.16, -0.02);
    c.quadraticCurveTo(0.3, -0.06, 0.44, 0.05);
    c.quadraticCurveTo(0.2, 0.06, 0.1, 0.1);
    c.lineTo(-0.02, 0.24);
    c.lineTo(-0.06, 0.1);
    c.quadraticCurveTo(-0.2, 0.08, -0.42, 0.04);
    c.fill();
    c.restore();
  }
}
export function paint(canvas: HTMLCanvasElement, pixels: number) {
  canvas.width = canvas.height = pixels;
  const c = canvas.getContext("2d")!,
    u = pixels / ((half + rim) * 2);
  const all = half + rim;
  c.scale(1, 1);
  c.translate(pixels / 2, pixels / 2);
  // Lacquer with a gold edge
  const wood = c.createRadialGradient(0, 0, u, 0, 0, all * 1.4 * u);
  wood.addColorStop(0, "#a3211f");
  wood.addColorStop(1, "#5c0f16");
  c.fillStyle = wood;
  c.fillRect(-all * u, -all * u, all * 2 * u, all * 2 * u);
  c.strokeStyle = "#f2c35a";
  c.lineWidth = 0.05 * u;
  c.strokeRect(
    -(half + 0.17) * u,
    -(half + 0.17) * u,
    (half + 0.17) * 2 * u,
    (half + 0.17) * 2 * u,
  );
  // Clouds in the corners of the middle
  const inner = half - corner;
  c.strokeStyle = "#e6a94a88";
  c.lineWidth = 0.04 * u;
  for (let q = 0; q < 4; q++) {
    c.save();
    c.rotate((q * Math.PI) / 2);
    for (const [x, y, r] of [
      [2.45, 2.45, 0.22],
      [2.12, 2.56, 0.15],
      [2.56, 2.12, 0.15],
    ])
      for (const k of [1, 0.62, 0.28]) {
        c.beginPath();
        c.arc(x * u, y * u, r * k * u, 0.6, 6);
        c.stroke();
      }
    c.restore();
  }
  c.strokeStyle = "#f2c35a";
  c.strokeRect(-inner * u, -inner * u, inner * 2 * u, inner * 2 * u);
  // The railway around the drum
  const line = (w: number, color: string, dash: number[] = []) => {
    const q = track - 0.002;
    c.beginPath();
    c.roundRect(-q * u, -q * u, q * 2 * u, q * 2 * u, bend * u);
    c.lineWidth = w * u;
    c.strokeStyle = color;
    c.setLineDash(dash.map((v) => v * u));
    c.stroke();
  };
  line(0.36, "#7d6a58");
  line(0.3, "#9b8672", [0.02, 0.03]);
  line(0.25, "#4a2f20", [0.05, 0.075]);
  line(0.16, "#d9dde2");
  line(0.12, "#7d6a58");
  line(0.12, "#4a2f20", [0.05, 0.075]);
  c.setLineDash([]);
  drum(c, u * 0.88);
  const write = (
    text: string,
    x: number,
    y: number,
    size: number,
    wide: number,
    color: string,
    weight = 900,
  ) => {
    c.fillStyle = color;
    c.textAlign = "center";
    c.textBaseline = "middle";
    let px = size * u;
    c.font = `${weight} ${px}px "Nunito Variable", sans-serif`;
    const w = c.measureText(text).width;
    if (w > wide * u) {
      px *= (wide * u) / w;
      c.font = `${weight} ${px}px "Nunito Variable", sans-serif`;
    }
    c.fillText(text, x * u, y * u);
  };
  // Two balanced lines for long names
  const lines = (name: string) => {
    const words = name.split(" ");
    if (words.length < 2 || name.length < 7) return [name];
    let best = [name],
      low = 99;
    for (let i = 1; i < words.length; i++) {
      const two = [words.slice(0, i).join(" "), words.slice(i).join(" ")],
        long = Math.max(...two.map((v) => v.length));
      if (long < low) [best, low] = [two, long];
    }
    return best;
  };
  cells.forEach((cell, i) => {
    const [x, z] = middle(i),
      [w, d] = span(i),
      tint = cell.group === undefined ? "" : colors[cell.group];
    const left = (x - w / 2 + 0.025) * u,
      top = (z - d / 2 + 0.025) * u;
    c.beginPath();
    c.roundRect(left, top, (w - 0.05) * u, (d - 0.05) * u, 0.06 * u);
    c.fillStyle =
      cell.kind === "station"
        ? "#dfe7ee"
        : cell.kind === "luck"
          ? cell.deck
            ? "#f3dfae"
            : "#f9c9b4"
          : cell.kind === "tax"
            ? "#ddd3ea"
            : i & 7
              ? "#fff6df"
              : "#f6d98b";
    c.fill();
    const [lx, lz] = lane(i);
    if (tint) {
      // The region's colour under the landmark and the plots
      const side = (i >> 3) & 1,
        deep = corner / 2 + 0.37;
      c.save();
      c.clip();
      c.fillStyle = tint;
      if (side)
        c.fillRect(
          (i >> 3 === 3 ? x - 0.37 : x - corner / 2) * u,
          top,
          deep * u,
          d * u,
        );
      else c.fillRect(left, top, w * u, deep * u);
      c.restore();
      c.strokeStyle = "#ffffff99";
      c.lineWidth = 0.012 * u;
      c.fillStyle = "#00000014";
      for (let k = 0; k < 4; k++) {
        const [px, pz] = plot(i, k),
          [pw, pd] = side ? [0.25, 0.42] : [0.205, 0.56];
        c.beginPath();
        c.roundRect(
          (px - pw / 2) * u,
          (pz - pd / 2) * u,
          pw * u,
          pd * u,
          0.03 * u,
        );
        c.fill();
        c.stroke();
      }
    }
    if (i & 7) {
      const wide = (i >> 3) & 1 ? 0.76 : 0.88,
        text = lines(cell.name),
        sizePx = 0.2;
      const shift = cell.price ? -0.12 : 0;
      text.forEach((t, k) =>
        write(
          t,
          lx,
          lz + shift + (k - (text.length - 1) / 2) * 0.21,
          sizePx,
          wide,
          "#3a1a14",
        ),
      );
      if (cell.price)
        write(money(cell.price), lx, lz + 0.26, 0.18, wide, "#a3211f");
    } else write(cell.name, x, z + 0.95, 0.26, 2, "#7a1518");
  });
}
