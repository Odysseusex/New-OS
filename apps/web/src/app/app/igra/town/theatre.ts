// The stage of the kitchen: one 2D canvas, a clock of its own, pictures that are moved, one picture opening over another, crumbs, flour and steam, and the
// finger. What is played on it stands in show.ts. Everything lives in design units about the middle of the product (a big good is ~280 wide); `px` things
// (the line of ingredients, the dock) in css px from the upper left corner. Nothing here makes React draw.
import META from "./kitchen.json";

type G = CanvasRenderingContext2D;
type Meta = { px: number[]; unit?: number[]; up?: number; at?: number[] | Record<string, number[]>; from?: number[]; k?: number };
const M = META as unknown as Record<string, Meta>;
const ROOT = "/site/app/igra";
const V = "?v=1";
export interface Pic { img: CanvasImageSource; w: number; h: number; pw: number; ph: number }
export type Ease = (t: number) => number;
export const lin: Ease = (t) => t;
export const out: Ease = (t) => 1 - (1 - t) ** 3;
export const inn: Ease = (t) => t * t;
export const io: Ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
export const back: Ease = (t) => 1 + 2.3 * (t - 1) ** 3 + 1.3 * (t - 1) ** 2;
/** Falls and lands: one soft bounce. */
export const drop: Ease = (t) => (t < 0.72 ? (t / 0.72) ** 2 : 1 - 0.07 * Math.sin(((t - 0.72) / 0.28) * Math.PI));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
let seed = 11;
export const rnd = (a = 1, b = 0) => { seed = (seed * 16807) % 2147483647; return b + ((seed & 0xffffff) / 0xffffff) * (a - b); };
export const canvas = (w: number, h: number) => { const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };

/* ── pictures ── */
export const picSrc = (name: string) => (name.startsWith("/") ? name : `${ROOT}/town/kitchen/${name}.webp${V}`);
const shelf = new Map<string, Promise<Pic | null>>(), have = new Map<string, Pic>();
/** A picture of the kitchen by its name, `/…` = any other address. Missing = null: the thing is simply left out. */
export function fetchPic(name: string): Promise<Pic | null> {
  let p = shelf.get(name);
  if (p) return p;
  p = (async () => {
    const img = new Image();
    img.src = picSrc(name);
    try { await img.decode(); } catch { shelf.delete(name); return null; }
    let src: CanvasImageSource = img;
    try { src = await createImageBitmap(img); } catch { /* an old browser draws the image itself */ }
    const u = M[name]?.unit, k = u ? u[0] / img.naturalWidth : 1, pic = { img: src, w: u?.[0] ?? img.naturalWidth, h: u?.[1] ?? img.naturalHeight * k, pw: img.naturalWidth, ph: img.naturalHeight };
    have.set(name, pic);
    return pic;
  })();
  shelf.set(name, p);
  return p;
}
export const pic = (name: string) => have.get(name) ?? null;
/** Lets go of everything big a moment after the kitchen was left: the town under it needs the memory. */
let leaving = 0;
export const keepPics = () => clearTimeout(leaving);
export function leavePics() {
  clearTimeout(leaving);
  leaving = window.setTimeout(() => { have.forEach((p) => (p.img as ImageBitmap).close?.()); have.clear(); shelf.clear(); }, 1500);
}
export const info = (name: string) => M[name];
/** A point of the untouched picture of a set -> units from the middle of its frame. */
export const raw = (set: string, x: number, y: number): [number, number] => { const m = M[`${set}@`], u = M[set].unit!; return [(x - m.from![0]) * m.k! - u[0] / 2, (y - m.from![1]) * m.k! - u[1] / 2]; };
/** A point of the packed picture (its own pixels) -> units from its middle. */
export const packed = (name: string, x: number, y: number): [number, number] => { const m = M[name], k = m.unit![0] / m.px[0]; return [x * k - m.unit![0] / 2, y * k - m.unit![1] / 2]; };
export const put = (g: G, p: Pic | null, x = 0, y = 0, s = 1) => { if (p) g.drawImage(p.img, x - (p.w * s) / 2, y - (p.h * s) / 2, p.w * s, p.h * s); };
/** One cell of an atlas, `size` = its longer side. */
export function bit(g: G, sheet: string, name: string, x: number, y: number, size: number) {
  const p = pic(sheet), a = (M[sheet]?.at as Record<string, number[]> | undefined)?.[name];
  if (!p || !a) return;
  const k = size / Math.max(a[2], a[3]);
  g.drawImage(p.img, a[0], a[1], a[2], a[3], x - (a[2] * k) / 2, y - (a[3] * k) / 2, a[2] * k, a[3] * k);
}

