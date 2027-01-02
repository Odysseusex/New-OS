import { Actor } from "./actors";
import type { Camera } from "./camera";
import { frameAt, has } from "./clips";
import type { Fx } from "./fx";
import { toX, toY } from "./iso";
import { Item, SITE_ID } from "./item";
import { OPAQUE, fade, rgba, type Painter } from "./paint";
import { signsOf } from "./rules";
import { BITS_FILE, art, bit, type Region, type Textures } from "./textures";
import { TH, TW, type Home, type Id, type Sprite } from "./types";
import { Plant } from "./wild";

// The small life of things: sails, smoke, cows in the yard, people on a bench, water, lanterns, birds and butterflies.
// Places inside a building are given in cells of its square (u along i, v along j, up in cells), so a mirrored one stays right.

export type Live = Item | Actor | Plant;
const SWAY: Record<Id, number> = { birch: 3.2, cherry: 2.4, lilac: 1.2, spruce: 1.6, tulips: 1, daisies: 1, wheat: 2, flags: 1.6 };
/** Where smoke comes from when the picture does not say: u, v, up, ms between puffs. */
const SMOKE: Record<Id, [number, number, number, number]> = { bakery: [0.55, 1.0, 3.3, 560], cafe: [1.5, 1.5, 2.7, 900], tea: [2.2, 1.0, 1.4, 900], home: [0.7, 0.7, 2, 2600] };
/** Who belongs to a house: figure, u, v, mirrored. Drawn with it, from the back to the front. */
type Guest = [pic: string, u: number, v: number, mirror?: boolean];
const COWS: Guest[] = [["a-cow-0", 2.72, 0.98], ["a-cow-1", 2.28, 2.62, true], ["a-cow-2", 3.3, 2.1]];
const MOUTH = [15, 5], HAY = "crates/hay.webp";
const BELONG: Record<Id, Guest[]> = { farm: COWS, bakery: [["g-stand", 3.42, 3.02]], stage: [["p-dombra", 1.55, 1.45]] };
/** A family pleased often enough (rules.ts `signsOf`): a cat on the porch, then somebody on a bench before the house, then its good over the door. */
const CAT: Guest = ["a-cat-sit", 2.02, 0.62], BENCH: Guest = ["d-bench", 1.42, 1.82], REST = ["p-sit", "p-eat", "p-read"];
/** What grows round a plinth: along the two front edges, from the corners to the middle. */
const BLOOM = ["d-lilac", "d-barrel", "d-lilac"];
const SITTERS = ["p-eat", "p-read", "p-sit", "p-dombra"];
const signFile = (h: Home) => `goods/${h.likes[0]}-s.webp`;
const DARK = (a: number) => rgba(0.07, 0.13, 0.05, a);

interface Bird { x: number; y: number; vx: number; vy: number; t: number; s: number }
interface Fly { i: number; j: number; a: number; c: number; w: number }

