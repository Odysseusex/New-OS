// How our goods are made, before one's eyes. Three are made completely (патыр, круассан, «Фрамбини»), every other good is a row of data: which pictures it
// goes through and what the finger does. Dough turns into bread only behind something that covers it (the oven's glow, flour, steam).
import { recipeOf } from "./goods";
import { crateSrc, type CrateName } from "./pics";
import { sfx } from "./sfx";
import { back, bit, clamp, drop, info, inn, io, lin, marks, mix, out, packed, pic, put, raw, Reveal, rnd, softs, Theatre, tint, type Gesture, type Pic, type Thing } from "./theatre";
import type { Id } from "./types";

type P2 = [number, number];
const TAU = Math.PI * 2;
/** Sizes of the kitchen that the shows share (units). */
const BOWL = { y: 34, rim: [0, -30, 130, 96] as const };
/** Where the racks and the door stand in the oven's picture (units of 430). */
const OVEN = { w: 430, h: 415.4, door: [23.1, 92.5], flap: [-4.3, 307.5], hinge: 343, top: 158, low: 292, mid: [215, 205] as P2 };
/** How a good is made: what comes out of the bowl, then the pictures it goes through. `act` = the finger's one gesture, `tool` what it holds. */
interface Plan {
  from: "ball" | "envelope" | "tin-1" | "tin-2" | "tin-3" | "tin-4"; /** The colour in the bowl. */ batter: string;
  act: "ring" | "roll" | "zigzag" | "flow" | "trace" | "strew" | "press" | "crack";
  /** Bread: laid out raw, and after the gesture. Cakes: as it stands before the gesture, and after. */
  before: string; after: string;
  /** Out of the oven (bread) or quite finished (cakes). */
  done: string;
  tool?: "knife" | "bag" | "pan" | "sieve"; way?(): P2[]; /** Half the width of what the tool leaves, units. */ r?: number;
  /** What falls while it is worked, and how often it sounds. */ bits?: string[];
  /** Things that fall on it at the end, cut out of the finished picture: outlines in its own px. */ parts?: P2[][];
  dough?: string;
  /** A cake put together on its stand: `<good>-low` out of the oven, `-fill` on it, `-lid` on that; together they are `before`. */
  layers?: "berries" | "cream" | "balls";
}
const KR: P2[] = [[125, 150], [215, 105], [318, 82], [245, 150], [172, 222], [290, 165], [415, 132], [325, 210], [235, 292], [375, 240], [505, 215], [410, 290], [315, 368], [450, 325], [588, 322], [490, 400], [390, 465], [530, 430], [668, 432], [575, 500], [485, 562], [610, 548], [705, 600]];
const path = (name: string, p: P2[]) => p.map(([x, y]) => packed(name, x, y));
const way = (good: string, ...names: string[]) => names.flatMap((n) => { const back = n.startsWith("-"), p = (marks(good)[back ? n.slice(1) : n] ?? []) as P2[]; return back ? p.slice().reverse() : p; });
/** Zigzag over a flat top given by its four corners (back, right, front, left). */
const over = (good: string, turns: number) => { const [b, r, f, l] = (marks(good).top ?? [[0, 0], [0, 0], [0, 0], [0, 0]]) as P2[], o: P2[] = []; for (let i = 0; i <= turns; i++) { const k = (i + 0.5) / (turns + 1), A: P2 = [mix(l[0], b[0], k), mix(l[1], b[1], k)], B: P2 = [mix(f[0], r[0], k), mix(f[1], r[1], k)], q = i % 2 ? [B, A] : [A, B]; q.forEach((v, j) => o.push([mix(q[1 - j][0], v[0], 0.93), mix(q[1 - j][1], v[1], 0.93)])); } return o; };
const DOUGH = "#f7e6c4", DARK = "#70290e", VANILLA = "#f2cf73";
export const PLANS: Record<Id, Plan> = {
  patyr: { from: "ball", batter: DOUGH, act: "ring", before: "patyr-disc", after: "patyr-seeds", done: "patyr" },
  baguette: { from: "ball", batter: DOUGH, act: "trace", before: "baguette-raw", after: "baguette-cut", done: "baguette", tool: "knife", r: 54, way: () => way("baguette", "along1", "-along2") },
  village: { from: "ball", batter: DOUGH, act: "trace", before: "village-raw", after: "village-cut", done: "village", tool: "knife", r: 21, way: () => way("village", "left", "right", "-right", "down") },
  borodinsky: { from: "ball", batter: "#c27d3c", act: "strew", before: "borodinsky-raw", after: "borodinsky-raw", done: "borodinsky", dough: "rgba(184,104,36,.62)" },
  "bun-crumb": { from: "ball", batter: DOUGH, act: "strew", before: "bun-crumb-raw", after: "bun-crumb-strewn", done: "bun-crumb", bits: ["crumb", "crumb2"] },
  vatrushka: { from: "ball", batter: DOUGH, act: "press", before: "vatrushka-raw", after: "vatrushka-filled", done: "vatrushka" },
  "cr-nutella": { from: "envelope", batter: DOUGH, act: "roll", before: "croissant-raw", after: "croissant", done: "croissant-nuts" },
  "cr-pistachio": { from: "envelope", batter: DOUGH, act: "zigzag", before: "croissant-raw", after: "croissant", done: "croissant-pist", tool: "bag", r: 25, bits: ["pist", "pist2"], way: () => path("croissant-pist", KR) },
  "cr-banoffee": { from: "envelope", batter: DOUGH, act: "zigzag", before: "croissant-raw", after: "croissant", done: "croissant-banoffee", tool: "bag", r: 46, bits: ["banana"], way: () => path("croissant-banoffee", [[170, 110], [300, 190], [400, 300], [500, 420], [610, 520], [700, 640]]) },
  frambini: { from: "tin-1", batter: DARK, act: "flow", before: "frambini-sponge", after: "frambini-smooth", done: "frambini-done" },
  norwegian: { from: "tin-2", batter: VANILLA, act: "crack", before: "norwegian-whole", after: "norwegian", done: "norwegian", layers: "berries" },
  cloud: { from: "tin-3", batter: DARK, layers: "balls", act: "trace", before: "cloud-base", after: "cloud", done: "cloud", tool: "bag", r: 47, way: () => { const [x, y, a, b] = (marks("cloud").swirl ?? [0, 0, 1, 1]) as number[]; return Array.from({ length: 40 }, (_, i) => { const k = i / 39, r = 0.86 * (1 - k * 0.92), w = Math.PI * 0.85 - k * 12.2; return [x + Math.cos(w) * a * r, y + Math.sin(w) * b * r - 62 * k * k] as P2; }); } },
  tiramisu: { from: "tin-4", batter: VANILLA, layers: "cream", act: "strew", before: "tiramisu-cream", after: "tiramisu-cocoa", done: "tiramisu", tool: "sieve", parts: [[[470, 20], [560, 10], [585, 60], [600, 130], [575, 205], [500, 245], [430, 235], [385, 165], [390, 90]]] },
  "meringue-roll": { from: "tin-2", batter: "#fbf3e2", act: "trace", before: "meringue-roll-plain", after: "meringue-roll-cream", done: "meringue-roll", tool: "bag", r: 54, way: () => way("meringue-roll", "-spine") },
  "san-sebastian": { from: "tin-2", batter: "#f7e9c6", act: "trace", before: "san-sebastian-bare", after: "san-sebastian", done: "san-sebastian", tool: "pan", r: 42, bits: ["crumb"], way: () => over("san-sebastian", 4) },
  "three-choc": { from: "tin-1", batter: DARK, act: "flow", before: "three-choc-milk", after: "three-choc-white", done: "three-choc" },
  banana: { from: "tin-1", batter: DARK, act: "flow", before: "banana-cream", after: "banana-choc", done: "banana" },
  "pistachio-dessert": { from: "tin-2", batter: "#c9cf6a", act: "trace", before: "pistachio-dessert-bare", after: "pistachio-dessert-cream", done: "pistachio-dessert", tool: "bag", r: 36, way: () => over("pistachio-dessert", 4) },
};
const SLICE = "/site/app/igra/goods/frambini-slice.webp";
const OWN: Record<string, string[]> = {
  patyr: ["patyr-pressed", "patyr-cut", "patyr-torn", "patyr-piece"], vatrushka: ["vatrushka-pressed", "vatrushka-curd"],
  envelope: ["ball", "layers-1", "layers-2", "layers-3", "triangle", "roll-1", "roll-2", "roll-3"],
  "cr-nutella": ["croissant-choc", "open-1", "open-2"],
  frambini: ["frambini-sponge", "frambini-cream", "frambini", "frambini-open", "frambini-piece", SLICE],
};
export const crateOf = (id: string): CrateName => (id === "starter" ? "jar" : id) as CrateName;
export const canMake = (id: Id) => id in PLANS;
/** Pictures of a show: what the bowl needs comes first, the rest may arrive while it is being filled. */
export const needs = (id: Id, stand: number): { first: string[]; rest: string[] } => {
  const p = PLANS[id], first = ["bowl", "heaps", "bits", "tools", p.from === "envelope" ? "ball" : p.from, ...recipeOf(id).filter((r) => r.id !== "sesame").map((r) => crateSrc(crateOf(r.id)))];
  return { first, rest: Array.from(new Set(["hand", "tray", "oven", "oven-door", "oven-flap", p.from, p.before, p.after, p.done, ...(OWN[p.from] ?? []), ...(OWN[id] ?? []), ...(p.layers ? [`${id}-low`, `${id}-fill`, `${id}-lid`] : []), `stand-${stand + 1}`])).filter((n) => !first.includes(n)) };
};

export interface ShowResult { clean: boolean; line?: number[] }
export interface Mate { id: Id; /** Its place in the dock, css px. */ x: number; y: number; size: number; raw: Pic; baked: Pic; slot: { baked: boolean; away: boolean; pop: number } }
export interface ShowOptions { stand: 0 | 1 | 2 | 3; /** The first time: the hand shows the stroke. */ first: boolean; /** 1 the whole show … 2 a short one. */ pace: number; mates: Mate[]; /** The line of ingredients: where each stands, css px. */ line: { x: number; y: number; size: number; gone: number; name: string }[]; /** The letters of the names. */ face: string; /** The rest of the pictures. */ ready: Promise<unknown>; onPhase?(p: "bowl" | "shape" | "oven" | "finish" | "end"): void }

export class Show {
  private clean = false; private line: number[] | undefined; private dish!: Dish; private p: Plan;
  constructor(private t: Theatre, private id: Id, private o: ShowOptions) { this.p = PLANS[id]; t.rate = o.pace; }
  private get quick() { return this.o.pace > 1.5; }
  private px = (units: number) => Math.round(units * this.t.S * this.t.dpr);
  private reveal = (name: string) => { const p = pic(name); return p ? new Reveal(p, this.px(p.w)) : null; };

  async run(): Promise<ShowResult> {
    const { o, p } = this;
    o.onPhase?.("bowl");
    await this.bowl(); await this.o.ready;
    o.onPhase?.("shape");
    if (p.from === "envelope") await this.puff(); else if (p.from === "ball") await this.bread(); else if (this.id === "frambini") await this.frambini(); else await this.cake();
    o.onPhase?.("end");
    return { clean: this.clean && this.part, line: this.line };
  }

  /* ── the finger ── */
  /** Asks for the one gesture of this show. `judge` says whether it was «Безупречно». */
  private async ask(g: Gesture, judge: () => boolean) {
    const first = this.o.first, touched = await this.t.gesture(g, first, first ? 1650 : this.quick ? 800 : 1200);
    if (touched) { this.line = this.t.way(); this.clean = judge(); }
  }

