import { kind } from "./catalog";
import { toI, toJ, toX, toY } from "./iso";
import type { Item } from "./item";
import { SITE_ID } from "./item";
import { SITE, cellAt, footprint, redCells } from "./place";
import { SIZE, type Cell, type Town } from "./types";

// A thing in hand: where the finger pulls it, the square it would stand on, which cells are free. Nothing in the town changes
// until it is put down.

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

export class Hand {
  /** World point the finger has pulled the middle of its square to. */
  gx = 0; gy = 0;
  i: number; j: number; flip: boolean;
  cells: [Cell, boolean][] = [];
  ok = false;
  /** Carried in the very touch that lifted it: letting go on free ground puts it down. */
  direct = false;
  dragging = false;
  /** Height over the ground, px of the map. */
  z = 0;
  age = 0;
  private vx = 0; private vy = 0;
  readonly was: { i: number; j: number; flip: boolean } | null;
  constructor(readonly item: Item, private town: Town, readonly fresh: boolean) {
    this.i = item.thing.i; this.j = item.thing.j; this.flip = !!item.thing.flip;
    this.was = fresh ? null : { i: this.i, j: this.j, flip: this.flip };
    this.home();
    this.judge();
  }
  /** The town has changed under the thing in hand (an undo, another game). */
  renew(t: Town) { this.town = t; this.judge(); }
  get turns() { return !kind(this.item.kind).flipLess; }
  get size() { return this.item.size; }
  private home() { const h = this.size / 2; this.gx = toX(this.i + h, this.j + h); this.gy = toY(this.i + h, this.j + h); }
  judge() {
    const { item } = this, f = this.flip ? 1 : undefined, red = new Set(redCells(this.town, item.kind, this.i, this.j, item.id === SITE_ID ? SITE : item.id, f));
    this.cells = footprint(item.kind, this.i, this.j, f).map(([a, b]) => [a * SIZE + b, !red.has(a * SIZE + b)]);
    this.ok = red.size === 0;
  }
  /** The finger has moved by so much (world px). Returns true when it came to another square. */
  by(dx: number, dy: number): boolean {
    this.gx += dx; this.gy += dy;
    const h = this.size / 2, i = toI(this.gx, this.gy) - h, j = toJ(this.gx, this.gy) - h;
    // stays on its square until the next one is clearly nearer
    const near = (v: number, now: number) => (Math.abs(v - now) < 0.62 ? now : Math.round(v));
    return this.set(near(i, this.i), near(j, this.j));
  }
  private set(i: number, j: number): boolean {
    const n = this.size;
    i = clamp(i, 0, SIZE - n); j = clamp(j, 0, SIZE - n);
    if (i === this.i && j === this.j) return false;
    this.i = i; this.j = j;
    this.judge();
    return true;
  }
  /** Jumps so that its middle comes to this point of the world. */
  jump(i: number, j: number): boolean {
    const h = this.size / 2, done = this.set(Math.round(i - h), Math.round(j - h));
    this.home();
    return done;
  }
  rest() { this.home(); }
  turn() { this.flip = !this.flip; this.judge(); }
  /** Moves what is seen towards the square. */
  step(dt: number) {
    const t = this.item, k = 1 - Math.pow(0.978, dt), pi = t.i, pj = t.j;
    this.age += dt;
    t.i += (this.i - t.i) * k; t.j += (this.j - t.j) * k;
    if (Math.abs(this.i - t.i) < 0.002) t.i = this.i;
    if (Math.abs(this.j - t.j) < 0.002) t.j = this.j;
    const sx = (toX(t.i, t.j) - toX(pi, pj)) / Math.max(1, dt);
    this.vx += (sx - this.vx) * (1 - Math.pow(0.985, dt));
    this.vy = 0;
    // it leans back while it is pulled, and bobs when it waits
    const lean = clamp(-this.vx * 26, -13, 13);
    t.lean += (lean - t.lean) * (1 - Math.pow(0.98, dt));
    const lift = (this.dragging ? 20 : 13) + this.size * 1.5, z = lift + Math.sin(this.age * 0.0052) * 3.4;
    this.z += (z - this.z) * (1 - Math.pow(0.986, dt));
    t.z = this.z;
    if (this.size === 1) t.big += ((this.dragging ? 1.35 : 1.18) - t.big) * k;
    t.turn += ((this.flip ? -1 : 1) - t.turn) * (1 - Math.pow(0.982, dt));
    t.box();
  }
  at(c: Cell) { return cellAt(c); }
}