export class Props {
  private birds: Bird[] = [];
  private nextBirds = 3500;
  private flies: Fly[] = Array.from({ length: 7 }, (_, k) => ({ i: 14 + ((k * 37) % 20), j: 12 + ((k * 23) % 18), a: k, c: k % 3, w: 0 }));
  homes: Home[] = [];
  /** Flowers played round the next gift's plinth. */
  private flowers = 0;
  /** See Frame.own: what grows on land not yet won steps back with it. */
  own = 0;
  /** Fences: cell of every piece, to know its neighbours. */
  private fence = new Map<number, Id>();
  constructor(private fx: Fx) {}
  files(): string[] { return ["a-bird-fly", "s-bow-2", "m-cloth"].map((n) => art[n]?.file).filter(Boolean); }
  town(items: readonly Item[], homes: Home[], flowers: number) {
    this.homes = homes;
    this.flowers = flowers;
    this.fence.clear();
    for (const x of items) if ((x.kind === "wattle" || x.kind === "fence") && !x.carried) this.fence.set(x.thing.i * 64 + x.thing.j, x.kind);
  }
  /** Files a thing needs besides its own picture. */
  picsOf(x: Item): string[] {
    const r: string[] = [], add = (n: string) => { const s = art[n]; if (s) r.push(s.file); };
    for (const [p] of BELONG[x.kind] ?? []) add(p);
    if (x.kind === "bench") SITTERS.forEach(add);
    if (x.kind === "mill") add("b-mill-sails");
    if (x.kind === "carousel") { add("b-carousel-base"); add("b-carousel-top:0"); }
    if (x.kind === "swing") { add("s-swing-back"); add("s-swing-seat:4"); add("s-swing-front"); add("s-swing-child"); }
    if (x.id === SITE_ID) { add("c-hammer"); add("c-eat"); }
    if (x.kind === "wattle") add("d-wattle:0");
    if (x.kind === "fence") add("d-fence:0");
    const g = this.garden(x), h = this.family(x), n = h ? signsOf(h) : 0;
    if (g) add(g);
    if (n > 0) add("a-cat-sit:0");
    if (n > 1) { add("d-bench"); add(REST[x.thing.home! % 3]); }
    if (h && n > 2) r.push(signFile(h));
    if (this.blooms(x)) BLOOM.forEach(add);
    return r;
  }
  private family(x: Item): Home | undefined { return x.thing.home == null ? undefined : this.homes[x.thing.home]; }
  private blooms(x: Item): number { return x.kind === "plinth" ? this.flowers : x.kind === "monument" ? Math.min(12, x.thing.grown ?? 0) : 0; }
  garden(x: Item): string | null { const h = x.thing.home == null ? undefined : this.homes[x.thing.home]; return h?.garden ? `y-${h.look + 1}-${h.garden}` : null; }
  /** The picture a thing shows now, when it is not its usual one. */
  face(x: Item, time: number): string {
    if (x.kind === "wattle" || x.kind === "fence") {
      if (x.carried) return x.pic;
      const { i, j } = x.thing, k = (a: number, b: number, n: number) => (this.fence.get(a * 64 + b) === x.kind ? n : 0), name = `d-${x.kind}:${k(i + 1, j, 1) + k(i, j + 1, 2) + k(i - 1, j, 4) + k(i, j - 1, 8)}`;
      return art[name] ? name : x.pic;
    }
    if (x.kind === "swing" && art["s-swing-back"]) return "s-swing-back";
    if (x.kind === "carousel" && art["b-carousel-base"]) return "b-carousel-base";
    void time;
    return x.pic;
  }
  sway(x: Item, time: number): number {
    const k = SWAY[x.kind];
    if (!k) return 0;
    const m = x.merry > 0 ? (x.merry / 2600) * 2.4 : 0;
    // wind runs over the map from left to right
    return (Math.sin(time * 1.25 - x.cx * 0.008 + x.phase * 1.3) + 0.35 * Math.sin(time * 2.9 + x.phase * 9)) * k + Math.sin(time * 15) * k * m;
  }
  /** World point of a place inside a thing. */
  private spot(x: Item, u: number, v: number, up: number): [number, number] {
    const n = x.size, X = (toX(u, v) - toX(n, n)) * x.turn, Y = toY(u, v) - toY(n, n) - up * TH;
    return [x.bx + X, x.by - x.z + Y * x.grow];
  }
  inside(x: Item, u: number, v: number, up: number) { return this.spot(x, u, v, up); }
  /** Where the cows' mouths are when they eat, in the order of COWS. */
  mouths(x: Item): [number, number][] { return COWS.map(([, u, v, m]) => { const [a, b] = this.spot(x, u, v, 0), side = !!m !== x.turn < 0 ? -1 : 1; return [a + MOUTH[0] * side, b + MOUTH[1]] as [number, number]; }); }
  private named(x: Item, name: string): [number, number] | null {
    const s = art[x.pic], a = s?.at?.[name];
    if (!s || !a) return null;
    return [x.bx + ((a[0] - s.ax) / s.density) * x.turn * x.sx * x.grow, x.by - x.z + ((a[1] - s.ay) / s.density) * x.sy * x.grow];
  }