/** The same picture in another colour: rye dough, a wet crust. */
export function tint(p: Pic, colour: string, shine = 0): Pic {
  const c = canvas(p.pw, p.ph), g = c.getContext("2d")!;
  g.drawImage(p.img, 0, 0); g.globalCompositeOperation = "source-atop"; g.fillStyle = colour; g.fillRect(0, 0, p.pw, p.ph);
  if (shine) { g.globalCompositeOperation = "source-atop"; g.globalAlpha = shine; const r = p.pw * 0.5; g.save(); g.translate(p.pw * 0.36, p.ph * 0.24); g.rotate(-0.25); g.scale(1, 0.34); g.drawImage(softs().dust, -r, -r, 2 * r, 2 * r); g.restore(); }
  return { ...p, img: c };
}
export const marks = (name: string) => (META as unknown as Record<string, { marks?: Record<string, number[] | number[][]> }>)[name]?.marks ?? {};

/* ── soft things made once ── */
function soft(size: number, paint: (g: G, r: number) => void) { const c = canvas(size, size), g = c.getContext("2d")!; paint(g, size / 2); return c; }
const ball = (stops: [number, string][]) => soft(128, (g, r) => { const f = g.createRadialGradient(r, r, 0, r, r, r); stops.forEach(([a, c]) => f.addColorStop(a, c)); g.fillStyle = f; g.fillRect(0, 0, 128, 128); });
let SOFT: Record<"puff" | "steam" | "glow" | "shade" | "star" | "dust" | "light", HTMLCanvasElement> | null = null;
export const softs = () => (SOFT ??= {
  puff: soft(160, (g, r) => { // a small cloud, not a ball
    const one = ball([[0, "rgba(255,252,245,.56)"], [0.45, "rgba(255,250,240,.25)"], [1, "rgba(255,250,240,0)"]]);
    for (let i = 0; i < 17; i++) { const a = i * 2.4 + Math.sin(i * 5), d = r * 0.6 * Math.sqrt(i / 17), z = r * (0.28 + 0.13 * ((i * 7) % 3)); g.drawImage(one, r + Math.cos(a) * d - z, r + Math.sin(a) * d * 0.8 - z, 2 * z, 2 * z); }
  }),
  steam: ball([[0, "rgba(255,255,255,.55)"], [0.5, "rgba(255,255,255,.22)"], [1, "rgba(255,255,255,0)"]]),
  glow: ball([[0, "rgba(255,236,178,1)"], [0.25, "rgba(255,206,112,.95)"], [0.55, "rgba(255,158,52,.62)"], [1, "rgba(255,120,24,0)"]]),
  light: ball([[0, "rgba(255,236,196,.95)"], [0.42, "rgba(255,206,132,.46)"], [1, "rgba(255,186,100,0)"]]),
  shade: ball([[0, "rgba(74,32,10,.62)"], [0.55, "rgba(74,32,10,.34)"], [1, "rgba(74,32,10,0)"]]),
  dust: ball([[0, "rgba(255,253,248,.9)"], [0.55, "rgba(255,252,244,.5)"], [0.8, "rgba(255,252,244,.16)"], [1, "rgba(255,252,244,0)"]]),
  star: soft(96, (g, r) => {
    g.translate(r, r); g.fillStyle = "#fff6d0"; g.beginPath();
    for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4, d = i % 2 ? r * 0.14 : r * 0.94; g.lineTo(Math.cos(a) * d, Math.sin(a) * d); }
    g.closePath(); g.fill(); g.fillStyle = "#ffffff"; g.beginPath(); g.arc(0, 0, r * 0.2, 0, 7); g.fill();
  }),
});