  /* ── 1. everything that was bought goes into the bowl ── */
  private async bowl() {
    const { t } = this, bowl = pic("bowl"), list = recipeOf(this.id).filter((r) => r.id !== "sesame"), n = list.length;
    const heaps: { id: string; x: number; y: number; w: number; k: number; r: number }[] = [], spin = { a: 0, k: 1, mix: 0, out: false };
    const [ex, ey, rx, ry] = BOWL.rim, colour = this.p.batter, tin = this.p.from.startsWith("tin"), ball = tin ? null : this.p.dough ? tint(pic("ball")!, this.p.dough) : pic("ball");
    const actor = t.add({ room: "table", z: 20, y: BOWL.y, foot: 120, draw: (g) => {
      g.drawImage(softs().shade, -170, 62, 340, 110); put(g, bowl);
      if (!heaps.length) return;
      g.save(); g.beginPath(); g.rect(-rx, -400, 2 * rx, 400 + ey); g.ellipse(ex, ey, rx, ry, 0, 0, TAU); g.clip();
      if (tin && spin.mix > 0) { // the batter rises and turns
        const m = spin.mix, W = rx * (0.55 + 0.42 * m), H = ry * (0.5 + 0.4 * m), f = g.createRadialGradient(-30, ey + 18, 4, 0, ey + 30, W);
        f.addColorStop(0, lighten(colour, 0.2)); f.addColorStop(1, colour); g.globalAlpha = Math.min(1, m * 1.6); g.fillStyle = f; g.beginPath(); g.ellipse(0, ey + 34 - 8 * m, W, H, 0, 0, TAU); g.fill();
        g.strokeStyle = lighten(colour, 0.34); g.lineWidth = 6; g.lineCap = "round";
        for (let i = 0; i < 3; i++) { g.globalAlpha = 0.55 * m; g.beginPath(); for (let a = 0; a < 4.2; a += 0.3) { const q = 0.24 + i * 0.22 + a * 0.035, b = a + spin.a * 1.15 + i * 2.1; g.lineTo(Math.cos(b) * W * q, ey + 34 - 8 * m + Math.sin(b) * H * q); } g.stroke(); }
      }
      heaps.forEach((h) => { const c = Math.cos(spin.a), s = Math.sin(spin.a), x = (h.x * c - h.y * s * 1.3) * spin.k, y = (h.x * s * 0.7 + h.y * c) * spin.k; g.globalAlpha = clamp(spin.k * 1.7 - 0.3); g.save(); g.translate(x, y + ey + 44); g.rotate(h.r + spin.a * 0.6); g.scale(h.k, h.k); bit(g, "heaps", h.id, 0, 0, h.w * mix(0.55, 1, spin.k)); g.restore(); });
      if (ball && spin.mix > 0 && !spin.out) { const k = mix(0.34, 0.62, spin.mix); g.globalAlpha = clamp(spin.mix * 3); g.translate(Math.cos(spin.a) * 12 * (1 - spin.mix), 10 - BOWL.y); g.drawImage(softs().shade, -150 * k, 26 * k, 300 * k, 120 * k); g.rotate(spin.a * 0.5 * (1 - spin.mix)); put(g, ball, 0, 0, k); }
      g.restore();
    } });
    // it stands there as the door opens, the first crate is on its way
    actor.y = BOWL.y; void t.squash(actor, 0.05, 300); sfx("put");
    const PLACE: [number, number, number][] = [[0, 2, 176], [46, -14, 106], [-50, -12, 106], [30, -38, 96], [-18, 16, 96], [30, 20, 86]];
    const stagger = 1220 / Math.max(3.4, n), jobs: Promise<void>[] = [];
    for (let i = 0; i < n; i++) { jobs.push(this.tip(list[i].id, i, actor, () => { const [x, y, w] = PLACE[i], h = { id: list[i].id, x, y, w, k: 0, r: 0 }; heaps.push(h); void t.tween(300, (v) => { h.k = v; }, back); })); if (i < n - 1) await t.wait(stagger); }
    await Promise.all(jobs);
    // the whisk
    const whisk = t.add({ room: "table", z: 60, draw: (g) => (tin ? bit(g, "tools", "whisk", 0, -84, 190) : bit(g, "tools", "spoon", 54, -70, 186)) });
    sfx("dough");
    await t.tween(this.quick ? 420 : 680, (v) => { spin.a = v * 12; spin.k = 1 - clamp(v * 1.5); spin.mix = clamp(v * 2.2 - 0.25); whisk.a = clamp(v * 9) * clamp((1 - v) * 7); whisk.x = Math.cos(v * 25) * 46; whisk.y = 8 + Math.sin(v * 25) * 22; whisk.rot = Math.cos(v * 25) * 0.16; if (Math.random() < 0.3) t.speck({ kind: "puff", room: "table", x: rnd(80, -80), y: -20, vy: -50, size: 12, grow: 22, life: 420 }); }, lin);
    t.remove(whisk);
    // and what has become of it leaves the bowl
    const d = (this.dish = new Dish(t));
    d.thing.z = 21;
    if (tin) return this.fill(actor);
    d.show(ball); spin.out = true; t.puff(0, 0, 8, 80, 26); sfx("flour");
    void t.tween(330, (v) => { actor.x = -v * (t.W / t.S) * 0.9; actor.y = BOWL.y + 30 * v; actor.rot = -0.25 * v; }, inn).then(() => t.remove(actor));
    await t.tween(340, (v) => { d.thing.y = mix(10, 0, v) - Math.sin(v * Math.PI) * 70; d.thing.sx = d.thing.sy = mix(0.62, 1, v); }, io);
    t.puff(0, 84, 9, 92, 24); void t.squash(d.thing, 0.2, 420); sfx("put", 2);
    await t.wait(this.quick ? 30 : 90);
  }
  /** Cakes: the bowl rises, tips, and the batter spreads in the tin. */
  private async fill(bowl: Thing) {
    const { t } = this, d = this.dish, q = this.quick, c = this.p.batter, s = { r: 0, on: 0, end: 0 }, CY = -10, inner = marks(this.p.from).inner as P2[] | undefined, RX = inner ? 150 : 121, RY = inner ? 112 : 89;
    d.show(pic(this.p.from), 44); d.thing.a = 0; bowl.foot = 0;
    d.paint((g) => { if (s.r >= 1.05) return; g.beginPath(); if (inner) { inner.forEach(([x, y], i) => (i ? g.lineTo(x, y + 44) : g.moveTo(x, y + 44))); g.closePath(); g.clip(); g.beginPath(); g.rect(-200, -200, 400, 400); } else g.ellipse(0, 44 + CY, RX, RY, 0, 0, TAU); g.ellipse(-s.on * 20 * (1 - s.r), 44 + CY + 4 * (1 - s.r), RX * s.r, RY * s.r, 0, 0, TAU, true); const f = g.createRadialGradient(-30, 34, 20, 0, 44, RX * 1.05); f.addColorStop(0, "#e6e0d8"); f.addColorStop(0.55, "#b9b1a9"); f.addColorStop(0.86, "#968d86"); f.addColorStop(1, "#6f6660"); g.fillStyle = f; g.fill(); });
    const stream = t.add({ z: 55, draw: (g) => { if (!s.on) return; const x = -16, X = x - 14, y0 = mix(-92, 30, s.end), y1 = mix(-92, 34, s.on), w = 11 + Math.sin(t.time / 60); const f = g.createLinearGradient(x - w, 0, x + w, 0); f.addColorStop(0, c); f.addColorStop(0.35, lighten(c, 0.32)); f.addColorStop(1, c); g.fillStyle = f; g.beginPath(); g.moveTo(X - w * 1.1, y0); g.quadraticCurveTo(x - w * 0.8, mix(y0, y1, 0.3), x - w * 1.1, y1); g.quadraticCurveTo(x, y1 + 9, x + w * 1.1, y1); g.quadraticCurveTo(x + w * 0.7, mix(y0, y1, 0.3), X + w * 1.1, y0); g.fill(); } });
    bowl.z = 54; t.things.sort((a, b) => a.z - b.z);
    await t.tween(q ? 200 : 300, (v) => { bowl.x = -74 * v; bowl.y = mix(BOWL.y, -150, v); bowl.sx = bowl.sy = mix(1, 0.56, v); d.thing.a = clamp(v * 2); d.thing.y = 60 * (1 - v); }, io);
    sfx("pour");
    await t.tween(q ? 300 : 480, (v) => { bowl.rot = 1.12 * out(clamp(v * 2.4)); bowl.y = -150 - 14 * v; s.on = clamp(v * 3.4 - 0.5); s.end = clamp(v * 4 - 3); s.r = clamp((v - 0.3) / 0.68) ** 0.6 * 1.06; }, lin);
    t.remove(stream); d.show(pic(this.p.from), 44); void t.squash(d.thing, 0.05, 260);
    void t.tween(260, (v) => { bowl.x = -74 - (t.W / t.S) * 0.8 * v; bowl.y = -164 - 60 * v; }, inn).then(() => t.remove(bowl));
  }
  /** One crate leaves the line, tips over the bowl and is gone. */
  private async tip(id: string, i: number, bowl: Thing, full: () => void) {
    const { t, o } = this, from = o.line[i], img = pic(crateSrc(crateOf(id))), side = i % 2 ? 1 : -1, S = t.S, size = from?.size ?? 44;
    const X = t.cx + side * 74 * S, Y = t.cy - 150 * S, big = (104 * S) / size;
    const box = t.add({ room: "px", z: 82, x: from?.x ?? X, y: from?.y ?? 0, draw: (g) => { if (img) g.drawImage(img.img, -size / 2, -size / 2, size, size); } });
    if (from) { from.gone = 1; box.y = from.y; }
    const name = from?.name ?? "", word = t.add({ room: "px", z: 84, a: 0, x: X + side * 6 * S, y: Y + 1 * S, draw: (g) => { const px = clamp(21 * S, 17, 38), y = -64 * S; g.font = `900 ${px}px ${o.face}`; g.textAlign = "center"; g.textBaseline = "middle"; g.lineJoin = "round"; g.strokeStyle = "#fff6e4"; g.lineWidth = px * 0.36; g.strokeText(name, 0, y); g.lineWidth = px * 0.56; g.globalAlpha *= 0.999; g.strokeText(name, 0, y); g.fillStyle = "#7c3a12"; g.fillText(name, 0, y); } });
    sfx("crate", i);
    await t.tween(300, (v) => { box.x = mix(from?.x ?? X, X, v); box.y = mix(from?.y ?? 0, Y, v) - Math.sin(v * Math.PI) * 26; box.sx = box.sy = mix(1, big, v); word.a = clamp(v * 3 - 1.6); }, io);
    const liquid = id === "milk" || id === "cream" || id === "starter", dust = id === "flour" || id === "rye" || id === "sugar", tone = id === "rye" ? "#d9c8b4" : "#fffdf6";
    const stream = { k: 0, end: 0 }, sx = side * 31, sy = -134, ty = 40;
    const pour = t.add({ room: "table", z: 55, draw: (g) => {
      if (!stream.k || (!liquid && !dust)) return;
      const y0 = mix(sy, ty, stream.end), y1 = mix(sy, ty, stream.k), X = (y: number) => sx - side * 14 * ((y - sy) / (ty - sy)) ** 0.7, q = Math.sin(t.time / 40) * 1.5;
      if (dust) { // a soft fall of flour, widening, with grains in it
        const far = softs().dust, step = id === "sugar" ? 5 : 7, off = (t.time / 9) % step;
        for (let y = y0 + off; y < y1; y += step) { const k = (y - sy) / (ty - sy), n = Math.sin(y * 12.9 + Math.floor(t.time / 60)), r = (id === "sugar" ? 7 : 11) + 11 * k; g.globalAlpha = 0.5 * clamp((y - y0) / 16) * clamp((y1 - y) / 20); g.drawImage(far, X(y) + n * 3 - r, y - r * 1.25, 2 * r, 2.5 * r); }
        g.fillStyle = tone; for (let i = 0; i < 16; i++) { const k = ((i * 0.618 + t.time / 330) % 1), y = mix(y0, y1, k), n = Math.sin(i * 57.3); g.globalAlpha = 0.95; g.beginPath(); g.arc(X(y) + n * (4 + 13 * k), y, 1.1 + (i % 3) * 0.5, 0, TAU); g.fill(); }
        return;
      }
      const w = 9, f = g.createLinearGradient(sx - w - side * 8, 0, sx + w - side * 8, 0); f.addColorStop(0, "#efe3cf"); f.addColorStop(0.4, "#ffffff"); f.addColorStop(1, "#e6d6bd");
      g.strokeStyle = f; g.lineCap = "round"; g.lineWidth = w + q * 0.5; g.beginPath(); g.moveTo(sx, y0); g.quadraticCurveTo(sx - side * 4, mix(y0, y1, 0.35), X(y1) + q * 0.4, y1); g.stroke();
      if (stream.k > 0.9 && stream.end < 0.9) { g.fillStyle = "#fffdf8"; g.beginPath(); g.ellipse(X(ty), ty, 15 + q, 7, 0, 0, TAU); g.fill(); }
    } });
    sfx(liquid ? "milk" : dust ? "flour" : "strew", i);
    const BITS: Record<string, string[]> = { choc: ["dark", "milkchoc"], nuts: ["nut", "nut2"], berries: ["raspberry", "cherry"], butter: ["butter"], curd: ["curd"], banana: ["banana"] };
    let thrown = 0, filled = false;
    await t.tween(330, (v) => {
      box.rot = -side * 1.95 * out(clamp(v * 1.5)); stream.k = clamp(v * 2.6 - 0.5); stream.end = clamp(v * 2.4 - 1.4); word.a = 1 - clamp(v * 4 - 2.3);
      if (v > 0.42 && !filled) { filled = true; full(); sfx("string", i); void t.squash(bowl, 0.035, 260); }
      if (BITS[id] && v > 0.18 && thrown < 7 && v * 9 > thrown) { const b = BITS[id][thrown++ % BITS[id].length]; t.speck({ kind: "bit", room: "table", sheet: "bits", c: b, x: sx + rnd(16, -16), y: sy, vx: -side * rnd(70, 20), vy: 120, g: 900, vr: rnd(9, -9), size: 34, life: 400, floor: 40, over: () => undefined }); }
      if (id === "egg" && v > 0.2 && thrown < 3 && v * 4 > thrown) { thrown++; t.speck({ kind: "bit", room: "table", sheet: "heaps", c: "egg", x: sx + rnd(14, -14), y: sy, vx: -side * 50, vy: 100, g: 900, size: 40, life: 400, floor: 40, over: () => undefined }); }
      if (dust && Math.random() < 0.55) t.speck({ kind: "puff", room: "table", x: rnd(70, -70), y: 20, vx: rnd(40, -40), vy: -rnd(70, 20), size: 26, grow: 50, life: 460 });
    }, lin);
    t.remove(pour);
    void t.tween(200, (v) => { box.x = X + side * 60 * S * v; box.y = Y - 30 * S * v; box.a = 1 - v; box.sx = box.sy = big * (1 - 0.35 * v); }, inn).then(() => t.remove(box, word));
  }