  step(dt: number, items: readonly Item[], train: readonly Actor[], trainMoves: boolean, seen: (x: Item) => boolean, cam: Camera) {
    for (const x of items) {
      if ((x.beat -= dt) > 0) continue;
      x.beat = 700 + x.phase * 900;
      if (x.carried || x.shown < 1 || !seen(x) || x.id === SITE_ID) continue;
      const s = SMOKE[x.kind];
      if (s) {
        const p = this.named(x, "chimney") ?? this.named(x, "cup") ?? this.named(x, "samovar") ?? (x.kind === "home" ? null : this.spot(x, s[0], s[1], s[2]));
        if (p && (x.kind !== "home" || x.phase < 0.45 || x.merry > 0)) this.fx.smoke(p[0], p[1], x.kind === "cafe" || x.kind === "tea" ? 0.65 : 1);
        x.beat = s[3] * (0.8 + Math.random() * 0.5) * (x.merry > 0 ? 0.25 : 1);
      } else if (x.kind === "fountain") {
        const p = this.named(x, "top") ?? this.spot(x, 1, 1, 1.5);
        this.fx.drops(p[0], p[1], 1, x.merry > 0 ? 1.35 : 0.9); x.beat = x.merry > 0 ? 20 : 70;
      } else if (x.kind === "garden") { const p = this.named(x, "sprinkler"); if (p) this.fx.drops(p[0], p[1], 1, 0.8); x.beat = x.merry > 0 ? 30 : 150; }
      else if (x.kind === "birch" || x.kind === "cherry") { if (Math.random() < 0.12) this.fx.leaves(x.cx, x.cy - 60, 1, x.kind === "cherry" ? "petal" : "leaf"); x.beat = 2200; }
    }
    const e = train[0];
    if (e && e.i < 60) { e.wait -= dt; if (e.wait <= 0) { e.wait = trainMoves ? 105 : 900; this.fx.smoke(toX(e.i + 0.42, e.j), toY(e.i + 0.42, e.j) - 74, trainMoves ? 1.5 + Math.random() * 0.8 : 0.6); } }
    this.nextBirds -= dt;
    if (this.nextBirds <= 0 && !this.birds.length) {
      this.nextBirds = 9000 + Math.random() * 9000;
      const left = Math.random() < 0.5, n = 1 + Math.floor(Math.random() * 3), y = cam.toWorldY(cam.h * (0.25 + Math.random() * 0.5)), v = (left ? 1 : -1) * (0.11 + Math.random() * 0.03);
      for (let k = 0; k < n; k++) this.birds.push({ x: cam.toWorldX(left ? -40 : cam.w + 40) - v * 260 * k, y: y + (k % 2 ? 34 : -18) * k, vx: v, vy: -0.02 + Math.random() * 0.03, t: Math.random() * 1000, s: 0.95 + Math.random() * 0.25 });
    }
    for (const b of this.birds) { b.t += dt; b.x += b.vx * dt; b.y += (b.vy + Math.sin(b.t * 0.0017) * 0.03) * dt; }
    if (this.birds.length && this.birds.every((b) => b.t > 26000 || (b.vx > 0 ? cam.toScreenX(b.x) > cam.w + 80 : cam.toScreenX(b.x) < -80))) this.birds = [];
    for (const f of this.flies) { f.w += dt; f.a += Math.sin(f.w * 0.0011 + f.c) * 0.0022 * dt; f.i += Math.cos(f.a) * 0.00055 * dt; f.j += Math.sin(f.a) * 0.00055 * dt; if (f.i < 12 || f.i > 37 || f.j < 12 || f.j > 31) f.a += 0.02 * dt; f.i = Math.min(38, Math.max(11, f.i)); f.j = Math.min(32, Math.max(11, f.j)); }
  }

