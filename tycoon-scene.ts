// The 3D table. Loaded only when a game of Cờ tỉ phú opens.
import {
  AdditiveBlending,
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
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { cells, hotel, money, size, walkTime, type Happening } from "./tycoon";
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
import { model } from "./tycoon-models";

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
const nameOf = (i: number) =>
  cells[i].kind === "station"
    ? "station"
    : cells[i].kind === "luck"
      ? "luck" + cells[i].deck
      : i;
const scaleOf = (i: number) =>
  i & 7 ? (cells[i].kind === "land" ? 0.92 : 0.86) : 1.05;
// Landmarks are a little taller than their models.
const tall = (i: number) => (i & 7 ? 1.22 : 1);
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
  private sun = new DirectionalLight("#fff1d6", 2.5);
  private solid = new MeshLambertMaterial({ vertexColors: true });
  private marks: Mesh[] = [];
  private frames: Mesh[] = [];
  private bases: Mesh[] = [];
  private homes: Group[] = [];
  private tokens = new Map<string, Group>();
  private dice: Mesh[] = [];
  private petals: Mesh[] = [];
  private ring: Mesh;
  private teamPaint: MeshLambertMaterial[];
  private tweens: Tween[] = [];
  private busy = new Set<string>();
  private view: Look = { seats: [], own: {} };
  private frame = 0;
  private until = 0;
  private last = 0;
  private slow: number[] = [];
  private level = 0;
  private fit = 20;
  private mid = 0;
  private tilt = 0.95;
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
    const side = new MeshLambertMaterial({ color: "#6b1218" }),
      top = new MeshLambertMaterial({ map });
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
      new BoxGeometry(all + 0.3, 0.12, all + 0.3),
      new MeshLambertMaterial({ color: "#c8963a" }),
    );
    foot.position.y = -0.42;
    this.world.add(foot);
    this.world.add(new HemisphereLight("#ffffff", "#c98a6a", 2.1));
    const sun = this.sun;
    sun.position.set(-6, 13, 5);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.02;
    Object.assign(sun.shadow.camera, {
      left: -8,
      right: 8,
      top: 8,
      bottom: -8,
      near: 2,
      far: 30,
    });
    this.world.add(sun);
    this.teamPaint = teams.map(
      (c) =>
        new MeshLambertMaterial({
          color: c,
          emissive: c,
          emissiveIntensity: 0.25,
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
    const wide = outline(1, 1.7, 0.075),
      long = outline(1.7, 1, 0.075),
      disc = new CylinderGeometry(0.5, 0.52, 0.05, 28);
    const gold = new MeshBasicMaterial({ color: "#ffe14d" });
    this.ring = new Mesh(wide, gold);
    this.ring.position.y = 0.03;
    this.ring.visible = false;
    this.ring.userData = {
      wide: outline(1, 1.7, 0.1),
      tall: outline(1.7, 1, 0.1),
      big: outline(1.7, 1.7, 0.1),
    };
    this.world.add(this.ring);
    cells.forEach((c, i) => {
      const [x, z] = stand(i),
        m = new Mesh(model(nameOf(i)), this.solid);
      m.castShadow = m.receiveShadow = true;
      m.position.set(x, 0, z);
      m.scale
        .set(1, tall(i), 1)
        .multiplyScalar(scaleOf(i) * (c.price && c.kind !== "tax" ? 0.78 : 1));
      m.userData.cell = i;
      this.world.add(m);
      this.marks[i] = m;
      if (!c.price || c.kind === "tax") return;
      const [a, b] = middle(i),
        f = new Mesh((i >> 3) & 1 ? long : wide, this.teamPaint[0]);
      f.position.set(a, 0.012, b);
      f.visible = false;
      const d = new Mesh(disc, this.teamPaint[0]);
      d.position.set(x, 0.01, z);
      d.visible = false;
      d.receiveShadow = true;
      const g = new Group();
      this.world.add(f, d, g);
      this.frames[i] = f;
      this.bases[i] = d;
      this.homes[i] = g;
    });
    const faces = [2, 5, 1, 6, 3, 4].map(
        (n) => new MeshLambertMaterial({ map: face(n) }),
      ),
      cube = new RoundedBoxGeometry(0.8, 0.8, 0.8, 3, 0.1);
    for (const x of [-0.62, 0.62]) {
      const d = new Mesh(cube, faces);
      d.position.set(x, 0.4, 0.2);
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
    const m = ray.intersectObjects(this.marks, false)[0],
      p = ray.ray.intersectPlane(new Plane(Y, 0), new Vector3());
    return m ? (m.object.userData.cell as number) : p ? cellAt(p.x, p.z) : -1;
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
    this.tilt = Math.min(0.9, Math.max(0.4, 0.48 + (w / h - 1) * 0.62));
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
    this.controls.minDistance = high * 0.3;
    this.controls.maxDistance = high * 1.25;
    this.loose(false);
    this.aim(high, 0);
    this.wake(300);
  }
  // Put the camera at a distance from a point on the board.
  private aim(d: number, x: number, z = this.mid) {
    this.controls.target.set(x, 0, z);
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
    const ambient = this.petals.length > 0;
    // Falling petals alone do not need every frame.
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
    if (ambient) this.fall(now);
    if (!this.free) this.follow(Math.min(gap, 50));
    this.controls.update();
    if (moving) this.renderer.shadowMap.needsUpdate = true;
    this.renderer.render(this.world, this.camera);
    if (moving && gap < 400) this.judge(gap);
    this.frame =
      this.tweens.length || ambient || now < this.until
        ? requestAnimationFrame(this.render)
        : 0;
  };
  // Draw less when the device cannot keep up.
  private judge(gap: number) {
    this.slow.push(gap);
    if (this.slow.length < 45) return;
    const mid = [...this.slow].sort((a, b) => a - b)[22];
    this.slow = [];
    this.host.dataset.ms = mid.toFixed(1);
    if (this.level === 3 && mid > 75) return this.on.fail();
    if (mid < 27 || this.level === 3) return;
    this.level++;
    this.host.dataset.level = String(this.level);
    if (this.level === 2) {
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
      d = this.fit;
    if (this.focus >= 0 && !this.calm) {
      const [a, b] = middle(this.focus),
        k = this.small ? 0.62 : 0.16;
      x = a * k;
      z = this.mid + (b - this.mid) * k;
      d *= this.small ? 0.66 : 0.93;
    }
    const want = new Vector3(
        x,
        Math.cos(this.tilt) * d,
        z + Math.sin(this.tilt) * d,
      ),
      k = this.calm ? 1 : 1 - Math.exp(-gap / 260);
    if (want.distanceToSquared(this.camera.position) < 1e-4) return;
    this.controls.target.lerp(new Vector3(x, 0, z), k);
    this.camera.position.lerp(want, k);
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
      body = new Mesh(model("p" + piece), this.solid);
    base.position.y = 0.035;
    body.position.y = 0.06;
    base.castShadow = body.castShadow = true;
    g.add(base, body);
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
      const first = !m.userData.set;
      m.userData.set = true;
      this.frames[i].visible = this.bases[i].visible = !!o;
      if (o)
        this.frames[i].material = this.bases[i].material =
          this.teamPaint[this.team(o.id)];
      const to = scaleOf(i) * (o ? 1 : 0.78),
        from = m.scale.x,
        up = tall(i);
      if (Math.abs(to - from) > 0.01) {
        if (first || this.calm) m.scale.set(to, to * up, to);
        else
          this.tween(700, (t) =>
            m.scale.set(
              from + (to - from) * t,
              (from + (to - from) * bounce(t) + Math.sin(t * Math.PI) * 0.25) *
                up,
              from + (to - from) * t,
            ),
          );
      }
      this.settle(i, o?.level ?? 0, first ? 99 : (was?.level ?? 0));
    });
    this.renderer.shadowMap.needsUpdate = true;
    this.wake(100);
  }
  private settle(i: number, level: number, was: number) {
    const g = this.homes[i],
      side = (i >> 3) & 1,
      [x, z] = lane(i);
    g.clear();
    const add = (
      name: string,
      k: number,
      n: number,
      s: number,
      lands: boolean,
    ) => {
      const m = new Mesh(model(name), this.solid),
        o = (k - (n - 1) / 2) * 0.215;
      m.castShadow = true;
      m.scale.setScalar(s);
      const to = side
        ? [x + (i >> 3 === 1 ? -0.48 : 0.48), z + o]
        : [x + o, z - 0.47];
      m.position.set(to[0], 0, to[1]);
      if (side && name === "hotel") m.rotation.y = Math.PI / 2;
      g.add(m);
      if (lands && !this.calm) {
        m.position.y = 3;
        this.tween(
          520,
          (t) => {
            m.position.y = drop(t) * (t < 0.6 ? 3 : 1);
          },
          undefined,
          (k - was) * 110,
        );
      }
    };
    if (level === hotel) add("hotel", 0, 1, 0.95, was < hotel);
    else for (let k = 0; k < level; k++) add("house", k, level, 1.2, k >= was);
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
        },
      );
    } else if (e.kind === "jam") this.focus = 8;
    else if (e.kind === "pay") {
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
    } else if (e.kind === "build")
      setTimeout(() => this.spark(e.cell, "#ffe08a"), 450);
    else if (e.kind === "trade") this.coins(this.where(e.id), this.where(e.to));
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
      d.position.set(i ? 0.62 : -0.62, 0.4, 0.2);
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
        from = new Vector3(i ? 2.6 : 1.2, 0, 3.6),
        to = new Vector3(i ? 0.62 : -0.62, 0, 0.2),
        q = new Quaternion();
      this.tween(1000 + i * 90, (t) => {
        const left = (1 - t) ** 2;
        d.quaternion.copy(q.setFromAxisAngle(axis, left * 15)).multiply(end);
        d.position.lerpVectors(from, to, 1 - left);
        // Three bounces, each one lower.
        d.position.y = 0.4 + Math.abs(Math.cos(t * Math.PI * 2.5)) * left * 2.4;
        if (t < 1) d.position.y += Math.min(1, left * 9) * 0.22;
      });
    });
  }
  private coins(from: Vector3, to: Vector3) {
    const g = new CylinderGeometry(0.13, 0.13, 0.04, 14),
      m = new MeshLambertMaterial({
        color: "#ffc93c",
        emissive: "#a86400",
        emissiveIntensity: 0.5,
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
        size: 0.22,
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
      g.position.y = Math.sin(t * Math.PI) * 2.4;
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
  static portraits() {
    const names = [
        ...cells.map((_, i) => nameOf(i)),
        ...[0, 1, 2, 3, 4, 5].map((i) => "p" + i),
        "house",
        "hotel",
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
    const c = new PerspectiveCamera(24, 1, 0.1, 30),
      solid = new MeshLambertMaterial({ vertexColors: true });
    names.forEach((n, i) => {
      const w = new World(),
        m = new Mesh(model(n), solid),
        sun = new DirectionalLight("#fff1d6", 2.5);
      sun.position.set(-3, 6, 4);
      w.add(m, sun, new HemisphereLight("#fff", "#c98a6a", 2.1));
      m.geometry.computeBoundingSphere();
      const b = m.geometry.boundingSphere!,
        d = b.radius / Math.sin((12 * Math.PI) / 180) / 1.1;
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
        (v as MeshLambertMaterial).map?.dispose();
        v.dispose();
      }
    });
    this.sun.shadow.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }
}