  /* ── 2. bread ── */
  private async bread() {
    const { t, p } = this, d = this.dish, long = this.id === "baguette";
    // the ball settles into its shape behind a breath of flour
    sfx("dough", 1);
    await t.tween(170, (v) => { d.thing.sy = 1 - 0.3 * v; d.thing.sx = 1 + 0.26 * v; if (long) { d.thing.rot = -0.5 * v; d.thing.sx = 1 + 0.5 * v; d.thing.sy = 1 - 0.5 * v; } }, inn);
    t.puff(0, 30, 10, 120, 32); d.show(pic(p.before)); d.thing.rot = 0;
    await t.tween(260, (v) => { d.thing.sx = mix(0.9, 1, v); d.thing.sy = mix(long ? 0.9 : 0.84, 1, v); }, back);
    if (p.act === "ring") return this.patyr();
    const after = pic(p.after)!, wet = this.id === "borodinsky" ? tint(after, "rgba(92,32,2,.36)", 0.34) : null, r = new Reveal(wet ?? after, this.px(after.w));
    if (p.act === "trace") { d.over(r); await this.trace(p.way!(), p.r!, r, p.tool!); }
    else if (p.act === "press") { r.free(); await this.press("vatrushka-pressed", marks("vatrushka").well as number[], true); await this.filling(); }
    else { d.over(r); await this.strew(marks(this.id).top as number[], r, wet ? "wet" : "crumb"); }
    d.show(wet ?? after); d.clear(); void t.squash(d.thing, 0.06, 300); await t.wait(this.quick ? 60 : 160);
    await this.bake(pic(p.done));
    await this.serve(d.ground - 90, d.ground - 4);
    t.steam(0, -50, 9, 90); sfx("leaf");
    for (let i = 0; i < 10; i++) t.speck({ kind: "bit", sheet: "bits", c: "crumb", x: rnd(110, -110), y: rnd(60, -60), vx: rnd(120, -120), vy: -rnd(170, 60), g: 800, vr: rnd(9, -9), size: rnd(8, 4), life: 620, floor: d.ground });
    await this.end();
  }
  /** The wooden press comes down: a clean well. `own` = this is the good's one gesture. */
  private async press(pressedName: string, well: number[], own: boolean) {
    const { t } = this, d = this.dish, [cx, cy, rx] = well, hole = rx;
    const press = { y: -46, k: 0 }, size = Math.max(136, rx * 1.9), tool = t.add({ z: 60, draw: (g) => { g.drawImage(softs().shade, cx - size * 0.5 * (1.1 - 0.1 * press.k), cy - 20, size, size * 0.48); bit(g, "tools", "press", cx, cy - 40 + press.y, size); } });
    tool.a = 0; void t.tween(200, (v) => { tool.a = v; }, lin);
    let at: P2 | null = null, go = false;
    const g: Gesture = { pressing: true, hand: () => [cx + 4, cy + 20], tick: () => { if (!go) press.y = -46 + Math.sin(t.time / 190) * 5; }, down: (x, y) => { if (Math.hypot(x, y) < 165) { at = [x, y]; go = true; } }, auto: () => { go = true; }, done: () => go }, ok = () => !at || Math.hypot(at[0] - cx, at[1] - cy) <= (own ? 36 : 44);
    await (own ? this.ask(g, ok) : this.askPart(g, ok));
    const pressed = this.reveal(pressedName)!; d.over(pressed);
    await t.tween(110, (v) => { press.y = mix(press.y, 20, v); press.k = v; }, inn);
    sfx("press"); t.puff(cx, cy + 22, 9, 74, 18); void t.squash(d.thing, 0.1, 380);
    await t.tween(170, (v) => pressed.stamp(cx, cy, hole * (0.5 + 0.85 * v)), out);
    void t.tween(230, (v) => { press.y = mix(20, -190, v); tool.a = 1 - v * v; }, io).then(() => t.remove(tool));
    await t.tween(150, (v) => pressed.stamp(cx, cy, mix(hole * 1.35, 190, v)), lin);
    d.show(pic(pressedName)); d.clear();
  }
  /** Ватрушка: curd, cherries and the crumble fall into place by themselves. */
  private async filling() {
    const { t } = this, d = this.dish, q = this.quick, [cx, cy, rx, ry] = marks("vatrushka").well as number[];
    let f = this.reveal("vatrushka-curd")!; const rain = async (list: string[], n: number, ms: number, at: (i: number) => P2, size: number, r: number) => { let i = 0; const o = f; await t.tween(ms, (v) => { while (i < n * v) { const k = i++, [x, y] = at(k); t.speck({ kind: "bit", sheet: "bits", c: list[k % list.length], x: x + rnd(8, -8), y: y - 150, vy: 260, g: 1300, vr: rnd(7, -7), size: size * rnd(1.15, 0.85), life: 700, floor: y, over: () => { o.stamp(x, y, r); if (k % 3 === 0) sfx("tick", k / 3, 0.5); } }); } }, lin); };
    d.over(f); sfx("strew");
    await rain(["curd"], q ? 14 : 22, q ? 220 : 380, (i) => { const a = i * 2.4, r = Math.sqrt((i + 0.5) / (q ? 14 : 22)) * 0.95; return [cx + Math.cos(a) * rx * r, cy + Math.sin(a) * ry * r]; }, 42, 30);
    await t.wait(230); d.show(pic("vatrushka-curd")); d.clear(); void t.squash(d.thing, 0.05, 260);
    f = this.reveal("vatrushka-filled")!; d.over(f); sfx("strew", 2);
    const cherry = path("vatrushka-filled", [[475, 228], [355, 262], [500, 372], [328, 322], [420, 414], [395, 292], [422, 346]]);
    await rain(["cherry"], 7, q ? 200 : 360, (i) => cherry[i], 34, 21);
    await rain(["crumb", "crumb2"], q ? 24 : 40, q ? 220 : 400, (i) => { const a = i * 2.4; return [cx + Math.cos(a) * rx * 1.38, cy + 4 + Math.sin(a) * ry * 1.42]; }, 20, 32);
    await t.wait(230);
  }
  /** Something strewn or smoothed by the finger over a region: an ellipse, or four corners. */
  private async strew(region: number[] | number[][], over: Reveal, kind: "crumb" | "cocoa" | "wet") {
    const { t, p } = this, quad = Array.isArray(region[0]) ? (region as P2[]) : null, [cx, cy, rx, ry] = quad ? [0, 0, 0, 0] : (region as number[]), spots: { x: number; y: number; on: boolean }[] = [];
    for (let i = 0; i < 9; i++) for (let j = 0; j < 7; j++) { const a = (i + 0.5) / 9, b = (j + 0.5) / 7; if (quad) { const [B, R, F, L] = quad; spots.push({ x: mix(mix(L[0], B[0], a), mix(F[0], R[0], a), b), y: mix(mix(L[1], B[1], a), mix(F[1], R[1], a), b), on: false }); } else if (Math.hypot(a * 2 - 1, b * 2 - 1) < 1) spots.push({ x: cx + (a * 2 - 1) * rx, y: cy + (b * 2 - 1) * ry, on: false }); }
    const R = kind === "wet" ? 46 : 38, mid = spots.reduce((a, b) => [a[0] + b.x / spots.length, a[1] + b.y / spots.length], [0, 0]) as P2; let at: P2 = mid, n = 0, walk = 0, busy = false, full = false;
    // one easy wave over the whole of it
    const zig = (v: number): P2 => { const a = 0.06 + 0.88 * v, b = Math.sin(v * Math.PI * 5) * 0.78; if (quad) { const [B, R2, F, L] = quad, q = 0.5 + b * 0.5; return [mix(mix(L[0], B[0], a), mix(F[0], R2[0], a), q), mix(mix(L[1], B[1], a), mix(F[1], R2[1], a), q)]; } const e = a * 2 - 1; return [cx + e * rx, cy + b * ry * Math.sqrt(1 - e * e)]; };
    const tool = p.tool === "sieve" ? t.add({ z: 60, a: 0, draw: (g) => { g.save(); g.translate(at[0] + 30, at[1] - 96); g.rotate(Math.sin(t.time / 45) * (busy ? 0.06 : 0)); bit(g, "tools", "sieve", 0, 0, 160); g.restore(); } }) : null; if (tool) void t.tween(200, (v) => { tool.a = v; });
    const fall = (x: number, y: number) => {
      const i = n++, land = () => { if (kind === "crumb") over.stamp(x, y, 24); else over.dab(x, y, kind === "wet" ? 58 : 46, kind === "wet" ? 1 : 0.9); spots.forEach((s) => { if (!s.on && Math.hypot(s.x - x, s.y - y) < R) s.on = true; }); };
      if (kind === "crumb") t.speck({ kind: "bit", sheet: "bits", c: p.bits![i % p.bits!.length], x: x + rnd(8, -8), y: y - 120, vy: 300, g: 1400, vr: rnd(9, -9), size: rnd(24, 13), life: 600, floor: y, over: land });
      else if (kind === "cocoa") { for (let k = 0; k < 3; k++) t.speck({ kind: "dot", c: k ? "#5a2c17" : "#7a4125", x: x + rnd(24, -24), y: y - 84, vy: 150, g: 900, size: rnd(1.9, 0.9), life: 500, floor: y + rnd(8, -8), over: k ? () => undefined : land }); }
      else { land(); if (i % 5 === 0) t.speck({ kind: "star", x: x + rnd(20, -20), y: y + rnd(14, -14), size: rnd(11, 6), life: 380 }); }
      if (i % 7 === 0) sfx(kind === "wet" ? "dough" : "strew", (i / 7) % 6, 0.6);
    };
    let due = 0;
    await this.ask({
      line: Array.from({ length: 64 }, (_, i) => zig(i / 63)), hand: (v) => zig(v),
      down: (x, y) => { at = [x, y]; busy = true; }, move: (x, y) => { at = [x, y]; }, up: () => { busy = false; },
      auto: (dt) => { walk = Math.min(1, walk + dt / 950); at = zig(walk); busy = true; },
      tick: (dt) => {
        const got = spots.filter((s) => s.on).length / spots.length; if (got > 0.74) full = true;
        due += busy || full ? dt : 0; while (due > 15) { due -= 15; if (full) { const s = spots.find((v) => !v.on); if (s) { fall(s.x, s.y); s.on = true; } } else { const a = rnd(6.283), r = Math.sqrt(rnd(1)) * 26, x = at[0] + Math.cos(a) * r, y = at[1] + Math.sin(a) * r * 0.75; if (spots.some((s) => Math.hypot(s.x - x, s.y - y) < 30)) fall(x, y); } }
      },
      done: () => full && spots.every((s) => s.on),
    }, () => true);
    await t.wait(kind === "wet" ? 60 : 320);
    if (tool) void t.tween(200, (v) => { tool.a = 1 - v; tool.y = -60 * v; }).then(() => t.remove(tool));
  }
  private async patyr() {
    const { t } = this, d = this.dish, C: P2 = raw("patyr", 481, 452);
    await this.press("patyr-pressed", [C[0], C[1], 62], false);
    // round the ring: every cut opens where the blade has passed
    const cut = this.reveal("patyr-cut")!, R = 103, ring = (a: number): P2 => [C[0] * 0.5 + Math.cos(a) * R, C[1] * 0.5 + Math.sin(a) * R * 0.97];
    d.over(cut);
    const N = 72, hit = new Uint8Array(N); let count = 0, last: number | null = null, head = -2.2, notes = 0, rest = false, stray = 0, seen = 0;
    const knife = t.add({ z: 60, draw: (g) => { const [x, y] = ring(head); g.save(); g.translate(x, y); g.rotate(Math.sin(t.time / 60) * 0.05); g.drawImage(softs().shade, -12, -10, 60, 30); bit(g, "tools", "knife", 58, -54, 158); g.restore(); } });
    const open = (a: number) => { const i = ((Math.round((a / TAU) * N) % N) + N) % N; if (hit[i]) return; hit[i] = 1; count++; const b = (i / N) * TAU, w = TAU / N; cut.pen((g) => { g.beginPath(); g.moveTo(C[0] * 0.5, C[1] * 0.5); g.arc(C[0] * 0.5, C[1] * 0.5, 190, b - w * 0.95, b + w * 0.95); g.fill(); }); if (count % 8 === 0) { sfx("cut", notes++); const [x, y] = ring(b); for (let k = 0; k < 5; k++) t.speck({ kind: "dot", x, y, vx: rnd(80, -80), vy: -rnd(110, 20), g: 420, size: rnd(2, 1), life: 380, c: "#fffaf0" }); d.thing.rot = 0.014; void t.tween(160, (v) => { d.thing.rot = 0.014 * (1 - v); }); } };
    const to = (a: number) => { if (last !== null) { let dif = a - last; while (dif > Math.PI) dif -= TAU; while (dif < -Math.PI) dif += TAU; const n = Math.ceil(Math.abs(dif) / (TAU / N)); if (Math.abs(dif) < 1.6) for (let k = 0; k <= n; k++) open(last + (dif * k) / Math.max(1, n)); } open(a); last = a; head = a; };
    const line = Array.from({ length: 60 }, (_, i) => ring(-2.2 + (i / 59) * 5.9));
    await this.ask({
      line, hand: (v) => ring(-2.2 + v * 5.9), down: () => { last = null; }, up: () => { last = null; },
      move: (x, y) => { const X = x - C[0] * 0.5, Y = (y - C[1] * 0.5) / 0.97, r = Math.hypot(X, Y); if (r < 34) { last = null; return; } seen++; if (r < 62 || r > 172) stray++; to(Math.atan2(Y, X)); },
      auto: (dt) => { if (last === null) { last = head; } for (let k = 0, n = Math.max(1, Math.round(dt / 8)); k < n; k++) to(head + 0.085); },
      tick: (dt) => { if (count >= N * 0.833) rest = true; if (rest) for (let k = 0, n = Math.max(1, Math.round(dt / 5)); k < n; k++) { const i = hit.indexOf(0); if (i >= 0) { open((i / N) * TAU); } } },
      done: () => count >= N,
    }, () => stray <= seen * 0.3);
    void t.tween(220, (v) => { knife.x = 90 * v; knife.y = -120 * v; knife.a = 1 - v; }, inn).then(() => t.remove(knife));
    d.show(pic("patyr-cut")); d.clear();
    // sesame rains on the ring
    const seeds = this.reveal("patyr-seeds")!; d.over(seeds); sfx("strew");
    const M = this.quick ? 46 : 84; let made = 0;
    await t.tween(this.quick ? 330 : 520, (v) => { while (made < v * M) { const a = (made * 2.399) % TAU, r = mix(66, 134, Math.sqrt(((made * 37) % 100) / 100)), x = Math.cos(a) * r, y = Math.sin(a) * r * 0.98; made++; t.speck({ kind: "bit", sheet: "bits", c: made % 2 ? "white" : "black", x: x + rnd(12, -12), y: y - 190, vy: 330, g: 1100, vr: rnd(12, -12), size: 11, life: 700, floor: y, over: () => seeds.stamp(x, y, 21) }); } }, lin);
    await t.wait(260);
    d.show(pic("patyr-seeds")); d.clear();
    await this.bake(pic("patyr"));
    await this.serve(40, 128);
    t.steam(0, -50, 9, 90);
    if (this.quick) return this.end();
    // torn: the best moment of any bread
    await t.wait(260);
    const piece = pic("patyr-piece"), q = { x: 0, y: 0, r: 0 };
    sfx("pull", 2);
    d.show(pic("patyr-torn")); d.paint((g) => { g.save(); g.translate(84 + q.x, 4 + q.y); g.rotate(q.r); put(g, piece, 0, 0, 0.8); g.restore(); });
    void t.squash(d.thing, 0.05, 300); t.steam(70, -20, 9, 40, "free", 30);
    await t.tween(520, (v) => { q.x = 68 * v; q.y = 20 * v; q.r = 0.2 * v; d.thing.x = -42 * v; d.scale = 1 - 0.07 * v; }, back);
    await this.end();
  }

