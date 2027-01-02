import { Actors } from "./actors";
import { Camera } from "./camera";
import { Canvas2dPainter } from "./canvas2d";
import { kind as kindOf } from "./catalog";
import { Fx } from "./fx";
import { GlPainter } from "./gl";
import { Hand } from "./hand";
import { Input, type Gestures } from "./input";
import { get } from "./early";
import { cellOf, inWorld, toI, toJ, toX, toY } from "./iso";
import { Item, SITE_ID } from "./item";
import { Land } from "./land";
import { sort, type Box } from "./order";
import { OPAQUE, fade, rgba, type Grade, type Painter } from "./paint";
import { pick } from "./pick";
import { doorOf, forecourt, freeSpot, movable, openLand, taken } from "./place";
import { Props, type Live } from "./props";
import { sfx } from "./sfx";
import { BITS_FILE, ROOT, Textures, art, bit } from "./textures";
import { Wild } from "./wild";
import { SIZE, TH, TW, type Cell, type Id, type Thing, type Town } from "./types";

// The town as one sees and touches it. No rule of the game is here: what the player has done with a finger goes out as an
// event, the new town comes back through `set` and whatever differs moves to its place by itself.

export type MapMode = "look" | "build" | "roads" | "away";
export type Road = 0 | 1 | 2 | 3;
export type MapEvent =
  /** A touch on a thing (or on empty ground: thing = null). Cell -1 = outside the world. */
  | { type: "tap"; thing: Thing | null; cell: Cell; x: number; y: number }
  /** Something is in hand now, or its state has changed. */
  | { type: "hand"; id: number; kind: Id; ok: boolean; turns: boolean; fresh: boolean }
  | { type: "put"; id: number; i: number; j: number; flip?: 1 }
  | { type: "box"; id: number }
  /** The hand is empty; `back` = it returned to where it was (or into the box). */
  | { type: "empty"; back: boolean }
  | { type: "paint"; cells: Cell[]; road: Road }
  /** How much of the first view is here, 0..1. */
  | { type: "load"; q: number }
  | { type: "ready" };
/** Small shows with the camera on them. `id` = a thing of the town. */
export type Act =
  | { do: "rise"; id: number } | { do: "hop"; id: number } | { do: "cheer"; id: number } | { do: "unwrap"; id: number }
  | { do: "plot"; plot: number } | { do: "van"; from: number; to: number } | { do: "tiles"; from: { x: number; y: number } | number; to: { x: number; y: number } | number; n: number; /** A name of art.json, of the bits, or a file beside them ("crates/milk.webp"). */ pic?: string; /** Width on the screen, css px. */ wide?: number; each?: (k: number) => void }
  /** A crate hops from the yard onto the van, the van brings it. */
  | { do: "bring"; from: number; to: number; pic?: string };
export interface Pin { el: HTMLElement; id?: number; i?: number; j?: number; up?: number }

const GRADES: [number, Grade][] = [
  [0, { mul: [1.06, 0.965, 0.87], add: [0.035, 0.012, 0.0] }],
  [0.5, { mul: [1.03, 1.02, 0.98], add: [0, 0, 0] }],
  [0.8, { mul: [1.06, 0.9, 0.74], add: [0.02, 0.005, 0.01] }],
  [1, { mul: [0.82, 0.78, 0.84], add: [0.07, 0.03, 0.035] }],
];
/** Before the sun comes: a rosy dawn, never night. */
const ASLEEP: Grade = { mul: [0.9, 0.72, 0.74], add: [0.1, 0.045, 0.055] };
/** What a supplier sends to the bakery when it is touched. */
const GIVES: Record<Id, string> = { farm: "crates/milk.webp", mill: "crates/flour.webp", garden: "crates/berries.webp", station: "crates/sugar.webp" };
const HAY = "crates/hay.webp", HEART = "counter/heart.webp", EATS = 2600;
const ARROWS: [number, number][] = [[1, 0], [0, 1], [-1, 0], [0, -1]];
const buzz = (p: number | number[]) => { try { navigator.vibrate?.(p); } catch { /* not allowed here */ } };
const outBack = (q: number) => 1 + 2.2 * Math.pow(q - 1, 3) + 1.2 * Math.pow(q - 1, 2);
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

interface Tween { t: number; d: number; f: (q: number) => void; done?: () => void }

export class TownView implements Gestures {
  readonly cam = new Camera();
  private land = new Land();
  private painter!: Painter;
  private tex!: Textures;
  private fx!: Fx;
  private input!: Input;
  private actors = new Actors();
  private props!: Props;
  private wild = new Wild();
  private items = new Map<number, Item>();
  /** The same, as a row: gone through every frame. */
  private list: Item[] = [];
  private town: Town | null = null;
  private hand: Hand | null = null;
  /** The thing whose four arrows are shown, and for how long. */
  private handle: { item: Item; t: number } | null = null;
  private ring: { x: number; y: number; q: number } | null = null;
  private stroke: { cells: Map<Cell, Road>; last: [number, number] | null; n: number } | null = null;
  private tweens: Tween[] = [];
  private visible: Live[] = [];
  private sorted: Live[] = [];
  private on: Partial<Record<MapEvent["type"], ((e: MapEvent) => void)[]>> & { any: ((e: MapEvent) => void)[] } = { any: [] };
  private pins: Pin[] = [];
  mode: MapMode = "look";
  road: Road = 2;
  /** 0 morning, 0.5 noon, 1 evening; it goes there by itself. */
  private sun = 0.5;
  private sunTo = 0.5;
  private wave: [number, number, number] = [0, 0, -1];
  private time = 0;
  private own = 0;
  private last = 0;
  private raf = 0;
  private busyTill = 0;
  private drawnAt = 0;
  private running = false;
  private stopped = false;
  private dpr = 2;
  private slow: number[] = [];
  private size = [1, 1];
  private offs: (() => void)[] = [];
  private lostAt = 0;
  private lostTimes = 0;
  private ready = false;
  private groundPic: ImageBitmap | HTMLImageElement | null = null;
  private groundBlob: Blob | null = null;
  private groundIn = () => {};
  private grounded = new Promise<void>((go) => { this.groundIn = go; });
  private openIt = () => {};
  /** The town is on the screen: what was not needed for it may come now. */
  private opened = new Promise<void>((go) => { this.openIt = go; });
  private moving = false;
  /** Test pictures: never lower the quality by itself. */
  fixed = false;
  /** Main-thread ms of the last frames, for the test page. */
  cost: number[] = [];

  constructor(private host: HTMLElement, opts: { force2d?: boolean } = {}) {
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.mount(opts.force2d ?? false);
    const ro = new ResizeObserver(() => this.measure());
    ro.observe(host);
    this.offs.push(() => ro.disconnect());
    const vis = () => { if (document.hidden) this.halt(); else if (this.running) this.go(); };
    document.addEventListener("visibilitychange", vis);
    window.addEventListener("pagehide", vis);
    this.offs.push(() => { document.removeEventListener("visibilitychange", vis); window.removeEventListener("pagehide", vis); });
    this.measure();
    void this.loadGround();
  }

