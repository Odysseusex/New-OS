import { PLEASED, kind } from "./catalog";
import { clip, has, stepOf } from "./clips";
import { toX, toY } from "./iso";
import { RAIL_J } from "./land";
import type { Box } from "./order";
import { cellAt, cellOf, doorOf, openLand, taken, walkWay } from "./place";
import { art } from "./textures";
import { SIZE, type Cell, type Town } from "./types";

// Who moves about: people on the player's roads, a dog, the little van, the train; and those who have found a free place to stand.

const PEOPLE = ["p-walk-1", "p-walk-2", "p-walk-3", "p-walk-4", "p-walk-5", "p-walk-6", "p-walk-7", "p-walk-8"];

export class Actor implements Box {
  i0 = 0; j0 = 0; i1 = 0; j1 = 0; l = 0; r = 0; key = 0; deg = 0; out: Box[] = [];
  i = 0; j = 0;
  /** Where it heads: 1 down-right, 2 down-left, 3 up-left, 4 up-right. */
  dir = 1;
  alpha = 0;
  way: Cell[] = [];
  at = 0;
  /** Part of the way from one cell to the next. */
  q = 0;
  walked = 0;
  gone = false;
  /** Stands and does something: played by time. */
  still = false;
  mirror = false;
  wait = 0;
  onEnd: (() => void) | null = null;
  readonly phase = Math.random() * 9000;
  constructor(public pic: string, readonly speed: number, readonly lane: number, readonly half: number) {}
  box() { const h = this.half; this.i0 = this.i - h; this.j0 = this.j - h; this.i1 = this.i + h; this.j1 = this.j + h; }
  get x() { return toX(this.i, this.j); }
  get y() { return toY(this.i, this.j); }
  get frame() { return stepOf(this.pic, this.dir >= 3, this.walked, this.wait > 0); }
  get turned() { return this.still ? this.mirror : this.dir === 2 || this.dir === 3; }
}

export class Actors {
  all: Actor[] = [];
  /** Those who stand on free ground. */
  folk: Actor[] = [];
  train: Actor[] = [];
  van: Actor | null = null;
  /** People meant to be walking. */
  want = 16;
  /** The cell in the middle of the view: most of them walk where somebody looks. */
  eye: [number, number] = [22, 22];
  busy = false;
  private wait = 0;
  private names = PEOPLE.filter(has);
  private turn = 0;
  private vanPic = "v-map-3";
  private vanRest = 1800;
  private trainAt = 0;
  private trainPhase: "stands" | "leaves" | "away" | "comes" = "stands";
  private trainT = 9000;
  private stop = 19.4;

  files(): string[] {
    const f = new Set<string>();
    for (const p of [...this.names, "a-dog-walk", "v-map-3", "v-map-3-full", "p-water", "p-ball", "p-table", "p-wave", "a-hen", "a-cat-sleep", "a-cat-sit", "v-train-engine", "v-train-car", "v-train-goods"]) { const s = art[p] ?? art[`${p}:0`]; if (s) f.add(s.file); }
    return Array.from(f);
  }
  private doors(t: Town) { return t.things.filter((x) => (kind(x.kind).size > 1 && !["present", "plinth"].includes(x.kind)) || x.kind === "bench"); }
  private send(a: Actor, t: Town, from: Cell, to: Cell): boolean {
    const way = walkWay(t, from, to);
    if (way.length < 4 || way.length > 46) return false;
    a.way = way; a.at = 0; a.q = 0;
    return true;
  }
  /** The town has changed: whoever walks where something stands now fades and comes again elsewhere; the others find new places. */
  rebuilt(t: Town, blocked: (c: Cell) => boolean) {
    for (const a of this.all) if (a.way.slice(a.at).some(blocked)) a.gone = true;
    if (this.van && this.van.way.slice(this.van.at).some(blocked)) this.van.gone = true;
    this.settle(t);
  }
  /** Finds room for the gardener, the boy with the ball, the couple at a table, hens and cats. The same town gives the same places. */
  settle(t: Town) {
    const m = taken(t), free = (i: number, j: number) => openLand(t, i, j) && !m.has(cellOf(i, j)), used = new Set<number>(), old = this.folk;
    this.folk = [];
    const put = (pic: string, i: number, j: number, mirror = false) => {
      if (!has(pic)) return;
      const was = old.find((a) => a.pic === pic && a.i === i && a.j === j), a = was ?? new Actor(pic, 0, 0, 0.16);
      a.still = true; a.mirror = mirror; a.i = i; a.j = j; a.alpha = was ? was.alpha : 0; a.box();
      used.add(cellOf(Math.floor(i), Math.floor(j)));
      this.folk.push(a);
    };
    const near = (kinds: string[], offs: [number, number][], ok: (i: number, j: number) => boolean) => { for (const x of t.things) if (kinds.includes(x.kind)) { const n = kind(x.kind).size; for (const [a, b] of offs) { const i = x.i + (a > 0 ? n - 1 + a : a), j = x.j + (b > 0 ? n - 1 + b : b); if (ok(i, j) && !used.has(cellOf(i, j))) return [i, j]; } } return null; };
    const g = near(["tulips", "daisies", "bed", "lilac"], [[-1, 0]], free);
    if (g) put("p-water", g[0] + 0.62, g[1] + 0.5);
    const s = near(["cafe", "tea", "puff", "cakes"], [[1, 1], [1, 0], [0, 1], [2, 1], [-1, 1], [1, 2]], free);
    if (s) put("p-table", s[0] + 0.5, s[1] + 0.5);
    const room = (i: number, j: number) => free(i, j) && free(i + 1, j) && free(i, j + 1) && free(i + 1, j + 1);
    const b = near(["home", "school", "fountain"], [[2, 1], [1, 2], [-2, 1], [1, -2], [2, 0], [0, 2]], room);
    if (b) put("p-ball", b[0] + 0.9, b[1] + 0.9);
    const h = near(["farm"], [[0, 1], [1, 1], [1, 2], [2, 1], [-1, 1]], free);
    if (h) { put("a-hen", h[0] + 0.35, h[1] + 0.4); put("a-hen", h[0] + 0.75, h[1] + 0.7, true); }
    let cats = 0;
    for (const x of t.things) if (x.kind === "home" && cats < 2 && (t.homes[x.home!]?.pleased ?? 0) < PLEASED[0]) for (const [i, j] of [[x.i + 2, x.j + 1], [x.i + 1, x.j + 2]]) if (free(i, j) && !used.has(cellOf(i, j))) { put(cats ? "a-cat-sleep" : "a-cat-sit", i + 0.3, j + 0.45, cats > 0); cats++; break; }
    const e = near(["present", "carousel", "stage"], [[1, 1], [0, 1], [1, 0], [2, 0]], free);
    if (e) put("p-wave", e[0] + 0.4, e[1] + 0.4);
    const st = t.things.find((x) => x.kind === "station");
    if (st) this.stop = st.i + 1.6;
  }
  clear() { this.all = []; this.van = null; this.wait = 0; }