  /* ── 3. puff pastry ── */
  private async puff() {
    const { t, p } = this, d = this.dish, q = this.quick, env = pic("envelope")!;
    // butter in an envelope: four corners fold over it
    await t.tween(150, (v) => { d.thing.sy = 1 - 0.34 * v; d.thing.sx = 1 + 0.3 * v; }, inn);
    t.puff(0, 20, 10, 120, 32); sfx("dough", 1);
    const fold = [0, 0, 0, 0], L = 0.25, R = 0.75, W = env.w, H = env.h, X = (v: number) => (v - 0.5) * W, Y = (v: number) => (v - 0.5) * H;
    const corner = (g: CanvasRenderingContext2D, i: number, k: number) => {
      // the corner outside the butter's edge, turned about that edge: k 0 lies flat … 1 folded over
      const s = 1 - 2 * k; if (Math.abs(s) < 0.02) return;
      g.save(); if (i === 0) { g.translate(0, Y(L)); g.scale(1, s); g.translate(0, -Y(L)); } if (i === 1) { g.translate(X(R), 0); g.scale(s, 1); g.translate(-X(R), 0); } if (i === 2) { g.translate(0, Y(R)); g.scale(1, s); g.translate(0, -Y(R)); } if (i === 3) { g.translate(X(L), 0); g.scale(s, 1); g.translate(-X(L), 0); }
      g.beginPath(); if (i === 0) g.rect(X(0), Y(0), W, (L) * H); if (i === 1) g.rect(X(R), Y(0), (1 - R) * W, H); if (i === 2) g.rect(X(0), Y(R), W, (1 - R) * H); if (i === 3) g.rect(X(0), Y(0), L * W, H); g.clip();
      put(g, env); g.restore();
    };
    d.show(null); d.paint((g) => { g.save(); g.beginPath(); g.rect(X(fold[3] ? L : 0), Y(fold[0] ? L : 0), W * ((fold[1] ? R : 1) - (fold[3] ? L : 0)), H * ((fold[2] ? R : 1) - (fold[0] ? L : 0))); g.clip(); put(g, env); g.restore(); for (let i = 0; i < 4; i++) if (fold[i]) { g.save(); if (fold[i] > 0.5) { g.beginPath(); g.rect(X(L) - 1, Y(L) - 1, W * (R - L) + 2, H * (R - L) + 2); g.clip(); } corner(g, i, fold[i]); g.restore(); } });
    d.thing.sx = 1; d.thing.sy = 1; await t.tween(260, (v) => { d.thing.sx = d.thing.sy = mix(0.8, 1, v); }, back);
    await t.wait(q ? 30 : 170);
    for (let i = 0; i < 4; i++) { sfx("dough", i); await t.tween(q ? 70 : 105, (v) => { fold[i] = Math.max(0.001, v); d.thing.sx = d.thing.sy = 1 + 0.4 * ((i + v) / 4); }, io); }
    // the pin goes over it: three layers, nine, twenty-seven
    const pin = t.add({ z: 60, a: 0, draw: (g) => { g.drawImage(softs().shade, -150, 4, 300, 44); bit(g, "tools", "pin", 0, 0, 330); } });
    await t.tween(q ? 150 : 210, (v) => { pin.a = clamp(v * 5); pin.y = mix(110, -44, v); d.thing.sy = 1.4 - 0.8 * v; d.thing.sx = 1.4 + 0.3 * v; }, io);
    t.puff(0, 10, 9, 120, 28);
    for (let i = 1; i <= 3; i++) {
      d.show(pic(`layers-${i}`)); d.thing.sx = 0.9; d.thing.sy = 1.9;
      void t.tween(q ? 90 : 150, (v) => { pin.a = 1 - v; }); sfx("pull", i); t.puff(0, 50, 5, 110, 20);
      await t.tween(q ? 130 : 220, (v) => { d.thing.sx = mix(0.9, 1.04, v); d.thing.sy = mix(1.9, 1.3, v); }, back); d.thing.y = 16;
      await t.wait(q ? 20 : 110);
      pin.y = -106;
      await t.tween(q ? 100 : 170, (v) => { pin.a = clamp(v * 4); pin.y = mix(-106, 12, v); d.thing.sy = mix(1.3, 0.62, v); d.thing.sx = mix(1.04, 1.16, v); }, io);
    }
    // …and out of it comes the long triangle
    d.show(pic("triangle")); d.thing.y = 0; t.puff(0, 30, 10, 120, 30); sfx("flour");
    void t.tween(200, (v) => { pin.y = mix(20, -190, v); pin.a = 1 - v; }).then(() => t.remove(pin));
    await t.tween(240, (v) => { d.thing.sy = mix(0.25, 1, v); d.thing.sx = mix(1.1, 1, v); }, back);
    await this.roll(p.act === "roll");
    // warm and brushed with yolk
    const last = pic("roll-3"), st = { k: 0 };
    d.show(null); d.paint((g) => { g.save(); g.rotate(0.78 * st.k); put(g, last, 0, 0, mix(1, 1.32, st.k)); g.restore(); });
    const y0 = d.thing.y; d.thing.y = 0;
    await t.tween(q ? 130 : 230, (v) => { st.k = v; d.thing.y = mix(y0 - 52, 0, v); }, io);
    t.puff(0, 10, 12, 120, 34); d.show(pic("croissant-raw")); sfx("put", 3); void t.squash(d.thing, 0.14, 420); t.stars(0, 0, 6, 110, 90);
    await t.wait(q ? 120 : 330);
    await this.bake(pic("croissant"));
    await this.serve(52, 128);
    t.steam(0, -40, 7, 90);
    if (p.act === "roll") await this.dip(); else await this.ribbon();
  }
  /** Three pulls roll it up; one long pull is as good. */
  private async roll(byHand: boolean) {
    const { t } = this, d = this.dish, tri = pic("triangle")!, A = 112, B = -58, len = A - B;
    let f = 0, aim = 0, told = 0; const off: number[] = [];
    const rolls = ["roll-1", "roll-2", "roll-3"].map((n) => pic(n)!), yAt = (v: number) => mix(A, B, v);
    d.show(null); d.paint((g) => {
      const y = yAt(f), hh = mix(20, 92, f ** 1.15), lineY = y - hh * 0.2;
      if (f < 0.995) { g.save(); g.beginPath(); g.rect(-200, -200, 400, 200 + lineY); g.clip(); put(g, tri); g.restore(); }
      if (f <= 0) { put(g, tri); return; }
      g.globalAlpha *= 0.5; g.drawImage(softs().shade, -138, y - hh * 0.05, 276, 46); g.globalAlpha *= 2;
      const i = f < 0.36 ? 0 : f < 0.74 ? 1 : 2, r = rolls[i], w = mix(258, 212, f), bump = Math.sin(f * 26) * 2.2;
      const one = (p: Pic, a: number) => { g.globalAlpha = a; g.drawImage(p.img, -w / 2, y - hh / 2 - bump * 0.4, w, hh + bump); };
      one(r, 1); const edge = i < 2 ? [0.36, 0.74][i] : 2; if (edge - f < 0.09) one(rolls[i + 1], clamp(1 - (edge - f) / 0.09)); g.globalAlpha = 1;
    });
    const step = (v: number) => { f = clamp(v); const n = Math.floor(f * 3 + 0.03); if (n > told) { told = n; sfx("pull", n + 1); void t.squash(d.thing, 0.045, 240); t.puff(0, yAt(f) + 20, 4, 120, 14); } };
    if (!byHand) { await t.tween(this.quick ? 380 : 620, step, io); return; }
    await this.ask({
      line: [[0, 92], [0, 30], [0, -30], [0, -96]], hand: (v) => [0, mix(104, -90, v)],
      down: () => { aim = f; }, move: (_x, _y, _dx, dy) => { aim = clamp(aim - dy / (len * 1.12), f - 0.03, 1); step(Math.max(f, aim)); },
      up: () => { const k = f * 3, n = Math.round(k); if (f < 1) off.push(Math.abs(k - n)); if (f > 0.93) aim = 1; else if (n > k && n > 0) aim = n / 3; else aim = f; if (k - Math.floor(k) > 0.3) aim = Math.ceil(k) / 3; },
      auto: (dt) => { aim = Math.min(1, aim + dt / 900); }, tick: (dt) => { if (aim > f) step(Math.min(aim, f + dt / 420)); }, done: () => f >= 1,
    }, () => off.every((v) => v <= 0.2 || v >= 0.3));
  }
  private async dip() {
    const { t } = this, d = this.dish, q = this.quick, choc = this.reveal("croissant-choc")!, A = packed("croissant-choc", 235, 45), B = packed("croissant-choc", 690, 690), mid = packed("croissant-choc", 560, 290);
    const at = (v: number): P2 => [(1 - v) ** 2 * A[0] + 2 * (1 - v) * v * mid[0] + v * v * B[0], (1 - v) ** 2 * A[1] + 2 * (1 - v) * v * mid[1] + v * v * B[1]];
    d.over(choc); const s = { k: 0, on: 0 };
    const pan = this.pan(() => { const [x, y] = at(s.k); return [x, y]; }, () => s.on, "#6a3018", "#a8623c");
    await t.tween(170, (v) => { pan.a = v; s.on = v; }, out); sfx("pour");
    await t.tween(q ? 420 : 720, (v) => { s.k = v; for (let k = 0; k < 2; k++) { const [x, y] = at(Math.max(0, v - k * 0.02)); choc.stamp(x, y, 46 + 62 * Math.sin(Math.min(1, v * 1.25) * Math.PI * 0.72)); } }, io);
    d.show(pic("croissant-choc")); d.clear(); void t.tween(180, (v) => { pan.a = 1 - v; s.on = 1 - v; }).then(() => t.remove(pan));
    const nuts = this.reveal("croissant-nuts")!; d.over(nuts); sfx("strew", 1);
    const line = path("croissant-nuts", [[170, 85], [245, 180], [350, 235], [395, 330], [470, 400], [545, 500], [615, 585], [680, 660]]), N = q ? 20 : 34; let n = 0;
    await t.tween(q ? 240 : 420, (v) => { while (n < v * N) { const k = (n / N) * (line.length - 1), i = Math.min(line.length - 2, Math.floor(k)), [x, y] = [mix(line[i][0], line[i + 1][0], k - i), mix(line[i][1], line[i + 1][1], k - i)]; n++; t.speck({ kind: "bit", sheet: "bits", c: n % 2 ? "nut" : "nut2", x: x + rnd(14, -14), y: y - 130, vy: 260, g: 1200, vr: rnd(10, -10), size: rnd(19, 12), life: 600, floor: y + rnd(6, -6), over: () => nuts.stamp(x, y, 25) }); } }, lin);
    await t.wait(260); d.show(pic("croissant-nuts")); d.clear(); void t.squash(d.thing, 0.05, 260);
    if (q) return this.end();
    await t.wait(200);
    // opened: the honeycomb inside
    const a = pic("open-1")!, b = pic("open-2")!, k = { v: 0 };
    sfx("bite"); t.steam(0, -6, 8, 50, "free", 30);
    d.show(null); d.paint((g) => { g.globalAlpha *= 1; put(g, a, mix(-44, -54, k.v), mix(-46, -60, k.v)); put(g, b, mix(36, 50, k.v), mix(44, 56, k.v)); });
    for (let i = 0; i < 12; i++) t.speck({ kind: "bit", sheet: "bits", c: "crumb", x: rnd(50, -50), y: 0, vx: rnd(160, -160), vy: -rnd(190, 60), g: 800, vr: rnd(9, -9), size: rnd(12, 6), life: 620, floor: 116 });
    await t.tween(460, (v) => { k.v = v; }, back);
    await this.end();
  }
  /** A ribbon of cream laid by the finger along the croissant. */
  private async ribbon() {
    const { t, p } = this, d = this.dish, cream = this.reveal(p.done)!;
    d.over(cream); await this.trace(p.way!(), p.r!, cream, p.tool!);
    d.show(pic(p.done)); d.clear(); void t.squash(d.thing, 0.06, 300);
    await this.end();
  }
  /** The finger leads, the tool lays picture B along the way. Any movement along the thing helps it on; how close it kept to the way is what counts. */
  private async trace(way: P2[], r: number, over: Reveal, tool: string) {
    const { t, p } = this, blade = tool === "knife", crumbs = p.bits, sum = [0]; for (let i = 1; i < way.length; i++) sum.push(sum[i - 1] + Math.hypot(way[i][0] - way[i - 1][0], way[i][1] - way[i - 1][1]));
    const len = sum.at(-1)!, at = (s: number): P2 => { let i = 1; while (i < sum.length - 1 && sum[i] < s) i++; const k = clamp((s - sum[i - 1]) / (sum[i] - sum[i - 1])); return [mix(way[i - 1][0], way[i][0], k), mix(way[i - 1][1], way[i][1], k)]; };
    let s = 0, want = 0, far = 0, seen = 0, n = 0;
    const nozzle = t.add({ z: 60, a: 0, draw: (g) => { const [x, y] = at(s); g.drawImage(softs().shade, x - 10, y - 8, 60, 30); if (tool === "pan") return; bit(g, "tools", tool, x + (blade ? 58 : 52), y - (blade ? 54 : 66), blade ? 158 : 150); } }), pan = tool === "pan" ? this.pan(() => at(s), () => (s > 0 && s < len ? 1 : 0), "#5a2a15", "#a8623c") : null; if (pan) void t.tween(180, (v) => { pan.a = v; }); void t.tween(180, (v) => { nozzle.a = v; });
    await this.ask({
      line: Array.from({ length: 70 }, (_, i) => at((i / 69) * len)), hand: (v) => at(v * len),
      move: (x, y, dx, dy) => {
        // the nearest point of the way a little ahead, else simply as far as the finger has gone
        let best = 1e9, where = want; for (let q = Math.max(0, s - 20); q <= Math.min(len, want + 95); q += 6) { const [a, b] = at(q), e = Math.hypot(a - x, b - y); if (e < best) { best = e; where = q; } }
        seen++; far += Math.min(60, best); want = clamp(Math.max(want, best < 46 ? where : want + Math.hypot(dx, dy) * 0.9), 0, len);
      },
      auto: (dt) => { want = Math.min(len, want + (dt * len) / 950); },
      tick: (dt) => { const to = Math.min(want, s + (dt * len) / 420); while (s < to) { s = Math.min(to, s + 7); const [x, y] = at(s); over.stamp(x, y, r); if (++n % 9 === 0) { sfx(blade ? "cut" : "pour", Math.floor((s / len) * 7), 0.6); if (blade) for (let k = 0; k < 3; k++) t.speck({ kind: "dot", x, y, vx: rnd(70, -70), vy: -rnd(100, 20), g: 420, size: rnd(2, 1), life: 360, c: "#fffaf0" }); if (crumbs) t.speck({ kind: "bit", sheet: "bits", c: crumbs[n % crumbs.length], x: x + rnd(14, -14), y: y - 60, vy: 180, g: 1000, vr: rnd(9, -9), size: rnd(16, 9), life: 420, floor: y, over: () => undefined }); } } if (len - want < 16) want = len; },
      done: () => s >= len - 0.5,
    }, () => far / Math.max(1, seen) <= 24);
    void t.tween(200, (v) => { nozzle.a = 1 - v; nozzle.y = -60 * v; if (pan) { pan.a = 1 - v; pan.y = -60 * v; } }, inn).then(() => t.remove(nozzle, pan));
  }

