"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Fx } from "./fx";
import { Pic } from "./m3/level";
import { ATLAS_CELL, loadAtlas, SPRITE } from "./m3/view";
import { wordPic } from "./m3/word";
import { enter, isBurnt, isGold, land, lean, move, NEAR, SPOIL, STAR_AT, starsFor, TWIST, wide, type Mover, type TowerLevel } from "./tower-levels";

// «Башня торта»: a moving cake layer is dropped on the tower; what hangs over is cut off, so the tower gets narrower, and a
// layer that misses ends the game. The layers are drawn pictures of cakes (m3/layers.webp, tools/bake-art/tower-layers.py):
// a cut shows the very place of the cake it went through. One canvas, a time-based loop, no React work per frame; every
// layer is painted ONCE into a picture of its own and only moved after that.

/** A bar per row in layers.webp, bottom flat. The order alternates light and dark ones. */
const KINDS = 8, ORDER = [7, 0, 6, 2, 1, 4, 3, 5];
const CRUMBS = [["#5a2c1c", "#d3123c", "#fff1dc"], ["#eaa23c", "#fff4dc", "#f7c774"], ["#8fb52a", "#fff4e0", "#b30f3a"], ["#f3c13f", "#fff6e6", "#a3122c"], ["#5a2c1c", "#ffe07a", "#fff1dc"], ["#5c2a18", "#f0d9ae", "#dca45a"], ["#ff8fa8", "#fff2dc", "#e6352f"], ["#f7dd92", "#c46a12", "#a9763a"]];
const enum Look { Plain, Gold, Burnt }
type Layer = { x: number; w: number; /** Row in layers.webp. */ c: number; /** Where in the whole cake this piece was cut from. */ off: number; /** How wide the whole cake was. */ fw: number; look: Look; pic: HTMLCanvasElement | null };
type Piece = Layer & { y: number; vx: number; vy: number; r: number; vr: number };
type Spark = { x: number; y: number; vx: number; vy: number; life: number; full: number; c: string; size: number; star: boolean; /** Goes up and spreads. */ smoke?: boolean };
type Pop = { pic: HTMLCanvasElement; y: number; t: number };
type Game = {
  phase: "idle" | "play" | "over";
  w: number; h: number; dpr: number; full: number; lh: number; step: number;
  stack: Layer[]; cur: (Layer & Mover) | null;
  pieces: Piece[]; sparks: Spark[]; pops: Pop[]; cam: number; zoom: number; combo: number; t: number; land: number; glow: number; shake: number;
  /** Seconds since the tower was finished; below zero = not finished. */ party: number;
  /** Cakes laid exactly. */ exact: number; /** The burnt one before this cake has gone by. */ passed: number; /** How far the top leans out right now. */ tip: number;
};
/** The layer hangs this much over the tower. */
const GAP = 15, FALL = 0.075, FLOOR = 88;

/** Invented names: a picture of how the week's rating would look. */
const RIVALS = [["Алихан", 31], ["Дана", 27], ["Мирас", 24], ["Аружан", 21], ["Тимур", 18], ["Айша", 15], ["Санжар", 12]] as const;
const PRIZES = ["Торт", "Круассан", "Самса"];