/* ── one picture opening over another ── */
const MASK = 200;
export class Reveal {
  private mask = canvas(MASK, MASK);
  private made: HTMLCanvasElement;
  private dirty = false;
  readonly g: G;
  constructor(readonly pic: Pic, px: number) {
    const w = Math.min(pic.pw, Math.round(px));
    this.made = canvas(w, (w * pic.ph) / pic.pw);
    this.g = this.mask.getContext("2d")!;
    // the mask's pen works in the picture's own units, its middle at 0, 0
    this.g.setTransform(MASK / pic.w, 0, 0, MASK / pic.h, MASK / 2, MASK / 2);
  }
  stamp(x: number, y: number, r: number) { this.g.beginPath(); this.g.arc(x, y, r, 0, 7); this.g.fill(); this.dirty = true; }
  /** A soft round brush: for dust and gloss. */
  dab(x: number, y: number, r: number, a = 1) { this.g.globalAlpha = a; this.g.drawImage(softs().dust, x - r, y - r, 2 * r, 2 * r); this.g.globalAlpha = 1; this.dirty = true; }
  pen(f: (g: G) => void) { f(this.g); this.dirty = true; }
  draw(g: G, x = 0, y = 0) {
    if (this.dirty) {
      const c = this.made.getContext("2d")!, { width: w, height: h } = this.made;
      c.globalCompositeOperation = "copy"; c.drawImage(this.mask, 0, 0, w, h);
      c.globalCompositeOperation = "source-in"; c.drawImage(this.pic.img, 0, 0, w, h);
      this.dirty = false;
    }
    g.drawImage(this.made, x - this.pic.w / 2, y - this.pic.h / 2, this.pic.w, this.pic.h);
  }
  free() { this.made.width = this.mask.width = 0; }
}

/* ── things on the stage ── */
/** table, oven = belong to one side of the kitchen and leave with it; free = stays before the eyes while the camera turns; px = css px. */
export type Room = "table" | "oven" | "free" | "px";
export interface Thing { z: number; room: Room; x: number; y: number; sx: number; sy: number; rot: number; a: number; /** The point it stands on, in its own units: squashing happens towards it. */ foot: number; draw(g: G, t: number): void; gone?: boolean }
interface Speck { kind: "puff" | "steam" | "bit" | "dot" | "star"; room: Room; x: number; y: number; vx: number; vy: number; g: number; r: number; vr: number; rot: number; life: number; full: number; size: number; grow: number; c: string; sheet?: string; floor: number; over?: () => void }

/** What the finger is asked for. `auto` plays it when nobody does; `done` ends it. */
export interface Gesture {
  down?(x: number, y: number): void; move?(x: number, y: number, dx: number, dy: number): void; up?(): void;
  auto(dt: number): void; done(): boolean;
  /** The way the pale hand goes, t 0…1, and the dotted line under it. */
  hand?(t: number): [number, number]; line?: [number, number][]; pressing?: boolean; /** How full it is, for tests. */ level?(): number; tick?(dt: number): void;
}

export class Theatre {
  readonly g: G; W = 0; H = 0; S = 1; dpr = 1; cx = 0; cy = 0; time = 0;
  /** Taps hurry it along; an act may also be played faster as a whole. */
  rate = 1; hurry = 1; /** The finished good is being looked at: no tap shortens it. */ calm = false; /** «Back»: the rest of it in a wink, whatever it still asks for. */ skip = false;
  cam = { x: 0, zoom: 1, fx: 0, fy: 0 };
  onCam?: (x: number, zoom: number) => void; onTap?: (x: number, y: number) => boolean;
  things: Thing[] = []; private specks: Speck[] = [];
  private tweens = new Set<{ t: number; ms: number; f: (v: number) => void; ease: Ease; ok: () => void }>();
  private raf = 0; private last = 0; private dead = false; private slow = 0; private seenCam = [-1, -1];
  private ask: { g: Gesture; ok: (touched: boolean) => void; idle: number; wait: number; touched: boolean; down: boolean; t: number; first: boolean; /** A tap where a stroke is wanted carries the work a little further. */ help: number; still: number; way: number } | null = null;
  /** The finger's way through the last gesture, for «then and now». */
  trail: number[] = [];
  private px = 0; private py = 0;
  constructor(readonly el: HTMLCanvasElement) { this.g = el.getContext("2d")!; }