  /* ── 4. cakes ── */
  private async cake() {
    const { t, p } = this, d = this.dish, q = this.quick, before = pic(p.before)!, top = marks(this.id).top;
    await this.bake(p.layers ? pic(`${this.id}-low`) : before, true, p.layers ? (this.id === "norwegian" ? 8 : 24) : 0);
    const ground = d.ground + d.off; await this.serve(ground - (top && !Array.isArray(top[0]) ? (top as number[])[3] : 92), ground - 4, !!p.layers);
    if (p.layers) await this.layers(p.layers);
    if (p.act === "flow") await this.flow();
    else if (p.act === "crack") await this.crack(top as number[]);
    else {
      const r = this.reveal(p.after)!; d.over(r);
      if (p.act === "strew") await this.strew(top as number[][], r, "cocoa"); else await this.trace(p.way!(), p.r!, r, p.tool!);
      d.show(pic(p.after)); d.clear();
    }
    void t.squash(d.thing, 0.05, 280);
    if (p.after !== p.done) await this.crown();
    await t.wait(q ? 40 : 140);
    await this.end();
  }
  /** Cream on the first layer, what belongs into it, and the second layer on top. */
  private async layers(kind: "berries" | "cream" | "balls") {
    const { t, p } = this, d = this.dish, q = this.quick, id = this.id, lid = pic(`${id}-lid`), r = this.reveal(`${id}-fill`)!;
    if (kind === "berries") await this.berries(r, packed(`${id}-fill`, 420, 452), 121, 84, packed(`${id}-fill`, 420, 400), ["cherry", "raspberry"]);
    else {
      d.over(r); const bag = t.add({ z: 60, a: 0, draw: (g) => { g.drawImage(softs().shade, -10, -8, 60, 30); bit(g, "tools", "bag", 52, -66, 150); } });
      const [L, N, R, F] = (kind === "balls" ? [[22, 592], [574, 716], [834, 540], [418, 372]] : [[15, 470], [318, 630], [822, 438], [540, 228]]).map(([x, y]) => packed(`${id}-fill`, x, y)), at = (u: number, v: number): P2 => [0, 1].map((i) => (1 - v) * ((1 - u) * L[i] + u * F[i]) + v * ((1 - u) * N[i] + u * R[i])) as P2;
      if (kind === "balls") { // one after another, from the back to us
        const spots: P2[] = []; for (let i = 3; i >= 0; i--) for (let j = 0; j < 4; j++) spots.push(at((i + 0.5) / 4, (j + 0.5) / 4)); let n = 0;
        await t.tween(q ? 380 : 760, (v) => { const k = Math.min(15, Math.floor(v * 16)), s = spots[k]; bag.a = clamp(v * 9) * clamp((1 - v) * 9); bag.x = s[0]; bag.y = s[1] - 14 - 8 * Math.abs(Math.sin(v * 16 * Math.PI)); while (n <= k) { const [x, y] = spots[n++]; r.pen((g) => { g.beginPath(); g.ellipse(x, y, 26, 23, 0, 0, TAU); g.fill(); }); if (n % 2) sfx("tick", n / 2); } }, lin);
      } else { sfx("pour", 1); await t.tween(q ? 320 : 620, (v) => { const u = 0.5 + 0.46 * Math.sin(v * Math.PI * 7 - 1.5), s = at(u, mix(0.03, 0.97, v)); bag.a = clamp(v * 9) * clamp((1 - v) * 9); bag.x = s[0]; bag.y = s[1]; for (let i = 0; i < 5; i++) { const [x, y] = at(i / 4, v); r.stamp(x, y + 4, 27 + 9 * v); } }, lin); }
      t.remove(bag);
    }
    d.show(pic(`${id}-fill`)); d.clear();
    await this.lid(lid, 0, () => pic(p.before));
  }
  /** Cream runs to the edge, berries fall into it: `real` opens under them. */
  private async berries(real: Reveal, [CX, CY]: P2, rx: number, ry: number, [BX, BY]: P2, list: string[], RY = 0) {
    const { t } = this, d = this.dish, q = this.quick, cream = { r: 0, a: 0 };
    const edge = (g: CanvasRenderingContext2D, m: number, dy: number) => { g.beginPath(); for (let i = 0; i < 90; i++) { const a = (i / 90) * TAU, k = cream.r * m * (1 + 0.03 * Math.sin(a * 7 + 1) + 0.018 * Math.sin(a * 11 + cream.a * 0.3)); g.lineTo(CX + Math.cos(a) * rx * k, CY + dy + Math.sin(a) * ry * k); } g.closePath(); };
    d.paint((g) => {
      if (cream.r <= 0.02) return; const f = g.createRadialGradient(CX - 40, CY - 34, 8, CX, CY, rx * 1.05); f.addColorStop(0, "#ffffff"); f.addColorStop(0.7, "#fbf3e6"); f.addColorStop(1, "#ecdcc4");
      edge(g, 1.01, 9); g.fillStyle = "rgba(90,44,14,.32)"; g.fill(); edge(g, 1, 5); g.fillStyle = "#dcc8a6"; g.fill(); edge(g, 1, 0); g.fillStyle = f; g.fill(); g.clip();
      // the ridges the bag leaves
      g.lineCap = "round"; for (const [w, c, o] of [[11, "rgba(205,180,140,.35)", 3], [4, "rgba(255,255,255,.8)", -2]] as [number, string, number][]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); for (let a = 0; a < 17.5 * cream.r; a += 0.2) { const k = a / 18.5; g.lineTo(CX + Math.cos(a) * rx * k * 0.96, CY + o + Math.sin(a) * ry * k * 0.96); } g.stroke(); }
    });
    const bag = t.add({ z: 60, a: 0, draw: (g) => bit(g, "tools", "bag", 46, -62, 150) }); sfx("pour", 1);
    await t.tween(q ? 320 : 600, (v) => { cream.r = 1.03 * v; cream.a = v * 18.5; bag.a = clamp(v * 8) * clamp((1 - v) * 8); bag.x = CX + Math.cos(cream.a) * rx * v * 0.9; bag.y = CY + Math.sin(cream.a) * ry * v * 0.9; }, lin);
    t.remove(bag);
    const shown = { on: true }; d.paint((g) => { if (shown.on) real.draw(g, 0, RY); });
    const N = q ? 16 : 26; let n = 0;
    await t.tween(q ? 260 : 480, (v) => { while (n < v * N) { const a = n * 2.399, r = Math.sqrt((n + 0.5) / N) * 0.92, x = BX + Math.cos(a) * rx * r, y = BY + Math.sin(a) * ry * r, i = n++; t.speck({ kind: "bit", sheet: "bits", c: list[i % list.length], x: x + rnd(10, -10), y: y - 170, vy: 260, g: 1300, vr: rnd(5, -5), size: 34, life: 800, floor: y, over: () => { real.stamp(x, y - RY, 31); if (i % 4 === 0) sfx("tick", i / 4); } }); } }, lin);
    await t.wait(260); real.pen((g) => g.fillRect(-300, -300, 600, 600)); await t.wait(q ? 30 : 110);
  }
  /** The next layer comes down and sits. */
  private async lid(p: Pic | null, at: number, then?: () => Pic | null) {
    const { t } = this, d = this.dish, q = this.quick, s = { y: -290, on: true };
    d.paint((g) => { if (s.on) put(g, p, 0, at + s.y); });
    await t.tween(q ? 170 : 260, (v) => { s.y = mix(-290, 0, v); }, inn);
    if (then) { d.show(then()); s.on = false; }
    sfx("put", 1); void t.squash(d.thing, 0.11, 420);
    for (let i = 0; i < 16; i++) { const a = rnd(3.1, 0.04); t.speck({ kind: "dot", c: this.p.batter === DARK ? (i % 2 ? "#5b2a16" : "#7a3d22") : i % 2 ? "#f0b452" : "#d98f2e", x: Math.cos(a) * 118, y: 6 + Math.sin(a) * 62, vx: Math.cos(a) * rnd(150, 50), vy: -rnd(120, 20), g: 760, size: rnd(2.8, 1.2), life: 520, floor: d.ground }); }
    await t.wait(q ? 60 : 200);
  }
  /** What crowns it falls down, cut out of the finished picture; the rest of the finish opens as it lands. */
  private async crown() {
    const { t, p } = this, d = this.dish, q = this.quick, done = pic(p.done)!, m = info(p.done), k = done.w / m.px[0];
    if (p.parts) for (const way of p.parts) {
      const pts = way.map(([x, y]) => [x * k - done.w / 2, y * k - done.h / 2] as P2), s = { y: -190 }, draw = (g: CanvasRenderingContext2D) => { g.translate(0, s.y); g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.clip(); put(g, done); };
      d.paint(draw); await t.tween(q ? 200 : 300, (v) => { s.y = mix(-190, 0, v); }, drop); sfx("put", 3); t.stars(pts[0][0], pts[0][1] + 40, 4, 40, 30);
    }
    const r = this.reveal(p.done)!; d.over(r); sfx("strew", 2);
    const N = q ? 26 : 44, w = done.w * 0.52, h = done.h * 0.46, list = this.id === "banana" ? ["raspberry"] : this.id === "three-choc" ? ["pist2", "milkchoc"] : ["pist", "pist2", "raspberry"]; let n = 0;
    if (!p.parts) await t.tween(q ? 260 : 460, (v) => { while (n < v * N) { const a = n * 2.399, e = Math.sqrt((n + 0.5) / N), x = Math.cos(a) * w * e, y = -done.h * 0.14 + Math.sin(a) * h * e * 0.72, i = n++; if (i % 2) r.stamp(x, y, 30); else t.speck({ kind: "bit", sheet: "bits", c: list[i % list.length], x: x + rnd(12, -12), y: y - 140, vy: 280, g: 1300, vr: rnd(8, -8), size: rnd(17, 9), life: 600, floor: y, over: () => r.stamp(x, y, 32) }); } }, lin);
    await t.wait(q ? 120 : 220);
    d.show(done); d.clear(); void t.squash(d.thing, 0.04, 260); t.stars(0, -40, 5, 100, 50);
  }
  /** Three taps on the crust: it crackles under each. */
  private async crack(top: number[]) {
    const { t, p } = this, d = this.dish, r = this.reveal(p.after)!, [cx, cy, rx, ry] = top, lines: { pts: P2[]; t: number }[] = []; let n = 0, last = 0, wait = 0;
    d.over(r); d.paint((g) => lines.forEach((l) => { const k = clamp((t.time - l.t) / 120), a = 1 - clamp((t.time - l.t - 160) / 240); if (a <= 0) return; g.globalAlpha = a; g.lineCap = "round"; g.beginPath(); l.pts.slice(0, Math.max(2, Math.ceil(k * l.pts.length))).forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.strokeStyle = "#8a4b1c"; g.lineWidth = 3.4; g.stroke(); g.strokeStyle = "#fff8e6"; g.lineWidth = 1.2; g.stroke(); }));
    const SPOT: P2[] = [[-0.42, -0.1], [0.46, -0.24], [0.06, 0.42]], hit = (x: number, y: number) => {
      const e = Math.hypot((x - cx) / rx, (y - cy) / ry), m = e > 0.86 ? 0.86 / e : 1, X = cx + (x - cx) * m, Y = cy + (y - cy) * m; n++; last = t.time; sfx("cut", n + 2); void t.squash(d.thing, 0.06, 240);
      for (let i = 0; i < 7; i++) { const a = i * 0.9 + rnd(0.5), pts: P2[] = [[X, Y]]; for (let j = 1; j < 6; j++) { const q = pts[j - 1]; const x = q[0] + Math.cos(a + rnd(0.9, -0.9)) * 17, y = q[1] + Math.sin(a + rnd(0.9, -0.9)) * 12; if (Math.hypot((x - cx) / rx, (y - cy) / ry) > 0.93) break; pts.push([x, y]); } lines.push({ pts, t: t.time }); }
      for (let i = 0; i < 10; i++) t.speck({ kind: "bit", sheet: "bits", c: "curd", x: X + rnd(30, -30), y: Y, vx: rnd(150, -150), vy: -rnd(230, 80), g: 900, vr: rnd(9, -9), size: rnd(12, 5), life: 560, floor: d.ground });
      t.speck({ kind: "puff", x: X, y: Y - 10, vy: -30, size: 24, grow: 70, life: 420 });
      void t.wait(90).then(() => t.tween(200, (v) => r.stamp(X, Y, 20 + 66 * v)));
    };
    await this.ask({ pressing: true, hand: () => { const s = SPOT[Math.min(2, n)]; return [cx + s[0] * rx, cy + s[1] * ry]; }, down: (x, y) => { if (Math.hypot(x, y) < 175) hit(x, y); }, auto: (dt) => { wait += dt; if (wait > 250 && n < 3) { wait = 0; const s = SPOT[n]; hit(cx + s[0] * rx, cy + s[1] * ry); } }, done: () => n >= 3 && t.time - last > 260 }, () => true);
    await t.tween(this.quick ? 160 : 280, (v) => r.stamp(cx, cy + 40 * v, 60 + 130 * v), io);
    d.show(pic(p.after)); d.clear();
  }
  /** Hold: it runs outwards from the finger. Let go at the rim. */
  private async flow() {
    const { t, p } = this, d = this.dish, q = this.quick, own = this.id === "frambini", C = (own ? [...raw("frambini", 510, 352), 432 * info("frambini@").k!, 297 * info("frambini@").k!] : marks(this.id).top) as number[], white = this.id === "three-choc";
    const f = new Flow(p.after, C, own ? 134.5 : d.ground + 5, !white); d.paint((g) => f.draw(g));
    let held = false, begun = false, free = false, when = 0;
    const pan = this.pan(() => f.at, () => (begun && !free ? 1 : 0), white ? "#e2cfae" : "#6b341d", white ? "#ffffff" : "#b9774e", white ? "#f3e4ca" : undefined); void t.tween(200, (v) => { pan.a = v; });
    const near = (x: number, y: number): P2 => { const e = Math.hypot((x - C[0]) / C[2], (y - C[1]) / C[3]), m = e > 0.5 ? 0.5 / e : 1; return [C[0] + (x - C[0]) * m, C[1] + (y - C[1]) * m]; };
    await this.ask({
      pressing: true, level: () => f.r, hand: () => [C[0] + 2, C[1] + 6],
      down: (x, y) => { held = true; if (!begun) { begun = true; f.at = near(x, y); sfx("pour", 3); } }, move: (x, y) => { const e = near(x, y); f.at = [mix(f.at[0], e[0], 0.06), mix(f.at[1], e[1], 0.06)]; }, up: () => { held = false; if (begun && !free) { free = true; when = f.r; } },
      auto: () => { if (!begun) { begun = true; sfx("pour", 3); } held = true; },
      tick: (dt) => { if (held || free) f.r = Math.min(1.16, f.r + (dt / (free ? 420 : 1450)) * (0.55 + 0.75 * (1 - f.r * 0.55))); if (!free && f.r >= 1.14) { free = true; when = f.r; } },
      done: () => free && f.r >= 1,
    }, () => when >= 0.8 && when < 1.14);
    void t.tween(200, (v) => { pan.a = 1 - v; pan.y = -50 * v; }).then(() => t.remove(pan));
    f.r = Math.max(1, f.r); await t.tween(q ? 360 : 600, (v) => { f.r = Math.max(f.r, 1 + 0.16 * v); if (white) f.hush = v; else f.fall = v; }, io);
    d.show(pic(p.after)); d.clear();
  }
  /** The copper pan and the glossy thread that falls from its spout to `to`. */
  private pan(to: () => P2, on: () => number, dark: string, light: string, /** What is in it, when it is not chocolate. */ pale?: string) {
    const { t } = this;
    return t.add({ z: 60, a: 0, draw: (g) => {
      const [x, y] = to(), k = on(), sx = x + 6, sy = y - 104, w = 8.5 + Math.sin(t.time / 70) * 1.1;
      if (k > 0.02) {
        g.globalAlpha = k * 0.5; g.strokeStyle = light; g.lineWidth = 2; const q = (t.time % 420) / 420; g.beginPath(); g.ellipse(x, y + 2, 12 + 20 * q, 7 + 12 * q, 0, 0, TAU); g.globalAlpha = k * 0.5 * (1 - q); g.stroke(); g.globalAlpha = 1;
        const f = g.createLinearGradient(x - w, 0, x + w, 0); f.addColorStop(0, dark); f.addColorStop(0.32, light); f.addColorStop(0.5, dark); f.addColorStop(1, dark); g.fillStyle = f; g.globalAlpha *= Math.min(1, k * 2);
        g.beginPath(); g.moveTo(sx - w * 0.9, sy); g.bezierCurveTo(sx - w * 0.6, sy + 40, x - w * 0.7 + Math.sin(t.time / 90) * 2, y - 30, x - w * 1.5, y + 2); g.quadraticCurveTo(x, y + 8, x + w * 1.5, y + 2); g.bezierCurveTo(x + w * 0.7 + Math.sin(t.time / 90) * 2, y - 30, sx + w * 0.6, sy + 40, sx + w * 0.9, sy); g.fill();
      }
      g.save(); g.translate(sx + 62, sy - 22); g.rotate(-0.34); bit(g, "tools", "pan", 0, 0, 168); if (pale) { g.fillStyle = pale; g.beginPath(); g.ellipse(-18, -11, 45, 25, -0.34, 0, TAU); g.ellipse(-52, 8, 15, 9, 0.5, 0, TAU); g.fill(); g.fillStyle = "rgba(255,255,255,.55)"; g.beginPath(); g.ellipse(-26, -15, 22, 8, -0.34, 0, TAU); g.fill(); } g.restore();
    } });
  }
  private async frambini() {
    const { t } = this, d = this.dish, q = this.quick, sponge = pic("frambini-sponge")!, LOW = 27, k = info("frambini@").k!;
    await this.bake(pic("frambini-sponge"), true, LOW);
    await this.serve(49, 134);
    const C: P2 = raw("frambini", 510, 352), rx = 432 * k, ry = 297 * k;
    const real = this.reveal("frambini-cream")!;
    await this.berries(real, [C[0], C[1] + 52], rx, ry, C, ["raspberry"], 134.5 - real.pic.h / 2 + 3.2);
    // the second sponge lands on them, and the chocolate runs over cake, cream and berries
    await this.lid(sponge, -LOW - 1);
    await this.flow();
    // the comb draws the spiral
    const comb = this.reveal("frambini")!; d.over(comb); sfx("cut", 2);
    const tool = t.add({ z: 60, a: 0, draw: (g) => bit(g, "tools", "comb", 0, -44, 118) });
    await t.tween(q ? 320 : 560, (v) => { const a = -1.5 + v * 7.2; tool.a = clamp(v * 7) * clamp((1 - v) * 7); tool.x = C[0] + Math.cos(a) * rx * 0.62; tool.y = C[1] + Math.sin(a) * ry * 0.62; tool.rot = Math.cos(a) * 0.3; comb.pen((g) => { g.beginPath(); g.moveTo(C[0], C[1]); g.arc(C[0], C[1], 260, -1.5 - 0.1, Math.min(a, -1.5 + TAU)); g.fill(); }); }, io);
    t.remove(tool); d.show(pic("frambini")); d.clear();
    // four halves of raspberry, pistachio between them
    const done = pic("frambini-done")!, rest = new Reveal(done, this.px(done.w)), up = -(info("frambini-done").up ?? 0) / 2; d.paint((g) => rest.draw(g, 0, up));
    const seat: P2[] = [[358, 112], [712, 112], [190, 366], [850, 366]].map(([x, y]) => raw("frambini", x, y)), green: P2[] = [[530, 105], [205, 235], [860, 232], [235, 500], [800, 505]].map(([x, y]) => raw("frambini", x, y));
    for (let i = 0; i < 4; i++) { const [x, y] = seat[i]; t.speck({ kind: "bit", sheet: "bits", c: "half", x, y: y - 190, vy: 300, g: 1500, size: 50, life: 700, floor: y, over: () => { rest.stamp(x, y - up, 33); sfx("tick", 2 + i); t.puff(x, y + 8, 3, 20, 7); } }); await t.wait(q ? 40 : 80); }
    green.forEach(([x, y], i) => { for (let j = 0; j < 6; j++) t.speck({ kind: "bit", sheet: "bits", c: j % 2 ? "pist" : "pist2", x: x + rnd(24, -24), y: y - 120 - j * 14, vy: 240, g: 1200, vr: rnd(9, -9), size: rnd(13, 7), life: 600, floor: y + rnd(8, -8), over: () => rest.stamp(x, y - up, 15 + j * 4 + i * 0) }); });
    await t.wait(q ? 250 : 420);
    d.show(done, up); d.clear(); void t.squash(d.thing, 0.04, 260);
    if (q) return this.end();
    // and a piece is drawn out of it
    await t.wait(220);
    const piece = pic("frambini-piece")!, home = info("frambini-piece").at as number[], slice = pic(SLICE), m = { y: 0, k: 0, x: 0 };
    sfx("pull", 3); d.show(pic("frambini-open"), up);
    const sl = slice ? 128 / Math.max(slice.pw, slice.ph) : 0;
    d.paint((g) => { if (m.k < 1) { g.save(); g.globalAlpha *= 1 - clamp(m.k * 3 - 2); put(g, piece, home[0] + m.x, home[1] + m.y); g.restore(); } if (m.k > 0.55 && slice) { const v = clamp((m.k - 0.55) / 0.45); g.save(); g.globalAlpha *= clamp(v * 3); g.translate(home[0] + m.x + 20, home[1] + m.y + 4); g.scale(mix(0.2, 1, v), 1); g.drawImage(slice.img, (-slice.pw * sl) / 2, (-slice.ph * sl) / 2, slice.pw * sl, slice.ph * sl); g.restore(); } });
    await t.tween(420, (v) => { m.y = 62 * v; }, io);
    await t.tween(360, (v) => { m.k = v; m.x = 62 * v; m.y = 62 + 4 * v - Math.sin(v * Math.PI) * 34; }, io);
    sfx("put", 4); t.stars(60, 90, 5, 60, 40);
    await this.end();
  }

  /* ── the oven ── */
  /** The tray goes in with everybody else's, the door shuts, it glows, it rises, and what comes out is baked. */
  private async bake(baked: Pic | null, rises = false, lift = 0) {
    const { t, o } = this, d = this.dish, q = this.quick, W = t.W, mates = o.mates;
    o.onPhase?.("oven");
    const bottom = t.H, dock = mates.length ? mates[0].size + 18 : 14, K = Math.min((W * 1.04) / OVEN.w, (t.H - dock - 30) / OVEN.h, 2.1) / t.S; // the oven's units -> ours
    const OX = -215 * K, OY = (bottom - dock - 4 - t.cy) / t.S - OVEN.h * K, at = (x: number, y: number): P2 => [OX + x * K, OY + y * K];
    const st = { door: 0, glow: 0, heat: 0, shake: 0 }, [mx, my] = at(OVEN.mid[0], OVEN.mid[1]);
    const inside: { m: Mate; x: number; y: number; w: number; baked: boolean }[] = [];
    const room = t.add({ room: "oven", z: 15, draw: (g) => { g.drawImage(softs().shade, OX - 20 * K, OY + 380 * K, 470 * K, 60 * K); const p = pic("oven"); if (p) g.drawImage(p.img, OX + st.shake, OY, p.w * K, p.h * K); } });
    const food = t.add({ room: "oven", z: 24, draw: (g) => inside.forEach((f) => { const p = f.baked ? f.m.baked : f.m.raw, s = f.w / Math.max(p.pw, p.ph), h = p.ph * s; g.globalAlpha = 0.55; g.drawImage(softs().shade, f.x - f.w * 0.55, f.y - 7, f.w * 1.1, 12); g.globalAlpha = 1; g.drawImage(p.img, f.x - (p.pw * s) / 2, f.y - h * (1 + st.heat * 0.06), p.pw * s, h * (1 + st.heat * 0.06)); }) });
    const front = t.add({ room: "oven", z: 40, draw: (g) => {
      if (st.glow > 0.01) { const r = 260 * K * (0.9 + 0.1 * Math.sin(t.time / 90)); g.save(); g.beginPath(); g.rect(at(48, 0)[0], at(0, 104)[1], 334 * K, 216 * K); g.clip(); g.globalAlpha = Math.min(1, st.glow); g.drawImage(softs().glow, mx - r, my - r * 0.62, 2 * r, 1.24 * r); g.globalAlpha = st.glow * 0.8; g.drawImage(softs().glow, mx - r, at(0, OVEN.top)[1] - r * 0.4, 2 * r, r * 0.8); g.restore(); }
      const k = st.door, flap = pic("oven-flap"), door = pic("oven-door");
      if (k < 0.5 && flap) { const s = 1 - k * 2, [x, y] = at(OVEN.flap[0], OVEN.flap[1]); g.drawImage(flap.img, x + st.shake, y, flap.w * K, flap.h * K * Math.max(0.02, s)); }
      if (k > 0.5 && door) { const s = k * 2 - 1, [x, y] = at(OVEN.door[0], OVEN.door[1]), h = door.h * K; g.drawImage(door.img, x + st.shake, y + h * (1 - s), door.w * K, h * s); }
    } });
    // the tray slides under it
    const metal = pic("tray"), under = d.ground - 88, tray = t.add({ z: 19, a: 0, y: 90, draw: (g) => put(g, metal, 0, under, 0.98) }); d.tray = tray;
    await t.tween(q ? 120 : 190, (v) => { tray.a = v; tray.y = mix(90, 0, v); d.thing.y = -Math.sin(v * Math.PI) * 26; }, out); sfx("put");
    const base = d.thing.z, [rx, ry] = at(215, OVEN.low), k1 = Math.min((108 * K) / d.h, (230 * K) / 330), to = { x: 0, y: 0, k: 1, fy: 1 };
    const place = () => { for (const th of [d.thing, tray]) { th.x = to.x; th.y = to.y; } d.scale = to.k; tray.sx = to.k; tray.sy = to.k * to.fy; };
    d.thing.foot = tray.foot = 0;
    const foot = d.ground; // the product's bottom stands on the rack
    sfx("oven");
    mates.forEach((m, i) => { m.slot.away = true; const n = mates.length, w = Math.min(46 * K, (340 * K) / n), [x1, y1] = at(215 + (i - (n - 1) / 2) * (340 / Math.max(n, 5)), OVEN.top), x0 = t.ux(m.x), y0 = t.uy(m.y), s0 = m.size / t.S; const f = t.add({ z: 18, draw: (g) => { const p = m.raw, s = s0 / Math.max(p.pw, p.ph); g.drawImage(p.img, (-p.pw * s) / 2, (-p.ph * s) / 2, p.pw * s, p.ph * s); } });
      void t.wait(i * 45).then(() => t.tween(q ? 300 : 420, (v) => { f.x = mix(x0, x1, v); f.y = mix(y0, y1 - w * 0.4, v) - Math.sin(v * Math.PI) * 60; f.sx = f.sy = mix(1, w / s0, v); }, io)).then(() => { t.remove(f); inside.push({ m, x: x1, y: y1, w, baked: false }); sfx("tick", i); }); });
    t.cam.fx = t.cx; t.cam.fy = t.cy + my * t.S;
    d.sink = 0;
    await t.tween(q ? 300 : 440, (v) => { t.cam.x = v; to.x = mix(0, rx, v); to.k = mix(1, k1, v); to.fy = mix(1, 0.55, v); to.y = mix(0, ry - foot * k1, v) - Math.sin(v * Math.PI) * 24; place(); }, io);
    if (mates.length) await t.wait(Math.max(0, mates.length * 45 - 60));
    await t.tween(q ? 170 : 260, (v) => { st.door = v; t.cam.zoom = 1 + 0.16 * v; }, io);
    sfx("oven", 2); void t.tween(180, (v) => { st.shake = Math.sin(v * 18) * 3 * (1 - v); }, lin);
    d.thing.z = 25; tray.z = 23; t.things.sort((a, b) => a.z - b.z);
    let swapped = false;
    await t.tween(q ? 560 : 1050, (v) => {
      st.glow = Math.sin(v * Math.PI) ** 0.8; st.heat = out(v); d.rise = rises ? (swapped ? mix(0.7, 1, out(clamp(v * 2 - 0.9))) : 1) : 1 + 0.05 * Math.sin(Math.min(1, v * 1.2) * Math.PI * 0.5); 
      if (v > 0.5 && !swapped) { swapped = true; d.show(baked, lift); inside.forEach((f) => { f.baked = true; }); }
      if (Math.random() < 0.16) t.speck({ kind: "star", room: "oven", x: mx + rnd(120, -120) * K, y: my + rnd(60, -40) * K, vy: -26, size: rnd(9, 4), life: 420 });
      place();
    }, lin);
    d.rise = 1; sfx("chord", 0, 0.6);
    void t.tween(q ? 130 : 200, (v) => { st.door = 1 - v; }, io); t.steam(mx, at(0, 250)[1], 12, 130 * K, "oven", 40 * K);
    await t.wait(q ? 70 : 130);
    d.thing.z = 61; tray.z = 60; t.things.sort((a, b) => a.z - b.z);
    mates.forEach((m, i) => { const i0 = inside.findIndex((f) => f.m === m); void t.wait(40 + i * 45).then(() => { const f0 = inside[i0]; if (!f0) return; f0.w = 0; const w = Math.min(46 * K, (340 * K) / mates.length), s0 = m.size / t.S, x1 = t.ux(m.x), y1 = t.uy(m.y), f = t.add({ z: 59, draw: (g) => { const p = m.baked, s = s0 / Math.max(p.pw, p.ph); g.drawImage(p.img, (-p.pw * s) / 2, (-p.ph * s) / 2, p.pw * s, p.ph * s); } });
      void t.tween(q ? 320 : 460, (v) => { f.x = mix(f0.x, x1, v); f.y = mix(f0.y - w * 0.4, y1, v) - Math.sin(v * Math.PI) * 70; f.sx = f.sy = mix(w / s0, 1, v); }, io).then(() => { t.remove(f); m.slot.away = false; m.slot.baked = true; m.slot.pop = t.time; sfx("string", i); t.steam(x1, y1 - 16, 2, 10, "free", 12); }); }); });
    await t.tween(q ? 320 : 460, (v) => { t.cam.x = 1 - v; t.cam.zoom = 1.16 - 0.16 * v; to.x = mix(rx, 0, v); to.k = mix(k1, 1, v); to.fy = mix(0.55, 1, v); to.y = mix(ry - foot * k1, 0, v) - Math.sin(v * Math.PI) * 30; place(); }, io);
    t.remove(room, food, front); d.thing.z = base; tray.z = 19; t.things.sort((a, b) => a.z - b.z);
    o.onPhase?.("finish");
  }
  /** Off the tray and onto its stand. */
  private async serve(y: number, foot: number, /** Back to the middle of its frame on the way. */ level = false) {
    const { t, o } = this, d = this.dish, tray = d.tray, from = d.off, stand = pic(`stand-${o.stand + 1}`);
    const plate = t.add({ z: 12, a: 0, y: 120, foot: y, draw: (g) => { g.drawImage(softs().shade, -185, y - 30, 370, 178); put(g, stand, 0, y); } });
    d.thing.foot = foot; sfx("lift");
    await t.tween(this.quick ? 170 : 250, (v) => { d.thing.y = -54 * v; if (level) d.off = from * (1 - v); if (tray) { tray.y = 190 * v; tray.a = 1 - v; } plate.a = clamp(v * 2); plate.y = mix(120, 0, v); }, io);
    if (tray) t.remove(tray);
    await t.tween(this.quick ? 120 : 170, (v) => { d.thing.y = -54 * (1 - v); }, inn);
    sfx("put", 4); void t.squash(d.thing, 0.1, 420); void t.squash(plate, 0.035, 300);
    await t.wait(this.quick ? 60 : 130);
  }
  private async end() {
    const { t } = this;
    const glow = t.add({ z: 11, a: 0, draw: (g, time) => { const r = 250 + Math.sin(time / 240) * 8; g.drawImage(softs().light, -r, -r * 0.8 + 20, 2 * r, 1.6 * r); } });
    void t.tween(300, (v) => { glow.a = v; });
    sfx("chord", this.clean ? 2 : 1); t.stars(0, -10, this.clean ? 14 : 8, 150, 120);
    // however it was hurried along, the finished good stands for a whole second
    t.rate = t.hurry = 1; t.calm = true;
    await t.wait(1050);
  }
  /** A gesture that is only one half of the good's own: judged, but the other half says more. */
  private async askPart(g: Gesture, ok: () => boolean) { const touched = await this.t.gesture(g, this.o.first, this.o.first ? 1050 : this.quick ? 500 : 800); this.part = !touched || ok(); }
  private part = true;
}

