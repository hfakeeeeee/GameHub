// The 3D table. Loaded only when a game of Cờ tỉ phú opens.
import {
  AdditiveBlending,
  Box3,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  MeshStandardMaterial,
  NeutralToneMapping,
  PMREMGenerator,
  MOUSE,
  PCFShadowMap,
  PerspectiveCamera,
  Plane,
  PlaneGeometry,
  Points,
  PointsMaterial,
  Quaternion,
  Raycaster,
  Scene as World,
  Shape,
  ShapeGeometry,
  Path,
  Sphere,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  TOUCH,
  Vector2,
  Vector3,
  WebGLRenderer,
  type Material,
  type Object3D,
} from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import {
  buildTime,
  cells,
  hotel,
  money,
  size,
  walkTime,
  type Happening,
} from "./tycoon";
import {
  bend,
  cellAt,
  ground,
  half,
  lane,
  middle,
  paint,
  plot,
  rim,
  span,
  stand,
  teams,
  track,
  yard,
} from "./tycoon-art";
import { model } from "./tycoon-models";
import { figures, Kit, placeOf } from "./tycoon-kit";

export type Look = {
  seats: { id: string; piece: number; at: number; out: boolean }[];
  own: Record<number, { id: string; level: number }>;
};
type Tween = {
  from: number;
  ms: number;
  step: (t: number) => void;
  done?: () => void;
};
const bounce = (t: number) => {
  // Goes a little too far and comes back.
  const c = 1.9;
  return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2;
};
const smooth = (t: number) => t * t * (3 - 2 * t);
const drop = (t: number) =>
  t < 0.6 ? 1 - (t / 0.6) ** 2 : Math.sin(((t - 0.6) / 0.4) * Math.PI) * 0.16;
// The simple shapes, for devices that cannot load the real models
const scaleOf = (i: number) => (i & 7 ? 0.9 : 1.15);
const tall = (i: number) => (i & 7 ? 1.22 : 1);
// The drum stands this high above the board.
const deck = 0.2;
// Point and direction on the railway after a distance
const straight = (track - bend) * 2,
  arc = (Math.PI / 2) * bend,
  loop = (straight + arc) * 4;