  private blot(p: Painter, bits: Region, x: number, y: number, w: number, a: number, fx: number, fy: number) {
    const b = bit.soft, h = w * 0.5;
    p.quad(bits, b[0], b[1], b[2], b[3], x - w / 2 + w * 0.05, y - h / 2 + 1, w, 0, 0, h, DARK(a), 0, 0, fx, fy);
  }
  /** The soft shadow on the ground, drawn before everything that stands. */
  shadow(p: Painter, bits: Region, x: Live, tex: Textures) {
    if (x instanceof Item) {
      const s = art[x.pic];
      if (!s || !tex.region(s.file)) return;
      const g = Math.min(1, x.grow * Math.max(0.2, x.shown)), high = x.z, soft = Math.max(0.35, 1 - high / 60);
      if (x.size > 1) {
        const b = bit.plot, w = x.size * TW * 1.56 * g * (1 + high * 0.002), h = w * 0.583, cx = x.cx + 7 + high * 0.5, cy = x.cy + 5 + high * 0.12;
        p.quad(bits, b[0], b[1], b[2], b[3], cx - w / 2, cy - h / 2, w, 0, 0, h, DARK(0.5 * soft), 0, 0, x.cx, x.cy);
      } else this.blot(p, bits, x.cx + 2 + high * 0.5, x.cy + high * 0.12, Math.min(66, Math.max(26, (s.w / s.density) * 0.95)) * g * 1.25, 0.6 * soft, x.cx, x.cy);
      return;
    }
    const own = art[x.pic] ?? art[`${x.pic}:0`];
    if (!own || !tex.region(own.file)) return;
    if (x instanceof Plant) { if (x.half < 1) this.blot(p, bits, x.x + 2, x.y, Math.min(70, x.w * 2.1), 0.5, x.x, x.y); return; }
    if (x.half > 0.5) { const b = bit.plot; p.quad(bits, b[0], b[1], b[2], b[3], x.x - 62, x.y - 24, 128, 20, 0, 40, DARK(0.45), 0, 0, x.x, x.y); return; }
    this.blot(p, bits, x.x, x.y, x.half > 0.3 ? 66 : x.pic === "p-table" ? 52 : 24, 0.55 * Math.max(0, x.alpha), x.x, x.y);
  }
  /** A figure standing on a point of the ground. */
  put(p: Painter, tex: Textures, name: string, x: number, y: number, scale: number, mirror: boolean, col: number, sway = 0, sy = 1, fx = x, fy = y, white = 0) {
    const s = art[name], r = s && tex.region(s.file);
    if (!s || !r) return;
    // the anchor is the bottom corner of a square; the thing itself stands in its middle
    const foot = s.ay - (s.size * TH * s.density) / 2, d = scale / s.density, m = mirror ? -1 : 1, w = s.w * d * m, h = s.h * d * sy;
    p.quad(r, s.x ?? 0, s.y ?? 0, s.w, s.h, x - s.ax * d * m + (sway * foot) / s.h, y - foot * d * sy, w, 0, -sway, h, col, 0, white, fx, fy);
  }
  live(p: Painter, tex: Textures, x: Actor | Plant, time: number) {
    if (x instanceof Plant) {
      const k = x.half > 1 ? (x.pic === "o-hill" ? 0 : 1.6) : (SWAY[x.pic.slice(2)] ?? 0);
      const r = tex.region(art[x.pic].file), age = r ? (performance.now() - r.born) / 420 : 0;
      if (!r) return;
      this.put(p, tex, x.pic, x.x, x.y, x.scale, x.mirror, age < 1 ? fade(age) : this.own > 0.01 ? rgba(1 - 0.12 * this.own, 1 - 0.1 * this.own, 1 - 0.09 * this.own, 1) : OPAQUE, k ? (Math.sin(time * 1.2 - x.x * 0.008 + x.phase) + 0.3 * Math.sin(time * 2.7 + x.phase * 9)) * k : 0);
      return;
    }
    const a = Math.max(0, Math.min(1, x.alpha)), col = a < 1 ? fade(a) : OPAQUE, t = time * 1000 + x.phase;
    this.put(p, tex, x.still ? frameAt(x.pic, t) : x.frame, x.x, x.y, 1, x.turned, col, 0, x.still && x.half < 0.5 ? 1 + 0.01 * Math.sin(time * 2 + x.phase) : 1);
  }
  /** A picture on the same square as the thing itself. */
  private over(p: Painter, tex: Textures, x: Item, name: string) {
    const s = art[name], r = s && tex.region(s.file);
    if (!s || !r) return;
    const d = 1 / s.density, sx = x.sx * x.grow * x.turn, sy = x.sy * x.grow;
    p.quad(r, s.x ?? 0, s.y ?? 0, s.w, s.h, x.bx - s.ax * d * sx, x.by - x.z - s.ay * d * sy, s.w * d * sx, 0, 0, s.h * d * sy, OPAQUE, 0, x.white, x.cx, x.cy);
  }
  /** The family's favourite good on a round board over its door. */
  private sign(p: Painter, tex: Textures, bits: Region, x: Item, h: Home) {
    const at = this.named(x, "door"), r = tex.region(signFile(h)), b = bit.disc;
    if (!at || !r) return;
    const X = at[0], Y = at[1] - 37 * x.grow, lay = (w: number, col: ReturnType<typeof rgba>) => p.quad(bits, b[0], b[1], b[2], b[3], X - w / 2, Y - w / 2, w, 0, 0, w, col, 0, x.white, x.cx, x.cy), g = 25 * x.grow;
    lay(37 * x.grow, rgba(0.45, 0.24, 0.1, 1)); lay(31 * x.grow, rgba(1, 0.95, 0.83, 1));
    p.quad(r, 0, 0, r.w, r.h, X - g / 2, Y - g / 2, g, 0, 0, g, OPAQUE, 0, x.white, x.cx, x.cy);
  }
  /** What belongs to a thing and moves: drawn right after its picture. */
  on(p: Painter, tex: Textures, x: Item, s: Sprite, Y: number, h: number, dusk: number, time: number) {
    const bits = tex.region(BITS_FILE);
    if (!bits) return;
    const t = time * 1000 + x.phase * 9000, mir = x.turn < 0;
    const guest = ([name, u, v, m]: Guest, k: number) => {
      if (!has(name)) return;
      const [a, b] = this.spot(x, u, v, 0), cow = name[0] === "a";
      this.blot(p, bits, a, b, (cow ? 52 : 25) * x.grow, 0.5, x.cx, x.cy);
      const eats = cow && x.eats > 0, glad = x.merry > 0 && cow && !eats, f = eats ? `${name}:${x.eats > 2450 ? 1 : 2}` : glad ? `${name}:${Math.floor(time * 5 + k) % 2 ? 3 : 0}` : frameAt(name, t + k * 2900);
      this.put(p, tex, f, a, b - (glad ? Math.abs(Math.sin(time * 8 + k)) * 4 : 0), x.grow, !!m !== mir, OPAQUE, 0, 1 + (eats ? 0.03 * Math.sin(time * 17 + k * 2) : 0.012 * Math.sin(time * 2 + k * 2)), x.cx, x.cy, x.white);
      if (!eats) return;
      // the heap before it grows smaller as it eats
      const r = tex.region(HAY), q = Math.min(1, x.eats / 1900) ** 0.6, w = 32 * q, side = !!m !== mir ? -1 : 1;
      if (r && q > 0.1) { const h1 = (w * r.h) / r.w; p.quad(r, 0, 0, r.w, r.h, a + MOUTH[0] * side - w / 2, b + MOUTH[1] - h1 * 0.72, w, 0, 0, h1, OPAQUE, 0, 0, x.cx, x.cy); }
    };
    if (x.kind === "mill") {
      const at = this.named(x, "hub");
      if (at) {
        // drawn flat from the front, turned, then laid onto the left wall
        const w = art["b-mill-sails"], r = w && tex.region(w.file);
        if (w?.skew && r) {
          const a = time * 0.75 + this.spin(x), c = Math.cos(a), n = Math.sin(a), [A, B, C, D] = w.skew, gx = (x.grow * x.sx * x.turn) / w.density, gy = (x.grow * x.sy) / w.density;
          const ux = (A * c + C * n) * gx, uy = (B * c + D * n) * gy, vx = (-A * n + C * c) * gx, vy = (-B * n + D * c) * gy;
          p.quad(r, 0, 0, w.w, w.h, at[0] - ux * w.ax - vx * w.ay, at[1] - uy * w.ax - vy * w.ay, ux * w.w, uy * w.w, vx * w.h, vy * w.h, OPAQUE, 0, x.white, x.cx, x.cy);
        }
      }
    } else if (x.kind === "monument" && x.thing.good) {
      const r = tex.region(`goods/${x.thing.good}-m.webp`), lift = this.named(x, "top");
      if (r) { const q = 92 * x.grow, k = (q * r.h) / r.w, cx = lift ? lift[0] : x.cx, cy = (lift ? lift[1] : x.cy - x.z - 24) + 12; p.quad(r, 0, 0, r.w, r.h, cx - (q / 2) * x.sx, cy - k * x.sy, q * x.sx, 0, 0, k * x.sy, OPAQUE, 0, x.white, x.cx, x.cy); }
    } else if (x.kind === "plinth") this.over(p, tex, x, "m-cloth");
    else if (x.kind === "present") {
      const at = this.named(x, "bow"), b = art["s-bow-2"], r = b && tex.region(b.file);
      if (at && b && r) { const d = x.grow / b.density, q = 1 + 0.03 * Math.sin(time * 3); p.quad(r, b.x ?? 0, b.y ?? 0, b.w, b.h, at[0] - b.ax * d * q, at[1] - b.ay * d * q, b.w * d * q, 0, 0, b.h * d * q, OPAQUE, 0, x.white, x.cx, x.cy); }
    } else if (x.kind === "swing" && art["s-swing-back"]) {
      const a = Math.sin(time * 1.75), n = Math.round(4 + 4 * a), c = art[`s-swing-child:${Math.cos(time * 1.75) > 0 ? 0 : 1}`], r = c && tex.region(c.file);
      if (x.carried || !c || !r) this.over(p, tex, x, `s-swing-seat:${n}`);
      else {
        // a girl on the plank, turned about the middle of the beam
        const q = ((2.5 + 7.5 * a) * Math.PI) / 180, d = x.grow / c.density, co = Math.cos(q) * d, si = Math.sin(q) * d, m = x.turn, hy = c.ay - (TH * c.density) / 2;
        const ux = co * m * x.sx, uy = si * x.sy, vx = -si * m * x.sx, vy = co * x.sy, X = x.cx - 6 * m, Y0 = x.cy - x.z - 56 * x.grow * x.sy;
        p.quad(r, c.x ?? 0, c.y ?? 0, c.w, c.h, X - ux * c.ax - vx * hy, Y0 - uy * c.ax - vy * hy, ux * c.w, uy * c.w, vx * c.h, vy * c.h, OPAQUE, 0, x.white, x.cx, x.cy);
      }
      this.over(p, tex, x, "s-swing-front");
    } else if (x.kind === "carousel" && art["b-carousel-base"]) this.over(p, tex, x, `b-carousel-top:${Math.floor((time + this.spin(x)) * 7) % 12}`);
    const g = this.garden(x), own = this.family(x), signs = own && !x.carried ? signsOf(own) : 0;
    if (g) this.over(p, tex, x, g);
    if (own && signs > 2) this.sign(p, tex, bits, x, own);
    if (signs > 1) { guest(BENCH, 0); guest([REST[x.thing.home! % 3], 1.42, 1.86], 1); }
    if (signs > 0) guest(CAT, 2);
    // outer ones first, the middle one stands nearest to the eye
    for (let k = this.blooms(x) - 1; k >= 0; k--) { const q = 2.02 - 0.3 * (k >> 1), side = k % 2, [a, b] = this.spot(x, side ? q : 2.02, side ? 2.02 : q, 0); this.put(p, tex, BLOOM[k % 3], a, b, 0.4 * x.grow, k % 4 > 1, OPAQUE, 0, 1, x.cx, x.cy, x.white); }
    if (!x.carried || x.size > 2) {
      (BELONG[x.kind] ?? []).forEach(guest);
      if (x.kind === "bench" && !x.carried) {
        const n = Math.floor(x.phase * 7);
        if (n < 5) guest([SITTERS[n % SITTERS.length], 0.64, n === 1 || n === 3 ? 0.28 : 0.5], 0);
        if (n === 1 || n === 3) guest([SITTERS[(n + 2) % SITTERS.length], 0.64, 0.74], 1);
      }
      if (x.id === SITE_ID) { guest(["c-eat", x.size - 0.35, x.size * 0.3], 0); guest(["c-hammer", x.size * 0.5, x.size - 0.3], 1); }
    }
    if (dusk > 0.02) {
      // light on the ground and round the lantern
      const b = bit.soft, lay = (cx: number, cy: number, W: number, H: number, a: number) => p.quad(bits, b[0], b[1], b[2], b[3], cx - W / 2, cy - H / 2, W, 0, 0, H, rgba(1, 0.62, 0.22, a * dusk, true), 1, 0, x.cx, x.cy);
      if (x.kind === "lamp") { lay(x.cx, Y + h * 0.16, 84, 84, 0.5); lay(x.cx, x.cy + 2, 170, 96, 0.34); }
      else if (s.glow && x.size > 1) { const n = x.size; lay(x.bx - n * 15, x.by - n * 8, n * 62, n * 34, 0.28); lay(x.bx + n * 15, x.by - n * 8, n * 62, n * 34, 0.28); }
    }
  }
  /** Extra turning after a touch: quick at first, then it runs out. */
  private spins = new Map<number, number>();
  private spin(x: Item) { let v = this.spins.get(x.id) ?? 0; if (x.merry > 0) { v += 0.0022 * Math.min(1400, x.merry) / 60; this.spins.set(x.id, v); } return v * 2.2; }
  /** What is in the air over everything. */
  above(p: Painter, tex: Textures, bits: Region, cam: Camera, dusk: number) {
    const a = 1 - dusk;
    if (a > 0.05 && cam.zoom > 0.4) for (const f of this.flies) {
      const x = toX(f.i, f.j), y = toY(f.i, f.j) - 24 - Math.sin(f.w * 0.003) * 9, b = bit[`wing${f.c}`], fold = 0.25 + 0.75 * Math.abs(Math.sin(f.w * 0.014)), h = 8.5, w = ((h * b[2]) / b[3]) * fold, k = Math.cos(f.a) * 0.3;
      p.quad(bits, b[0], b[1], b[2], b[3], x, y, w, -w * 0.25 + k, 0, h, fade(a), 0.3, 0, x, y);
      p.quad(bits, b[0], b[1], b[2], b[3], x, y, -w, -w * 0.25 - k, 0, h, fade(a), 0.3, 0, x, y);
    }
    for (const b of this.birds) {
      const glide = Math.sin(b.t * 0.0013) > 0.35;
      this.blot(p, bits, b.x, b.y + 96, 26, 0.35, b.x, b.y + 96);
      this.put(p, tex, glide ? "a-bird-fly:0" : frameAt("a-bird-fly", b.t), b.x, b.y, 1.25 * b.s, b.vx < 0, OPAQUE);
    }
  }
}