/** Towards warm light: chocolate becomes caramel, not grey. */
const lighten = (hex: string, k: number) => { const n = parseInt(hex.slice(1), 16), warm = [255, 206, 150]; return `rgb(${[n >> 16, (n >> 8) & 255, n & 255].map((v, i) => Math.round(v + (Math.max(v, warm[i]) - v) * k)).join(",")})`; };

/** The product: one picture, others opening over it, and whatever is drawn on top, all squashed together. */
class Dish {
  thing: Thing; tray: Thing | null = null; scale = 1; rise = 1; sink = 0;
  private base: Pic | null = null; private ox = 0; private oy = 0; private overs: Reveal[] = []; private paints: ((g: CanvasRenderingContext2D) => void)[] = [];
  constructor(t: Theatre) {
    this.thing = t.add({ z: 20, foot: 110, draw: (g) => {
      const k = this.scale, f = this.ground;
      g.scale(k, k); g.translate(0, f); g.scale(1, this.rise); g.translate(0, -f);
      if (this.base && !this.tray?.a) { const w = this.base.w; g.globalAlpha *= 0.8; g.drawImage(softs().shade, this.ox - w * 0.56, f - 44, w * 1.12, 74); g.globalAlpha = Math.min(1, this.thing.a); }
      put(g, this.base, this.ox, this.oy);
      this.overs.forEach((r) => r.draw(g, this.ox, this.oy)); this.paints.forEach((p) => { g.save(); p(g); g.restore(); });
    } });
  }
  get h() { return this.base?.h ?? 280; }
  /** Its lowest point, units from its middle. */
  get ground() { return (this.base?.h ?? 270) / 2 + this.oy - 9; }
  show(p: Pic | null, oy?: number) { this.base = p; if (oy !== undefined) this.oy = oy; this.paints = []; }
  get off() { return this.oy; } set off(v: number) { this.oy = v; }
  lay(x: number, y: number) { this.ox = x; this.oy = y; }
  over(r: Reveal) { this.overs.push(r); }
  paint(f: (g: CanvasRenderingContext2D) => void) { this.paints.push(f); }
  clear() { this.overs.forEach((r) => r.free()); this.overs = []; }
}