function rail(s: number) {
  s = ((s % loop) + loop) % loop;
  const leg = Math.floor(s / (straight + arc)),
    d = s - leg * (straight + arc);
  // Along the near side to the left, then around like the pieces
  let x = track - bend - Math.min(d, straight),
    z = track,
    turn = -Math.PI / 2;
  if (d > straight) {
    const a = (d - straight) / bend;
    x -= Math.sin(a) * bend;
    z -= (1 - Math.cos(a)) * bend;
    turn -= a;
  }
  for (let k = 0; k < leg; k++) {
    [x, z] = [-z, x];
    turn -= Math.PI / 2;
  }
  return { x, z, turn };
}
// A soft round spot for smoke, dust and light
function glow() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!,
    p = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  p.addColorStop(0, "#ffffffff");
  p.addColorStop(0.4, "#ffffff90");
  p.addColorStop(1, "#ffffff00");
  g.fillStyle = p;
  g.fillRect(0, 0, 64, 64);
  return new CanvasTexture(c);
}
// Lacquered wood for the side of the board
function wood() {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 64;
  const g = c.getContext("2d")!;
  g.fillStyle = "#6a2314";
  g.fillRect(0, 0, 1024, 64);
  for (let i = 0; i < 90; i++) {
    g.strokeStyle = i % 3 ? "#3e120a55" : "#a34a2866";
    g.lineWidth = 0.6 + (i % 4) * 0.5;
    g.beginPath();
    const y = (i * 37) % 64;
    g.moveTo(0, y);
    for (let x = 0; x <= 1024; x += 64)
      g.lineTo(x, y + Math.sin(x / 90 + i) * 2.4);
    g.stroke();
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}
function face(n: number) {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  g.fillStyle = "#fffaf0";
  g.fillRect(0, 0, 128, 128);
  g.fillStyle = n === 1 || n === 4 ? "#d3202c" : "#1d2336";
  const spots: [number, number][] = [
    [[1, 1]],
    [
      [0, 0],
      [2, 2],
    ],
    [
      [0, 0],
      [1, 1],
      [2, 2],
    ],
    [
      [0, 0],
      [2, 0],
      [0, 2],
      [2, 2],
    ],
    [
      [0, 0],
      [2, 0],
      [1, 1],
      [0, 2],
      [2, 2],
    ],
    [
      [0, 0],
      [2, 0],
      [0, 1],
      [2, 1],
      [0, 2],
      [2, 2],
    ],
  ][n - 1] as [number, number][];
  for (const [x, y] of spots) {
    g.beginPath();
    g.arc(32 + x * 32, 32 + y * 32, n === 1 ? 19 : 13, 0, 7);
    g.fill();
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}
const X = new Vector3(1, 0, 0),
  Y = new Vector3(0, 1, 0),
  Z = new Vector3(0, 0, 1);
const turnUp = (n: number) =>
  new Quaternion().setFromAxisAngle(
    n === 2 || n === 5 ? Z : X,
    [0, 0, Math.PI / 2, -Math.PI / 2, Math.PI / 2, -Math.PI / 2, Math.PI][n],
  );

export class TycoonScene {
  private renderer: WebGLRenderer;
  private world = new World();
  private camera = new PerspectiveCamera(32, 1, 0.5, 90);
  private controls: OrbitControls;
  private sun = new DirectionalLight("#fff0d8", 2.9);
  private solid = new MeshLambertMaterial({ vertexColors: true });
  private marks: Group[] = [];
  private flags: Group[] = [];
  private kit: Kit | null = null;
  // Small movements that never stop: boats, smoke, the train.
  private life: ((t: number, gap: number) => void)[] = [];
  private soft = glow();
  private stage = new Group();
  private near = { cell: -1, until: 0 };
  private frames: Mesh[] = [];
  private homes: Group[] = [];
  private tokens = new Map<string, Group>();
  private dice: Mesh[] = [];
  private petals: Mesh[] = [];
  private ring: Mesh;
  private teamPaint: MeshStandardMaterial[];
  private tweens: Tween[] = [];
  private busy = new Set<string>();
  private view: Look = { seats: [], own: {} };
  private frame = 0;
  private until = 0;
  private last = 0;
  private slow: number[] = [];
  private settled = Infinity;
  private level = 0;
  private fit = 20;
  private mid = 0;
  private tilt = 0.95;
  private lean = 0.95;
  private small = false;
  private free = false;
  private focus = -1;
  private chosen = -1;
  private gone = false;
  private watch: ResizeObserver;
  private down = { x: 0, y: 0, at: 0 };

  constructor(
    private host: HTMLElement,
    private on: {
      pick: (cell: number) => void;
      fail: () => void;
      // The player turned the table by hand, or went back.
      free: (yes: boolean) => void;
      // How much of the models has arrived, 1 when they are on the table.
      load?: (part: number) => void;
    },
    private calm: boolean,
  ) {
    const r = (this.renderer = new WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
    }));
    r.shadowMap.enabled = true;
    r.shadowMap.type = PCFShadowMap;
    r.shadowMap.autoUpdate = false;
    r.toneMapping = NeutralToneMapping;
    r.toneMappingExposure = 1.12;
    r.localClippingEnabled = true;
    const room = new PMREMGenerator(r);
    this.world.environment = room.fromScene(
      new RoomEnvironment(),
      0.04,
    ).texture;
    this.world.environmentIntensity = 0.55;
    room.dispose();
    r.domElement.className = "tyCanvas";
    r.domElement.setAttribute("aria-hidden", "true");
    host.appendChild(r.domElement);
    const all = (half + rim) * 2;
    const sheet = document.createElement("canvas");
    const map = new CanvasTexture(sheet);
    map.colorSpace = SRGBColorSpace;
    map.anisotropy = Math.min(8, r.capabilities.getMaxAnisotropy());
    const draw = () => {
      if (this.gone) return;
      paint(sheet, 2048);
      map.needsUpdate = true;
      this.wake();
    };
    draw();
    // The Vietnamese letters may arrive after the first picture.
    document.fonts
      ?.load('900 30px "Nunito Variable"', "Vịnh Hạ Long ở Đà Lạt tỉ ũ ễ")
      .then(draw, () => {});
    const side = new MeshStandardMaterial({ map: wood(), roughness: 0.35 }),
      top = new MeshStandardMaterial({ map, roughness: 0.55 });
    const board = new Mesh(new BoxGeometry(all, 0.4, all), [
      side,
      side,
      top,
      side,
      side,
      side,
    ]);
    board.position.y = -0.2;
    board.receiveShadow = true;
    this.world.add(board);
    const foot = new Mesh(
      new RoundedBoxGeometry(all + 0.34, 0.16, all + 0.34, 3, 0.07),
      new MeshStandardMaterial({
        color: "#d9a441",
        metalness: 0.85,
        roughness: 0.28,
      }),
    );
    foot.position.y = -0.42;
    this.world.add(foot, this.stage);
    this.world.add(new HemisphereLight("#eaf3ff", "#c98a6a", 0.75));
    const sun = this.sun;
    sun.position.set(-7, 12, 6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.02;
    Object.assign(sun.shadow.camera, {
      left: -8.8,
      right: 8.8,
      top: 8.8,
      bottom: -8.8,
      near: 2,
      far: 30,
    });
    this.world.add(sun);
    this.teamPaint = teams.map(
      (c) =>
        new MeshStandardMaterial({
          color: c,
          emissive: c,
          emissiveIntensity: 0.3,
          roughness: 0.35,
          side: DoubleSide,
        }),
    );
    const outline = (w: number, d: number, k: number) => {
      const box = (s: Shape | Path, a: number, b: number) => {
        s.moveTo(-a, -b);
        s.lineTo(a, -b);
        s.lineTo(a, b);
        s.lineTo(-a, b);
        s.closePath();
        return s;
      };
      const s = box(new Shape(), w / 2 - 0.01, d / 2 - 0.01) as Shape;
      s.holes.push(box(new Path(), w / 2 - k, d / 2 - k));
      return new ShapeGeometry(s).rotateX(-Math.PI / 2);
    };
    const deep = span(0)[0],
      wide = outline(1, deep, 0.075),
      long = outline(deep, 1, 0.075);
    const gold = new MeshBasicMaterial({ color: "#ffe14d" });
    this.ring = new Mesh(wide, gold);
    this.ring.position.y = 0.03;
    this.ring.visible = false;
    this.ring.userData = {
      wide: outline(1, deep, 0.1),
      tall: outline(deep, 1, 0.1),
      big: outline(deep, deep, 0.1),
    };
    this.world.add(this.ring);
    cells.forEach((c, i) => {
      const m = new Group(),
        [x, z] = stand(i);
      m.position.set(x, 0, z);
      m.userData.cell = i;
      this.world.add(m);
      this.marks[i] = m;
      if (!c.price || c.kind === "tax") return;
      const [a, b] = middle(i),
        f = new Mesh((i >> 3) & 1 ? long : wide, this.teamPaint[0]),
        g = new Group(),
        flag = this.flag();
      f.position.set(a, 0.014, b);
      // The flag of the owner stands in a far corner of the ground.
      const [w, d] = ground(i);
      flag.position.set(x + w / 2 - 0.05, 0, z + d / 2 - 0.05);
      f.visible = flag.visible = false;
      this.world.add(f, g, flag);
      this.frames[i] = f;
      g.userData.cell = i;
      this.homes[i] = g;
      this.flags[i] = flag;
    });
    const faces = [2, 5, 1, 6, 3, 4].map(
        (n) => new MeshStandardMaterial({ map: face(n), roughness: 0.25 }),
      ),
      cube = new RoundedBoxGeometry(0.8, 0.8, 0.8, 3, 0.1);
    for (const x of [-0.62, 0.62]) {
      const d = new Mesh(cube, faces);
      d.position.set(x, deck + 0.4, 0.2);
      d.rotation.y = x;
      d.castShadow = true;
      this.world.add(d);
      this.dice.push(d);
    }
    this.controls = new OrbitControls(this.camera, r.domElement);
    Object.assign(this.controls, {
      enableDamping: true,
      dampingFactor: 0.12,
      minPolarAngle: 0.12,
      maxPolarAngle: 1.2,
      minAzimuthAngle: -1.1,
      maxAzimuthAngle: 1.1,
      screenSpacePanning: false,
      mouseButtons: {
        LEFT: MOUSE.ROTATE,
        MIDDLE: MOUSE.DOLLY,
        RIGHT: MOUSE.PAN,
      },
      touches: { ONE: TOUCH.ROTATE, TWO: TOUCH.DOLLY_PAN },
    });
    this.controls.addEventListener("change", () => this.wake(400));
    const el = r.domElement;
    el.addEventListener("pointerdown", (e) => {
      this.down = { x: e.clientX, y: e.clientY, at: e.timeStamp };
      this.wake(300);
    });
    el.addEventListener("pointermove", (e) => {
      if (e.buttons && this.far(e)) this.loose(true);
    });
    el.addEventListener("wheel", () => this.loose(true), { passive: true });
    el.addEventListener("click", (e) => {
      if (!this.far(e)) this.on.pick(this.hit(e));
    });
    el.addEventListener("webglcontextlost", (e) => {
      e.preventDefault();
      if (!this.gone) this.on.fail();
    });
    this.watch = new ResizeObserver(() => this.resize());
    this.watch.observe(host);
    this.resize();
    r.shadowMap.needsUpdate = true;
    this.wake(600);
    const { deviceMemory = 8, connection } = navigator as {
      deviceMemory?: number;
      connection?: { saveData?: boolean };
    };
    if (deviceMemory < 2 || connection?.saveData) this.furnish();
    else
      Kit.load((p) => !this.gone && on.load?.(p)).then(
        (kit) => {
          if (this.gone) return;
          this.kit = kit;
          this.furnish();
        },
        () => !this.gone && this.furnish(),
      );
  }
  private flag() {
    const g = new Group(),
      pole = new Mesh(
        new CylinderGeometry(0.012, 0.016, 0.62, 8),
        new MeshStandardMaterial({
          color: "#e9c15a",
          metalness: 0.8,
          roughness: 0.3,
        }),
      ),
      cloth = new Mesh(new PlaneGeometry(0.3, 0.19, 8, 1), this.teamPaint[0]);
    pole.position.y = 0.31;
    cloth.position.set(0.155, 0.51, 0);
    pole.castShadow = cloth.castShadow = true;
    g.add(pole, cloth);
    return g;
  }
  // Put the models on the table, real ones when they have arrived.
  private furnish() {
    const { kit } = this;
    this.life = [];
    cells.forEach((c, i) => {
      const m = this.marks[i];
      m.clear();
      if (kit) m.add(kit.place(i, ...(ground(i) as [number, number])));
      else {
        const toy = new Mesh(
          model(c.kind === "station" || c.kind === "luck" ? placeOf(i) : i),
          this.solid,
        );
        toy.castShadow = toy.receiveShadow = true;
        toy.scale.set(1, tall(i), 1).multiplyScalar(scaleOf(i));
        m.add(toy);
      }
      m.userData.set = false;
      if (kit) this.liven(i, m);
      if (this.calm) return;
      // One after another around the board
      m.scale.setScalar(0.001);
      this.tween(
        650,
        (t) => m.scale.set(smooth(t), Math.max(0.001, bounce(t)), smooth(t)),
        undefined,
        120 + i * 45,
      );
    });
    for (const [id, g] of this.tokens) {
      this.world.remove(g);
      this.tokens.delete(id);
    }
    this.busy.clear();
    if (kit) this.centre(kit);
    this.life.push((t) => {
      for (const f of this.flags) {
        if (!f?.visible) continue;
        const p = (f.children[1] as Mesh).geometry.attributes.position;
        for (let k = 0; k < p.count; k++) {
          const x = p.getX(k) + 0.15;
          p.setZ(k, Math.sin(x * 16 - t * 5 + f.position.x) * 0.035 * x * 4);
        }
        p.needsUpdate = true;
      }
    });
    this.look(this.view);
    this.settled = performance.now() + 3500;
    this.on.load?.(1);
  }
  // The bronze drum and the train around it
  private centre(kit: Kit) {
    this.stage.clear();
    const drum = kit.mesh("drum2", 5.36);
    drum.scale.y = (deck / 0.16) * 1;
    const metal = (drum.material as MeshStandardMaterial).clone();
    Object.assign(metal, { metalness: 0.55, roughness: 0.38 });
    drum.material = metal;
    this.stage.add(drum);
    const train = [
        kit.mesh("loco", 0.86),
        ...[1, 2, 3].map(() => kit.mesh("coach", 0.7)),
      ],
      // Two wheels of the train follow the rails.
      place = (at: number) =>
        train.forEach((m, k) => {
          const s = at - (k ? 0.84 + (k - 1) * 0.76 : 0),
            a = rail(s + 0.22),
            b = rail(s - 0.22);
          m.position.set((a.x + b.x) / 2, 0.01, (a.z + b.z) / 2);
          m.rotation.y =
            Math.atan2(a.x - b.x, a.z - b.z) - (k ? Math.PI / 2 : 0);
        });
    for (const m of train) m.castShadow = false;
    this.stage.add(...train);
    const leg = loop / 4,
      first = straight / 2 + 1.2;
    place(first);
    this.smoke(
      () => {
        const p = train[0].position;
        return [p.x, 0.34, p.z];
      },
      9,
      0.16,
      "#f4f1ec",
    );
    // Ride for a while, then wait at the next station.
    this.life.push((t) => {
      const n = t / 9,
        k = Math.floor(n);
      place(first + leg * (k + smooth(Math.min(1, (n - k) / 0.72))));
    });
  }
  // Soft puffs that rise from a moving point
  private smoke(
    from: () => [number, number, number],
    n: number,
    size: number,
    color: string,
  ) {
    const list = Array.from({ length: n }, () => {
      const s = new Sprite(
        new SpriteMaterial({
          map: this.soft,
          color,
          transparent: true,
          depthWrite: false,
          opacity: 0,
        }),
      );
      s.raycast = () => {};
      this.stage.add(s);
      return { s, at: from(), k: -1 };
    });
    this.life.push((t) =>
      list.forEach((p, i) => {
        const q = t / 2.6 + i / n,
          k = Math.floor(q),
          f = q - k;
        if (k !== p.k) {
          p.k = k;
          p.at = from();
        }
        p.s.position.set(
          p.at[0] + Math.sin(i * 3 + t * 0.6) * 0.06 + f * 0.16,
          p.at[1] + f * 0.75,
          p.at[2],
        );
        p.s.scale.setScalar(size * (0.5 + f * 2));
        p.s.material.opacity = Math.sin(Math.min(1, f * 1.4) * Math.PI) * 0.5;
      }),
    );
  }
  // What moves on one cell while nobody plays
  private liven(i: number, m: Group) {
    const place = m.children[0] as Group,
      at = (name: string) => place.children.filter((v) => v.name === name),
      [x, z] = stand(i);
    for (const [name, swing, way] of [
      ["boat", 0.06, 0.05],
      ["junk", 0.035, 0.07],
      ["floating", 0.02, 0.02],
    ] as const)
      at(name).forEach((b, k) => {
        const { x: bx, y: by, z: bz } = b.position,
          turn = b.rotation.y,
          p = i + k * 2;
        b.castShadow = false;
        this.life.push((t) => {
          b.position.set(
            bx + Math.sin(t * 0.35 + p) * way,
            by + Math.sin(t * 1.5 + p) * 0.008,
            bz + Math.cos(t * 0.27 + p) * way * 0.5,
          );
          b.rotation.set(
            Math.sin(t * 1.2 + p) * swing,
            turn + Math.sin(t * 0.3 + p) * 0.12,
            Math.cos(t * 1.4 + p) * swing,
          );
        });
      });
    at("lantern").forEach((l, k) => {
      const old = (l as Mesh).material as MeshStandardMaterial,
        lit = old.clone();
      lit.emissive.set("#ffb45a");
      lit.emissiveMap = old.map;
      (l as Mesh).material = lit;
      const s = new Sprite(
        new SpriteMaterial({
          map: this.soft,
          color: "#ffb648",
          blending: AdditiveBlending,
          transparent: true,
          depthWrite: false,
        }),
      );
      s.raycast = () => {};
      s.position.copy(l.position).y += l.scale.y * 0.6;
      place.add(s);
      this.life.push((t) => {
        const v = 0.75 + Math.sin(t * 2.1 + k * 2 + i) * 0.25;
        lit.emissiveIntensity = v * 1.5;
        s.material.opacity = v * 0.45;
        s.scale.setScalar(l.scale.y * (1.4 + v * 0.5));
        l.rotation.z = Math.sin(t * 1.3 + k) * 0.06;
      });
    });
    at("palm").forEach((p, k) =>
      this.life.push((t) => {
        p.rotation.z = Math.sin(t * 0.9 + i + k) * 0.035;
      }),
    );
    at("elephant").forEach((e) => {
      const turn = e.rotation.y;
      this.life.push((t) => {
        e.rotation.y = turn + Math.sin(t * 0.5) * 0.22;
        e.rotation.z = Math.sin(t * 1.6) * 0.025;
      });
    });
    if (i === 16)
      this.smoke(() => [x - 0.36, 0.5, z - 0.1], 5, 0.13, "#ffffff");
    if (i === 18 || i === 23)
      // Mountain mist
      for (const k of [0, 1, 2]) {
        const s = new Sprite(
          new SpriteMaterial({
            map: this.soft,
            transparent: true,
            depthWrite: false,
            opacity: 0.5,
          }),
        );
        s.raycast = () => {};
        s.scale.set(0.75, 0.24, 1);
        place.add(s);
        this.life.push((t) => {
          const f = (t * 0.05 + k / 3) % 1;
          s.position.set((f - 0.5) * 1.1, 0.3 + k * 0.13, 0.28 - k * 0.24);
          s.material.opacity = Math.sin(f * Math.PI) * 0.55;
        });
      }
    if (i === 8 && this.kit) {
      // The jam: everybody crawls around the corner, stopping all the time.
      const cars = (
        [
          ["taxi", 0.44, 0],
          ["bus", 0.66, 90],
          ["car", 0.44, 0],
          ["scooter", 0.28, 0],
          ["van", 0.5, 90],
          ["taxi", 0.44, 0],
          ["cyclo", 0.34, 90],
        ] as const
      ).map(([name, size, turn]) => {
        const c = this.kit!.mesh(name, size);
        c.castShadow = false;
        place.add(c);
        return { c, turn: (turn * Math.PI) / 180 };
      });
      const w = 0.78,
        d = 0.46,
        r = 0.3,
        sides = [
          2 * (w - r),
          (Math.PI / 2) * r,
          2 * (d - r),
          (Math.PI / 2) * r,
        ],
        all = sides.reduce((a, b) => a + b) * 2,
        spot = (s: number) => {
          s = ((s % all) + all) % all;
          const back = s >= all / 2;
          if (back) s -= all / 2;
          let px = 0,
            pz = 0;
          if (s < sides[0]) [px, pz] = [w - r - s, d];
          else if ((s -= sides[0]) < sides[1])
            [px, pz] = [
              -(w - r) - Math.sin(s / r) * r,
              d - r + Math.cos(s / r) * r,
            ];
          else if ((s -= sides[1]) < sides[2]) [px, pz] = [-w, d - r - s];
          else {
            s -= sides[2];
            [px, pz] = [
              -(w - r) - Math.cos(s / r) * r,
              -(d - r) - Math.sin(s / r) * r,
            ];
          }
          return back ? [-px, -pz] : [px, pz];
        };
      this.life.push((t) =>
        cars.forEach(({ c, turn }, k) => {
          const s =
              t * 0.13 +
              Math.sin(t * 0.8 - k * 0.9) * 0.05 +
              (k * all) / cars.length,
            a = spot(s + 0.1),
            b = spot(s - 0.1);
          c.position.set((a[0] + b[0]) / 2, 0.05, (a[1] + b[1]) / 2);
          c.rotation.y = Math.atan2(a[0] - b[0], a[1] - b[1]) - turn;
        }),
      );
      const cones = this.kit.mesh("cones", 0.5);
      cones.position.y = 0.05;
      place.add(cones);
    }
    for (const f of this.life.slice(-12)) f(0, 0);
  }
  private loose(yes: boolean) {
    if (yes !== this.free) this.on.free(yes);
    this.free = yes;
  }
  private far(e: MouseEvent) {
    return Math.hypot(e.clientX - this.down.x, e.clientY - this.down.y) > 7;
  }
  private hit(e: MouseEvent) {
    const b = this.renderer.domElement.getBoundingClientRect(),
      ray = new Raycaster();
    ray.setFromCamera(
      new Vector2(
        ((e.clientX - b.left) / b.width) * 2 - 1,
        1 - ((e.clientY - b.top) / b.height) * 2,
      ),
      this.camera,
    );
    let m: Object3D | null =
      ray.intersectObjects([...this.marks, ...this.homes.filter(Boolean)])[0]
        ?.object ?? null;
    while (m && m.userData.cell === undefined) m = m.parent;
    const p = ray.ray.intersectPlane(new Plane(Y, 0), new Vector3());
    return m ? (m.userData.cell as number) : p ? cellAt(p.x, p.z) : -1;
  }
  private resize() {
    const w = this.host.clientWidth,
      h = this.host.clientHeight;
    if (!w || !h || this.gone) return;
    this.small = Math.min(w, h) < 460;
    this.renderer.setPixelRatio(
      Math.min(devicePixelRatio, [2, 1.5, 1.1, 0.9][this.level]),
    );
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    // Tall boxes look down from higher up, so the board fills them.
    this.tilt = this.lean = Math.min(
      0.92,
      Math.max(0.46, 0.54 + (w / h - 1) * 0.6),
    );
    // The closest distance that still shows all four corners.
    const e = half + rim + 0.1,
      points = [
        [-e, 0, e],
        [e, 0, e],
        [-e, 0, -e],
        [e, 0, -e],
        [-e + 1, 1.25, -e + 0.8],
        [e - 1, 1.25, -e + 0.8],
      ].map((v) => new Vector3(...v));
    this.fit = 99;
    let off = 9;
    for (let z = -2; z <= 2; z += 0.1) {
      let low = 8,
        high = 60;
      for (let i = 0; i < 14; i++) {
        const d = (low + high) / 2;
        this.aim(d, 0, z);
        this.camera.updateMatrixWorld();
        const ok = points.every((p) => {
          const q = p.clone().project(this.camera);
          return Math.abs(q.x) < 0.985 && Math.abs(q.y) < 0.985;
        });
        if (ok) high = d;
        else low = d;
      }
      if (high < this.fit - 0.01) [this.fit, this.mid, off] = [high, z, 9];
      if (high < this.fit + 0.01) {
        // Equally close: keep the view with the board in the middle.
        this.aim(this.fit, 0, z);
        this.camera.updateMatrixWorld();
        const y = points.map((p) => p.clone().project(this.camera).y),
          now = Math.abs(Math.min(...y) + Math.max(...y));
        if (now < off) [this.mid, off] = [z, now];
      }
    }
    const high = this.fit;
    this.controls.minDistance = high * 0.25;
    this.controls.maxDistance = high * 1.25;
    this.loose(false);
    this.aim(high, 0);
    this.wake(300);
  }
  // Put the camera at a distance from a point on the board.
  private aim(d: number, x: number, z = this.mid) {
    this.controls.target.set(x, 0, z);
    this.lean = this.tilt;
    this.camera.position.set(
      x,
      Math.cos(this.tilt) * d,
      z + Math.sin(this.tilt) * d,
    );
    this.camera.lookAt(x, 0, z);
  }
  private wake(ms = 60) {
    this.until = Math.max(this.until, performance.now() + ms);
    if (!this.frame && !this.gone)
      this.frame = requestAnimationFrame(this.render);
  }
  private tween(ms: number, step: Tween["step"], done?: () => void, wait = 0) {
    this.tweens.push({ from: performance.now() + wait, ms, step, done });
    this.wake(ms + wait + 80);
  }
  private render = (now: number) => {
    // Anything that wakes the loop below must not start a second one.
    this.frame = -1;
    if (this.gone) return;
    const gap = now - this.last,
      moving = this.tweens.length > 0;
    const ambient = !this.calm && this.level < 2;
    // Small movements alone do not need every frame.
    if (!moving && ambient && now > this.until && gap < 30) {
      this.frame = requestAnimationFrame(this.render);
      return;
    }
    this.last = now;
    const live = this.tweens;
    this.tweens = [];
    for (const t of live) {
      const p = (now - t.from) / t.ms;
      if (p < 0) this.tweens.push(t);
      else if (p < 1) {
        t.step(p);
        this.tweens.push(t);
      } else {
        t.step(1);
        t.done?.();
      }
    }
    if (ambient) {
      const t = now / 1000;
      for (const f of this.life) f(t, gap);
      this.kit?.water.normalMap!.offset.set(t * 0.017, t * 0.011);
      this.fall(now);
    }
    if (!this.free) this.follow(Math.min(gap, 50));
    this.controls.update();
    if (moving) this.renderer.shadowMap.needsUpdate = true;
    this.renderer.render(this.world, this.camera);
    // The first moments are spent on uploading models, so they do not count.
    if (moving && now > this.settled) this.judge(Math.min(gap, 500));
    this.frame =
      this.tweens.length || ambient || now < this.until
        ? requestAnimationFrame(this.render)
        : 0;
  };
  // Draw less when the device cannot keep up.
  private judge(gap: number) {
    this.slow.push(gap);
    // A very slow device is known after a few pictures.
    const spent = this.slow.reduce((a, b) => a + b, 0);
    if (this.slow.length < 45 && (spent < 2500 || this.slow.length < 7)) return;
    const mid = [...this.slow].sort((a, b) => a - b)[this.slow.length >> 1];
    this.slow = [];
    this.host.dataset.ms = mid.toFixed(1);
    if (this.level === 3 && mid > 75) return this.on.fail();
    if (mid < 27 || this.level === 3) return;
    this.level = Math.min(3, this.level + (mid > 90 ? 2 : 1));
    this.host.dataset.level = String(this.level);
    if (this.level > 1 && this.sun.castShadow) {
      this.sun.castShadow = false;
      this.petals.forEach((p) => this.world.remove(p));
      this.petals = [];
    }
    const { free } = this;
    this.renderer.setPixelRatio(
      Math.min(devicePixelRatio, [2, 1.5, 1.1, 0.9][this.level]),
    );
    this.free = free;
  }
  private follow(gap: number) {
    let x = 0,
      z = this.mid,
      d = this.fit,
      lean = this.tilt;
    const close = performance.now() < this.near.until && !this.calm;
    if (close) {
      // Watch the builders.
      [x, z] = middle(this.near.cell);
      d *= this.small ? 0.34 : 0.33;
      lean = Math.max(lean, 0.84);
    } else if (this.focus >= 0 && !this.calm) {
      const [a, b] = middle(this.focus),
        k = this.small ? 0.66 : 0.3;
      x = a * k;
      z = this.mid + (b - this.mid) * k;
      d *= this.small ? 0.6 : 0.82;
    }
    const k = this.calm ? 1 : 1 - Math.exp(-gap / (close ? 210 : 260)),
      at = this.controls.target,
      far = this.camera.position.distanceTo(at);
    if (
      Math.abs(x - at.x) + Math.abs(z - at.z) + Math.abs(d - far) < 0.01 &&
      Math.abs(lean - this.lean) < 0.003
    )
      return;
    this.lean += (lean - this.lean) * k;
    at.lerp(new Vector3(x, 0, z), k);
    const long = far + (d - far) * k;
    this.camera.position.set(
      at.x,
      Math.cos(this.lean) * long,
      at.z + Math.sin(this.lean) * long,
    );
    this.wake(120);
  }
  // Peach petals drift over the table on larger screens.
  ambience(yes: boolean) {
    if (this.calm || this.level > 1 || (yes && this.small)) yes = false;
    if (yes === !!this.petals.length) return;
    if (!yes) {
      for (const p of this.petals) this.world.remove(p);
      this.petals = [];
      return;
    }
    const g = new PlaneGeometry(0.13, 0.09),
      list = ["#ffb3c6", "#ff8fab", "#ffd95c"].map(
        (color) => new MeshBasicMaterial({ color, side: DoubleSide }),
      );
    for (let i = 0; i < 26; i++) {
      const p = new Mesh(g, list[i % 3]);
      p.userData = { x: ((i * 7.7) % 13) - 6.5, z: ((i * 4.3) % 11) - 6, k: i };
      this.petals.push(p);
      this.world.add(p);
    }
    this.wake();
  }
  private fall(now: number) {
    for (const p of this.petals) {
      const { x, z, k } = p.userData,
        t = now / 1000 + k * 3.1,
        y = 5 - ((t * 0.45) % 5.2);
      p.visible = y > 0.03;
      p.position.set(
        x + Math.sin(t * 0.8) * 0.5,
        y,
        z + Math.cos(t * 0.6) * 0.4,
      );
      p.rotation.set(t * 1.1, t * 0.7, t * 0.9);
    }
  }
  private team(id: string) {
    return this.view.seats.find((v) => v.id === id)?.piece ?? 0;
  }
  private token(id: string, piece: number) {
    let g = this.tokens.get(id);
    if (g) return g;
    g = new Group();
    const base = new Mesh(
        new CylinderGeometry(0.25, 0.28, 0.07, 24),
        this.teamPaint[piece],
      ),
      [name, size, turn] = figures[piece],
      body = this.kit
        ? this.kit.mesh(name, size * 0.95)
        : new Mesh(model("p" + piece), this.solid);
    if (this.kit) body.rotation.y = turn;
    base.position.y = 0.035;
    body.position.y = 0.06;
    base.castShadow = body.castShadow = true;
    const face = new Group();
    face.add(body);
    face.rotation.y = 0.5;
    g.add(base, face);
    g.scale.setScalar(1.25);
    this.world.add(g);
    this.tokens.set(id, g);
    return g;
  }
  // Where a piece stands when others share the cell.
  private spot(id: string) {
    const me = this.view.seats.find((v) => v.id === id)!,
      list = this.view.seats.filter((v) => v.at === me.at && !v.out),
      n = list.length,
      k = list.indexOf(me),
      [x, z] = lane(me.at);
    if (n < 2) return new Vector3(x, 0, z);
    const cols = n === 2 ? 2 : n < 5 ? 2 : 3,
      row = Math.floor(k / cols),
      rows = Math.ceil(n / cols);
    return new Vector3(
      x + ((k % cols) - (cols - 1) / 2) * 0.4,
      0,
      z + (row - (rows - 1) / 2) * 0.4,
    );
  }
  private arrange() {
    for (const s of this.view.seats) {
      const fresh = !this.tokens.has(s.id),
        g = this.token(s.id, s.piece);
      if (s.out) {
        g.visible = false;
        continue;
      }
      if (this.busy.has(s.id)) continue;
      const to = this.spot(s.id),
        from = g.position.clone();
      if (from.distanceToSquared(to) < 1e-4) continue;
      if (fresh || this.calm) {
        g.position.copy(to);
        this.renderer.shadowMap.needsUpdate = true;
        this.wake();
        continue;
      }
      const high = Math.min(1.6, from.distanceTo(to) * 0.35);
      this.busy.add(s.id);
      this.tween(
        high > 0.5 ? 650 : 260,
        (t) => {
          g.position.lerpVectors(from, to, smooth(t));
          g.position.y = Math.sin(t * Math.PI) * high;
        },
        () => {
          this.busy.delete(s.id);
          this.arrange();
        },
      );
    }
  }
  look(v: Look) {
    const before = this.view.own;
    this.view = v;
    this.arrange();
    cells.forEach((c, i) => {
      if (!this.frames[i]) return;
      const o = v.own[i],
        was = before[i],
        m = this.marks[i];
      if (o?.id === was?.id && o?.level === was?.level && m.userData.set)
        return;
      const first = !m.userData.set,
        flag = this.flags[i];
      m.userData.set = true;
      this.frames[i].visible = flag.visible = !!o;
      if (o) {
        const paint = this.teamPaint[this.team(o.id)];
        this.frames[i].material = paint;
        (flag.children[1] as Mesh).material = paint;
        if (!first && !this.calm && o.id !== was?.id) {
          // The flag is thrown in, and the landmark jumps.
          this.tween(620, (t) => {
            flag.position.y = drop(t) * (t < 0.6 ? 3.2 : 1);
          });
          this.tween(
            520,
            (t) =>
              m.scale.set(
                1 - Math.sin(t * Math.PI) * 0.06,
                1 + Math.sin(t * Math.PI * 2) * 0.16 * (1 - t),
                1 - Math.sin(t * Math.PI) * 0.06,
              ),
            () => m.scale.setScalar(1),
            360,
          );
        }
      }
      this.settle(i, o?.level ?? 0, first ? 99 : (was?.level ?? 0));
    });
    this.renderer.shadowMap.needsUpdate = true;
    this.wake(100);
  }
  // A house of this street, each one in its own colour
  private home1(k: number, i: number) {
    if (!this.kit) {
      const m = new Mesh(model("house"), this.solid);
      m.scale.setScalar(1.35);
      m.castShadow = true;
      return m;
    }
    const m = this.kit.mesh("house", 0.58),
      n = (k + i) % 4;
    if (n) {
      const own = (this.street[n] ??= (
        m.material as MeshStandardMaterial
      ).clone());
      own.color.set(["#fff", "#ffe3a3", "#ffc9b8", "#c5e6d2"][n]);
      m.material = own;
    }
    m.scale.y *= 0.92;
    // Shorter and a little wider on the sides, where they stand two by two
    if ((i >> 3) & 1) m.scale.multiply(new Vector3(1.06, 0.92, 0.74));
    return m;
  }
  private street: MeshStandardMaterial[] = [];
  private settle(i: number, level: number, was: number) {
    const g = this.homes[i],
      live = was < 9 && !this.calm && !this.gone,
      old = [...g.children];
    if (live && was === level) return;
    const wanted = level === hotel ? 1 : level;
    if (live && level < was) {
      // Sold: the last ones sink into a cloud of dust.
      const rest = was === hotel ? 0 : level;
      old.slice(rest).forEach((m) => {
        const high = m.scale.y;
        this.dust(m.position, 10, 0.5);
        this.tween(
          600,
          (t) => {
            m.scale.y = Math.max(0.001, high * (1 - t * t));
            m.rotation.z = Math.sin(t * 40) * 0.03;
          },
          () => g.remove(m),
        );
      });
      if (was !== hotel) return;
    } else if (!live || level === hotel) {
      if (live)
        old.forEach((m, k) => {
          const high = m.scale.y;
          this.dust(m.position, 6, 0.4, k * 60);
          this.tween(
            360,
            (t) => (m.scale.y = Math.max(0.001, high * (1 - t))),
            () => g.remove(m),
            k * 60,
          );
        });
      else g.clear();
    }
    const from = !live || level === hotel || was === hotel ? 0 : was;
    for (let k = from; k < wanted; k++) {
      let m: Mesh;
      if (level === hotel) {
        m = this.kit
          ? this.kit.mesh("hotel", 0.56)
          : new Mesh(model("hotel"), this.solid);
        const [a, b] = yard(i);
        m.position.set(a, 0.01, b);
        m.castShadow = true;
      } else {
        m = this.home1(k, i);
        const [a, b] = plot(i, k);
        m.position.set(a, 0.01, b);
      }
      g.add(m);
      if (live) this.raise(i, m, level === hotel, (k - from) * 160);
    }
  }
  // A building site: crane, scaffold, dust, and the house grows floor by
  // floor while the camera watches.
  private raise(i: number, m: Mesh, big: boolean, wait: number) {
    const ms = buildTime - 250,
      { kit } = this;
    this.near = { cell: i, until: performance.now() + ms + wait + 250 };
    this.wake(ms + wait + 900);
    if (!kit) {
      const high = m.scale.y;
      m.scale.y = 0.001;
      this.dust(m.position, 10, 0.5, wait);
      this.tween(
        900,
        (t) => (m.scale.y = Math.max(0.001, high * bounce(t))),
        undefined,
        wait,
      );
      return;
    }
    const size = new Vector3();
    m.geometry.boundingBox!.getSize(size).multiply(m.scale);
    const whole = m.material as MeshStandardMaterial,
      cut = new Plane(new Vector3(0, -1, 0), 0.01),
      part = whole.clone();
    part.clippingPlanes = [cut];
    part.clipShadows = true;
    m.material = part;
    const site = new Group(),
      crane = kit.mesh("crane", big ? 2 : 1.35),
      net = [-1, 1].map((d) => {
        const n = kit.mesh("scaffold");
        n.scale.set(size.x * 1.16, (size.y * 1.05) / 0.82, 0.5);
        n.position.z = (size.z / 2 + 0.035) * d;
        return n;
      });
    site.position.copy(m.position);
    site.add(...net);
    const [cx, cz] = stand(i),
      tower = new Group();
    tower.position.set(
      cx + (i >> 3 === 1 ? 0 : 0.34),
      0.03,
      cz + (i >> 3 === 1 ? 0.3 : 0.3),
    );
    tower.add(crane);
    this.world.add(site, tower);
    const start = Math.atan2(
      m.position.x - tower.position.x,
      m.position.z - tower.position.z,
    );
    const floors = big ? 7 : 4;
    let told = -1;
    m.visible = site.visible = tower.visible = false;
    this.tween(
      ms,
      (t) => {
        m.visible = site.visible = tower.visible = true;
        const come = smooth(Math.min(1, t / 0.12)),
          go = smooth(Math.min(1, Math.max(0, (t - 0.84) / 0.12)));
        tower.scale.setScalar(Math.max(0.001, come * (1 - go)));
        tower.rotation.y = start + Math.sin(t * 9) * 0.55 * (1 - t);
        site.scale.set(1, Math.max(0.001, come * (1 - go)), 1);
        // Each floor comes quickly, then rests.
        const f = Math.min(1, Math.max(0, (t - 0.1) / 0.72)) * floors,
          k = Math.floor(f);
        cut.constant =
          0.01 +
          (Math.min(floors, k + smooth(Math.min(1, (f - k) / 0.6))) / floors) *
            size.y *
            1.02;
        if (k > told && k < floors) {
          told = k;
          this.dust(
            new Vector3(m.position.x, cut.constant, m.position.z),
            big ? 9 : 6,
            big ? 0.5 : 0.34,
          );
        }
        // A proud jump when the scaffold is gone
        const j = Math.max(0, (t - 0.9) / 0.1);
        m.scale.y =
          (size.y / (m.geometry.boundingBox!.max.y || 1)) *
          (1 + Math.sin(j * Math.PI) * 0.12);
      },
      () => {
        m.material = whole;
        part.dispose();
        this.world.remove(site, tower);
        if (this.gone) return;
        const [x, z] = [m.position.x, m.position.z];
        for (let n = 0; n < (big ? 4 : 1); n++)
          this.burst(
            new Vector3(x, size.y + 0.15 + n * 0.1, z),
            ["#ffe08a", "#ff9db0", "#8ff0c8", "#9fd0ff"][n],
            big ? 46 : 30,
            big ? 1.5 : 1,
            900,
            0.8,
            n * 130,
          );
      },
      wait,
    );
  }
  // Brown puffs close to the ground
  private dust(at: Vector3, n: number, wide: number, wait = 0) {
    if (this.calm || this.level > 1) return;
    for (let i = 0; i < n; i++) {
      const m = new SpriteMaterial({
          map: this.soft,
          color: i % 2 ? "#d9bf9b" : "#f1e3cc",
          transparent: true,
          depthWrite: false,
          opacity: 0,
        }),
        p = new Sprite(m),
        a = (i / n) * Math.PI * 2 + Math.random(),
        far = wide * (0.6 + Math.random() * 0.5),
        y = at.y + 0.04;
      this.world.add(p);
      this.tween(
        620 + Math.random() * 320,
        (t) => {
          const f = 1 - (1 - t) ** 2;
          p.position.set(
            at.x + Math.cos(a) * far * f,
            y + f * 0.16,
            at.z + Math.sin(a) * far * f,
          );
          p.scale.setScalar(0.1 + f * 0.26);
          m.opacity = (1 - t) * 0.75;
        },
        () => {
          this.world.remove(p);
          m.dispose();
        },
        wait,
      );
    }
  }
  play(e: Happening) {
    if (this.calm) {
      if (e.kind === "dice") this.put(e.dice);
      return;
    }
    const g = this.tokens.get(e.id);
    if (e.kind === "dice") {
      this.focus = this.small ? -1 : this.focus;
      this.roll(e.dice);
    } else if (e.kind === "walk" && g) {
      const ms = walkTime(e.steps) * Math.abs(e.steps),
        way = Math.sign(e.steps),
        n = Math.abs(e.steps),
        from = g.position.clone();
      this.busy.add(e.id);
      this.tween(
        ms,
        (t) => {
          const p = Math.min(t * n, n - 1e-6),
            k = Math.floor(p),
            f = p - k,
            at = (v: number) => (e.from + v * way + size * 2) % size,
            [ax, az] = k ? lane(at(k)) : [from.x, from.z],
            [bx, bz] = lane(at(k + 1));
          this.focus = at(k + 1);
          // Look where it goes.
          const face = g.children[1],
            want = Math.atan2(bx - ax, bz - az);
          let off = want - face.rotation.y;
          off = Math.atan2(Math.sin(off), Math.cos(off));
          face.rotation.y += off * 0.3;
          g.position.set(
            ax + (bx - ax) * smooth(f),
            Math.sin(f * Math.PI) * 0.42,
            az + (bz - az) * smooth(f),
          );
          g.scale.set(1.25, 1.25 * (1 + Math.sin(f * Math.PI) * 0.14), 1.25);
        },
        () => {
          g.scale.setScalar(1.25);
          this.busy.delete(e.id);
          this.arrange();
          const face = g.children[1],
            was = face.rotation.y,
            off = Math.atan2(Math.sin(0.5 - was), Math.cos(0.5 - was));
          this.tween(420, (t) => (face.rotation.y = was + off * smooth(t)));
          this.dust(g.position, 7, 0.45);
        },
      );
    } else if (e.kind === "jam") this.focus = 8;
    else if (e.kind === "card") {
      // The envelopes or the cup of sticks shake where the piece stands.
      const at = this.view.seats.find((v) => v.id === e.id)?.at ?? 0,
        m = this.marks[at];
      if (cells[at].kind === "luck")
        this.tween(
          1100,
          (t) => {
            const k = Math.sin(t * Math.PI);
            m.rotation.z = Math.sin(t * 38) * 0.09 * k;
            m.position.y = k * 0.22;
          },
          () => {
            m.rotation.z = m.position.y = 0;
            this.spark(at, e.deck ? "#ffd98a" : "#ff8d92");
          },
        );
    } else if (e.kind === "pay") {
      this.coins(this.where(e.id), e.to ? this.where(e.to) : new Vector3());
      this.note("−" + money(e.amount), "#ff8d92", this.where(e.id));
      if (e.to)
        this.note("+" + money(e.amount), "#8dffc4", this.where(e.to), 350);
    } else if (e.kind === "gain") {
      this.coins(new Vector3(), this.where(e.id));
      this.note("+" + money(e.amount), "#8dffc4", this.where(e.id), 250);
    } else if (e.kind === "buy") {
      this.note("−" + money(cells[e.cell].price!), "#ff8d92", this.where(e.id));
      this.spark(e.cell, teams[this.team(e.id)]);
    } else if (e.kind === "trade")
      this.coins(this.where(e.id), this.where(e.to));
    else if (e.kind === "out" && g) {
      const s = g.scale.x;
      this.busy.add(e.id);
      this.tween(
        900,
        (t) => {
          g.rotation.z = t * 1.5;
          g.scale.setScalar(s * (1 - t * 0.9));
        },
        () => (g.visible = false),
      );
    }
  }
  private where(id: string) {
    return (this.tokens.get(id)?.position.clone() ?? new Vector3()).setY(0.5);
  }
  private put(dice: number[]) {
    this.dice.forEach((d, i) => {
      if (!dice[i]) return;
      d.quaternion
        .setFromAxisAngle(Y, i ? 0.35 : -0.25)
        .multiply(turnUp(dice[i]));
      d.position.set(i ? 0.62 : -0.62, deck + 0.4, 0.2);
    });
    this.renderer.shadowMap.needsUpdate = true;
    this.wake();
  }
  private roll(dice: number[]) {
    this.dice.forEach((d, i) => {
      const end = new Quaternion()
          .setFromAxisAngle(Y, (i ? 0.35 : -0.25) + Math.random() * 0.5 - 0.25)
          .multiply(turnUp(dice[i])),
        axis = new Vector3(
          1,
          0.3 + Math.random() * 0.5,
          i ? -0.7 : 0.6,
        ).normalize(),
        from = new Vector3(i ? 2.5 : 1.1, 0, 3.4),
        to = new Vector3(i ? 0.62 : -0.62, 0, 0.2),
        q = new Quaternion();
      this.tween(1000 + i * 90, (t) => {
        const left = (1 - t) ** 2;
        d.quaternion.copy(q.setFromAxisAngle(axis, left * 15)).multiply(end);
        d.position.lerpVectors(from, to, 1 - left);
        // Three bounces, each one lower.
        d.position.y =
          deck + 0.4 + Math.abs(Math.cos(t * Math.PI * 2.5)) * left * 2.4;
        if (t < 1) d.position.y += Math.min(1, left * 9) * 0.22;
      });
    });
  }
  private coins(from: Vector3, to: Vector3) {
    const g = new CylinderGeometry(0.13, 0.13, 0.04, 14),
      m = new MeshStandardMaterial({
        color: "#ffc93c",
        emissive: "#8a5200",
        emissiveIntensity: 0.5,
        metalness: 0.7,
        roughness: 0.25,
      });
    for (let i = 0; i < 8; i++) {
      const c = new Mesh(g, m);
      c.visible = false;
      this.world.add(c);
      this.tween(
        560,
        (t) => {
          c.visible = true;
          c.position.lerpVectors(from, to, smooth(t));
          c.position.x += Math.sin(i * 2.3) * 0.25;
          c.position.z += Math.cos(i * 2.3) * 0.25;
          c.position.y = 0.3 + Math.sin(t * Math.PI) * 1.9;
          c.rotation.set(t * 9 + i, t * 4, 0);
        },
        () => {
          this.world.remove(c);
          if (i === 7) this.toss(g, m);
        },
        i * 45,
      );
    }
  }
  private note(text: string, color: string, at: Vector3, wait = 0) {
    const c = document.createElement("canvas");
    c.width = 320;
    c.height = 96;
    const g = c.getContext("2d")!;
    g.font = '900 60px "Nunito Variable", sans-serif';
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.lineWidth = 14;
    g.lineJoin = "round";
    g.strokeStyle = "#220a10";
    g.strokeText(text, 160, 50);
    g.fillStyle = color;
    g.fillText(text, 160, 50);
    const map = new CanvasTexture(c);
    map.colorSpace = SRGBColorSpace;
    const m = new SpriteMaterial({ map, depthTest: false, transparent: true }),
      s = new Sprite(m),
      k = this.small ? 1.5 : 1;
    s.scale.set(2.5 * k, 0.75 * k, 1);
    s.renderOrder = 5;
    s.visible = false;
    this.world.add(s);
    this.tween(
      1250,
      (t) => {
        s.visible = true;
        s.position.set(at.x, 0.9 + smooth(Math.min(1, t * 1.4)) * 1.1, at.z);
        m.opacity = Math.min(1, (1 - t) * 3);
      },
      () => {
        this.world.remove(s);
        map.dispose();
        m.dispose();
      },
      wait,
    );
  }
  private burst(
    at: Vector3,
    color: string,
    n: number,
    speed: number,
    ms: number,
    pull: number,
    wait = 0,
  ) {
    const g = new BufferGeometry(),
      list = new Float32Array(n * 3),
      dir = Array.from({ length: n }, () =>
        new Vector3(
          Math.random() - 0.5,
          Math.random() - 0.35,
          Math.random() - 0.5,
        )
          .normalize()
          .multiplyScalar(speed * (0.5 + Math.random() * 0.5)),
      );
    g.setAttribute("position", new BufferAttribute(list, 3));
    const m = new PointsMaterial({
        color,
        map: this.soft,
        size: 0.26,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
      p = new Points(g, m);
    p.frustumCulled = false;
    p.visible = false;
    this.world.add(p);
    this.tween(
      ms,
      (t) => {
        p.visible = true;
        const f = 1 - (1 - t) ** 3;
        dir.forEach((d, i) => {
          list[i * 3] = at.x + d.x * f;
          list[i * 3 + 1] = at.y + d.y * f - pull * t * t;
          list[i * 3 + 2] = at.z + d.z * f;
        });
        g.attributes.position.needsUpdate = true;
        m.opacity = 1 - t * t;
      },
      () => {
        this.world.remove(p);
        this.toss(g, m);
      },
      wait,
    );
  }
  private spark(cell: number, color: string) {
    if (this.gone) return;
    const [x, z] = stand(cell);
    this.burst(new Vector3(x, 0.5, z), color, 36, 1.5, 800, 0.9);
  }
  // The winner's piece grows on the drum under fireworks.
  win(id: string) {
    const g = this.tokens.get(id);
    this.home();
    if (!g || this.calm) return;
    for (const d of this.dice) d.visible = false;
    const from = g.position.clone();
    this.busy.add(id);
    this.tween(900, (t) => {
      g.position.lerpVectors(from, new Vector3(0, 0, 0.4), smooth(t));
      g.position.y = deck * smooth(t) + Math.sin(t * Math.PI) * 2.4;
      g.scale.setScalar(1.25 + 3 * smooth(t));
    });
    this.tween(3600, (t) => (g.rotation.y = t * Math.PI * 4), undefined, 900);
    const tint = ["#ffd24a", "#ff5d73", "#6df2b8", "#7fc4ff", "#ff9df0"];
    for (let i = 0; i < 13; i++)
      this.burst(
        new Vector3(
          Math.sin(i * 2.4) * 4,
          2.2 + (i % 3) * 0.7,
          Math.cos(i * 2.4) * 2.6 - 0.8,
        ),
        tint[i % 5],
        90,
        2.3,
        1300,
        1,
        500 + i * 280,
      );
  }
  dices(dice: number[]) {
    if (dice[0]) this.put(dice);
  }
  // Follow a cell, or show the whole board with -1.
  watchCell(cell: number) {
    this.focus = cell;
    this.wake(900);
  }
  home() {
    this.loose(false);
    this.focus = -1;
    this.wake(1200);
  }
  select(cell: number) {
    this.chosen = cell;
    this.ring.visible = cell >= 0;
    if (cell >= 0) {
      const [x, z] = middle(cell),
        [w, d] = span(cell);
      this.ring.geometry =
        this.ring.userData[w === d ? "big" : w < d ? "wide" : "tall"];
      this.ring.position.set(x, 0.03, z);
    }
    this.wake();
  }
  // Still pictures of the models, for the flat board and the cards.
  static async portraits() {
    const kit = await Kit.load();
    const names = [
        ...cells.map((_, i) => () => {
          const [w, d] = i & 7 ? [1, 0.92] : [2.2, 1.5],
            g = kit.place(i, w, d);
          if (i === 8)
            [
              ["taxi", -0.5, 0.35, 0.5, 100],
              ["bus", 0.35, 0.3, 0.72, 0],
              ["car", -0.2, -0.3, 0.5, 70],
              ["van", 0.55, -0.35, 0.5, 10],
              ["scooter", -0.8, -0.1, 0.32, 20],
            ].forEach((v) => {
              const [n, x, z, s, t] = v as [
                  string,
                  number,
                  number,
                  number,
                  number,
                ],
                m = kit.mesh(n, s);
              m.position.set(x, 0.05, z);
              m.rotation.y = (t * Math.PI) / 180;
              g.add(m);
            });
          return g;
        }),
        ...figures.map(([n, , turn]) => () => {
          const g = new Group(),
            m = kit.mesh(n);
          m.rotation.y = turn + 0.6;
          g.add(m);
          return g;
        }),
        ...["house", "hotel"].map((n) => () => {
          const g = new Group(),
            m = kit.mesh(n);
          m.rotation.y = n === "hotel" ? 0.3 : 0.45;
          g.add(m);
          return g;
        }),
      ],
      px = 200,
      r = new WebGLRenderer({
        antialias: true,
        alpha: true,
        preserveDrawingBuffer: true,
      }),
      out = document.createElement("canvas");
    out.width = px * 8;
    out.height = px * 5;
    r.setSize(px * 2, px * 2);
    r.toneMapping = NeutralToneMapping;
    r.shadowMap.enabled = true;
    const env = new PMREMGenerator(r).fromScene(
      new RoomEnvironment(),
      0.04,
    ).texture;
    const c = new PerspectiveCamera(24, 1, 0.1, 30);
    names.forEach((n, i) => {
      const w = new World(),
        m = n(),
        sun = new DirectionalLight("#fff0d8", 2.9);
      w.environment = env;
      w.environmentIntensity = 0.5;
      sun.position.set(-3, 6, 4);
      sun.castShadow = true;
      sun.shadow.mapSize.set(1024, 1024);
      Object.assign(sun.shadow.camera, {
        left: -2,
        right: 2,
        top: 2,
        bottom: -2,
      });
      sun.shadow.normalBias = 0.02;
      w.add(m, sun, new HemisphereLight("#eaf3ff", "#c98a6a", 0.9));
      const b = new Box3().setFromObject(m).getBoundingSphere(new Sphere()),
        d =
          (b.radius / Math.sin((12 * Math.PI) / 180)) *
          (i < 32 ? (i & 7 ? 0.84 : 0.92) : 0.88);
      c.position.set(b.center.x, b.center.y + d * 0.42, b.center.z + d * 0.9);
      c.lookAt(b.center);
      r.render(w, c);
      out
        .getContext("2d")!
        .drawImage(r.domElement, (i % 8) * px, (i >> 3) * px, px, px);
    });
    r.dispose();
    return out.toDataURL("image/webp", 0.86);
  }
  private toss(g: BufferGeometry, m: Material) {
    g.dispose();
    m.dispose();
  }
  dispose() {
    this.gone = true;
    cancelAnimationFrame(this.frame);
    this.watch.disconnect();
    this.controls.dispose();
    this.world.traverse((o: Object3D) => {
      const m = o as Mesh;
      if (!m.geometry) return;
      m.geometry.dispose();
      for (const v of [m.material].flat()) {
        (v as MeshStandardMaterial).map?.dispose();
        v.dispose();
      }
    });
    this.soft.dispose();
    this.kit?.water.normalMap!.dispose();
    this.world.environment?.dispose();
    this.sun.shadow.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }
}