  /* ── life of the canvas ── */
  private mount(plain: boolean) {
    const c = document.createElement("canvas");
    c.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;outline:none";
    let p: Painter;
    try { if (plain) throw new Error("2d"); p = new GlPainter(c); } catch (e) {
      if (!plain && process.env.NODE_ENV !== "production") console.warn("town: canvas instead of webgl", e);
      const d = document.createElement("canvas");
      d.style.cssText = c.style.cssText;
      p = new Canvas2dPainter(d);
    }
    const first = !this.tex;
    this.painter = p;
    if (first) { this.tex = new Textures(p); this.fx = new Fx(this.tex); this.props = new Props(this.fx); } else this.tex.again(p);
    this.input?.free();
    this.host.querySelector("canvas")?.remove();
    this.host.prepend(p.canvas);
    this.input = new Input(p.canvas, this);
    if (p.kind === "gl") {
      p.canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); if (this.stopped || this.painter !== p) return; p.lost = true; this.lostAt = performance.now(); this.lostTimes++; window.setTimeout(() => this.rescue(p), 3000); });
      p.canvas.addEventListener("webglcontextrestored", () => { if (this.stopped || this.painter !== p) return; (p as GlPainter).build(); this.refill(); });
    }
  }
  /** The context has not come back by itself: a new canvas, after two such times a plain one. */
  private rescue(p: Painter) {
    if (this.stopped || this.painter !== p || !p.lost) return;
    this.mount(this.lostTimes > 2);
    this.measure();
    this.refill();
  }
  private refill() {
    this.land.dirty = null;
    this.tex.again(this.painter);
    if (this.groundBlob) void this.loadGround();
    this.poke();
  }
  private async loadGround() {
    try {
      if (!this.groundBlob) {
        // a quarter of its weight first: enough to open the town on
        const small = await (await get(`${ROOT}ground-s.webp?v=1`)).blob();
        if (this.stopped) return;
        await this.lay(small);
        await this.opened;
        this.groundBlob = await (await get(`${ROOT}ground.webp?v=6`, true)).blob();
      }
      if (this.stopped) return;
      await this.lay(this.groundBlob);
    } catch { /* the lawn stays plain */ }
    this.groundIn();
  }
  private async lay(b: Blob) {
      let pic: ImageBitmap | HTMLImageElement;
      try { pic = await createImageBitmap(b); } catch { const i = new Image(), u = URL.createObjectURL(b); i.src = u; await i.decode(); URL.revokeObjectURL(u); pic = i; }
      if (this.stopped) return;
      this.groundPic = pic;
      this.groundIn();
  }
  private measure() {
    const w = this.host.clientWidth, h = this.host.clientHeight;
    if (!w || !h) return;
    this.size = [w, h];
    this.painter.resize(w, h, this.painter.kind === "2d" ? Math.min(1.5, this.dpr) : this.dpr);
    this.cam.resize(w, h);
    this.poke();
    if (this.running && !this.raf) this.go();
  }
  inset(top: number, bottom: number) { this.cam.inset(top, bottom, !this.ready); this.poke(); }

  play() { this.running = true; this.go(); }
  pause() { this.running = false; this.halt(); }
  private go() { if (this.raf || this.stopped || document.hidden || !this.running) return; this.last = performance.now(); this.poke(); this.raf = requestAnimationFrame(this.frame); }
  private halt() { cancelAnimationFrame(this.raf); this.raf = 0; }
  stop() {
    this.stopped = true;
    this.halt();
    this.offs.forEach((f) => f());
    this.input.free();
    this.tex.free();
    if (this.groundPic && "close" in this.groundPic) this.groundPic.close();
    this.painter.free();
    this.painter.canvas.remove();
    this.pins = [];
  }
  /** Something is happening: full speed for a while. */
  private poke(ms = 1500) { this.busyTill = Math.max(this.busyTill, performance.now() + ms); }

  /* ── events ── */
  listen(f: (e: MapEvent) => void): () => void { this.on.any.push(f); return () => { this.on.any = this.on.any.filter((x) => x !== f); }; }
  private tell(e: MapEvent) { for (const f of this.on.any) f(e); }

  /* ── the town ── */
  set(t: Town) {
    const old = this.town, first = !old;
    this.town = t;
    const seen = new Set<number>();
    for (const x of t.things) {
      seen.add(x.id);
      const it = this.items.get(x.id);
      if (!it) { const n = new Item(x, t.homes); this.keep(n); this.fetch(n); if (!first) this.appear(n); continue; }
      const moved = it.thing.i !== x.i || it.thing.j !== x.j || it.thing.flip !== x.flip, pic = it.pic;
      it.thing = x;
      it.dress(t.homes);
      // the cloth of a present flew away: what was under it is there now
      if (pic !== it.pic && it.hidden) { it.hidden = false; it.alpha = it.sx = it.sy = 1; it.z = it.lean = 0; }
      if (pic !== it.pic) { this.fetch(it); if (!first) this.squash(it, 0.22); }
      if (this.hand?.item === it) continue;
      if (moved && (it.i !== x.i || it.j !== x.j)) this.slide(it);
      else if (moved) it.turn = x.flip ? -1 : 1;
    }
    // the builders' site stands among the things
    const s = t.site?.kind === "building" ? t.site : null, has = this.items.get(SITE_ID);
    if (s) {
      seen.add(SITE_ID);
      const th: Thing = { id: SITE_ID, kind: s.ref as Id, i: s.i!, j: s.j!, ...(s.flip ? { flip: 1 as const } : {}) };
      if (!has || has.kind !== th.kind) { const n = new Item(th, t.homes, s); this.keep(n); this.fetch(n); if (!first) this.appear(n); }
      else { const pic = has.pic; has.thing = th; has.site = s; has.dress(t.homes); if (pic !== has.pic) { this.fetch(has); this.squash(has, 0.2); } if (this.hand?.item !== has && (has.i !== th.i || has.j !== th.j)) this.slide(has); }
    }
    const h = this.hand;
    if (h && !seen.has(h.item.id) && !(h.fresh && t.box.some((b) => b.id === h.item.id))) {
      // what was in hand is no longer the player's: an undo took it back, another game has changed it
      this.hand = null;
      h.item.carried = false;
      this.tell({ type: "empty", back: true });
    } else if (h) { h.renew(t); this.tellHand(); }
    for (const it of this.list.slice()) if (!seen.has(it.id) && this.hand?.item !== it) { this.forget(it.id); if (!first) this.vanish(it); }
    this.stroke = null;
    const home = this.list.find((x) => x.kind === "bakery");
    if (home) this.hearth = [home.cx, home.cy];
    const r = (this.cam.reach = [SIZE, SIZE, 0, 0]);
    for (const p of t.plots) { const i = Math.floor(p / 10) * 4, j = (p % 10) * 4; r[0] = Math.min(r[0], i); r[1] = Math.min(r[1], j); r[2] = Math.max(r[2], i + 4); r[3] = Math.max(r[3], j + 4); }
    const yards = first ? null : this.list.map((x) => this.props.garden(x));
    this.props.town(this.list, t.homes, t.gift.flowers);
    // a front garden grows: its picture belongs to the family, not to the house
    this.list.forEach((x, n) => { this.fetch(x); const g = this.props.garden(x); if (yards && g && yards[n] && g !== yards[n]) { this.squash(x, 0.1); this.fx.sparks(x.cx, x.cy - 10, 12, 60); this.fx.leaves(x.cx, x.cy - 30, 8, "petal"); } });
    this.relay();
    if (first) {
      this.actors.settle(t);
      this.askAll();
      void this.firstView();
    } else { const m = taken(t); this.actors.rebuilt(t, (c) => { const x = m.get(c); return x !== undefined && x > 0 && !this.yards().includes(c); }); }
    this.poke();
  }
  private askAll() {
    this.tex.need(BITS_FILE, -2);
    for (const x of this.list) this.fetch(x);
    const green: Live[] = [], c = this.cam;
    this.wild.gather(green, this.land, c.toWorldX(0), c.toWorldX(c.w), c.toWorldY(0), c.toWorldY(c.h));
    for (const x of green) { const s = art[x.pic]; if (s) this.tex.need(s.file, 45); }
    for (const f of this.wild.files()) this.tex.need(f, 300);
    for (const f of this.actors.files()) this.tex.need(f, 250);
    for (const f of this.props.files()) this.tex.need(f, 260);
  }
  private squeezed = -1e9;
  private async firstView() {
    const seen = this.list.filter((x) => x.size > 1 && this.onScreen(x)), file = (x: Item) => art[x.pic]?.file, near = seen.map(file).filter(Boolean) as string[], heart = this.find("bakery");
    const must = [BITS_FILE, ...(heart && file(heart) ? [file(heart)!] : [])], all = [...must, ...near], t0 = performance.now();
    const look = window.setInterval(() => this.tell({ type: "load", q: (0.97 * all.filter((f) => this.tex.region(f)).length) / all.length }), 150);
    // on a slow net nobody waits for every house: the bakery stands, the others spring up as they arrive
    await Promise.all([this.grounded, this.tex.whenReady(must)]);
    await Promise.race([this.tex.whenReady(all), new Promise((go) => setTimeout(go, Math.max(700, 2600 - (performance.now() - t0))))]);
    clearInterval(look);
    if (this.stopped || this.ready) return;
    this.ready = true;
    if (!this.painter.lost) this.draw();
    // then everything else that is seen, the ground in its full sharpness, and only after that whatever is not the town
    void Promise.race([this.tex.whenReady([...all, ...this.list.filter((x) => this.onScreen(x)).flatMap((x) => [file(x), ...this.props.picsOf(x)]).filter((f): f is string => !!f)]), new Promise((go) => setTimeout(go, 8000))]).then(() => { this.openIt(); this.tell({ type: "load", q: 1 }); });
    this.tell({ type: "ready" });
  }
  private see = (x: Item) => this.onScreen(x);
  private onScreen(x: Item) { const sx = this.cam.toScreenX(x.cx), sy = this.cam.toScreenY(x.cy), m = x.size * 40 * this.cam.zoom; return sx > -m && sy > -m && sx < this.cam.w + m && sy < this.cam.h + m * 2; }
  private fetch(x: Item) {
    const s = art[x.pic], near = Math.hypot(x.cx - this.cam.x, x.cy - this.cam.y) / 20 + (x.size > 1 || this.ready ? 0 : 12);
    if (!s) return;
    this.tex.need(s.file, near);
    if (s.glow) this.tex.need(s.glow, near + 200, true);
    if (x.thing.good) this.tex.need(`goods/${x.thing.good}-m.webp`, near + 0.5);
    for (const p of this.props.picsOf(x)) this.tex.need(p, near + 2);
  }
  private yards(): Cell[] {
    const r: Cell[] = [];
    for (const x of this.list) if (kindOf(x.kind).forecourt && this.hand?.item !== x) for (const [i, j] of forecourt(x.thing.i, x.thing.j, x.size, x.thing.flip)) if (inWorld(i, j)) r.push(cellOf(i, j));
    return r;
  }
  /** The ground anew: plots, roads (with the stroke being drawn), the bakery's yard. */
  private relay() {
    if (!this.town) return;
    let roads: Record<Cell, number> = this.town.roads;
    if (this.stroke?.cells.size) { roads = { ...roads }; this.stroke.cells.forEach((r, c) => { if (r) roads[c] = r; else delete roads[c]; }); }
    this.land.set(this.town, this.yards(), roads);
  }

  /* ── small motions ── */
  private run(d: number, f: (q: number) => void, late = 0): Promise<void> {
    this.poke(d + late + 300);
    return new Promise((done) => { this.tweens.push({ t: -late, d, f, done }); });
  }
  /** Pressed flat, springs up, settles. */
  private squash(x: Item, a = 0.17, late = 0) {
    void this.run(520, (q) => { const e = Math.exp(-5.2 * q) * (1 - q), c = Math.cos(q * 15); x.sy = 1 - a * e * c; x.sx = 1 + a * 0.55 * e * c; if (q >= 1) x.sx = x.sy = 1; }, late);
  }
  private hop(x: Item, h: number, late = 0) {
    void this.run(300, (q) => { if (x.carried) return; x.z = Math.sin(Math.PI * q) * h; if (q >= 1) x.z = 0; }, late).then(() => this.squash(x, Math.min(0.12, h * 0.012)));
  }
  private appear(x: Item) {
    if (this.hand?.item === x) return;
    x.grow = 0;
    void this.run(360, (q) => { x.grow = Math.max(0.01, outBack(q)); }, 30).then(() => { x.grow = 1; this.settle(x, 0.5); });
  }
  private vanish(x: Item) {
    if (x.hidden) return;
    const ghost = x;
    this.leaving.push(ghost);
    void this.run(220, (q) => { ghost.grow = Math.max(0.01, 1 - q * q); ghost.z = q * 14; }).then(() => { this.leaving = this.leaving.filter((y) => y !== ghost); this.fx.sparks(ghost.cx, ghost.cy - 14, 7, 30); });
  }
  private leaving: Item[] = [];
  private keep(x: Item) { this.items.set(x.id, x); this.list = this.list.filter((y) => y.id !== x.id); this.list.push(x); }
  private forget(id: number) { this.items.delete(id); this.list = this.list.filter((y) => y.id !== id); }
  /** From where it is seen to where the town says: over the heads of the others, in an arc. */
  private slide(x: Item) {
    const i = x.i, j = x.j, t0 = x.turn, t1 = x.thing.flip ? -1 : 1, i1 = x.thing.i, j1 = x.thing.j, far = Math.hypot(i1 - i, j1 - j);
    x.carried = true;
    void this.run(Math.min(520, 240 + far * 26), (q) => { const e = q * q * (3 - 2 * q); x.i = i + (i1 - i) * e; x.j = j + (j1 - j) * e; x.turn = t0 + (t1 - t0) * e; x.z = Math.sin(Math.PI * q) * (16 + far * 2.5); x.box(); }).then(() => { if (this.hand?.item === x) return; x.carried = false; x.z = 0; x.i = i1; x.j = j1; x.turn = t1; x.box(); this.settle(x, 0.7); });
  }
  /** It has come down: squash, dust from under its edges, the neighbours jump a little one after another. */
  private settle(x: Item, power = 1) {
    const n = x.size;
    this.squash(x, (n === 1 ? 0.2 : 0.15) * power + 0.02);
    this.fx.dust(x.cx, x.cy, (n * TW) / 2, (n * TH) / 2, 8 + n * 6);
    if (power > 0.9) {
      for (const o of this.list) {
        if (o === x || o.carried) continue;
        const d = Math.hypot(o.i + o.size / 2 - x.i - n / 2, o.j + o.size / 2 - x.j - n / 2) - (n + o.size) / 2;
        if (d < 2.6) this.hop(o, (3.4 - d) * (0.5 + n * 0.5) * (o.size > 2 ? 0.45 : 1), 40 + d * 45);
      }
      if (/birch|cherry|lilac|spruce/.test(x.kind)) this.fx.leaves(x.cx, x.cy - 50, 6, x.kind === "cherry" ? "petal" : "leaf");
    }
  }
  /** What a thing answers to a touch. */
  answer(x: Item) {
    const h = (art[x.pic]?.h ?? 100) / (art[x.pic]?.density ?? 2);
    x.merry = 2600;
    this.squash(x, 0.13);
    void this.run(260, (q) => { x.white = 0.22 * (1 - q); });
    if (/birch|cherry|lilac|spruce|hedge/.test(x.kind)) { this.fx.leaves(x.cx, x.cy - h * 0.6, 7, x.kind === "cherry" || x.kind === "lilac" ? "petal" : "leaf"); sfx("leaf"); }
    else if (x.kind === "fountain") { this.fx.drops(x.cx, x.cy - h * 0.75, 16, 1.5); sfx("milk"); }
    else if (x.kind === "mill") sfx("sails");
    else if (x.kind === "farm") sfx("moo");
    else if (x.kind === "station") { sfx("train"); this.actors.whistle(); }
    else if (x.kind === "lamp") { this.fx.sparks(x.cx, x.cy - h * 0.8, 6, 24); sfx("lamp"); }
    else if (kindOf(x.kind).size === 1) sfx("tick", 3);
    else sfx("tick");
    this.poke(2600);
  }

  /* ── fingers ── */
  down() { this.poke(); if (!this.hand) this.cam.stop(); }
  private at(x: number, y: number): Item | null {
    return pick(this.sorted, this.cam.toWorldX(x), this.cam.toWorldY(y), 9 / this.cam.zoom);
  }
  tap(x: number, y: number) {
    const wx = this.cam.toWorldX(x), wy = this.cam.toWorldY(y), i = Math.floor(toI(wx, wy)), j = Math.floor(toJ(wx, wy)), h = this.hand;
    if (this.mode === "roads") { if (inWorld(i, j)) { this.begin(); this.brush(i, j); this.finishStroke(); } return; }
    if (h) {
      const own = Math.abs(toI(wx, wy) - h.i - h.size / 2) <= h.size / 2 && Math.abs(toJ(wx, wy) - h.j - h.size / 2) <= h.size / 2, body = pick([h.item], wx, wy, 0);
      if (own || body) { if (h.ok) this.drop(); else this.refuse(); return; }
      if (!inWorld(i, j)) return;
      if (h.jump(toI(wx, wy), toJ(wx, wy))) { sfx("lift"); this.tellHand(); }
      return;
    }
    const it = this.at(x, y);
    if (!it) { this.handle = null; this.tell({ type: "tap", thing: null, cell: inWorld(i, j) ? cellOf(i, j) : -1, x, y }); if (inWorld(i, j)) this.fx.ring(wx, wy, 14, [1, 1, 0.85], 300); return; }
    if (this.mode === "build" && this.canMove(it)) { this.take(it, false); return; }
    this.answer(it);
    const gives = GIVES[it.kind];
    if (gives) void this.treat(it, gives);
    this.handle = this.canMove(it) && it.kind !== "bakery" && !gives ? { item: it, t: 2200 } : null;
    this.tell({ type: "tap", thing: it.thing, cell: cellOf(it.thing.i, it.thing.j), x, y });
  }
  private treated = new Set<number>();
  /** A touched supplier works at once: the cows eat, the mill grinds, and what it makes hops over to the bakery. */
  private async treat(x: Item, pic: string) {
    if (this.treated.has(x.id)) return;
    this.treated.add(x.id);
    const wait = (ms: number) => this.run(ms, () => {}), h = (art[x.pic]?.h ?? 150) / (art[x.pic]?.density ?? 2), z = this.cam.zoom;
    for (const f of [pic, HAY, HEART]) this.tex.need(f, -1);
    if (x.kind === "farm") {
      const mouths = this.props.mouths(x);
      await Promise.race([this.tex.whenReady([HAY]), wait(700)]);
      mouths.forEach(([a, b], k) => this.fx.fly({ pic: HAY, file: HAY, w: 46 * z, x0: x.cx + 20, y0: x.cy - h * 0.55, mx: (x.cx + a) / 2, my: x.cy - h - 30, x1: a, y1: b - 4, d: 520, spin: 2.4, land: () => { sfx("strew", k); this.fx.dust(a, b, 12, 7, 5); if (k === 0) x.eats = EATS; } }, k * 130));
      await wait(EATS - 200);
      await Promise.race([this.tex.whenReady([HEART]), wait(300)]);
      mouths.forEach(([a, b], k) => this.fx.fly({ pic: HEART, file: HEART, w: 30 * z + 6, x0: a, y0: b - 42, mx: a + (k - 1) * 14, my: b - 80, x1: a + (k - 1) * 8, y1: b - 112, d: 950, spin: 0.25 }, k * 110));
      sfx("moo");
      x.merry = 1800;
    } else if (x.kind === "mill") {
      const [a, b] = this.props.inside(x, 2.3, 2.5, 0.5);
      for (let k = 0; k < 5; k++) this.run(0, () => this.fx.smoke(a + (Math.random() - 0.5) * 26, b, 1.5), k * 130);
      await wait(700);
    } else if (x.kind === "garden") { this.fx.leaves(x.cx, x.cy - 26, 9); this.fx.sparks(x.cx, x.cy - 14, 10, 50, [1, 0.3, 0.3]); await wait(650); } else await wait(650);
    const t = this.find("bakery");
    if (t && !this.stopped) {
      await this.tex.whenReady([pic]);
      sfx("crate");
      this.squash(x, 0.08);
      const y0 = x.cy - h * 0.35, y1 = t.cy - 46, far = Math.hypot(t.cx - x.cx, t.cy - x.cy);
      await new Promise<void>((done) => { this.fx.fly({ pic, file: pic, w: 58 * z + 8, x0: x.cx, y0, mx: (x.cx + t.cx) / 2, my: Math.min(y0, y1) - 120, x1: t.cx, y1, d: 620 + far * 0.5, spin: 0.5, land: done }); this.poke(1500); });
      this.squash(t, 0.1);
      t.merry = 2200;
      this.fx.sparks(t.cx, t.cy - 60, 9, 60);
      sfx("put", 3);
    }
    await wait(300);
    this.treated.delete(x.id);
  }
  canMove(x: Item) { return x.id === SITE_ID || movable(x.thing); }
  holding(x: number, y: number, q: number) {
    if (q < 0 || this.hand || this.mode === "roads") { this.ring = null; return; }
    if (!this.ring) { const it = this.at(x, y); if (!it || !this.canMove(it)) return; }
    this.ring = { x, y, q };
    this.poke();
  }
  hold(x: number, y: number): boolean {
    if (this.mode === "roads") return false;
    if (this.hand) { this.grab(); return true; }
    const it = this.at(x, y);
    if (!it || !this.canMove(it)) return false;
    this.take(it, true);
    return true;
  }
  start(x: number, y: number): "pan" | "carry" | "paint" {
    if (this.mode === "roads") { this.begin(); const wx = this.cam.toWorldX(x), wy = this.cam.toWorldY(y); this.brush(Math.floor(toI(wx, wy)), Math.floor(toJ(wx, wy))); return "paint"; }
    if (this.hand) { this.grab(); return "carry"; }
    const h = this.handle;
    if (h) {
      const wx = this.cam.toWorldX(x), wy = this.cam.toWorldY(y), d = Math.max(Math.abs(toI(wx, wy) - h.item.i - h.item.size / 2), Math.abs(toJ(wx, wy) - h.item.j - h.item.size / 2)) - h.item.size / 2;
      if (d < 26 / this.cam.zoom / 37 + 0.45 || pick([h.item], wx, wy, 0)) { this.take(h.item, true); return "carry"; }
    }
    return "pan";
  }
  move(what: "pan" | "carry" | "paint", x: number, y: number, dx: number, dy: number) {
    this.poke();
    if (what === "pan") { this.cam.pan(dx, dy); return; }
    if (what === "carry") { this.carry(dx / this.cam.zoom, dy / this.cam.zoom, x, y); return; }
    const wx = this.cam.toWorldX(x), wy = this.cam.toWorldY(y);
    this.brush(Math.floor(toI(wx, wy)), Math.floor(toJ(wx, wy)));
  }
  end(what: "pan" | "carry" | "paint", _x: number, _y: number, vx: number, vy: number, cut: boolean) {
    this.poke(2500);
    if (what === "pan") { if (!cut) this.cam.fling(vx, vy); return; }
    if (what === "paint") { this.finishStroke(); return; }
    const h = this.hand;
    if (!h) return;
    h.dragging = false;
    h.rest();
    if (h.direct && !cut) {
      h.direct = false;
      const still = h.was && h.was.i === h.i && h.was.j === h.j;
      // let go where it was lifted: it stays in hand, so a hold alone opens the buttons
      if (!still) { if (h.ok) this.drop(); else this.refuse(); }
    }
  }
  pinch(x: number, y: number, scale: number, dx: number, dy: number) { this.poke(); this.cam.pinch(x, y, scale, dx, dy); }
  pinched() { this.poke(2000); }

  /* ── in hand ── */
  private grab() { const h = this.hand!; h.dragging = true; h.direct = false; }
  private carry(dx: number, dy: number, x: number, y: number) {
    const h = this.hand;
    if (!h) return;
    // a thing that the finger would hide slips out from under it as it is pulled
    const gap = this.cam.toScreenY(h.gy) - y, want = [-62, -58, -50, -44][h.size - 1];
    if (gap > want && Math.abs(this.cam.toScreenX(h.gx) - x) < 90) dy -= Math.min(gap - want, Math.hypot(dx, dy) * this.cam.zoom * 0.55) / this.cam.zoom;
    if (h.by(dx, dy)) this.tick();
  }
  private step_ = 0;
  private tick() { sfx("tick", this.step_++ % 3, 0.8); buzz(6); this.tellHand(); this.poke(); }
  private tellHand() { const h = this.hand; if (h) this.tell({ type: "hand", id: h.item.id, kind: h.item.kind, ok: h.ok, turns: h.turns, fresh: h.fresh }); }
  /** Fetches the picture of something that comes into the hand in a moment, with its moving parts (`b-carousel-top`, `s-swing-seat`). */
  warm(name: string): Promise<void> {
    if (!this.tex) return Promise.resolve();
    const files = Array.from(new Set(Object.keys(art).filter((k) => k === name || (!name.startsWith("h-") && k.startsWith(`${name}-`))).map((k) => art[k].file)));
    for (const f of files) this.tex.need(f, -1);
    return this.tex.whenReady(files);
  }
  private take(x: Item, direct: boolean, fresh = false) {
    if (this.hand) this.cancel();
    if (!this.town) return;
    this.handle = null; this.ring = null;
    this.hand = new Hand(x, this.town, fresh);
    this.hand.direct = direct; this.hand.dragging = direct;
    x.carried = true;
    if (kindOf(x.kind).forecourt) this.relay();
    this.squash(x, -0.14);
    this.fx.dust(x.cx, x.cy, (x.size * TW) / 2.2, (x.size * TH) / 2.2, 6 + x.size * 2);
    sfx("lift"); buzz(12);
    this.tellHand();
    this.poke(3000);
  }
  /** Takes a thing by its number, from the map or from the box: then it appears in the middle of the view. */
  lift(id: number, want?: { i: number; j: number }): boolean {
    const t = this.town;
    if (!t) return false;
    const it = this.items.get(id);
    if (it) { if (!this.canMove(it)) return false; this.take(it, false); void this.show1(it); return true; }
    const b = t.box.find((x) => x.id === id);
    if (!b) return false;
    const mi = toI(this.cam.x, this.cam.y), mj = toJ(this.cam.x, this.cam.y), s = freeSpot(t, b.kind, { i: mi, j: mj }), n = kindOf(b.kind).size;
    const at = want ?? (s && Math.hypot(s.i + n / 2 - mi, s.j + n / 2 - mj) < 9 ? s : { i: clamp(Math.round(mi - n / 2), 0, SIZE - n), j: clamp(Math.round(mj - n / 2), 0, SIZE - n) });
    const x = new Item({ ...b, i: at.i, j: at.j }, t.homes);
    this.keep(x);
    this.fetch(x);
    this.take(x, false, true);
    x.grow = 0.01; x.z = 60;
    void this.run(380, (q) => { x.grow = Math.max(0.01, outBack(q)); }).then(() => { x.grow = 1; });
    void this.show1(x);
    return true;
  }
  private async show1(x: Item) { const sx = this.cam.toScreenX(x.cx), sy = this.cam.toScreenY(x.cy), m = 80; if (sx < m || sx > this.cam.w - m || sy < this.cam.top + m || sy > this.cam.h - this.cam.bottom - m) await this.cam.flyTo(x.cx, x.cy, this.cam.zoom, 420); }
  turn() { const h = this.hand; if (!h?.turns) return; h.turn(); sfx("tick", 4); buzz(8); this.squash(h.item, 0.1); this.tellHand(); this.poke(); }
  private refuse() {
    const h = this.hand!;
    sfx("undo"); buzz([14, 40, 14]);
    void this.run(320, (q) => { h.item.lean = Math.sin(q * 20) * 9 * (1 - q); });
  }
  /** Puts it down; false = the place is taken and it stays in hand. */
  drop(): boolean {
    const h = this.hand;
    if (!h) return true;
    if (!h.ok) { this.refuse(); return false; }
    const x = h.item, z = x.z, i = x.i, j = x.j, t0 = x.turn, lean = x.lean, t1 = h.flip ? -1 : 1;
    this.hand = null;
    x.thing = { ...x.thing, i: h.i, j: h.j };
    if (h.flip) x.thing.flip = 1; else delete x.thing.flip;
    const big = x.big;
    void this.run(130, (q) => { const e = q * q; x.big = big + (1 - big) * q; x.z = z * (1 - e); x.i = i + (h.i - i) * q; x.j = j + (h.j - j) * q; x.turn = t0 + (t1 - t0) * q; x.lean = lean * (1 - q); x.box(); }).then(() => {
      if (this.hand?.item === x) return;
      x.z = 0; x.carried = false; x.lean = 0; x.turn = t1; x.i = h.i; x.j = h.j; x.box();
      this.settle(x); sfx("put", x.size); buzz(x.size > 2 ? 22 : 14);
      if (kindOf(x.kind).forecourt) this.relay();
    });
    this.tell({ type: "empty", back: false });
    this.tell({ type: "put", id: x.id, i: h.i, j: h.j, ...(h.flip ? { flip: 1 as const } : {}) });
    // the town has the last word: a place it did not take is given back
    window.setTimeout(() => {
      const t = this.town, y = t?.things.find((q) => q.id === x.id);
      if (this.stopped || !y || this.hand?.item === x || x.thing === y || (x.thing.i === y.i && x.thing.j === y.j && !x.thing.flip === !y.flip)) return;
      x.thing = y; this.slide(x);
    }, 700);
    return true;
  }
  /** Back to where it was. */
  cancel() {
    const h = this.hand;
    if (!h) return;
    this.hand = null;
    const x = h.item, big = x.big;
    x.lean = 0;
    if (big !== 1) void this.run(200, (q) => { x.big = big + (1 - big) * q; });
    if (h.fresh) { this.forget(x.id); this.vanish(x); } else { this.slide(x); if (kindOf(x.kind).forecourt) this.relay(); }
    sfx("undo");
    this.tell({ type: "empty", back: true });
  }
  /** Into the box: it shrinks and flies to the button (screen px), if one is given. */
  store(to?: { x: number; y: number }) {
    const h = this.hand;
    if (!h || h.item.id === SITE_ID) return;
    this.hand = null;
    const x = h.item, x0 = x.cx, y0 = x.cy - x.z, i = x.i, j = x.j;
    this.forget(x.id);
    this.leaving.push(x);
    sfx("box"); buzz(14);
    void this.run(380, (q) => {
      const e = q * q;
      x.grow = Math.max(0.01, 1 - 0.92 * e);
      if (to) { const tx = this.cam.toWorldX(to.x), ty = this.cam.toWorldY(to.y), wx = x0 + (tx - x0) * e, wy = y0 + (ty - y0) * e - Math.sin(Math.PI * q) * 60; x.i = toI(wx, wy) - x.size / 2; x.j = toJ(wx, wy) - x.size / 2; x.z = 0; } else { x.i = i; x.j = j; }
    }).then(() => { this.leaving = this.leaving.filter((y) => y !== x); });
    this.tell({ type: "empty", back: h.fresh });
    if (!h.fresh) this.tell({ type: "box", id: x.id });
    if (kindOf(x.kind).forecourt) this.relay();
  }
  get inHand() { return this.hand ? { id: this.hand.item.id, ok: this.hand.ok } : null; }

  /* ── roads ── */
  private begin() { this.stroke ??= { cells: new Map(), last: null, n: 0 }; }
  private brush(i: number, j: number) {
    const s = this.stroke, t = this.town;
    if (!s || !t) return;
    const go = (a: number, b: number) => {
      const c = cellOf(a, b), x = taken(t).get(c);
      if (!inWorld(a, b) || s.cells.has(c) || (x !== undefined && x > -2) || (!t.roads[c] && !openLand(t, a, b)) || (t.roads[c] ?? 0) === this.road) return false;
      s.cells.set(c, this.road);
      const X = toX(a + 0.5, b + 0.5), Y = toY(a + 0.5, b + 0.5);
      this.fx.spawn("plate", X, Y, { size: TH, grow: 0.012, d: 320, al: 0.75, own: 0.6, r: 1, gr: 0.97, b: 0.85 });
      this.fx.dust(X, Y, 20, 11, 4);
      sfx("road", s.n++ % 8); buzz(5);
      return true;
    };
    let any = false;
    if (!s.last) { any = go(i, j); s.last = [i, j]; } else {
      // every cell on the way, one step along one axis at a time, so a road never breaks at a corner
      let [a, b] = s.last;
      for (let k = 0; k < 90 && (a !== i || b !== j); k++) { const di = i - a, dj = j - b; if (Math.abs(di) >= Math.abs(dj)) a += Math.sign(di); else b += Math.sign(dj); any = go(a, b) || any; }
      s.last = [a, b];
    }
    if (any) this.relay();
    this.poke();
  }
  private finishStroke() {
    const s = this.stroke;
    if (!s) return;
    s.last = null;
    if (!s.cells.size) { this.stroke = null; return; }
    this.tell({ type: "paint", cells: Array.from(s.cells.keys()), road: this.road });
    // the town comes back with them; if it does not, the ground returns to what is true
    window.setTimeout(() => { if (this.stroke === s && !this.stopped) { this.stroke = null; this.relay(); this.poke(); } }, 400);
  }

  /* ── shows ── */
  light(v: number, now = false) { this.sunTo = v; if (now) this.sun = v; this.poke(4000); }
  /** The circle of morning light grows from the bakery; whatever it touches wakes. */
  morning(ms = 2500): Promise<void> {
    const b = this.list.find((x) => x.kind === "bakery") ?? null, x = b ? b.cx : this.cam.x, y = b ? b.cy : this.cam.y, far = Math.max(1500, (Math.hypot(this.cam.w, this.cam.h * 1.73) / this.cam.zoom) * 0.75);
    const woken = new Set<Item>();
    let n = 0;
    this.sunTo = this.sun = 0;
    this.wave = [x, y, 0];
    return this.run(ms, (q) => {
      const r = far * Math.pow(q, 1.35);
      this.wave = [x, y, r + 1];
      for (const it of this.list) if (!woken.has(it) && Math.hypot(it.cx - x, (it.cy - y) * 1.732) < r - 60) {
        woken.add(it);
        if (!this.onScreen(it)) continue;
        this.hop(it, it.size > 2 ? 5 : 8);
        it.merry = 1500;
        if (it.size > 1) { sfx("string", n++); this.fx.sparks(it.cx, it.cy - it.size * 26, 4, 26); }
      }
    }).then(() => { this.wave = [0, 0, -1]; });
  }
  find(id: number | Id): Item | undefined { return typeof id === "number" ? this.items.get(id) : this.list.find((x) => x.kind === id); }
  /** Camera to a thing (by number or kind) or to a cell. */
  flyTo(to: number | Id | { i: number; j: number }, zoom = this.cam.zoom, ms = 650): Promise<void> {
    this.poke(ms + 600);
    if (typeof to === "object") return this.cam.flyTo(toX(to.i, to.j), toY(to.i, to.j), zoom, ms);
    const x = this.find(to);
    return x ? this.cam.flyTo(x.cx, x.cy - x.size * 14, zoom, ms) : Promise.resolve();
  }
  /** Where on the screen a thing is: the middle of its square, `up` css px (at zoom 1) above it. */
  spot(id: number | Id, up = 0): { x: number; y: number } | null { const x = this.find(id); return x ? { x: this.cam.toScreenX(x.cx), y: this.cam.toScreenY(x.cy - up) } : null; }
  /** Keeps a DOM element over a place without React: moved by `transform` only. */
  pin(p: Pin): () => void { this.pins.push(p); this.cam.moved = true; this.poke(); return () => { this.pins = this.pins.filter((q) => q !== p); }; }

  async show(a: Act): Promise<void> {
    this.poke(3000);
    if (a.do === "tiles") { await this.tiles(a); return; }
    if (a.do === "plot") {
      const i = Math.floor(a.plot / 10) * 4, j = (a.plot % 10) * 4;
      for (let k = 0; k < 26; k++) { const u = i + Math.random() * 4, v = j + Math.random() * 4; this.fx.leaves(toX(u, v), toY(u, v), 1, k % 2 ? "petal" : "leaf"); }
      this.fx.ring(toX(i + 2, j + 2), toY(i + 2, j + 2), 90);
      this.fx.sparks(toX(i + 2, j + 2), toY(i + 2, j + 2) - 10, 14, 80);
      sfx("leaf");
      await this.run(900, () => {});
      return;
    }
    if (a.do === "bring") {
      const f = this.find(a.from), t = this.find(a.to);
      if (!f || !t || !this.town) return;
      const pic = a.pic ?? "crates/milk.webp", van = f.thing, d = doorOf(van), x = Math.floor(d / SIZE) + 0.5, y = (d % SIZE) + 0.5;
      this.tex.need(pic, -1);
      const files = [pic, ...[f, t].map((y) => art[y.pic]?.file), ...this.actors.vanFiles].filter(Boolean) as string[];
      for (const y of this.actors.vanFiles) this.tex.need(y, -1);
      await this.tex.whenReady(files);
      if (this.stopped) return;
      f.merry = 2600;
      this.actors.busy = true;
      this.actors.park(d);
      await this.run(500, () => {});
      await this.tiles({ do: "tiles", from: { x: this.cam.toScreenX(f.cx), y: this.cam.toScreenY(f.cy) }, to: { x: this.cam.toScreenX(toX(x, y)), y: this.cam.toScreenY(toY(x, y) - 20) }, n: 1, pic, wide: 46 * this.cam.zoom + 10 });
      await this.actors.drive(this.town, d, doorOf(t.thing), 3, true);
      this.actors.busy = false;
      this.squash(t, 0.08);
      sfx("crate");
      return;
    }
    if (a.do === "van") {
      const f = this.find(a.from), t = this.find(a.to);
      if (!f || !t || !this.town) return;
      this.actors.busy = true;
      this.actors.van = null;
      await this.actors.drive(this.town, doorOf(f.thing), doorOf(t.thing), 3.2);
      this.actors.busy = false;
      this.squash(t, 0.08);
      return;
    }
    const x = this.find(a.id);
    if (!x) return;
    const h = (art[x.pic]?.h ?? 150) / 2;
    if (a.do === "hop") { this.hop(x, 14); await this.run(400, () => {}); return; }
    if (a.do === "unwrap") {
      sfx("bow");
      await this.run(260, (q) => { x.sy = 1 - 0.14 * Math.sin(q * Math.PI); x.sx = 1 + 0.09 * Math.sin(q * Math.PI); });
      this.fx.confetti(x.cx, x.cy - h * 0.6, 64, 1.1);
      this.fx.sparks(x.cx, x.cy - h * 0.5, 16, 90);
      this.fx.ring(x.cx, x.cy, x.size * 30);
      await this.run(420, (q) => { x.z = q * q * 120; x.lean = q * 46; x.sx = 1 + q * 0.3; x.sy = 1 - q * 0.45; x.alpha = 1 - q * q; });
      x.hidden = true;
      return;
    }
    if (a.do === "cheer") { this.fx.confetti(x.cx, x.cy - h * 0.7, 50); this.fx.ring(x.cx, x.cy, x.size * 30); this.hop(x, 10); sfx("clap"); await this.run(900, () => {}); return; }
    // a finished building springs up out of its cloth
    x.grow = 0.01;
    this.fx.dust(x.cx, x.cy, x.size * 32, x.size * 18, 20);
    await this.run(520, (q) => { x.grow = Math.max(0.01, outBack(q)); });
    x.grow = 1;
    this.settle(x);
    this.fx.confetti(x.cx, x.cy - h * 0.8, 70, 1.15);
    this.fx.ring(x.cx, x.cy, x.size * 34);
    sfx("chord");
    await this.run(900, () => {});
  }
  private tiles(a: Extract<Act, { do: "tiles" }>): Promise<void> {
    if (a.pic?.includes(".")) this.tex.need(a.pic, -1);
    return new Promise((done) => {
      const point = (p: { x: number; y: number } | number) => (typeof p === "number" ? this.spot(p, 40) ?? { x: this.cam.cx, y: this.cam.cy } : p), from = point(a.from), to = point(a.to);
      let left = a.n;
      if (!left) { done(); return; }
      for (let k = 0; k < a.n; k++) {
        const x0 = this.cam.toWorldX(from.x + (Math.random() - 0.5) * 30), y0 = this.cam.toWorldY(from.y + (Math.random() - 0.5) * 20), x1 = this.cam.toWorldX(to.x), y1 = this.cam.toWorldY(to.y);
        this.fx.fly({ pic: a.pic ?? "tile", file: a.pic?.includes(".") ? a.pic : undefined, w: a.wide ?? 26, x0, y0, mx: (x0 + x1) / 2 + ((Math.random() - 0.5) * 120) / this.cam.zoom, my: Math.min(y0, y1) - (70 + Math.random() * 60) / this.cam.zoom, x1, y1, d: 520 + Math.random() * 120, spin: (Math.random() - 0.5) * 1.6, land: () => { sfx("tile", k); a.each?.(k); if (!--left) done(); } }, k * 65);
      }
      this.poke(900 + a.n * 70);
    });
  }

  /* ── a frame ── */
  private frame = (now: number) => {
    this.raf = requestAnimationFrame(this.frame);
    const busy = now < this.busyTill || this.input.held || !!this.hand;
    // somebody only watches: half the pictures a second are enough for smoke and people
    if (!busy && now - this.drawnAt < 30) return;
    const t0 = performance.now(), real = now - this.last, dt = Math.min(100, Math.max(0, real));
    this.last = now; this.drawnAt = now;
    if (this.painter.lost) return;
    this.step(dt);
    // under the sky nobody sees it: the phone has pictures to unpack
    if (!this.ready) return;
    this.draw();
    const c = performance.now() - t0;
    this.cost.push(c); if (this.cost.length > 240) this.cost.shift();
    if (busy) this.judge(real, c);
  };
  /** A phone that cannot keep up gets fewer pixels; 33 ms all the time is its saving mode, not slowness. */
  private judge(real: number, cost: number) {
    if (real > 200 || this.fixed || this.painter.kind === "2d") return;
    this.slow.push(real);
    if (this.slow.length < 90) return;
    const s = this.slow.slice().sort((a, b) => a - b), mid = s[45], saving = mid > 31 && mid < 35.5 && s[80] < 38;
    this.slow = [];
    void cost;
    if (!saving && s[30] > 21 && this.dpr > 1.25 && !this.input.held) { this.dpr = this.dpr > 1.5 ? 1.5 : 1.25; this.measure(); }
  }

  private step(dt: number) {
    this.time += dt / 1000;
    this.input.step(dt);
    if (this.tex.full && this.time - this.squeezed > 90) { this.squeezed = this.time; this.tex.clear(); this.askAll(); }
    if (this.tex.step(this.ready ? 3 : 14) && !this.ready) this.poke(300);
    if (this.groundPic) { this.painter.ground(this.groundPic); if ("close" in this.groundPic && this.painter.kind === "gl") this.groundPic.close(); this.groundPic = null; }
    this.painter.land(this.land);
    this.moving = this.cam.step(dt, this.input.held);
    if (this.moving) this.poke(200);
    const f = this.input.finger;
    if (f) { const [gx, gy] = this.hand ? this.cam.glide(f.x, f.y, dt, 0, 0) : this.cam.glide(f.x, f.y, dt, this.cam.top, this.cam.bottom); if (gx || gy) { if (this.hand) { if (this.hand.by(gx, gy)) this.tick(); } else { const wx = this.cam.toWorldX(f.x), wy = this.cam.toWorldY(f.y); this.brush(Math.floor(toI(wx, wy)), Math.floor(toJ(wx, wy))); } } }
    const d = this.sunTo - this.sun;
    if (Math.abs(d) > 0.001) { this.sun += Math.sign(d) * Math.min(Math.abs(d), dt / 5200); this.poke(100); }
    if (this.tweens.length) {
      const done: Tween[] = [];
      for (const t of this.tweens) { t.t += dt; if (t.t < 0) continue; const q = Math.min(1, t.t / t.d); t.f(q); if (q >= 1) done.push(t); }
      if (done.length) { this.tweens = this.tweens.filter((t) => !done.includes(t)); for (const t of done) t.done?.(); }
    }
    const own = this.hand || this.mode === "roads" ? 1 : 0;
    if (own !== this.own) { this.own += Math.sign(own - this.own) * Math.min(Math.abs(own - this.own), dt / 220); this.poke(100); }
    this.props.own = this.own;
    this.hand?.step(dt);
    if (this.handle && (this.handle.t -= dt) <= 0) this.handle = null;
    for (const x of this.list) {
      if (x.merry > 0) x.merry -= dt;
      if (x.eats > 0) x.eats -= dt;
      const s = art[x.pic];
      if (x.shown < 1 && s && this.tex.region(s.file)) x.shown = this.ready ? Math.min(1, x.shown + dt / 320) : 1;
    }
    if (this.town) { this.actors.eye[0] = toI(this.cam.x, this.cam.y); this.actors.eye[1] = toJ(this.cam.x, this.cam.y); this.actors.step(dt, this.town); }
    this.props.step(dt, this.list, this.actors.train, this.actors.trainMoves, this.see, this.cam);
    this.fx.step(dt);
    if (this.fx.flights.length) this.poke(200);
  }

  private grade(): Grade {
    const s = this.sun;
    for (let k = 1; k < GRADES.length; k++) if (s <= GRADES[k][0]) {
      const [a, A] = GRADES[k - 1], [b, B] = GRADES[k], q = (s - a) / (b - a), m = (x: number[], y: number[]) => x.map((v, n) => v + (y[n] - v) * q) as [number, number, number];
      return { mul: m(A.mul, B.mul), add: m(A.add, B.add) };
    }
    return GRADES[GRADES.length - 1][1];
  }
  /** In the evening the lamps go on from the bakery outwards. */
  private lamps(x: Item) { const q = clamp((this.sun - 0.62 - 0.2 * Math.min(1, Math.hypot(x.cx - this.hearth[0], (x.cy - this.hearth[1]) * 1.7) / 1300)) / 0.12, 0, 1); return q * q * (3 - 2 * q); }
  private hearth = [0, 0];
  get dusk() { const q = clamp((this.sun - 0.62) / 0.33, 0, 1); return q * q * (3 - 2 * q); }

  private draw() {
    const p = this.painter, cam = this.cam, dusk = this.dusk, z = cam.zoom;
    p.begin({ cam, time: this.time, awake: this.grade(), asleep: ASLEEP, wave: this.wave, dusk, own: this.own });
    const L = cam.toWorldX(0) - 30, R = cam.toWorldX(cam.w) + 30, T = cam.toWorldY(0) - 20, B = cam.toWorldY(cam.h) + 20, v = this.visible;
    v.length = 0;
    for (const x of this.list) {
      if (this.hand?.item === x || x.hidden) continue;
      const s = art[x.pic], w = x.size * 34, h = s ? s.h / s.density : 60;
      if (x.cx + w < L || x.cx - w > R || x.by < T || x.by - h - 50 > B) continue;
      v.push(x);
    }
    for (const a of this.actors.all) if (a.x > L && a.x < R && a.y > T && a.y - 60 < B) v.push(a);
    const van = this.actors.van;
    if (van && van.x > L && van.x < R) v.push(van);
    for (const a of this.actors.folk) if (a.x > L && a.x < R && a.y > T && a.y - 60 < B) v.push(a);
    for (const a of this.actors.train) if (a.x + 70 > L && a.x - 70 < R && a.y + 40 > T && a.y - 110 < B) v.push(a);
    this.wild.gather(v, this.land, L, R, T, B);
    sort(v as (Live & Box)[], this.sorted);
    const bits = this.tex.region(BITS_FILE);
    if (bits) for (const x of this.sorted) this.props.shadow(p, bits, x, this.tex);
    for (const x of this.sorted) {
      if (x instanceof Item) this.item(x, dusk > 0 ? this.lamps(x) : 0);
      else this.props.live(p, this.tex, x, this.time);
    }
    for (const x of this.leaving) this.item(x, dusk);
    this.fx.draw(p, false);
    this.fx.draw(p, true);
    if (bits) this.props.above(p, this.tex, bits, cam, dusk);
    if (bits && this.hand) {
      const h = this.hand, x = h.item;
      p.top?.();
      this.props.shadow(p, bits, x, this.tex);
      this.plates(h, bits);
      this.item(x, dusk);
      // while the finger pulls, the thing itself is looked at
      this.shownArrows += ((h.dragging ? 0 : 1) - this.shownArrows) * 0.2;
      if (this.shownArrows > 0.02) this.arrows(x, bits, this.shownArrows);
    } else if (bits && this.handle) { const x = this.handle.item, a = clamp(Math.min(this.handle.t / 200, (2200 - this.handle.t) / 160), 0, 1); this.arrows(x, bits, a); }
    if (bits && this.ring) this.holdRing(bits, this.ring, z);
    this.fx.drawFlights(p, cam);
    p.end();
    if (cam.moved || this.pins.length) {
      for (const n of this.pins) { const x = n.id === undefined ? null : this.items.get(n.id), wx = x ? x.cx : toX(n.i ?? 0, n.j ?? 0), wy = (x ? x.cy - x.z : toY(n.i ?? 0, n.j ?? 0)) - (n.up ?? 0); n.el.style.transform = `translate3d(${cam.toScreenX(wx).toFixed(1)}px,${cam.toScreenY(wy).toFixed(1)}px,0)`; }
      cam.moved = false;
    }
  }
  /** One thing: picture, roof of its colour, what moves on it, its windows in the evening. */
  private item(x: Item, dusk: number) {
    const s = art[this.props.face(x, this.time)], r = s && this.tex.region(s.file);
    if (!s || !r) return;
    const g = x.grow * x.big * (x.shown < 1 ? outBack(x.shown) : 1), d = 1 / s.density, sway = this.props.sway(x, this.time) + x.lean, sx = x.sx * g * x.turn, sy = x.sy * g;
    const w = s.w * d * sx, h = s.h * d * sy, bx = x.bx, by = x.by - x.z, X = bx - s.ax * d * sx + (sway * s.ay) / s.h, Y = by - s.ay * d * sy, col = this.hand?.item === x && !this.hand.ok ? rgba(1, 0.86, 0.82, 0.86) : x.alpha < 1 ? fade(x.alpha) : OPAQUE, fx = x.cx, fy = x.cy, p = this.painter;
    p.quad(r, s.x ?? 0, s.y ?? 0, s.w, s.h, X, Y, w, 0, -sway, h, col, 0, x.white, fx, fy);
    this.props.on(p, this.tex, x, s, Y, h, dusk, this.time);
    if (dusk > 0.01 && s.glow) {
      const q = this.tex.region(s.glow), f = 0.93 + 0.07 * Math.sin(this.time * 2.1 + x.phase * 40);
      if (q) { p.quad(q, 0, 0, q.w, q.h, X, Y, w, 0, -sway, h, rgba(1, 0.76, 0.33, dusk * f * x.alpha), 1, 0, fx, fy); p.quad(q, 0, 0, q.w, q.h, X, Y, w, 0, -sway, h, rgba(1, 0.55, 0.18, 0.55 * dusk * f, true), 1, 0, fx, fy); }
    }
  }
  private plates(h: Hand, bits: ReturnType<Textures["region"]> & object) {
    const b = bit.plate, pulse = 0.88 + 0.1 * Math.sin(this.time * 5);
    for (const [c, ok] of h.cells) {
      const [i, j] = h.at(c), x = toX(i, j) - TW / 2, y = toY(i, j);
      this.painter.quad(bits, b[0], b[1], b[2], b[3], x, y, TW, 0, 0, TH, ok ? rgba(0.3, 0.98, 0.1, pulse) : rgba(1, 0.2, 0.14, pulse), 1, 0, x, y);
    }
  }
  /** Four arrows on the ground round its square. */
  private shownArrows = 1;
  private arrows(x: Item, bits: ReturnType<Textures["region"]> & object, alpha: number) {
    const n = x.size / 2, ci = x.i + n, cj = x.j + n, small = x.size === 1, k = clamp(0.74 / this.cam.zoom, 0.9, 1.5) * (small ? 0.7 : 1), push = 0.07 * Math.sin(this.time * 6);
    ARROWS.forEach(([a, b]) => {
      const o = n + 0.52 * k + push + (small ? 0.85 : 0), i = ci + a * o, j = cj + b * o, L = 0.98 * k;
      // the arrow's own right = along (a, b), its down = the other axis; both lie on the ground
      const ax = toX(a, b) * L, ay = toY(a, b) * L, qx = toX(-b, a) * L, qy = toY(-b, a) * L, X = toX(i, j) - (ax + qx) / 2, Y = toY(i, j) - (ay + qy) / 2;
      for (const [name, up] of [["arrow-under", 0], ["arrow", 4 * k]] as const) { const c = bit[name]; this.painter.quad(bits, c[0], c[1], c[2], c[3], X, Y - up, ax, ay, qx, qy, fade(alpha), 1, 0, X, Y); }
    });
  }
  private holdRing(bits: ReturnType<Textures["region"]> & object, r: { x: number; y: number; q: number }, z: number) {
    const x = this.cam.toWorldX(r.x), y = this.cam.toWorldY(r.y), n = Math.round(r.q * 22), b = bit.disc, R = 38 / z, s = 8 / z;
    for (let k = 0; k < n; k++) { const a = -Math.PI / 2 + (k / 22) * Math.PI * 2, X = x + Math.cos(a) * R - s / 2, Y = y + Math.sin(a) * R - s / 2; this.painter.quad(bits, b[0], b[1], b[2], b[3], X, Y, s, 0, 0, s, rgba(1, 0.98, 0.9, 0.95), 1, 0, X, Y); }
  }
}