  /* layout */
  resize(W: number, H: number, top: number, bottom: number) {
    this.W = W; this.H = H;
    const want = Math.min(window.devicePixelRatio || 1, 2.5, Math.sqrt(2.9e6 / Math.max(1, W * H)));
    this.dpr = Math.max(1, this.slow >= 2 ? Math.min(want, 1.25) : this.slow ? Math.min(want, 1.6) : want);
    this.el.width = Math.round(W * this.dpr); this.el.height = Math.round(H * this.dpr);
    const free = H - top - bottom;
    this.S = Math.max(0.5, Math.min((W - 20) / 336, free / 392, 1.9)); this.cx = W / 2; this.cy = top + free * 0.53;
    this.seenCam = [-1, -1];
    this.bounds = [top, bottom];
  }
  private bounds: [number, number] = [0, 0];
  /** Screen px -> units. */
  ux = (x: number) => (x - this.cx) / this.S; uy = (y: number) => (y - this.cy) / this.S;

  /* the clock */
  start() {
    const step = (now: number) => {
      if (this.dead) return;
      this.raf = requestAnimationFrame(step);
      const real = this.last ? now - this.last : 16; this.last = now;
      this.watch(real);
      this.frame(this.skip ? 150 : Math.min(50, real) * this.rate * this.hurry);
    };
    this.raf = requestAnimationFrame(step);
  }
  /** Everything that was going on is forgotten: another good is made from the beginning. */
  clear() { this.tweens.clear(); this.things = []; this.specks = []; this.ask = null; this.hurry = 1; this.calm = false; this.cam = { x: 0, zoom: 1, fx: 0, fy: 0 }; }
  stop() { this.dead = true; cancelAnimationFrame(this.raf); this.clear(); this.el.width = this.el.height = 0; }
  private late = 0;
  /** A weak phone: fewer pixels instead of fewer frames. (Steady 33 ms is a phone saving its battery: leave it.) */
  private watch(ms: number) { this.late = ms > 38 && ms < 200 ? this.late + 1 : Math.max(0, this.late - 0.25); if (this.late > 24 && this.slow < 2) { this.slow++; this.late = 0; this.resize(this.W, this.H, ...this.bounds); } }
  frame(dt: number) {
    this.time += dt;
    for (const w of Array.from(this.tweens)) { w.t += dt; const k = clamp(w.t / w.ms); w.f(w.ease(k)); if (k >= 1) { this.tweens.delete(w); w.ok(); } }
    const a = this.ask;
    if (a) {
      a.t += dt; a.g.tick?.(dt);
      const stroke = !a.g.pressing; if (a.down) a.still += dt; else a.idle += dt;
      if (this.skip || (a.down ? stroke && a.still > 520 : a.idle > a.wait)) a.g.auto(dt); else if (a.help > 0) { a.help -= dt; a.g.auto(dt); }
      if (a.g.done()) { this.ask = null; a.ok(a.touched && (!stroke || a.way > 30)); }
    }
    for (const s of this.specks) {
      s.life -= dt; if (s.life <= 0) continue;
      const k = dt / 1000; s.vy += s.g * k; s.x += s.vx * k; s.y += s.vy * k; s.rot += s.vr * k; s.size += s.grow * k;
      if (s.y > s.floor && s.vy > 0) { if (s.over) { s.over(); s.life = 0; } else { s.y = s.floor; s.vy *= -0.22; s.vx *= 0.5; s.vr *= 0.4; } }
    }
    this.specks = this.specks.filter((s) => s.life > 0);
    this.paint();
  }
  tween = (ms: number, f: (v: number) => void, ease: Ease = out) => new Promise<void>((ok) => { f(ease(0)); this.tweens.add({ t: 0, ms: Math.max(1, ms), f, ease, ok }); });
  wait = (ms: number) => this.tween(ms, () => undefined, lin);

