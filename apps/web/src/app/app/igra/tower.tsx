"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Fx } from "./fx";
import { Pic } from "./m3/level";
import { ATLAS_CELL, loadAtlas, SPRITE } from "./m3/view";
import { wordPic } from "./m3/word";

// «Башня торта»: a moving cake layer is dropped on the tower; what hangs over is cut off, so the tower gets narrower, and a
// layer that misses ends the game. The layers are drawn pictures of cakes (m3/layers.webp, tools/bake-art/tower-layers.py):
// a cut shows the very place of the cake it went through. One canvas, a time-based loop, no React work per frame; every
// layer is painted ONCE into a picture of its own and only moved after that.

/** A bar per row in layers.webp, bottom flat. The order alternates light and dark ones. */
const KINDS = 8, ORDER = [7, 0, 6, 2, 1, 4, 3, 5];
const CRUMBS = [["#5a2c1c", "#d3123c", "#fff1dc"], ["#eaa23c", "#fff4dc", "#f7c774"], ["#8fb52a", "#fff4e0", "#b30f3a"], ["#f3c13f", "#fff6e6", "#a3122c"], ["#5a2c1c", "#ffe07a", "#fff1dc"], ["#5c2a18", "#f0d9ae", "#dca45a"], ["#ff8fa8", "#fff2dc", "#e6352f"], ["#f7dd92", "#c46a12", "#a9763a"]];
type Layer = { x: number; w: number; c: number; /** Where in the whole cake this piece was cut from. */ off: number; pic: HTMLCanvasElement | null };
type Piece = Layer & { y: number; vx: number; vy: number; r: number; vr: number };
type Spark = { x: number; y: number; vx: number; vy: number; life: number; full: number; c: string; size: number; star: boolean };
type Pop = { pic: HTMLCanvasElement; y: number; t: number };
type Game = {
  phase: "idle" | "play" | "over";
  w: number; h: number; dpr: number; full: number; lh: number; step: number;
  stack: Layer[]; cur: (Layer & { dir: number }) | null;
  pieces: Piece[]; sparks: Spark[]; pops: Pop[]; cam: number; zoom: number; combo: number; t: number; land: number; glow: number; shake: number;
  /** Seconds since the tower was finished; below zero = not finished. */ party: number;
};
/** The layer hangs this much over the tower. */
const GAP = 15, FALL = 0.075, FLOOR = 88;

/** Invented names: a picture of how the week's rating would look. */
const RIVALS = [["Алихан", 31], ["Дана", 27], ["Мирас", 24], ["Аружан", 21], ["Тимур", 18], ["Айша", 15], ["Санжар", 12]] as const;
const PRIZES = ["Торт", "Круассан", "Самса"];