  step(dt: number, t: Town) {
    const s = dt / 1000;
    this.wait -= dt;
    if (this.wait <= 0 && this.names.length && this.all.length < this.want) {
      this.wait = this.all.length < this.want * 0.7 ? 50 : 900;
      const d = this.doors(t);
      if (d.length > 1) {
        const near = (n: number) => { let best = d[0], far = Infinity; for (let k = 0; k < n; k++) { const x = d[Math.floor(Math.random() * d.length)], q = Math.hypot(x.i - this.eye[0], x.j - this.eye[1]); if (q < far) { far = q; best = x; } } return best; };
        const A = near(3), B = near(2), pic = this.names[this.turn++ % this.names.length], dog = this.turn % 9 === 4 && has("a-dog-walk");
        const a = new Actor(pic, 0.78 + Math.random() * 0.16, 0.15 + Math.random() * 0.15, 0.14);
        if (A !== B && this.send(a, t, doorOf(A), doorOf(B))) {
          // at the beginning they are already under way
          if (this.all.length < this.want * 0.7) { a.at = Math.floor(Math.random() * (a.way.length - 2)); a.alpha = 1; }
          this.move(a, 0);
          this.all.push(a);
          if (dog) { const c = new Actor("a-dog-walk", a.speed, a.lane + 0.24, 0.12); c.way = a.way; c.at = a.at; c.q = 0.25; c.alpha = a.alpha; this.move(c, 0); this.all.push(c); }
        }
      }
    }
    for (const a of this.all) {
      if (a.gone) { a.alpha -= s * 3; continue; }
      if (a.wait > 0) { a.wait -= dt; continue; }
      a.alpha = Math.min(1, a.alpha + s * 3);
      if (this.move(a, a.speed * s)) { a.gone = true; a.onEnd?.(); }
    }
    for (const a of this.folk) a.alpha = Math.min(1, a.alpha + s * 2.5);
    if (this.all.some((a) => a.gone && a.alpha <= 0)) this.all = this.all.filter((a) => !(a.gone && a.alpha <= 0));
    if (!this.busy) this.cruise(dt, t);
    const v = this.van;
    if (v) {
      if (v.still) { /* stands at a door */ }
      else if (v.gone) { v.alpha -= s * 3; if (v.alpha <= 0) this.van = null; }
      else {
        v.alpha = Math.min(1, v.alpha + s * 3);
        if (this.move(v, v.speed * s)) { v.onEnd?.(); if (this.van === v) v.gone = true; this.vanRest = 2200 + Math.random() * 3000; }
      }
    }
    this.rail(dt);
  }
  /** The train stands at the platform, leaves with a puff, comes back after a while from the other side. */
  private rail(dt: number) {
    if (!has("v-train-engine")) return;
    if (!this.train.length) {
      for (const p of ["v-train-engine", "v-train-car", "v-train-goods"]) { const a = new Actor(p, 0, 0, 0.6); a.still = true; a.alpha = 1; this.train.push(a); }
      this.trainAt = this.stop;
    }
    this.trainT -= dt;
    const gap = clip("v-train-engine")?.gap ?? 1.8, far = 30, smooth = (q: number) => q * q * (3 - 2 * q);
    if (this.trainPhase === "stands") { this.trainAt = this.stop; if (this.trainT <= 0) { this.trainPhase = "leaves"; this.trainT = 11000; } }
    else if (this.trainPhase === "leaves") { const q = 1 - Math.max(0, this.trainT) / 11000; this.trainAt = this.stop + far * q * q; if (this.trainT <= 0) { this.trainPhase = "away"; this.trainT = 14000; } }
    else if (this.trainPhase === "away") { this.trainAt = 999; if (this.trainT <= 0) { this.trainPhase = "comes"; this.trainT = 11000; } }
    else { const q = 1 - Math.max(0, this.trainT) / 11000; this.trainAt = this.stop - far * (1 - smooth(Math.min(1, q * 0.5 + 0.5))) * 2; if (q < 1) this.trainAt = this.stop - far * (1 - q) * (1 - q); if (this.trainT <= 0) { this.trainPhase = "stands"; this.trainT = 24000; } }
    this.train.forEach((a, k) => { const was = a.i; a.i = this.trainAt - k * gap; a.j = RAIL_J + 0.5; a.walked += Math.abs(a.i - was); a.i0 = a.i - 0.85; a.i1 = a.i + 0.85; a.j0 = a.j - 0.42; a.j1 = a.j + 0.42; });
  }
  get trainMoves() { return this.trainPhase === "leaves" || this.trainPhase === "comes"; }
  whistle() { if (this.trainPhase === "stands") this.trainT = Math.min(this.trainT, 300); }
  /** The little van runs about the player's roads when it has nothing else to do. */
  private cruise(dt: number, t: Town) {
    if (!has(this.vanPic) || this.van) return;
    this.vanRest -= dt;
    if (this.vanRest > 0) return;
    this.vanRest = 1500;
    const k = ["mill", "farm", "garden", "station", "bakery"].map((n) => t.things.find((x) => x.kind === n)).filter(Boolean) as Town["things"];
    const b = k[k.length - 1], a = k[Math.floor(Math.random() * (k.length - 1))], full = Math.random() < 0.6;
    if (a && b && a !== b) void (full ? this.drive(t, doorOf(a), doorOf(b), 1.9, true) : this.drive(t, doorOf(b), doorOf(a), 1.9, false));
  }
  /** The empty van waits at a door. */
  park(c: Cell) { if (!has(this.vanPic)) return; const v = new Actor(this.vanPic, 0, 0, 0.34), [i, j] = cellAt(c); v.still = true; v.i = i + 0.5; v.j = j + 0.5; v.alpha = 1; v.box(); this.van = v; }
  /** Which of the four vans the town has. */
  setVan(n: 1 | 2 | 3 | 4) { this.vanPic = `v-map-${n}`; }
  get vanFiles() { return [this.vanPic, `${this.vanPic}-full`].map((p) => art[p]?.file).filter(Boolean) as string[]; }
  drive(t: Town, from: Cell, to: Cell, speed = 2.1, full = false): Promise<void> {
    return new Promise((done) => {
      const pic = full && has(`${this.vanPic}-full`) ? `${this.vanPic}-full` : this.vanPic;
      if (!has(pic)) { done(); return; }
      const v = new Actor(pic, speed, 0.1, 0.34);
      if (!this.send(v, t, from, to)) { done(); return; }
      v.onEnd = done;
      this.move(v, 0);
      this.van = v;
    });
  }
  /** Moves along the way by so many cells; true at its end. */
  private move(a: Actor, by: number): boolean {
    a.q += by; a.walked += by;
    while (a.q >= 1) { a.q -= 1; a.at++; }
    if (a.at >= a.way.length - 1) { a.at = a.way.length - 1; return true; }
    const p = (n: number) => cellAt(a.way[Math.max(0, Math.min(a.way.length - 1, n))]);
    const [i0, j0] = p(a.at), [i1, j1] = p(a.at + 1), [i2, j2] = p(a.at + 2), di = i1 - i0, dj = j1 - j0;
    a.dir = di > 0 ? 1 : dj > 0 ? 2 : di < 0 ? 3 : 4;
    // everybody keeps to one side; near a corner the lane slides over to the next one
    const L = a.lane, k = Math.max(0, (a.q - 0.5) / 0.5), ndi = i2 - i1, ndj = j2 - j1, n = ndi || ndj ? k * 0.5 : 0;
    const [im, jm] = a.at > 0 ? p(a.at - 1) : [i0 - di, j0 - dj], pi = i0 - im, pj = j0 - jm, b = Math.max(0, (0.5 - a.q) / 0.5) * 0.5;
    a.i = i0 + 0.5 + di * a.q + (-dj * (1 - n - b) - ndj * n - pj * b) * L;
    a.j = j0 + 0.5 + dj * a.q + (di * (1 - n - b) + ndi * n + pi * b) * L;
    a.box();
    return false;
  }
}
export const middleCell = cellOf(SIZE / 2, SIZE / 2);