/** Something thick running from a point to the rim of a round cake and down its side, with a glossy lip. `r` 1 = at the rim, `fall` 1 = all covered. */
class Flow {
  r = 0; fall = 0; /** The lip sinks back into the rest. */ hush = 0; at: P2;
  /** Where it runs down, how far, how broad and how late: u 0 … 1 along the front of the rim. */
  private drips = [[0.03, 0.62, 0.05, 0.1], [0.12, 0.95, 0.042, 0], [0.205, 0.5, 0.036, 0.22], [0.29, 1, 0.046, 0.05], [0.385, 0.66, 0.04, 0.16], [0.475, 1, 0.047, 0], [0.57, 0.54, 0.038, 0.24], [0.66, 1, 0.046, 0.08], [0.755, 0.7, 0.038, 0.18], [0.86, 0.96, 0.044, 0.02], [0.965, 0.6, 0.05, 0.12]];
  /** How far down it has come at u: a curtain and round drops before it. */
  private down(u: number, spill: number, H: number) {
    const f = this.fall, base = spill * 7 + (H + 54) * clamp(f * 1.25 - 0.25) ** 1.7; let sum = base ** 3;
    for (const [at, l, w, late] of this.drips) { const e = Math.abs(u - at) / (w * (1 + 0.5 * f)); if (e < 1) { const k = clamp((f - late * 0.5) / (1 - late * 0.5)), len = (spill * 20 * l + (H + 30) * l * (1 - (1 - k) ** 2)) * (1 - e ** 2.6) ** 0.5; sum += len ** 3; } }
    return Math.min(H + 46, Math.cbrt(sum));
  }
  private c: P2; private rx: number; private ry: number;
  constructor(private name: string, top: number[], /** The lowest point of its side. */ private base: number, private dark: boolean) { this.c = [top[0], top[1]]; this.rx = top[2]; this.ry = top[3]; this.at = [top[0], top[1]]; }
  private rim(a: number, k: number): P2 { return [this.c[0] + Math.cos(a) * this.rx * k, this.c[1] + Math.sin(a) * this.ry * k]; }
  draw(g: CanvasRenderingContext2D) {
    const { r, fall, at, rx, ry, base } = this, p = pic(this.name); if (r <= 0.01 || !p) return;
    const N = 120, top: P2[] = [];
    for (let i = 0; i < N; i++) { const a = (i / N) * TAU, e = this.rim(a, 1.015), q = r * (1 + (0.05 * Math.sin(a * 3 + 1.2) + 0.03 * Math.sin(a * 5 + 2 + r * 2)) * clamp(1.25 - r)), k = q < 0.9 ? q : 0.9 + 0.1 * Math.tanh((q - 0.9) / 0.1); top.push([mix(at[0], e[0], k), mix(at[1], e[1], k)]); }
    const spill = clamp((r - 0.94) / 0.2), H = base - (this.c[1] + ry) + 8, side: P2[] = [], M = 170;
    if (spill > 0 || fall > 0) for (let i = 0; i <= M; i++) { const u = i / M, e = this.rim(u * Math.PI, 1.02); side.push([e[0], e[1] + this.down(u, spill, H)]); }
    const body = () => { g.beginPath(); top.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); if (side.length) { const a = this.rim(0, 1.02), b = this.rim(Math.PI, 1.02); g.moveTo(a[0], a[1]); side.forEach(([x, y]) => g.lineTo(x, y)); g.lineTo(b[0], b[1]); g.closePath(); } };
    const lip = (dx: number, dy: number, from = 0, to = 1) => { const l = side.length ? side : top, n = l.length, a = Math.floor(from * n), b = Math.ceil(to * n); g.beginPath(); for (let i = a; i < b; i++) { const [x, y] = l[i]; if (i > a) g.lineTo(x + dx, y + dy); else g.moveTo(x + dx, y + dy); } if (!side.length && from === 0 && to === 1) g.closePath(); };
    const fade = Math.min(1 - clamp(fall * 4 - 3), 1 - clamp(this.hush * 2 - 0.6)), ink = this.dark ? "46,16,6" : "168,128,78", shine = this.dark ? "255,214,178" : "255,255,255";
    g.save(); g.lineJoin = "round"; g.lineCap = "round";
    // the cake alone carries the shadow and the lip: nothing beyond its outline
    g.beginPath(); g.ellipse(this.c[0], this.c[1], rx * 1.03, ry * 1.03, 0, Math.PI, TAU); g.lineTo(this.c[0] + rx * 1.03, base - ry); g.ellipse(this.c[0], base - ry * 0.98, rx * 1.03, ry, 0, 0, Math.PI); g.closePath(); g.clip();
    for (const [w, a, y] of [[15, 0.1, 5], [9, 0.16, 4], [4, 0.22, 3]]) { g.strokeStyle = `rgba(40,14,4,${a * fade})`; g.lineWidth = w; lip(0.5, y); g.stroke(); }
    g.save(); body(); g.clip(); put(g, p);
    // its edge is thick and round: darker and darker outwards, and light lies along the swelling
    for (const [w, a] of [[24, 0.07], [17, 0.1], [11, 0.15], [6, 0.24], [2.6, 0.4]]) { g.strokeStyle = `rgba(${ink},${a * fade})`; g.lineWidth = w; lip(0, 0); g.stroke(); }
    const light = (w: number, a: number) => { g.strokeStyle = `rgba(${shine},${a * fade})`; g.lineWidth = w; };
    if (!side.length) for (const [w, a] of [[6, 0.12], [3.4, 0.2], [1.4, 0.42]]) { light(w, a); lip(0, -7, 0.1, 0.4); g.stroke(); light(w, a * 0.7); lip(3, 5.5, 0.58, 0.76); g.stroke(); }
    else {
      light(7, 0.12); lip(-1, -9, 0.04, 0.96); g.stroke();
      // a glint in every drop
      for (const [u, l, w] of this.drips) { const e = this.rim(u * Math.PI, 1.02), y = this.down(u, spill, H), x = e[0] - w * rx * 0.42, z = Math.min(y * 0.45, 16 + 10 * l); if (y < 9) continue; for (const [b, a] of [[4.6, 0.2], [2, 0.62]]) { light(b, a * Math.min(1, (y - 9) / 12)); g.beginPath(); g.moveTo(x, e[1] + y - 8 - z); g.quadraticCurveTo(x - 0.6, e[1] + y - 9, x + 3, e[1] + y - 6.5); g.stroke(); } }
    }
    g.restore(); g.restore();
  }
}