  /* drawing */
  add(o: Partial<Thing> & { draw: Thing["draw"] }): Thing {
    const t: Thing = { z: 20, room: "free", x: 0, y: 0, sx: 1, sy: 1, rot: 0, a: 1, foot: 0, ...o };
    this.things.push(t); this.things.sort((p, q) => p.z - q.z);
    return t;
  }
  remove(...t: (Thing | null | undefined)[]) { t.forEach((x) => { if (x) x.gone = true; }); this.things = this.things.filter((x) => !x.gone); }
  private space(room: Room) {
    const d = this.dpr, { x, zoom, fx, fy } = this.cam;
    if (room === "px") return this.g.setTransform(d, 0, 0, d, 0, 0);
    const shift = room === "table" ? -x * this.W * 1.06 : room === "oven" ? (1 - x) * this.W * 1.06 : 0, z = zoom;
    // zoom about a point of the screen
    this.g.setTransform(d * this.S * z, 0, 0, d * this.S * z, d * (fx + (this.cx + shift - fx) * z), d * (fy + (this.cy - fy) * z));
  }
  private paint() {
    const g = this.g, { cam } = this;
    if (cam.x !== this.seenCam[0] || cam.zoom !== this.seenCam[1]) { this.seenCam = [cam.x, cam.zoom]; this.onCam?.(cam.x, cam.zoom); }
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, this.el.width, this.el.height);
    let sprinkled = false;
    for (const t of this.things) {
      if (!sprinkled && t.z >= 50) { this.sprinkle(); sprinkled = true; }
      if (t.a <= 0.003 || (t.room === "oven" && cam.x < 0.02) || (t.room === "table" && cam.x > 0.98)) continue;
      this.space(t.room); g.globalAlpha = Math.min(1, t.a); g.translate(t.x, t.y + t.foot);
      if (t.rot) g.rotate(t.rot);
      g.scale(t.sx, t.sy); g.translate(0, -t.foot);
      t.draw(g, this.time);
    }
    if (!sprinkled) this.sprinkle();
    if (this.ask) this.lead();
    g.globalAlpha = 1;
  }
  private sprinkle() {
    const g = this.g, s = softs();
    let room: Room | null = null;
    for (const p of this.specks) {
      if (room !== p.room) { room = p.room; this.space(room); }
      const k = p.life / p.full, a = p.kind === "bit" ? Math.min(1, k * 6) : p.kind === "steam" ? Math.sin(Math.PI * k) * 0.8 : p.kind === "puff" ? k ** 1.5 * 0.9 * Math.min(1, (1 - k) * 14) : Math.min(1, k * 1.6);
      g.globalAlpha = a;
      if (p.kind === "puff" || p.kind === "steam") g.drawImage(p.kind === "puff" ? s.puff : s.steam, p.x - p.size, p.y - p.size * 0.9, p.size * 2, p.size * 1.8);
      else if (p.kind === "star") { const z = p.size * Math.sin(Math.PI * k); g.drawImage(s.star, p.x - z, p.y - z, z * 2, z * 2); }
      else if (p.kind === "dot") { g.fillStyle = p.c; g.beginPath(); g.arc(p.x, p.y, p.size, 0, 7); g.fill(); }
      else { g.save(); g.translate(p.x, p.y); g.rotate(p.rot); bit(g, p.sheet!, p.c, 0, 0, p.size); g.restore(); }
    }
  }

  /* crumbs, flour, steam */
  speck(o: Partial<Speck> & { kind: Speck["kind"]; x: number; y: number }) {
    if (this.specks.length > 150) this.specks.shift();
    const life = o.life ?? 600;
    this.specks.push({ room: "free", vx: 0, vy: 0, g: 0, r: 0, vr: 0, rot: 0, full: life, size: 6, grow: 0, c: "#fff", floor: 1e9, ...o, life });
  }
  puff(x: number, y: number, n = 8, r = 60, size = 26, room: Room = "free") {
    for (let i = 0; i < n * 1.6; i++) { const a = rnd(6.283), d = Math.sqrt(rnd(1)) * r * 0.75, v = rnd(1.3, 0.3) * r; this.speck({ kind: "puff", room, x: x + Math.cos(a) * d, y: y + Math.sin(a) * d * 0.5, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.45 - 22, size: size * rnd(1.9, 0.9), grow: size * rnd(2.2, 1.2), life: rnd(700, 340) }); }
    for (let i = 0; i < n; i++) { const a = rnd(6.283), v = rnd(2.6, 1) * r; this.speck({ kind: "dot", room, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.6 - 60, g: 420, size: rnd(2.2, 0.9), life: rnd(620, 380), c: "#fffaf0" }); }
  }
  steam(x: number, y: number, n = 7, w = 70, room: Room = "free", size = 26) { for (let i = 0; i < n; i++) this.speck({ kind: "steam", room, x: x + rnd(w, -w), y: y + rnd(14, -14), vx: rnd(10, -10), vy: -rnd(78, 44), size: size * rnd(1.2, 0.7), grow: size * 0.7, life: rnd(1500, 850) }); }
  stars(x: number, y: number, n = 8, w = 120, h = 90) { for (let i = 0; i < n; i++) void this.wait(i * 45).then(() => this.speck({ kind: "star", x: x + rnd(w, -w), y: y + rnd(h, -h), size: rnd(20, 9), life: rnd(620, 380), vy: -10 })); }
  /** Lifted corner of the eye: the whole thing squashes and comes back. */
  squash = (t: Thing, k = 0.16, ms = 360) => this.tween(ms, (p) => { const w = Math.sin(p * Math.PI * 2.4) * (1 - p) ** 1.6 * k; t.sx = 1 + w; t.sy = 1 - w; }, lin);

  /* the finger */
  gesture(g: Gesture, first: boolean, wait: number): Promise<boolean> {
    const pace = this.rate; this.trail = []; this.hurry = 1; this.rate = Math.min(pace, 1.25);
    return new Promise<boolean>((done) => { const ok = (v: boolean) => { this.rate = Math.max(pace, this.rate > 1.25 ? this.rate : 0); done(v); }; this.ask = { g, ok, idle: 0, wait, touched: false, down: false, t: 0, first, help: 0, still: 0, way: 0 }; });
  }
  get asking() { return !!this.ask; }
  get finger(): [number, number] | null { return this.ask?.down ? [this.ux(this.px), this.uy(this.py)] : null; }
  pointer(kind: "down" | "move" | "up", x: number, y: number) {
    const a = this.ask, dx = (x - this.px) / this.S, dy = (y - this.py) / this.S;
    if (kind === "down") {
      this.px = x; this.py = y;
      if (this.onTap?.(x, y)) return;
      if (!a) { if (!this.calm) this.hurry = Math.min(1.7, 2.6 / this.rate); return; }
      a.down = true; a.touched = true; a.idle = 0; a.still = 0; a.help = 0; this.note(x, y); a.g.down?.(this.ux(x), this.uy(y));
    } else if (a?.down) {
      a.idle = 0;
      if (kind === "move") { this.px = x; this.py = y; this.note(x, y); const far = Math.hypot(dx, dy); a.way += far; if (far > 1.5) a.still = 0; a.g.move?.(this.ux(x), this.uy(y), dx, dy); } else { a.down = false; a.g.up?.(); a.idle = a.wait - 420; if (a.still > 0 || a.way < 8) a.help = 260; }
    }
  }
  private note(x: number, y: number) { const u = [this.ux(x) / 140, this.uy(y) / 140].map((v) => Math.round(v * 100) / 100); if (this.trail.length < 2 || Math.hypot(u[0] - this.trail.at(-2)!, u[1] - this.trail.at(-1)!) > 0.06) this.trail.push(...u); }
  /** At most 32 points of the finger's way. */
  way() { const n = this.trail.length / 2; if (n <= 32) return this.trail.slice(); const o: number[] = []; for (let i = 0; i < 32; i++) { const k = Math.round((i * (n - 1)) / 31); o.push(this.trail[2 * k], this.trail[2 * k + 1]); } return o; }
  private hand: HTMLCanvasElement | null = null;
  /** The hand with a dark rim: it is seen on dough and cream too. */
  private glove(p: Pic) {
    if (this.hand) return this.hand; const c = canvas(p.pw + 12, p.ph + 12), g = c.getContext("2d")!;
    for (let i = 0; i < 20; i++) { const a = i * 0.3142; g.drawImage(p.img, 6 + Math.cos(a) * 5, 6 + Math.sin(a) * 5, p.pw, p.ph); }
    g.globalCompositeOperation = "source-in"; g.fillStyle = "#6d3212"; g.fillRect(0, 0, c.width, c.height); g.globalCompositeOperation = "source-over"; g.drawImage(p.img, 6, 6, p.pw, p.ph);
    return (this.hand = c);
  }
  /** The dotted way and the pale hand on it: gone with the first touch. */
  private lead() {
    const a = this.ask!, g = this.g, { line, hand, pressing } = a.g;
    if (a.down) return;
    const alone = a.idle > a.wait, show = clamp((a.t - (a.touched ? 1e9 : 60)) / 260) * (alone ? 1 - clamp((a.idle - a.wait) / 300) : 1);
    if (show <= 0 || (alone && pressing)) return;
    this.space("free");
    if (line && line.length > 1) {
      const way = () => { g.beginPath(); line.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); };
      g.lineCap = "round"; g.lineJoin = "round"; g.globalAlpha = show * 0.5; g.strokeStyle = "rgba(120,50,10,.5)"; g.lineWidth = 11; way(); g.stroke();
      g.globalAlpha = show; g.strokeStyle = "#fffdf2"; g.lineWidth = 6.5; g.setLineDash([0.1, 14]); g.lineDashOffset = -a.t / 26; way(); g.stroke(); g.setLineDash([]);
    } else if (pressing && hand) {
      const [x, y] = hand(0), p = (a.t % 900) / 900;
      for (const q of [p, (p + 0.5) % 1]) { g.globalAlpha = show * (1 - q) * 0.45; g.strokeStyle = "rgba(110,48,10,1)"; g.lineWidth = 5 * (1 - q) + 5; g.beginPath(); g.ellipse(x, y, 16 + 50 * q, (16 + 50 * q) * 0.72, 0, 0, 7); g.stroke(); g.globalAlpha = show * (1 - q); g.strokeStyle = "#fffdf2"; g.lineWidth = 5 * (1 - q) + 1; g.beginPath(); g.ellipse(x, y, 16 + 50 * q, (16 + 50 * q) * 0.72, 0, 0, 7); g.stroke(); }
    }
    if (hand && a.first && !alone) {
      const t = (a.t % 1500) / 1500, k = clamp((t - 0.08) / 0.72), [x, y] = hand(io(k)), fade = t > 0.86 ? (1 - t) / 0.14 : clamp(t / 0.08), push = pressing ? 1 - 0.14 * clamp(Math.sin(k * Math.PI) * 2) : 1, p = pic("hand");
      if (p) { g.globalAlpha = show * fade; g.save(); g.translate(x, y); g.scale(push * 1.12, push * 1.12); g.drawImage(softs().shade, -6, 6, 82, 50); const rim = this.glove(p), m = 6 * (p.w / p.pw); g.drawImage(rim, -5 - m, -4 - m, p.w + 2 * m, p.h + 2 * m); g.restore(); }
    }
  }
}