let art: Promise<{ layers: HTMLImageElement; atlas: HTMLImageElement }> | null = null;
export function loadTower() {
  art ??= Promise.all([
    new Promise<HTMLImageElement>((ok, no) => {
      const img = new Image();
      img.onload = () => ok(img);
      img.onerror = () => { art = null; no(new Error("layers")); };
      img.src = "/site/app/igra/m3/layers.webp?v=1";
    }),
    loadAtlas(),
  ]).then(([layers, atlas]) => ({ layers, atlas }));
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
  constructor(img: { layers: HTMLImageElement; atlas: HTMLImageElement }, private G: Game) {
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
  /** One piece of a cake: the whole ends are round, a cut is straight and shows its edge. */
  piece(c: number, off: number, w: number) {
    const { dpr, full, lh } = this.G, out = canvas(w * dpr, lh * dpr), g = out.getContext("2d")!;
    const left = off < 0.5, right = off + w > full - 0.5, W = out.width, H = out.height, r = lh * 0.14 * dpr, k = 1.5 * dpr;
    g.beginPath();
    g.roundRect(0, 0, W, H, [left ? r : k, right ? r : k, right ? r : k, left ? r : k]);
    g.clip();
    g.drawImage(this.bars[ORDER[c % KINDS]], -off * dpr, 0);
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

/** `goal`: the tower as one of the game's levels — it stands in the bakery, starts at once and ends at the last star.
    Without it (the owner's preview on live data) the old rules: lives and a rating. */
export const TOWER_STARS = [5, 9, 13] as const;
export function Tower({ fx, tries, best, onStart, onScore, onBuy, goal, free = false, scene, pace = 1, paused = false }: {
  /** For fun: no stars and no last floor, the record is what one plays for. */ free?: boolean; /** Where the tower stands, a picture. */ scene?: string;
  goal?: (layers: number) => void; /** How fast the layers move against the usual. */ pace?: number; paused?: boolean; fx: Fx; tries: number; best: number; onStart: () => void; onScore: (score: number) => void; onBuy: () => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const back = useRef<HTMLDivElement>(null);
  const paint = useRef<Paint | null>(null);
  const game = useRef<Game>({ phase: "idle", w: 0, h: 0, dpr: 1, full: 180, lh: 40, step: 36, stack: [], cur: null, pieces: [], sparks: [], pops: [], cam: 0, zoom: 1, combo: 0, t: 0, land: 9, glow: 0, shake: 0, party: -1 });
  const [phase, setPhase] = useState<"idle" | "play" | "over">("idle");
  const [score, setScore] = useState(0);
  const [record, setRecord] = useState(false);
  const [ready, setReady] = useState(false);
  const live = useRef({ fx, best, onScore, goal, free, pace, paused });
  live.current = { fx, best, onScore, goal, free, pace, paused };

  const make = (c: number, off: number, x: number, w: number): Layer => ({ c, off, x, w, pic: paint.current?.piece(c, off, w) ?? null });
  const spawn = (G: Game) => {
    const top = G.stack[G.stack.length - 1], n = G.stack.length;
    const dir = n % 2 ? 1 : -1;
    G.cur = { ...make(n, (G.full - top.w) / 2, dir > 0 ? -top.w * 0.35 : G.w - top.w * 0.65, top.w), dir };
  };
  const start = useCallback(() => {
    const G = game.current;
    if (!paint.current) return;
    Object.assign(G, { phase: "play", stack: [make(0, 0, (G.w - G.full) / 2, G.full)], pieces: [], sparks: [], pops: [], cam: 0, zoom: 1, combo: 0, land: 9, glow: 0, shake: 0, party: -1 });
    spawn(G);
    setScore(0); setRecord(false); setPhase("play");
    live.current.fx.tap();
    onStart();
  }, [onStart]);

  const crumbs = (G: Game, c: number, x: number, w: number, y: number, n: number) => {
    const colors = CRUMBS[ORDER[c % KINDS]];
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
  const drop = useCallback(() => {
    const G = game.current, c = G.cur;
    if (G.phase !== "play" || !c || live.current.paused) return;
    const top = G.stack[G.stack.length - 1], n = G.stack.length;
    /** World heights are counted up from the plate; the piece's own top. */
    const y = G.h - FLOOR - n * G.step - G.lh;
    const left = Math.max(c.x, top.x), right = Math.min(c.x + c.w, top.x + top.w), over = right - left;
    /** The end of a tower that has won: a berry on top, the camera steps back to show all of it. */
    const party = () => {
      G.cur = null; G.phase = "over"; G.party = 0;
      live.current.fx.big();
      const reached = G.stack.length - 1;
      setTimeout(() => live.current.goal?.(reached), 2100);
    };
    if (over <= 4) {
      G.pieces.push({ ...c, y: y - GAP, vx: c.dir * 90, vy: 0, r: 0, vr: c.dir * 2.4 });
      G.cur = null; G.phase = "over"; G.shake = 0.35;
      live.current.fx.fail();
      if (live.current.goal) {
        if (n - 1 >= TOWER_STARS[0]) setTimeout(party, 650);
        else setTimeout(() => live.current.goal!(n - 1), 1000);
        return;
      }
      const isRecord = n - 1 > live.current.best;
      live.current.onScore(n - 1);
      setTimeout(() => { setRecord(isRecord); setPhase("over"); if (isRecord && n - 1 > 0) live.current.fx.big(); }, 750);
      return;
    }
    if (Math.abs(c.x - top.x) <= Math.max(6, G.w * 0.02)) {
      G.combo++;
      const w = G.combo >= 3 ? Math.min(G.full, top.w + 8) : top.w;
      const x = Math.max(0, top.x - (w - top.w) / 2);
      G.stack.push(make(c.c, (G.full - w) / 2, x, w));
      G.glow = 1;
      shine(G, x + w / 2, y + G.lh, w, 14);
      const face = getComputedStyle(ref.current!).fontFamily;
      G.pops = [{ pic: wordPic([G.combo > 1 ? `Идеально ×${G.combo}` : "Идеально!"], 30 * G.dpr, face), y: y - 58, t: 0 }];
      live.current.fx.hit(G.combo);
    } else {
      G.combo = 0;
      G.stack.push(make(c.c, c.off + left - c.x, left, over));
      const cutLeft = c.x < top.x, w = c.w - over;
      G.pieces.push({ ...make(c.c, cutLeft ? c.off : c.off + right - c.x, cutLeft ? c.x : right, w), y, vx: cutLeft ? -62 : 62, vy: -40, r: 0, vr: cutLeft ? -2.6 : 2.6 });
      crumbs(G, c.c, left, over, y + G.lh, 10);
      live.current.fx.hit(0);
    }
    G.land = 0;
    setScore(n);
    if (live.current.goal) live.current.onScore(n);
    if (live.current.goal && !live.current.free && n >= TOWER_STARS[2]) {
      G.cur = null; G.phase = "over";
      setTimeout(party, 420);
      return;
    }
    spawn(G);
  }, []);
  // a level starts by itself once the pictures are here and the canvas has its size
  const level = !!goal;
  useEffect(() => {
    if (!level || !ready) return;
    const id = requestAnimationFrame(start);
    return () => cancelAnimationFrame(id);
  }, [level, ready, start]);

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
      if (G.phase === "idle") G.stack = [make(0, 0, (G.w - G.full) / 2, G.full)];
      else for (const l of [...G.stack, ...(G.cur ? [G.cur] : [])]) l.pic = paint.current.piece(l.c, l.off, l.w);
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
    let raf = 0, last = performance.now(), told = -1;

    const frame = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.034);
      last = now;
      G.t += dt;
      const n = G.stack.length;
      // The layer speeds up with every floor; from the 12th it also changes pace, so timing cannot be learned by heart.
      if (G.phase === "play" && G.cur && !live.current.paused) {
        const c = G.cur;
        const speed = Math.min(170 + n * 13, 560) * (G.w / 360) * live.current.pace * (n >= 12 ? 1 + 0.22 * Math.sin(G.t * 2.7) : 1);
        c.x += c.dir * speed * dt;
        const lo = -c.w * 0.35, hi = G.w - c.w * 0.65;
        if (c.x < lo) { c.x = lo; c.dir = 1; } else if (c.x > hi) { c.x = hi; c.dir = -1; }
      }
      for (const p of G.pieces) { p.vy += 1500 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vr * dt; }
      G.pieces = G.pieces.filter((p) => p.y < G.h + 400);
      for (const s of G.sparks) { s.vy += (s.star ? 160 : 620) * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt; }
      G.sparks = G.sparks.filter((s) => s.life > 0);
      for (const p of G.pops) p.t += dt;
      G.pops = G.pops.filter((p) => p.t < 0.95);
      G.land += dt;
      G.glow = Math.max(0, G.glow - dt * 2.2);
      G.shake = Math.max(0, G.shake - dt);
      const tall = FLOOR + n * G.step + G.lh * 1.6;
      if (G.party >= 0) {
        const was = G.party;
        G.party += dt;
        if (was < 0.42 && G.party >= 0.42) shine(G, G.stack[n - 1].x + G.stack[n - 1].w / 2, G.h - FLOOR - n * G.step - G.lh * 0.8, G.stack[n - 1].w, 26, 1.7);
      }
      const ease = Math.min(1, dt * (G.party >= 0 ? 5 : 6));
      G.zoom += ((G.party > 0.5 ? Math.min(1, (G.h * 0.96) / tall) : 1) - G.zoom) * ease;
      G.cam += ((G.party > 0.5 ? 0 : Math.max(0, FLOOR + n * G.step - G.h * 0.56)) - G.cam) * ease;
      if (back.current && Math.abs(G.cam - told) > 0.3) {
        told = G.cam;
        back.current.style.transform = `translate3d(0,${Math.min(110, G.cam * 0.3)}px,0)`;
      }

      const d = G.dpr;
      g.setTransform(d, 0, 0, d, 0, 0);
      if (live.current.goal) g.clearRect(0, 0, G.w, G.h);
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
        const put = (l: Layer, bottom: number, sy = 1) => {
          if (!l.pic) return;
          const w = l.w * (1 + (1 - sy) * 0.22), h = G.lh * sy;
          g.drawImage(l.pic, l.x - (w - l.w) / 2, bottom - h, w, h);
        };
        /** Where a cake lies on another: a soft shadow under its edge. */
        const under = (l: Layer, below: Layer, y: number, a: number) => {
          const x0 = Math.max(l.x - 4, below.x + 1), x1 = Math.min(l.x + l.w + 4, below.x + below.w - 1);
          if (x1 <= x0) return;
          g.globalAlpha = a;
          g.drawImage(P.dark, x0, y - 2, x1 - x0, 10);
          g.globalAlpha = 1;
        };
        for (let i = 0; i < n; i++) {
          const bottom = floor - i * G.step;
          if (bottom + G.cam < -20 || bottom + G.cam - G.lh > G.h + 20) continue;
          const l = G.stack[i], last = i === n - 1 && i > 0;
          if (i > 0) under(l, G.stack[i - 1], bottom, 0.5);
          if (last && G.land < FALL) put(l, bottom - GAP * (1 - (G.land / FALL) ** 2));
          else if (last && G.land < FALL + 0.26) {
            const k = (G.land - FALL) / 0.26;
            put(l, bottom, 1 - Math.sin(k * Math.PI * 2) * 0.17 * (1 - k));
          } else put(l, bottom);
          if (last && G.glow > 0) {
            g.strokeStyle = `rgba(255,226,110,${G.glow})`; g.lineWidth = 3 + (1 - G.glow) * 5;
            const o = (1 - G.glow) * 9;
            rounded(g, l.x - 2 - o, bottom - G.lh - 1 - o, l.w + 4 + o * 2, G.lh + 2 + o * 2, 9 + o); g.stroke();
          }
        }
        const T = G.stack[n - 1];
        if (G.cur && T) {
          // the shadow on the tower says where the layer would lie
          const c = G.cur, x0 = Math.max(c.x, T.x), x1 = Math.min(c.x + c.w, T.x + T.w);
          if (x1 > x0 && G.land > FALL) {
            const y = topY - (G.lh - G.step);
            g.globalAlpha = 0.42;
            g.drawImage(P.dark, x0, y, x1 - x0, 9);
            g.globalAlpha = 1;
          }
          const bottom = topY - GAP + Math.sin(G.t * 5) * 1.2;
          drawLifter(g, c.x, bottom - 1, c.w, c.dir);
          put(c, bottom);
        }
        if (T && G.party >= 0) {
          const k = Math.min(1, G.party / 0.42), b = P.berry.width / d, sq = G.party > 0.42 && G.party < 0.72 ? 1 - Math.sin(((G.party - 0.42) / 0.3) * Math.PI) * 0.22 : 1;
          const y = topY - (G.lh - G.step) + 5 - (1 - k * k) * 190;
          g.drawImage(P.berry, T.x + T.w / 2 - (b * (2 - sq)) / 2, y - b * 0.94 * sq, b * (2 - sq), b * sq);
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

  const last = TOWER_STARS[2] * 1.04;
  if (goal) return (
    <>
      <div className="tw-bg" ref={back} style={scene ? { backgroundImage: `url(${scene})`, backgroundPosition: "50% 0" } : undefined} />
      <div className="mx-hud">
        <span />
        <div className="tw-count"><b key={score}>{score}</b></div>
        <span />
      </div>
      {free ? <p className="tw-best" style={best ? undefined : { visibility: "hidden" }}>{score > best ? "Новый рекорд!" : `Рекорд: ${best}`}</p> : <div className="mx-bar">
        <i style={{ transform: `scaleX(${Math.min(1, score / last)})` }} />
        {TOWER_STARS.map((n) => <span key={n} className={score >= n ? "on" : ""} style={{ left: `${(n / last) * 100}%` }}><Pic name="star" size={24} /></span>)}
      </div>}
      <canvas className="tw-canvas" ref={ref} onPointerDown={(e) => { e.preventDefault(); drop(); }} />
      {ready && score === 0 && <p className="mx-say tw-say">Нажми, когда корж над башней</p>}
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
