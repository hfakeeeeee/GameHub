// Real models for the 3D table: one file, loaded once, and how every cell of
// the board is furnished with them. Authors are listed in CREDITS.md.
import {
  BufferAttribute,
  CanvasTexture,
  Group,
  Mesh,
  MeshStandardMaterial,
  RepeatWrapping,
  Vector2,
  type BufferGeometry,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { cells } from "./tycoon";

// Used for the progress when the server does not tell the size.
const bytes = 6_400_000;
const file = () => import.meta.env.BASE_URL + "tycoon.glb";
// Name, middle on the cell, size, turn in degrees, height above the ground.
type Bit = [
  name: string,
  x: number,
  z: number,
  size: number,
  turn?: number,
  lift?: number,
];
const places: Record<string, Bit[]> = {
  0: [
    ["pave", 0, 0, 1],
    ["khuevan", 0, 0.08, 0.92],
    ["blossom", -0.82, 0.3, 0.62],
    ["blossom", 0.82, 0.3, 0.62, 180],
    ["lantern", -0.72, -0.3, 0.38, 0, 0.3],
    ["lantern", 0.72, -0.3, 0.38, 0, 0.3],
  ],
  1: [
    ["water", 0, 0, 1],
    ["camau", 0.03, -0.02, 0.74],
    ["tree", -0.33, -0.3, 0.36],
    ["boat", -0.3, 0.3, 0.34, 70],
  ],
  2: [
    ["water", 0, 0, 1],
    ["floating", 0, -0.02, 0.96, 80],
    ["floating", 0.04, 0.28, 0.72, 98],
    ["palm", -0.34, -0.3, 0.62],
    ["palm", 0.36, -0.32, 0.52, 90],
  ],
  luck0: [
    ["pave", 0, 0, 1],
    ["hongbao", 0, 0.1, 0.84],
    ["blossom", 0, -0.35, 0.95, 20],
  ],
  station: [
    ["pave", 0, 0, 1],
    ["station", 0, -0.2, 1],
    ["tree", -0.33, 0.3, 0.42],
    ["cyclo", 0.22, 0.34, 0.4, 200],
  ],
  5: [
    ["sand", 0, -0.1, 1, 0, 0.012],
    ["water", 0, 0, 1],
    ["parasol", 0.06, 0.02, 0.5, 20],
    ["palm", -0.32, -0.22, 0.95],
    ["palm", 0.34, -0.3, 0.75, 120],
    ["boat", 0.24, 0.37, 0.3, 80],
  ],
  6: [
    ["grass", 0, 0, 1],
    ["rong", -0.06, -0.1, 0.78],
    ["elephant", 0.27, 0.22, 0.42, -25],
    ["tree", 0.34, -0.32, 0.5],
  ],
  7: [
    ["water", 0, 0, 1],
    ["grass", 0, -0.33, 0.98, 0, 0.012],
    ["pine", -0.32, -0.3, 0.66],
    ["pine", 0.02, -0.36, 0.85, 50],
    ["pine", 0.33, -0.28, 0.58, 100],
    ["boat", 0.05, 0.17, 0.44, 65],
  ],
  8: [["pave", 0, 0, 1]],
  9: [
    ["grass", 0, 0, 1],
    ["church", 0, 0.02, 0.92],
    ["pine", -0.34, -0.3, 0.75],
    ["pine", 0.02, -0.34, 0.66, 60],
    ["blossom", -0.36, 0.34, 0.24],
  ],
  10: [
    ["pave", 0, 0, 1],
    ["pole", 0, -0.1, 1.15],
    ["tree", -0.28, 0.25, 0.55],
  ],
  11: [
    ["dunes", 0, 0, 0.98],
    ["palm", -0.34, 0.3, 0.55, 30],
  ],
  luck1: [
    ["pave", 0, 0, 1],
    ["xam", 0, 0.02, 0.92],
  ],
  14: [
    ["sand", 0, 0, 1],
    ["cham", 0.02, 0, 0.82, 12],
    ["palm", -0.37, -0.3, 0.55],
  ],
  15: [
    ["sand", 0, 0, 1],
    ["ponagar", 0, 0, 0.86],
    ["palm", 0.38, 0.25, 0.62],
    ["palm", -0.38, -0.3, 0.8, 70],
  ],
  16: [
    ["pave", 0, 0, 1],
    ["foodcourt", -0.3, 0, 1.15, 12],
    ["tree", 0.62, -0.3, 1.15, 40],
    ["cyclo", 0.62, 0.32, 0.6, 200],
  ],
  17: [
    ["pave", 0, -0.12, 1, 0, 0.012],
    ["water", 0, 0, 1],
    ["hoian", -0.06, -0.14, 0.74],
    ["lantern", 0.37, -0.02, 0.28, 0, 0.3],
    ["lantern", -0.42, 0.25, 0.22, 0, 0.26],
    ["boat", 0.18, 0.37, 0.36, 88],
  ],
  18: [
    ["grass", 0, 0, 1],
    ["bridge", 0, 0, 0.98],
  ],
  21: [
    ["grass", 0, 0, 1],
    ["tuduc", 0, 0, 0.88],
    ["tree", -0.38, -0.34, 0.4],
  ],
  22: [
    ["water", 0, 0, 1],
    ["karst", -0.12, -0.16, 0.72],
    ["karst", 0.32, -0.2, 0.46, 140],
    ["boat", 0.16, 0.24, 0.42, 60],
  ],
  23: [
    ["terraces", 0, 0, 0.98],
    ["stilt", -0.16, 0.2, 0.44, 15, 0.04],
    ["pine", 0.36, -0.36, 0.3, 0, 0.14],
  ],
  24: [
    ["pave", 0, 0, 1],
    ["cones", 0.1, 0, 1.15, 90],
    ["scooter", -0.78, 0.1, 0.55, 30],
  ],
  25: [
    ["water", 0, 0, 1],
    ["karst", -0.27, -0.22, 0.56, 30],
    ["karst", 0.3, -0.24, 0.44, 200],
    ["junk", 0.07, 0.12, 0.54, -12],
  ],
  27: [
    ["pave", 0, 0, 1],
    ["market", 0, 0, 0.96],
  ],
  29: [
    ["grass", 0, 0, 1],
    ["landmark81", 0, -0.04, 1.75],
    ["tree", -0.32, 0.24, 0.34],
    ["tree", 0.3, 0.26, 0.3, 80],
  ],
  30: [
    ["pave", 0, 0, 1],
    ["blossom", -0.04, -0.14, 1.05],
    ["hongbao", 0.16, 0.3, 0.36],
    ["chung", -0.22, 0.34, 0.26, 20],
  ],
  31: [
    ["water", 0, 0, 1],
    ["thaprua", 0.02, 0, 0.66],
    ["tree", -0.34, -0.3, 0.42],
    ["boat", 0.3, 0.34, 0.24, 40],
  ],
};
export const placeOf = (i: number) =>
  cells[i].kind === "station"
    ? "station"
    : cells[i].kind === "luck"
      ? "luck" + cells[i].deck
      : String(i);
// Model, length, and the turn that makes it look at the camera.
export const figures: [string, number, number][] = [
  ["nonla", 0.5, 0],
  ["scooter", 0.6, 0],
  ["cyclo", 0.64, -Math.PI / 2],
  ["buffalo", 0.66, 0],
  ["chung", 0.42, 0],
  ["rooster", 0.58, 0],
];
const grounds = ["grass", "sand", "pave", "water"];
type Part = { geometry: BufferGeometry; material: MeshStandardMaterial };
let loading: Promise<Kit> | undefined;

export class Kit {
  private parts = new Map<string, Part>();
  water: MeshStandardMaterial;
  constructor() {
    // Small waves: sums of sines that repeat at the edges
    const n = 128,
      c = document.createElement("canvas");
    c.width = c.height = n;
    const g = c.getContext("2d")!,
      p = g.createImageData(n, n),
      k = (Math.PI * 2) / n;
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        let a = 0,
          b = 0;
        for (const [u, v, w, s] of [
          [1, 3, 0.5, 0],
          [3, -2, 0.4, 2],
          [5, 4, 0.22, 1],
          [-7, 6, 0.16, 4],
          [9, 2, 0.12, 3],
        ]) {
          const f = Math.cos((u * x + v * y) * k + s) * w * 0.4;
          a += f * u * 0.3;
          b += f * v * 0.3;
        }
        p.data.set([127 + a * 110, 127 + b * 110, 230, 255], (y * n + x) * 4);
      }
    g.putImageData(p, 0, 0);
    const map = new CanvasTexture(c);
    map.wrapS = map.wrapT = RepeatWrapping;
    this.water = new MeshStandardMaterial({
      color: "#1789a8",
      roughness: 0.08,
      metalness: 0.15,
      normalMap: map,
      normalScale: new Vector2(0.9, 0.9),
    });
  }
  static load(progress?: (part: number) => void): Promise<Kit> {
    return (loading ??= new Promise<Kit>((done, fail) => {
      const loader = new GLTFLoader();
      loader.setMeshoptDecoder(MeshoptDecoder);
      loader.load(
        file(),
        ({ scene }) => {
          const kit = new Kit();
          scene.updateMatrixWorld(true);
          scene.traverse((o) => {
            const m = o as Mesh;
            if (!m.isMesh) return;
            // Packed whole numbers become plain units.
            // Some models share a shape, so each one works on its own copy.
            const geometry = m.geometry.clone(),
              at = geometry.attributes.position,
              list = new Float32Array(at.count * 3);
            for (let i = 0; i < at.count; i++)
              list.set([at.getX(i), at.getY(i), at.getZ(i)], i * 3);
            geometry.setAttribute("position", new BufferAttribute(list, 3));
            geometry.applyMatrix4(m.matrixWorld);
            geometry.computeBoundingSphere();
            geometry.computeBoundingBox();
            const material = m.material as MeshStandardMaterial;
            if (material.map) material.map.anisotropy = 4;
            kit.parts.set(m.name || m.parent!.name, {
              geometry,
              material,
            });
          });
          done(kit);
        },
        (e) => progress?.(Math.min(0.99, e.loaded / (e.total || bytes))),
        fail,
      );
    }).catch((e) => {
      loading = undefined;
      throw e;
    }));
  }
  has(name: string) {
    return this.parts.has(name);
  }
  mesh(name: string, size = 1) {
    const p = this.parts.get(name);
    if (!p) throw new Error("No model " + name);
    const m = new Mesh(p.geometry, p.material);
    m.scale.setScalar(size);
    m.castShadow = m.receiveShadow = true;
    m.name = name;
    return m;
  }
  // A boat of the floating market, full of fruit
  private loaded(size: number) {
    const g = new Group(),
      boat = this.mesh("boat", size),
      fruit = this.mesh("fruit", size * 0.56);
    fruit.rotation.y = Math.PI / 2;
    fruit.position.y = size * 0.045;
    g.add(boat, fruit);
    g.name = "floating";
    return g;
  }
  ground(kind: string, w: number, d: number) {
    if (kind !== "water") {
      const m = this.mesh(kind);
      m.scale.set(w, 0.7, d);
      m.castShadow = false;
      return m;
    }
    const g = new RoundedBoxGeometry(w, 0.044, d, 2, 0.02),
      at = g.attributes.position,
      uv = g.attributes.uv;
    for (let i = 0; i < at.count; i++)
      uv.setXY(i, at.getX(i) * 1.3, at.getZ(i) * 1.3);
    const m = new Mesh(g, this.water);
    m.position.y = 0.022;
    m.receiveShadow = true;
    m.name = "water";
    return m;
  }
  // Everything that stands on one cell.
  place(i: number, w: number, d: number) {
    const out = new Group();
    for (const [name, x, z, size, turn = 0, lift = 0] of places[placeOf(i)]) {
      const flat = grounds.includes(name),
        // A strip of land behind the water
        m = flat
          ? this.ground(name, w, lift ? d * (1 - Math.abs(z) * 2) : d)
          : name === "floating"
            ? this.loaded(size)
            : this.mesh(name, size);
      m.position.x = x;
      m.position.z = flat && lift ? (-d / 2) * Math.abs(z) * 2 : z;
      m.position.y += flat ? lift : lift + 0.04;
      if (!flat) m.rotation.y = (turn * Math.PI) / 180;
      out.add(m);
    }
    return out;
  }
}
// Waiting rooms call this, so the models are ready when the game starts.
export const preload = () => {
  const { connection } = navigator as { connection?: { saveData?: boolean } };
  if (!connection?.saveData) void fetch(file()).catch(() => {});
};