const picture = (src: string) => new Promise<HTMLImageElement>((ok, no) => {
  const img = new Image();
  img.onload = () => ok(img);
  img.onerror = () => { art = null; no(new Error(src)); };
  img.src = `/site/app/igra/m3/${src}`;
});
type Art = { layers: HTMLImageElement; toppers: HTMLImageElement; atlas: HTMLImageElement };
let art: Promise<Art> | null = null;
export function loadTower() {
  art ??= Promise.all([picture("layers.webp?v=1"), picture("toppers.webp?v=1"), loadAtlas()]).then(([layers, toppers, atlas]) => ({ layers, toppers, atlas }));
  return art;
}
const canvas = (w: number, h: number) => {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
};
function lerpColor(a: number[], b: number[], t: number) {
  return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(",")})`;
}
function rounded(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const k = Math.min(r, w / 2, h / 2);
  g.beginPath();
  g.moveTo(x + k, y); g.arcTo(x + w, y, x + w, y + h, k); g.arcTo(x + w, y + h, x, y + h, k);
  g.arcTo(x, y + h, x, y, k); g.arcTo(x, y, x + w, y, k); g.closePath();
}
/** The pictures the game is drawn with, each made once for this screen. */
class Paint {
  bars: HTMLCanvasElement[] = [];
  berry: HTMLCanvasElement;
  star: HTMLCanvasElement;
  /** A soft shadow, stretched to any width, and the stand: gradients are made once, not on every frame. */
  dark: HTMLCanvasElement;
  stand: HTMLCanvasElement;
  /** What stands on a finished cake: 0 doves, 1 a star, 2 cherries (toppers.webp, 220 × 260 each). */
  tops: HTMLCanvasElement[] = [];
  private cakes = new Map<string, HTMLCanvasElement>();
  constructor(img: Art, private G: Game) {
    const { dpr, full, lh } = G, sw = img.layers.naturalWidth, sh = img.layers.naturalHeight / KINDS;
    for (let i = 0; i < KINDS; i++) {
      const c = canvas(full * dpr, lh * dpr), g = c.getContext("2d")!;
      g.imageSmoothingQuality = "high";
      g.drawImage(img.layers, 0, i * sh, sw, sh, 0, 0, c.width, c.height);
      this.bars.push(c);
    }
    const b = lh * 1.25 * dpr, i = SPRITE.strawberry;
    this.berry = canvas(b, b);
    const g = this.berry.getContext("2d")!;
    g.imageSmoothingQuality = "high";
    g.drawImage(img.atlas, (i % 6) * ATLAS_CELL, Math.floor(i / 6) * ATLAS_CELL, ATLAS_CELL, ATLAS_CELL, 0, 0, b, b);
    for (let k = 0; k < 3; k++) {
      const h = lh * [2.5, 2, 1.5][k] * dpr, c = canvas((h * 220) / 260, h), t = c.getContext("2d")!;
      t.imageSmoothingQuality = "high";
      t.drawImage(img.toppers, k * 220, 0, 220, 260, 0, 0, c.width, c.height);
      this.tops.push(c);
    }
    this.star = canvas(48, 48);
    const s = this.star.getContext("2d")!, f = s.createRadialGradient(24, 24, 0, 24, 24, 24);
    f.addColorStop(0, "rgba(255,255,255,1)"); f.addColorStop(0.2, "rgba(255,240,170,0.95)"); f.addColorStop(0.5, "rgba(255,205,70,0.35)"); f.addColorStop(1, "rgba(255,190,40,0)");
    s.fillStyle = f; s.fillRect(0, 0, 48, 48);
    this.dark = canvas(2, 20);
    const k = this.dark.getContext("2d")!, v = k.createLinearGradient(0, 0, 0, 20);
    v.addColorStop(0, "rgba(60,18,4,1)"); v.addColorStop(1, "rgba(60,18,4,0)");
    k.fillStyle = v; k.fillRect(0, 0, 2, 20);
    const sw2 = full * 1.5;
    this.stand = canvas(sw2 * dpr, sw2 * 0.45 * dpr);
    const t = this.stand.getContext("2d")!;
    t.scale(dpr, dpr);
    drawStand(t, sw2 / 2, (36 * sw2) / 300, sw2);
  }
  /** A whole cake `fw` wide: the two ends of the drawn one brought together, so nothing is squeezed; the golden and the burnt are painted over. */
  private cake(c: number, fw: number, look: Look) {
    const { dpr, full, lh } = this.G, key = `${c}-${Math.round(fw)}-${look}`, have = this.cakes.get(key);
    if (have) return have;
    const bar = this.bars[c], out = canvas(fw * dpr, lh * dpr), g = out.getContext("2d")!, W = out.width, H = out.height;
    g.drawImage(bar, 0, 0);
    if (fw < full - 1) {
      const half = canvas(W, H), h = half.getContext("2d")!, soft = 14 * dpr, f = h.createLinearGradient(W / 2 - soft, 0, W / 2 + soft, 0);
      h.drawImage(bar, W - bar.width, 0);
      f.addColorStop(0, "rgba(0,0,0,0)"); f.addColorStop(1, "#000");
      h.globalCompositeOperation = "destination-in"; h.fillStyle = f; h.fillRect(0, 0, W, H);
      g.globalCompositeOperation = "destination-in"; g.fillStyle = "#000"; g.beginPath(); g.rect(0, 0, W / 2 + soft, H); g.fill();
      g.globalCompositeOperation = "source-over";
      g.drawImage(half, 0, 0);
    }
    if (look === Look.Burnt) {
      // coal with the heat still in it
      const f = g.createLinearGradient(0, 0, 0, H);
      f.addColorStop(0, "rgba(30,18,14,0.93)"); f.addColorStop(0.6, "rgba(20,8,4,0.9)"); f.addColorStop(1, "rgba(214,52,8,0.85)");
      g.globalCompositeOperation = "source-atop"; g.fillStyle = f; g.fillRect(0, 0, W, H);
      g.strokeStyle = "#ff8a2a"; g.lineWidth = 1.6 * dpr; g.lineJoin = "round"; g.shadowColor = "#ff4a00"; g.shadowBlur = 7 * dpr;
      for (let x = W * 0.06, k = 0; x < W; x += W * 0.155, k++) {
        g.beginPath(); g.moveTo(x, H);
        for (let y = H * 0.84, q = 0; y > H * (k % 2 ? 0.5 : 0.24); y -= H * 0.17, q++) g.lineTo(x + (q % 2 ? 1 : -1) * H * (0.07 + 0.05 * (k % 3)), y);
        g.stroke();
      }
      g.shadowBlur = 0;
    }
    if (look === Look.Gold) {
      // the drawing stays, its colours become metal: gold over its light and shade, a gleam along the top, a dark foot
      const shape = canvas(W, H), fill = (how: GlobalCompositeOperation, ...stops: [number, string][]) => {
        const f = g.createLinearGradient(0, 0, 0, H);
        for (const [at, color] of stops) f.addColorStop(at, color);
        g.globalCompositeOperation = how; g.fillStyle = f; g.fillRect(0, 0, W, H);
      };
      shape.getContext("2d")!.drawImage(out, 0, 0);
      fill("color", [0, "#ffae00"], [1, "#ff9500"]);
      fill("multiply", [0, "#ffe9a0"], [0.55, "#ffcf4d"], [1, "#c46a00"]);
      fill("screen", [0, "rgba(255,210,70,0.55)"], [0.12, "rgba(255,244,190,0.95)"], [0.24, "rgba(255,190,40,0.35)"], [0.5, "rgba(150,80,0,0.25)"], [1, "rgba(0,0,0,0)"]);
      g.globalCompositeOperation = "destination-in";
      g.drawImage(shape, 0, 0);
    }
    this.cakes.set(key, out);
    return out;
  }
  /** One piece of a cake: the whole ends are round, a cut is straight and shows its edge. */
  piece(c: number, off: number, w: number, full: number, look: Look) {
    const { dpr, lh } = this.G, out = canvas(w * dpr, lh * dpr), g = out.getContext("2d")!;
    const left = off < 0.5, right = off + w > full - 0.5, W = out.width, H = out.height, r = lh * 0.14 * dpr, k = 1.5 * dpr;
    g.beginPath();
    g.roundRect(0, 0, W, H, [left ? r : k, right ? r : k, right ? r : k, left ? r : k]);
    g.clip();
    g.drawImage(this.cake(c, full, look), -off * dpr, 0);
    const edge = (x0: number, x1: number, dark: boolean) => {
      const f = g.createLinearGradient(x0, 0, x1, 0);
      f.addColorStop(0, dark ? "rgba(70,25,8,0.42)" : "rgba(255,246,222,0.55)");
      f.addColorStop(1, dark ? "rgba(70,25,8,0)" : "rgba(255,246,222,0)");
      g.fillStyle = f;
      g.globalCompositeOperation = "source-atop";
      g.fillRect(Math.min(x0, x1), 0, Math.abs(x1 - x0), H);
    };
    if (!left) edge(0, 5 * dpr, false);
    if (!right) edge(W, W - 9 * dpr, true);
    return out;
  }
}
/** The same cake stand as in the bakery, under the tower. */
function drawStand(g: CanvasRenderingContext2D, mid: number, y: number, w: number) {
  const k = w / 300;
  g.save();
  g.translate(mid - 150 * k, y - 36 * k);
  g.scale(k, k);
  const side = g.createLinearGradient(0, 0, 300, 0);
  side.addColorStop(0, "#fffdf8"); side.addColorStop(0.55, "#f6e6cd"); side.addColorStop(1, "#d3b28a");
  const shade = g.createRadialGradient(150, 117, 0, 150, 117, 118);
  shade.addColorStop(0, "rgba(42,15,2,0.5)"); shade.addColorStop(1, "rgba(42,15,2,0)");
  g.save(); g.translate(0, 117 * 0.89); g.scale(1, 0.11); g.fillStyle = shade; g.fillRect(20, -20, 260, 280); g.restore();
  g.fillStyle = side;
  g.fill(new Path2D("M136 52c2 26-4 42-34 50-10 3-12 9-3 11 30 6 72 6 102 0 9-2 7-8-3-11-30-8-36-24-34-50z"));
  g.fill(new Path2D("M6 32c4 18 60 34 144 34s140-16 144-34z"));
  const top = g.createRadialGradient(125, 24, 0, 150, 31, 146);
  top.addColorStop(0, "#ffffff"); top.addColorStop(0.7, "#fbf0de"); top.addColorStop(1, "#e7cfab");
  g.fillStyle = top;
  g.beginPath(); g.ellipse(150, 31, 146, 27, 0, 0, 7); g.fill();
  g.strokeStyle = "rgba(217,140,74,0.75)"; g.lineWidth = 2.5;
  g.beginPath(); g.ellipse(150, 30, 122, 20, 0, 0, 7); g.stroke();
  g.restore();
}
/** A cake on a swing: two cords to a hook far above. */
function drawCords(g: CanvasRenderingContext2D, x: number, y: number, w: number, mid: number) {
  g.strokeStyle = "#fff3da"; g.lineWidth = 3;
  g.beginPath(); g.moveTo(x + 9, y); g.lineTo(mid - 4, y - 520); g.moveTo(x + w - 9, y); g.lineTo(mid + 4, y - 520); g.stroke();
}
/** The cake lifter that carries a layer: a thin steel blade and a wooden handle behind it. */
function drawLifter(g: CanvasRenderingContext2D, x: number, y: number, w: number, dir: number) {
  const steel = g.createLinearGradient(0, y, 0, y + 6);
  steel.addColorStop(0, "#ffffff"); steel.addColorStop(0.45, "#cfd4da"); steel.addColorStop(1, "#8b929b");
  const back = dir > 0 ? x : x + w, s = dir > 0 ? -1 : 1;
  const wood = g.createLinearGradient(0, y - 3, 0, y + 9);
  wood.addColorStop(0, "#d99552"); wood.addColorStop(1, "#8a4a1c");
  g.fillStyle = steel;
  rounded(g, Math.min(back, back + s * 24), y + 0.5, 24, 5, 2); g.fill();
  rounded(g, x - 5, y, w + 10, 6, 3); g.fill();
  g.fillStyle = wood;
  rounded(g, Math.min(back + s * 20, back + s * 74), y - 2.5, 54, 11, 5.5); g.fill();
}

export interface TowerEnd { win: boolean; stars: number; /** What is left of the cake, 0…1. */ left: number; /** What was still to be done. */ missing: number }
/** `level`: one of the game's levels (tower-levels.ts) — it stands in the bakery, starts at once and ends when the order is done.
    Without it (the owner's preview on live data) the old rules: on and on, lives and a rating. */
export function Tower({ fx, tries = 1, best = 0, onStart, onScore, onBuy, level, no = 0, onEnd, onLaid, scene, pace = 1, paused = false }: {
  /** Where the tower stands, a picture. */ scene?: string; level?: TowerLevel; /** Its number, from 0. */ no?: number; onEnd?: (end: TowerEnd) => void; /** A cake is laid. */ onLaid?: (exact: boolean) => void;
  /** How fast the layers move against the usual. */ pace?: number; paused?: boolean; fx: Fx; tries?: number; best?: number; onStart?: () => void; onScore?: (score: number) => void; onBuy?: () => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const back = useRef<HTMLDivElement>(null);
  const dark = useRef<HTMLDivElement>(null);
  const paint = useRef<Paint | null>(null);
  const game = useRef<Game>({ phase: "idle", w: 0, h: 0, dpr: 1, full: 180, lh: 40, step: 36, stack: [], cur: null, pieces: [], sparks: [], pops: [], cam: 0, zoom: 1, combo: 0, t: 0, land: 9, glow: 0, shake: 0, party: -1, exact: 0, passed: 0, tip: 0 });
  const [phase, setPhase] = useState<"idle" | "play" | "over">("idle");
  const [score, setScore] = useState(0);
  const [exact, setExact] = useState(0);
  const [left, setLeft] = useState(1);
  const [record, setRecord] = useState(false);
  const [ready, setReady] = useState(false);
  const live = useRef({ fx, best, onScore, onEnd, onLaid, pace, paused });
  live.current = { fx, best, onScore, onEnd, onLaid, pace, paused };
  const spec = useRef(level ?? null);

  const kind = (n: number) => { const s = spec.current; return s ? s.cakes[n % s.cakes.length] : ORDER[n % KINDS]; };
  const wideAt = (G: Game, n: number) => (spec.current ? wide(spec.current, n) : 1) * G.full;
  const make = (c: number, off: number, x: number, w: number, fw: number, look = Look.Plain): Layer => ({ c, off, x, w, fw, look, pic: paint.current?.piece(c, off, w, fw, look) ?? null });
  const spawn = (G: Game) => {
    const s = spec.current, top = G.stack[G.stack.length - 1], n = G.stack.length;
    if (s && G.passed < n && isBurnt(s, n)) {
      const fw = wideAt(G, n - 1);
      G.cur = { ...make(kind(n), (fw - top.w) / 2, 0, top.w, fw, Look.Burnt), ...enter(s, n, top.w, G.w, true) };
      return;
    }
    const fw = wideAt(G, n), w = (top.w / wideAt(G, n - 1)) * fw;
    G.cur = { ...make(kind(n), (fw - w) / 2, 0, w, fw, s && isGold(s, n) ? Look.Gold : Look.Plain), ...enter(s, n, w, G.w) };
  };
  const start = useCallback(() => {
    const G = game.current;
    if (!paint.current) return;
    const w = wideAt(G, 0);
    Object.assign(G, { phase: "play", stack: [make(kind(0), 0, (G.w - w) / 2, w, w)], pieces: [], sparks: [], pops: [], cam: 0, zoom: 1, combo: 0, land: 9, glow: 0, shake: 0, party: -1, exact: 0, passed: 0 });
    spawn(G);
    setScore(0); setExact(0); setLeft(1); setRecord(false); setPhase("play");
    live.current.fx.tap();
    onStart?.();
  }, [onStart]);

  const crumbs = (G: Game, c: number, x: number, w: number, y: number, n: number) => {
    const colors = CRUMBS[c];
    for (let i = 0; i < n; i++) {
      const side = i % 2 ? 1 : -1;
      G.sparks.push({ x: side > 0 ? x + w - Math.random() * 14 : x + Math.random() * 14, y, vx: side * (30 + Math.random() * 90), vy: -40 - Math.random() * 110, life: 0.65, full: 0.65, c: colors[i % colors.length], size: 1.6 + Math.random() * 2.2, star: false });
    }
  };
  const shine = (G: Game, x: number, y: number, w: number, n: number, force = 1) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.3, v = (70 + Math.random() * 120) * force;
      G.sparks.push({ x: x + Math.cos(a) * w * 0.45, y: y + Math.sin(a) * 10, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.8 - 50, life: 0.75, full: 0.75, c: "", size: 9 + Math.random() * 11, star: true });
    }
  };
  const say = (G: Game, text: string, y: number) => { G.pops = [{ pic: wordPic([text], 30 * G.dpr, getComputedStyle(ref.current!).fontFamily), y, t: 0 }]; };
  const drop = useCallback(() => {
    const G = game.current, c = G.cur, s = spec.current;
    if (G.phase !== "play" || !c || live.current.paused) return;
    const n = G.stack.length, top = G.stack[n - 1], at = lean(s, n - 1, G.t, G.w);
    /** World heights are counted up from the plate; the piece's own top. */
    const y = G.h - FLOOR - n * G.step - G.lh;
    /** What is left of the cake when its top is this wide. */
    const share = (w: number, i: number) => Math.min(1, w / wideAt(G, i));
    const end = (win: boolean, w: number, i: number) => {
      const had = s!.exact ? G.exact : i;
      live.current.onEnd?.({ win, left: share(w, i), stars: win ? starsFor(share(w, i)) : 0, missing: Math.max(0, s!.need - had) });
    };
    const fail = () => {
      G.cur = null; G.phase = "over"; G.shake = 0.35;
      live.current.fx.fail();
      if (s) { setTimeout(() => end(false, 0, n - 1), 1000); return; }
      const isRecord = n - 1 > live.current.best;
      live.current.onScore?.(n - 1);
      setTimeout(() => { setRecord(isRecord); setPhase("over"); if (isRecord && n - 1 > 0) live.current.fx.big(); }, 750);
    };
    // a burnt one was not let by: it takes a piece of the tower with it
    if (s && c.look === Look.Burnt) {
      const w = top.w - SPOIL * G.full;
      G.pieces.push({ ...c, y: y - GAP, vx: c.dir * 150, vy: -120, r: 0, vr: c.dir * 3 });
      crumbs(G, c.c, top.x + at, top.w, y + G.lh, 14);
      G.combo = 0; G.passed = n; G.shake = 0.25;
      if (w < 12) { G.stack.pop(); G.pieces.push({ ...top, x: top.x + at, y: y + G.step, vx: -60, vy: 0, r: 0, vr: -2 }); return fail(); }
      G.pieces.push({ ...make(top.c, top.off + w, top.x + w + at, top.w - w, top.fw, top.look), y: y + G.step, vx: 70, vy: -30, r: 0, vr: 2.6 });
      G.stack[n - 1] = make(top.c, top.off, top.x, w, top.fw, top.look);
      say(G, "Подгорел!", y - 58);
      live.current.fx.hit(0);
      setLeft(share(w, n - 1));
      spawn(G);
      return;
    }
    const gold = c.look === Look.Gold, r = land(top, { x: c.x - at, w: c.w }, c.fw, s ? (NEAR * G.w) / 360 : Math.max(6, G.w * 0.02), G.combo, gold, G.full, !!s);
    if (!r) {
      G.pieces.push({ ...c, y: y - GAP, vx: c.dir * 90, vy: 0, r: 0, vr: c.dir * 2.4 });
      return fail();
    }
    G.combo = r.combo;
    if (!s && r.combo >= 3) { const w = Math.min(G.full, r.w + 8); r.x = Math.max(0, r.x - (w - r.w) / 2); r.w = w; }
    G.stack.push(make(c.c, r.cut && !gold ? c.off + r.x - (c.x - at) : (c.fw - r.w) / 2, r.x, r.w, c.fw, c.look));
    if (r.cut) {
      const [x, w] = r.cut, first = x <= c.x - at + 0.5;
      G.pieces.push({ ...make(c.c, c.off + x - (c.x - at), x + at, w, c.fw, c.look), y, vx: first ? -62 : 62, vy: -40, r: 0, vr: first ? -2.6 : 2.6 });
      crumbs(G, c.c, r.x + at, r.w, y + G.lh, 10);
    }
    if (r.exact || gold) { G.glow = 1; shine(G, r.x + at + r.w / 2, y + G.lh, r.w, gold ? 22 : 14, gold ? 1.3 : 1); }
    if (r.exact) { G.exact++; setExact(G.exact); }
    if (r.exact || gold) say(G, gold && !r.exact ? "Золотой!" : r.combo > 1 ? `Идеально ×${r.combo}` : "Идеально!", y - 58);
    live.current.fx.hit(r.combo);
    G.land = 0;
    setScore(n); setLeft(share(r.w, n));
    live.current.onLaid?.(r.exact);
    if (s && (s.exact ? G.exact : n) >= s.need) {
      // the order is done: something on top, the camera steps back to show all of it
      G.cur = null; G.phase = "over";
      setTimeout(() => { G.party = 0; live.current.fx.big(); setTimeout(() => end(true, r.w, n), 2100); }, 380);
      return;
    }
    spawn(G);
  }, []);
  // a level starts by itself once the pictures are here and the canvas has its size
  const auto = !!level;
  useEffect(() => {
    if (!auto || !ready) return;
    const id = requestAnimationFrame(start);
    return () => cancelAnimationFrame(id);
  }, [auto, ready, start]);

  useEffect(() => {
    const cv = ref.current;
    const g = cv?.getContext("2d");
    if (!cv || !g) return;
    const G = game.current;
    let dead = false, img: Awaited<ReturnType<typeof loadTower>> | null = null;
    if (window.location.search.includes("probe")) (window as unknown as { __tw: Game }).__tw = G;
    const fit = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      if (paint.current && G.w === cv.clientWidth && G.h === cv.clientHeight && G.dpr === dpr) return;
      G.w = cv.clientWidth; G.h = cv.clientHeight; G.dpr = dpr;
      cv.width = Math.round(G.w * dpr); cv.height = Math.round(G.h * dpr);
      G.full = Math.round(Math.min(G.w * 0.5, 250));
      G.lh = Math.round(G.full * 0.215); G.step = Math.round(G.lh * 0.9);
      if (!img || !G.w) return;
      paint.current = new Paint(img, G);
      const w = wideAt(G, 0);
      if (G.phase === "idle") G.stack = [make(kind(0), 0, (G.w - w) / 2, w, w)];
      else for (const l of [...G.stack, ...(G.cur ? [G.cur] : [])]) l.pic = paint.current.piece(l.c, l.off, l.w, l.fw, l.look);
    };
    fit();
    void loadTower().then((x) => {
      if (dead) return;
      img = x;
      fit();
      setReady(true);
    }).catch(() => undefined);
    const ro = new ResizeObserver(fit);
    ro.observe(cv);
    const stars = Array.from({ length: 26 }, (_, i) => [((i * 97) % 100) / 100, ((i * 53) % 100) / 100, 1 + (i % 3) * 0.6]);
    const S = spec.current;
    let raf = 0, last = performance.now(), told = -1, lit = -1;

    const frame = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.034);
      last = now;
      G.t += dt;
      const n = G.stack.length;
      if (G.phase === "play" && G.cur && !live.current.paused) {
        const burnt = G.cur.look === Look.Burnt;
        if (!move(S, G.cur, n, dt, G.w, live.current.pace, G.t, burnt)) { G.passed = n; spawn(G); }
        else if (burnt && Math.random() < dt * 26) G.sparks.push({ x: G.cur.x + Math.random() * G.cur.w, y: G.h - FLOOR - n * G.step - GAP - G.lh, vx: -G.cur.dir * 20, vy: -55 - Math.random() * 30, life: 0.95, full: 0.95, c: "rgba(64,54,54,0.42)", size: 5 + Math.random() * 5, star: false, smoke: true });
      }
      for (const p of G.pieces) { p.vy += 1500 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vr * dt; }
      G.pieces = G.pieces.filter((p) => p.y < G.h + 400);
      for (const s of G.sparks) { if (s.smoke) s.size += 14 * dt; else s.vy += (s.star ? 160 : 620) * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt; }
      G.sparks = G.sparks.filter((s) => s.life > 0);
      for (const p of G.pops) p.t += dt;
      G.pops = G.pops.filter((p) => p.t < 0.95);
      G.land += dt;
      G.glow = Math.max(0, G.glow - dt * 2.2);
      G.shake = Math.max(0, G.shake - dt);
      const sway = (i: number) => lean(S, i, G.t, G.w) * (G.party > 0 ? Math.max(0, 1 - G.party * 2) : 1);
      const tall = FLOOR + n * G.step + G.lh * (S?.tiers ? 2.9 : 2.3);
      if (G.party >= 0) {
        const was = G.party;
        G.party += dt;
        if (was < 0.42 && G.party >= 0.42) shine(G, G.stack[n - 1].x + sway(n - 1) + G.stack[n - 1].w / 2, G.h - FLOOR - n * G.step - G.lh * 0.8, G.stack[n - 1].w, 26, 1.7);
      }
      const ease = Math.min(1, dt * (G.party >= 0 ? 5 : 6));
      G.zoom += ((G.party > 0.5 ? Math.min(1, (G.h * 0.96) / tall) : 1) - G.zoom) * ease;
      G.cam += ((G.party > 0.5 ? 0 : Math.max(0, FLOOR + n * G.step - G.h * 0.56)) - G.cam) * ease;
      if (back.current && Math.abs(G.cam - told) > 0.3) {
        told = G.cam;
        back.current.style.transform = `translate3d(0,${Math.min(110, G.cam * 0.3)}px,0)`;
      }

      G.tip = sway(n - 1);
      if (dark.current) {
        const y = Math.round(cv.offsetTop + G.h - FLOOR - n * G.step - G.lh * 0.5 + G.cam);
        if (y !== lit) { lit = y; dark.current.style.transform = `translate3d(0,${y}px,0)`; }
        dark.current.style.opacity = G.phase === "over" ? "0" : "1";
      }

      const d = G.dpr;
      g.setTransform(d, 0, 0, d, 0, 0);
      if (S) g.clearRect(0, 0, G.w, G.h);
      else {
        // the preview has no bakery behind it: sky, day → evening → night as the tower grows
        const k = Math.min(1, (n - 1) / 30);
        const sky = g.createLinearGradient(0, 0, 0, G.h);
        sky.addColorStop(0, lerpColor([150, 220, 255], [38, 30, 96], k));
        sky.addColorStop(1, lerpColor([255, 247, 234], [255, 170, 120], k));
        g.fillStyle = sky; g.fillRect(0, 0, G.w, G.h);
        if (k > 0.35) {
          g.fillStyle = `rgba(255,255,255,${(k - 0.35) * 1.3})`;
          for (const [sx, sy, r] of stars) { g.beginPath(); g.arc(sx * G.w, ((sy * G.h * 0.8 + G.cam * 0.15) % (G.h * 0.8)), r, 0, 7); g.fill(); }
        }
      }
      const P = paint.current;
      if (P) {
        g.save();
        // the camera: up with the tower, and back from it at the end
        g.translate(G.w / 2 + (G.shake > 0 ? Math.sin(G.t * 70) * G.shake * 14 : 0), G.h);
        g.scale(G.zoom, G.zoom);
        g.translate(-G.w / 2, -G.h + G.cam);
        const floor = G.h - FLOOR, topY = floor - n * G.step, L0 = G.stack[0];
        if (G.cam < 140 && L0) { const w = G.full * 1.5; g.drawImage(P.stand, L0.x + L0.w / 2 - w / 2, floor + 1 - (36 * w) / 300, w, w * 0.45); }
        /** How far the tower leans out where the next thing is drawn. */
        let dx = 0;
        const put = (l: Layer, bottom: number, sy = 1) => {
          if (!l.pic) return;
          const w = l.w * (1 + (1 - sy) * 0.22), h = G.lh * sy;
          g.drawImage(l.pic, l.x + dx - (w - l.w) / 2, bottom - h, w, h);
        };
        /** Where a cake lies on another: a soft shadow under its edge. */
        const under = (l: Layer, below: Layer, y: number, a: number) => {
          const x0 = Math.max(l.x - 4, below.x + 1), x1 = Math.min(l.x + l.w + 4, below.x + below.w - 1);
          if (x1 <= x0) return;
          g.globalAlpha = a;
          g.drawImage(P.dark, x0 + dx, y - 2, x1 - x0, 10);
          g.globalAlpha = 1;
        };
        /** The highest place still on the screen: the camera stepping back at the end shows more than one screen of the tower. */
        const seen = G.h - G.h / G.zoom;
        for (let i = 0; i < n; i++) {
          const bottom = floor - i * G.step;
          if (bottom + G.cam < seen - 20 || bottom + G.cam - G.lh > G.h + 20) continue;
          const l = G.stack[i], last = i === n - 1 && i > 0;
          dx = sway(i);
          if (i > 0) under(l, G.stack[i - 1], bottom, 0.5);
          if (last && G.land < FALL) put(l, bottom - GAP * (1 - (G.land / FALL) ** 2));
          else if (last && G.land < FALL + 0.26) {
            const k = (G.land - FALL) / 0.26;
            put(l, bottom, 1 - Math.sin(k * Math.PI * 2) * 0.17 * (1 - k));
          } else put(l, bottom);
          if (last && G.glow > 0) {
            g.strokeStyle = `rgba(255,226,110,${G.glow})`; g.lineWidth = 3 + (1 - G.glow) * 5;
            const o = (1 - G.glow) * 9;
            rounded(g, l.x + dx - 2 - o, bottom - G.lh - 1 - o, l.w + 4 + o * 2, G.lh + 2 + o * 2, 9 + o); g.stroke();
          }
        }
        const T = G.stack[n - 1];
        if (G.cur && T) {
          // the shadow on the tower says where the layer would lie
          const c = G.cur, tx = T.x + sway(n - 1), x0 = Math.max(c.x, tx), x1 = Math.min(c.x + c.w, tx + T.w);
          dx = 0;
          if (x1 > x0 && G.land > FALL) {
            const y = topY - (G.lh - G.step);
            g.globalAlpha = 0.42;
            g.drawImage(P.dark, x0, y, x1 - x0, 9);
            g.globalAlpha = 1;
          }
          const bottom = topY - GAP + Math.sin(G.t * 5) * 1.2;
          if (S?.twists.includes("swing") && c.look !== Look.Burnt) {
            // level over the tower, higher and tilted at the sides
            const off = (c.x + c.w / 2 - G.w / 2) / (G.w / 2), y = bottom - off * off * 26;
            drawCords(g, c.x, y - G.lh + 4, c.w, G.w / 2);
            g.save(); g.translate(c.x + c.w / 2, y - G.lh / 2); g.rotate(-off * 0.14); g.translate(-c.x - c.w / 2, -y + G.lh / 2);
            put(c, y);
            g.restore();
          } else {
            drawLifter(g, c.x, bottom - 1, c.w, c.dir);
            put(c, bottom);
          }
          if (c.look === Look.Gold && Math.random() < dt * 14) G.sparks.push({ x: c.x + Math.random() * c.w, y: bottom - Math.random() * G.lh, vx: 0, vy: -20, life: 0.5, full: 0.5, c: "", size: 8 + Math.random() * 9, star: true });
        }
        if (T && G.party >= 0) {
          const pic = !S ? P.berry : S.tiers ? P.tops[0] : S.exact ? P.tops[1] : S.hard ? P.tops[2] : P.berry, berry = pic === P.berry;
          const k = Math.min(1, G.party / 0.42), h = pic.height / d, w = pic.width / d, sq = G.party > 0.42 && G.party < 0.72 ? 1 - Math.sin(((G.party - 0.42) / 0.3) * Math.PI) * 0.22 : 1;
          const y = topY - (G.lh - G.step) + (berry ? 5 : S?.hard ? 3 : 7) - (1 - k * k) * 190;
          g.drawImage(pic, T.x + sway(n - 1) + T.w / 2 - (w * (2 - sq)) / 2, y - h * (berry ? 0.94 : 1) * sq, w * (2 - sq), h * sq);
        }
        for (const p of G.pieces) {
          if (!p.pic) continue;
          g.save(); g.translate(p.x + p.w / 2, p.y + G.lh / 2); g.rotate(p.r); g.drawImage(p.pic, -p.w / 2, -G.lh / 2, p.w, G.lh); g.restore();
        }
        for (const s of G.sparks) {
          g.globalAlpha = Math.min(1, (s.life / s.full) * 1.6);
          if (s.star) { const z = s.size * (0.5 + s.life / s.full); g.drawImage(P.star, s.x - z / 2, s.y - z / 2, z, z); }
          else { g.fillStyle = s.c; g.beginPath(); g.arc(s.x, s.y, s.size, 0, 7); g.fill(); }
        }
        g.globalAlpha = 1;
        g.restore();
        for (const p of G.pops) {
          const q = p.t < 0.2 ? p.t / 0.2 : 1, k = q < 1 ? 1 + 2.7 * (q - 1) ** 3 + 1.7 * (q - 1) ** 2 : 1, w = (p.pic.width / d) * k, h = (p.pic.height / d) * k;
          g.globalAlpha = p.t > 0.65 ? (0.95 - p.t) / 0.3 : 1;
          g.drawImage(p.pic, G.w / 2 - w / 2, p.y + G.cam - p.t * 26 - h / 2, w, h);
        }
        g.globalAlpha = 1;
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => { dead = true; cancelAnimationFrame(raf); ro.disconnect(); };
  }, []);

  const shown = Math.max(best, phase === "over" ? score : 0);
  const board = [...RIVALS.map(([name, pts]) => ({ name: name as string, pts: pts as number, me: false })), { name: "Ты", pts: shown, me: true }]
    .sort((a, b) => b.pts - a.pts || (a.me ? 1 : -1));
  const place = board.findIndex((r) => r.me) + 1;

  if (level) return (
    <>
      <div className="tw-bg" ref={back} style={scene ? { backgroundImage: `url(${scene})`, backgroundPosition: "50% 0" } : undefined} />
      <div className="mx-hud">
        <span />
        <div className="tw-count"><b key={level.exact ? exact : score}>{level.exact ? exact : score}<i>/{level.need}</i></b><small>{level.exact ? "идеально" : "этажей"}</small></div>
        <span className={`tw-no${level.hard ? " hard" : ""}`}>уровень<b>{no + 1}</b></span>
      </div>
      <div className="mx-bar tw-left">
        <i style={{ transform: `scaleX(${left})` }} />
        {STAR_AT.map((x) => <span key={x} className={left >= x ? "on" : ""} style={{ left: `${Math.max(0.03, x) * 100}%` }}><Pic name="star" size={24} /></span>)}
      </div>
      <canvas className="tw-canvas" ref={ref} onPointerDown={(e) => { e.preventDefault(); drop(); }} />
      {level.twists.includes("dark") && <div className="tw-dark" ref={dark} />}
      {ready && score === 0 && <p className="mx-say tw-say">{[no === 0 ? "Нажми, когда корж над башней" : level.exact ? `Положи идеально ${level.need} ${level.need < 5 ? "раза" : "раз"}` : level.tiers ? "Свадебный торт" : "", ...level.twists.map((t) => TWIST[t])].filter(Boolean).map((x) => <span key={x}>{x}</span>)}</p>}
    </>
  );
  return (
    <>
      <div className="gd-game-hud">
        <span className="gd-hearts">
          {Array.from({ length: Math.max(5, tries) }, (_, i) => (
            <svg key={i} width="20" height="20" viewBox="0 0 24 24" className={i < tries ? "" : "off"}><path d="M12 21s-7.500-4.600-9.700-9.300C.700 8.200 2.700 4.500 6.300 4.500c2.100 0 3.700 1.100 4.700 2.700h2c1-1.600 2.600-2.700 4.700-2.700 3.600 0 5.600 3.700 4 7.200C19.500 16.400 12 21 12 21z" /></svg>
          ))}
        </span>
        <b className="gd-game-score" key={score}>{score}</b>
        <span className="gd-game-best">Рекорд: {best}</span>
      </div>

      <div className="gd-game">
        <canvas ref={ref} onPointerDown={(e) => { e.preventDefault(); drop(); }} />
        {phase !== "play" && (
          <div className="gd-game-panel">
            {phase === "over" ? (
              <>
                <span className="gd-game-cap">{record ? "Новый рекорд!" : "Башня упала"}</span>
                <b className="gd-game-final">{score}</b>
                <span className="gd-game-cap">{place <= 3 ? `Ты на ${place} месте недели` : `Место в рейтинге недели: ${place}`}</span>
              </>
            ) : (
              <>
                <b className="gd-game-title">Башня торта</b>
                <span className="gd-game-cap">Нажимай, когда корж над башней</span>
              </>
            )}
            {tries > 0 ? (
              <button className="gd-btn" onClick={start}>{phase === "over" ? "Ещё раз" : "Играть"}<small>жизней: {tries}</small></button>
            ) : (
              <>
                <span className="gd-game-cap">Жизни закончились. Завтра будет ещё 3, а с покупкой — прямо сейчас.</span>
                <button className="gd-btn orange" onClick={onBuy}>Покупка в магазине<small>демо: +2 жизни</small></button>
              </>
            )}
          </div>
        )}
      </div>

      <div className="gd-card" style={{ marginTop: 14 }}>
        <div className="gd-row"><h3>Рейтинг недели</h3><span className="gd-sub">до воскресенья</span></div>
        {board.slice(0, Math.max(5, place)).map((r, i) => (
          <div key={r.name} className={`gd-rank${r.me ? " me" : ""}`}>
            <i className={i < 3 ? `p${i + 1}` : ""}>{i + 1}</i>
            <span>{r.name}</span>
            {i < 3 && <em>{PRIZES[i]}</em>}
            <b>{r.pts}</b>
          </div>
        ))}
      </div>
    </>
  );
}
