"use client";

// Draws the board of «Три в ряд» on two canvases: a still one (cells, jam, crates, chocolate — touched only when they
// change) and a live one (pieces and effects). Rules that keep it smooth on a cheap phone:
//  - every picture is scaled ONCE to the exact pixels it will have (`cut`), nothing is resampled, blurred or shadowed later;
//  - no React and no DOM work while the board moves, no objects created per frame except new particles;
//  - when nothing moves nothing is drawn; when the phone is slow the live canvas drops its resolution by itself.

import { TICK, isBlock, type Board, type Ev, type Piece, type Power } from "./engine";
import { CHOCO, CRATE, ICE, JAM } from "./levels";
import type { Sound } from "./sound";

export const ATLAS = "/site/app/igra/m3/atlas.webp?v=9";
/** Cells of the atlas, 200 px each, six in a row. */
export const SPRITE: Record<string, number> = { strawberry: 0, vatrushka: 1, cloud: 2, norwegian: 3, croissant: 4, pistachio: 5, oreshek: 18, tiramisu: 19, banana: 20, roll: 21, cheesecake: 22, cinnabon: 23, napoleon: 24, rocketH: 6, bomb: 7, plane: 8, donut: 9, pin: 10, star: 11, crate: 12, crate2: 13, choco: 14, choco2: 15, ice: 16, jam: 17 };
const A = 200;
/** The atlas: six pictures in a row, this many rows. */
export const ATLAS_ROWS = 5;
export const goalSprite = (key: number, goods: string[]) => (key === JAM ? "jam" : key === ICE ? "ice" : key === CRATE ? "crate" : key === CHOCO ? "choco" : goods[key]);
/** The crumbs a piece breaks into. */
const COLORS: Record<string, string> = { strawberry: "#ff3b30", roll: "#ff7f9e", vatrushka: "#ffb84d", croissant: "#ffb84d", oreshek: "#ffc45a", tiramisu: "#b9743f", cloud: "#f3eefc", norwegian: "#ffd34d", banana: "#ffe27a", cheesecake: "#f59324", napoleon: "#f3c06a", pistachio: "#a6d84a", cinnabon: "#a6d84a" };
const WOOD = "#e2932e", COCOA = "#8a4a26", FROST = "#cfeaff", RED = "#e3163c", GOLD = "#ffd84a";

type Pic = HTMLCanvasElement;
interface Ghost { x: number; y: number; tx: number; ty: number; kind: number; t: number; r: number; c: number; merge: boolean }
interface Flyer { pic: Pic; x: number; y: number; mx: number; my: number; tx: number; ty: number; t: number; d: number; index: number }
interface Bit { pic: Pic; x: number; y: number; vx: number; vy: number; g: number; a: number; va: number; s: number; t: number; d: number }
interface Rocket { x: number; y: number; dx: number; dy: number; t: number }
interface Ring { x: number; y: number; r: number; t: number; d: number; glow: boolean }
interface Plane { x: number; y: number; tx: number; ty: number; t: number; d: number; carry: Power | null; side: number }
interface Bolt { x: number; y: number; tx: number; ty: number; t: number; wait: number }
interface Word { pic: Pic; x: number; y: number; t: number }

const newCanvas = (w: number, h: number) => {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
};
const outCubic = (q: number) => 1 - Math.pow(1 - q, 3);
const inOut = (q: number) => (q < 0.5 ? 2 * q * q : 1 - Math.pow(-2 * q + 2, 2) / 2);
const outBack = (q: number) => 1 + 2.4 * Math.pow(q - 1, 3) + 1.4 * Math.pow(q - 1, 2);

let atlas: Promise<HTMLImageElement> | null = null;
export function loadAtlas() {
  atlas ??= new Promise<HTMLImageElement>((ok, no) => {
    const img = new Image();
    img.onload = () => ok(img);
    img.onerror = () => {
      atlas = null;
      no(new Error("atlas"));
    };
    img.src = ATLAS;
  });
  return atlas;
}

export interface Hooks {
  moves: (n: number) => void;
  /** One of a goal's things reached the counter. */
  goal: (index: number) => void;
  /** Where the counter stands, in the canvas's own CSS pixels. */
  goalAt: (index: number) => { x: number; y: number };
  score: (n: number) => void;
  /** The board came to rest after a move. */
  rest: () => void;
  moved: () => void;
  buzz: (strong: boolean) => void;
}

export class View {
  /** Cell size and the board's corner, CSS pixels. */
  s = 40;
  bx = 0;
  by = 0;
  selected: [number, number] | null = null;
  helper: "pin" | "rocket" | "bomb" | null = null;
  hint: { a: [number, number]; b: [number, number]; tap?: boolean } | null = null;
  showHand = false;
  frames: number[] = [];
  private g: CanvasRenderingContext2D;
  private b: CanvasRenderingContext2D;
  private dpr: number;
  private w = 0;
  private h = 0;
  private pics: Record<string, Pic> = {};
  private bits: Bit[] = [];
  private ghosts: Ghost[] = [];
  private flyers: Flyer[] = [];
  private rockets: Rocket[] = [];
  private rings: Ring[] = [];
  private planes: Plane[] = [];
  private bolts: Bolt[] = [];
  private words: Word[] = [];
  private pins: { x: number; y: number; t: number }[] = [];
  private shake = 0;
  private raf = 0;
  private last = 0;
  private acc = 0;
  private clock = 0;
  private idleFor = 0;
  private wasQuiet = true;
  private wish: { a: [number, number]; b: [number, number]; until: number } | null = null;
  private slow = 0;
  private tooSlow = false;
  private skipped = 0;
  private shownScore = -1;
  private first: number[] = [];
  private alive = true;

  constructor(
    private live: HTMLCanvasElement,
    private still: HTMLCanvasElement,
    private img: HTMLImageElement,
    public board: Board,
    private sound: Sound,
    private hooks: Hooks,
  ) {
    this.g = live.getContext("2d")!;
    this.b = still.getContext("2d")!;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    for (let c = 0; c < board.cols; c++) this.first[c] = Math.max(0, board.cells.findIndex((row) => row[c].on));
    board.emit = (e) => this.on(e);
  }

  /** Lays the board out in the free rectangle (CSS pixels of the canvas) and prepares every picture at its final size. */
  layout(w: number, h: number, area: { x: number; y: number; w: number; h: number }) {
    this.w = w;
    this.h = h;
    this.s = Math.floor(Math.min((area.w - 12) / this.board.cols, (area.h - 12) / this.board.rows, 58));
    this.bx = Math.round(area.x + (area.w - this.s * this.board.cols) / 2);
    this.by = Math.round(area.y + (area.h - this.s * this.board.rows) / 2);
    this.prepare();
  }
  private prepare() {
    const { dpr, s } = this;
    for (const c of [this.live, this.still]) {
      c.width = Math.round(this.w * dpr);
      c.height = Math.round(this.h * dpr);
    }
    const cut = (name: string, size: number, turn = 0) => {
      const px = Math.round(size * dpr);
      const out = newCanvas(px, px);
      const g = out.getContext("2d")!;
      g.imageSmoothingQuality = "high";
      const i = SPRITE[name];
      g.translate(px / 2, px / 2);
      g.rotate(turn);
      // down in halves: one big step leaves a phone's canvas with ragged edges
      let src: HTMLCanvasElement = newCanvas(A, A);
      src.getContext("2d")!.drawImage(this.img, (i % 6) * A, Math.floor(i / 6) * A, A, A, 0, 0, A, A);
      while (src.width / 2 > px * 1.15) {
        const half = newCanvas(src.width / 2, src.height / 2);
        half.getContext("2d")!.drawImage(src, 0, 0, half.width, half.height);
        src = half;
      }
      g.drawImage(src, -px / 2, -px / 2, px, px);
      return out;
    };
    const p = s * 0.95;
    this.board.level.goods.forEach((k, i) => {
      this.pics[`k${i}`] = cut(k, p);
      this.pics[`f${i}`] = cut(k, s * 0.8);
    });
    for (const k of ["rocketH", "bomb", "plane", "donut"]) this.pics[k] = cut(k, s * 1.02);
    this.pics.rocketV = cut("rocketH", s * 1.02, -Math.PI / 2);
    this.pics.pin = cut("pin", s * 1.7);
    this.pics.ice = cut("ice", s * 0.99);
    for (const k of ["crate", "crate2", "choco", "choco2", "jam"]) this.pics[k] = cut(k, s * (k === "jam" ? 1.04 : 0.99));
    this.pics.fjam = cut("jam", s * 0.6);
    this.pics.fice = cut("ice", s * 0.6);
    this.pics.fcrate = cut("crate", s * 0.6);
    this.pics.fchoco = cut("choco", s * 0.6);
    const glow = (name: string, color: string, size: number) => {
      const px = Math.round(size * dpr);
      const out = newCanvas(px, px);
      const g = out.getContext("2d")!;
      const f = g.createRadialGradient(px / 2, px / 2, 0, px / 2, px / 2, px / 2);
      f.addColorStop(0, color);
      f.addColorStop(0.35, color.replace(/[\d.]+\)$/, "0.45)"));
      f.addColorStop(1, color.replace(/[\d.]+\)$/, "0)"));
      g.fillStyle = f;
      g.fillRect(0, 0, px, px);
      this.pics[name] = out;
    };
    glow("glow", "rgba(255,240,180,1)", s * 1.9);
    glow("halo", "rgba(255,226,120,0.9)", s * 1.5);
    glow("blaze", "rgba(255,190,80,1)", s * 5);
    // a chip: a small glossy crumb of each colour
    const chip = (name: string, color: string) => {
      const px = Math.round(s * 0.26 * dpr);
      const out = newCanvas(px, px);
      const g = out.getContext("2d")!;
      g.fillStyle = color;
      g.beginPath();
      g.moveTo(px * 0.18, px * 0.3);
      g.quadraticCurveTo(px * 0.5, -px * 0.02, px * 0.86, px * 0.26);
      g.quadraticCurveTo(px * 1.04, px * 0.66, px * 0.66, px * 0.92);
      g.quadraticCurveTo(px * 0.2, px * 1.02, px * 0.08, px * 0.66);
      g.fill();
      g.fillStyle = "rgba(255,255,255,0.65)";
      g.beginPath();
      g.ellipse(px * 0.4, px * 0.33, px * 0.17, px * 0.1, -0.5, 0, 7);
      g.fill();
      this.pics[name] = out;
    };
    this.board.level.goods.forEach((k, i) => chip(`c${i}`, COLORS[k]));
    chip("wood", WOOD);
    chip("cocoa", COCOA);
    chip("frost", FROST);
    chip("red", RED);
    chip("gold", GOLD);
    // a ring of light
    {
      const px = Math.round(s * 3 * dpr);
      const out = newCanvas(px, px);
      const g = out.getContext("2d")!;
      const f = g.createRadialGradient(px / 2, px / 2, px * 0.3, px / 2, px / 2, px / 2);
      f.addColorStop(0, "rgba(255,255,255,0)");
      f.addColorStop(0.62, "rgba(255,246,210,0.9)");
      f.addColorStop(0.8, "rgba(255,220,130,0.5)");
      f.addColorStop(1, "rgba(255,220,130,0)");
      g.fillStyle = f;
      g.fillRect(0, 0, px, px);
      this.pics.ring = out;
    }
    // the tail of a rocket
    {
      const w = Math.round(s * 3.2 * dpr), h = Math.round(s * 0.62 * dpr);
      const out = newCanvas(w, h);
      const g = out.getContext("2d")!;
      const f = g.createLinearGradient(0, 0, w, 0);
      f.addColorStop(0, "rgba(255,200,90,0)");
      f.addColorStop(0.7, "rgba(255,226,140,0.75)");
      f.addColorStop(1, "rgba(255,255,255,1)");
      g.fillStyle = f;
      g.beginPath();
      g.moveTo(0, h / 2);
      g.quadraticCurveTo(w * 0.7, 0, w, h * 0.12);
      g.lineTo(w, h * 0.88);
      g.quadraticCurveTo(w * 0.7, h, 0, h / 2);
      g.fill();
      this.pics.tail = out;
    }
    this.paint();
  }

  /** The still canvas: the board's shape, then jam, crates and chocolate. */
  private paint() {
    const { b: g, s, dpr, board } = this;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, this.still.width, this.still.height);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const each = (f: (x: number, y: number, r: number, c: number) => void) => {
      for (let r = 0; r < board.rows; r++) for (let c = 0; c < board.cols; c++) if (board.cells[r][c].on) f(this.bx + c * s, this.by + r * s, r, c);
    };
    const plate = (color: string, out: number, radius: number, down = 0) => {
      g.fillStyle = color;
      g.beginPath();
      each((x, y) => g.roundRect ? g.roundRect(x - out, y - out + down, s + out * 2, s + out * 2, radius) : g.rect(x - out, y - out + down, s + out * 2, s + out * 2));
      g.fill();
    };
    plate("rgba(70,26,10,0.45)", 7, 15, 5);
    plate("#f7c65a", 6, 14);
    plate("#fff0c4", 4, 12);
    plate("#5a2c3e", 1.5, 10);
    each((x, y, r, c) => {
      g.fillStyle = (r + c) % 2 ? "#693548" : "#74405294";
      g.beginPath();
      if (g.roundRect) g.roundRect(x + 1, y + 1, s - 2, s - 2, 9);
      else g.rect(x + 1, y + 1, s - 2, s - 2);
      g.fill();
    });
    for (let r = 0; r < board.rows; r++) for (let c = 0; c < board.cols; c++) this.paintCell(r, c, false);
  }
  private paintCell(r: number, c: number, wipe = true) {
    const { b: g, s, board } = this;
    const cell = board.cells[r][c];
    if (!cell.on) return;
    const x = this.bx + c * s, y = this.by + r * s;
    if (wipe) {
      g.fillStyle = "#5a2c3e";
      g.fillRect(x - 0.5, y - 0.5, s + 1, s + 1);
      g.fillStyle = (r + c) % 2 ? "#693548" : "#74405294";
      g.beginPath();
      if (g.roundRect) g.roundRect(x + 1, y + 1, s - 2, s - 2, 9);
      else g.rect(x + 1, y + 1, s - 2, s - 2);
      g.fill();
    }
    const put = (name: string, alpha = 1) => {
      const pic = this.pics[name];
      const w = pic.width / this.dpr;
      g.globalAlpha = alpha;
      g.drawImage(pic, x + (s - w) / 2, y + (s - w) / 2, w, w);
      g.globalAlpha = 1;
    };
    if (cell.jam > 0) put("jam", cell.jam > 1 ? 1 : 0.62);
    if (cell.crate > 0) put(cell.crate > 1 ? "crate" : "crate2");
    if (cell.choco > 0) put(cell.choco > 1 ? "choco" : "choco2");
  }

  /* ── what happened on the board ── */

  private cx(c: number) {
    return this.bx + (c + 0.5) * this.s;
  }
  private cy(r: number) {
    return this.by + (r + 0.5) * this.s;
  }
  private burst(pic: string, x: number, y: number, n: number, power = 1) {
    if (this.bits.length > 240) n = Math.ceil(n / 3);
    if (this.bits.length > 380) return;
    const s = this.s;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = (2.2 + Math.random() * 4.2) * s * power;
      this.bits.push({ pic: this.pics[pic], x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 2.4 * s, g: 15 * s, a: a * 3, va: (Math.random() - 0.5) * 14, s: 0.6 + Math.random() * 0.7, t: 0, d: 0.42 + Math.random() * 0.3 });
    }
  }
  private say(text: string, size = 38) {
    const face = getComputedStyle(this.live).fontFamily, probe = newCanvas(4, 4).getContext("2d")!;
    let px = size * this.dpr;
    const wide = (lines: string[]) => ((probe.font = `900 ${px}px ${face}`), Math.max(...lines.map((l) => probe.measureText(l).width)) + px);
    // never wider than the screen, the jump of the first moment included: two lines first, smaller letters after that
    const room = (this.w * this.dpr - 16 * this.dpr) / 1.12;
    let lines = [text];
    if (wide(lines) > room && text.includes(" ")) lines = [text.slice(0, text.lastIndexOf(" ")), text.slice(text.lastIndexOf(" ") + 1)];
    px = Math.min(px, (px * room) / wide(lines));
    const w = wide(lines), step = px * 1.08, font = `900 ${px}px ${face}`;
    const pic = newCanvas(w, px * 1.7 + step * (lines.length - 1));
    const g = pic.getContext("2d")!;
    g.font = font;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.lineJoin = "round";
    g.lineWidth = px * 0.3;
    g.strokeStyle = "#b3261a";
    lines.forEach((l, i) => g.strokeText(l, w / 2, px * 0.92 + i * step));
    g.lineWidth = px * 0.14;
    g.strokeStyle = "#ffffff";
    lines.forEach((l, i) => g.strokeText(l, w / 2, px * 0.85 + i * step));
    lines.forEach((l, i) => {
      const f = g.createLinearGradient(0, px * 0.4 + i * step, 0, px * 1.3 + i * step);
      f.addColorStop(0, "#ffe14d");
      f.addColorStop(1, "#ff8a00");
      g.fillStyle = f;
      g.fillText(l, w / 2, px * 0.85 + i * step);
    });
    this.words = [{ pic, x: this.bx + (this.board.cols * this.s) / 2, y: this.by + this.board.rows * this.s * 0.4, t: 0 }];
  }
  praise(text: string) {
    this.say(text, 42);
  }

  private on(e: Ev) {
    const s = this.s;
    switch (e.t) {
      case "pop": {
        const x = this.bx + (e.x + 0.5) * s, y = this.by + (e.y + 0.5) * s;
        this.ghosts.push({ x, y, tx: x, ty: y, kind: e.kind, t: 0, r: e.r, c: e.c, merge: false });
        this.burst(`c${e.kind}`, x, y, 5);
        break;
      }
      case "goal": {
        const pic = e.key >= 0 ? this.pics[`f${e.key}`] : this.pics[`f${goalSprite(e.key, this.board.level.goods)}`];
        const x = this.cx(e.c), y = this.cy(e.r), to = this.hooks.goalAt(e.index);
        if (e.key >= 0) this.ghosts = this.ghosts.filter((q) => !(q.t === 0 && q.r === e.r && q.c === e.c));
        const far = Math.hypot(to.x - x, to.y - y);
        this.flyers.push({ pic, x, y, mx: x + (Math.random() - 0.5) * s * 3, my: y + s * (0.8 + Math.random() * 0.8), tx: to.x, ty: to.y, t: -Math.min(0.24, this.flyers.length * 0.022), d: 0.42 + far * 0.00055, index: e.index });
        break;
      }
      case "made":
        for (const [r, c] of e.from) {
          const q = this.ghosts.find((x) => x.t === 0 && x.r === r && x.c === c);
          if (q) {
            q.merge = true;
            q.tx = this.cx(e.c);
            q.ty = this.cy(e.r);
          }
        }
        this.rings.push({ x: this.cx(e.c), y: this.cy(e.r), r: 0.55, t: 0, d: 0.34, glow: true });
        this.sound.play("made", 0.8);
        break;
      case "rocket":
        for (const k of [-1, 1]) this.rockets.push({ x: this.cx(e.c), y: this.cy(e.r), dx: e.dir === "h" ? k : 0, dy: e.dir === "v" ? k : 0, t: 0 });
        this.sound.play("rocket", 0.8);
        this.hooks.buzz(false);
        break;
      case "bomb": {
        const x = this.cx(e.c), y = this.cy(e.r);
        this.rings.push({ x, y, r: e.radius * 0.95 + 0.6, t: 0, d: 0.42, glow: true });
        this.rings.push({ x, y, r: e.radius * 0.6 + 0.4, t: -0.05, d: 0.36, glow: false });
        this.burst("gold", x, y, 14, 1.7);
        this.burst("cocoa", x, y, 10, 1.4);
        this.shake = Math.max(this.shake, e.radius > 3 ? 1 : 0.62);
        this.sound.play("bomb");
        this.hooks.buzz(true);
        break;
      }
      case "plane":
        this.planes.push({ x: this.cx(e.c), y: this.cy(e.r), tx: this.cx(e.tc), ty: this.cy(e.tr), t: 0, d: e.time, carry: e.carry, side: e.tc >= e.c ? -1 : 1 });
        this.sound.play("plane", 0.7);
        break;
      case "zap": {
        const step = Math.min(0.05, 0.6 / Math.max(1, e.targets.length));
        e.targets.forEach(([r, c], i) => this.bolts.push({ x: this.cx(e.c), y: this.cy(e.r), tx: this.cx(c), ty: this.cy(r), t: 0, wait: 0.06 + i * step }));
        this.rings.push({ x: this.cx(e.c), y: this.cy(e.r), r: 1.4, t: 0, d: 0.7, glow: true });
        this.sound.play("zap");
        break;
      }
      case "wave":
        this.rings.push({ x: this.cx(e.c), y: this.cy(e.r), r: 0.9, t: 0, d: 0.3, glow: false });
        break;
      case "crate":
        this.paintCell(e.r, e.c);
        this.burst("wood", this.cx(e.c), this.cy(e.r), e.left ? 5 : 11);
        this.sound.play("crate", 0.9, 0.92 + Math.random() * 0.2);
        break;
      case "choco":
        this.paintCell(e.r, e.c);
        this.burst("cocoa", this.cx(e.c), this.cy(e.r), e.left ? 5 : 11);
        this.sound.play("choco", 0.9, 0.92 + Math.random() * 0.2);
        break;
      case "grow":
        this.paintCell(e.r, e.c);
        this.rings.push({ x: this.cx(e.c), y: this.cy(e.r), r: 0.7, t: 0, d: 0.3, glow: false });
        this.burst("cocoa", this.cx(e.c), this.cy(e.r), 8);
        this.sound.play("jam", 0.9, 0.7);
        break;
      case "ice":
        this.burst("frost", this.cx(e.c), this.cy(e.r), 9);
        this.sound.play("ice", 0.9, 0.95 + Math.random() * 0.15);
        break;
      case "jam":
        this.paintCell(e.r, e.c);
        this.burst("red", this.cx(e.c), this.cy(e.r), 4);
        this.sound.play("jam", 0.5, 0.95 + Math.random() * 0.2);
        break;
      case "match":
        this.sound.pop(e.chain);
        if (e.chain >= 3) this.say(e.chain >= 7 ? "Пальчики оближешь!" : e.chain >= 5 ? "Объедение!" : e.chain === 4 ? "Очень вкусно!" : "Вкусно!");
        break;
      case "swap":
        this.sound.play("swap", 0.6);
        this.hooks.moved();
        break;
      case "nope":
        this.sound.play("nope", 0.7);
        break;
      case "land":
        this.sound.play("land", Math.min(0.5, 0.12 * e.n));
        break;
      case "moves":
        this.hooks.moves(e.n);
        break;
      case "shuffle":
        this.say("Перемешали!", 34);
        break;
    }
  }

  /* ── touch ── */

  cellAt(x: number, y: number): [number, number] | null {
    const c = Math.floor((x - this.bx) / this.s), r = Math.floor((y - this.by) / this.s);
    return this.board.inside(r, c) ? [r, c] : null;
  }
  private stir() {
    this.idleFor = 0;
    this.hint = null;
    this.showHand = false;
  }
  /** Returns true when a helper was spent. */
  tap(at: [number, number]): boolean {
    this.stir();
    const [r, c] = at;
    if (this.helper) {
      if (this.board.cells[r][c].on && this.board.help(this.helper, r, c)) {
        if (this.helper === "pin") this.pins.push({ x: this.cx(c), y: this.cy(r), t: 0 });
        this.helper = null;
        this.hooks.moved();
        return true;
      }
      return false;
    }
    if (this.selected) {
      const [r0, c0] = this.selected;
      this.selected = null;
      if (Math.abs(r - r0) + Math.abs(c - c0) === 1) {
        this.drag([r0, c0], [r, c]);
        return false;
      }
    }
    if (this.board.tap(r, c)) {
      this.hooks.moved();
      return false;
    }
    if (this.board.canMove(r, c)) {
      this.selected = [r, c];
      this.sound.play("tap", 0.6);
    }
    return false;
  }
  drag(a: [number, number], b: [number, number]) {
    this.stir();
    this.selected = null;
    // a piece that has not landed yet: the wish is kept for a moment and done as soon as it stands
    if (!this.board.swap(...a, ...b)) this.wish = { a, b, until: this.clock + 0.32 };
  }

  /* ── the loop ── */

  start() {
    this.last = performance.now();
    const loop = (now: number) => {
      if (!this.alive) return;
      this.raf = requestAnimationFrame(loop);
      this.frame(now);
    };
    this.raf = requestAnimationFrame(loop);
    document.addEventListener("visibilitychange", this.back);
  }
  private back = () => {
    this.last = performance.now();
    this.acc = 0;
  };
  stop() {
    this.alive = false;
    cancelAnimationFrame(this.raf);
    document.removeEventListener("visibilitychange", this.back);
  }

  private frame(now: number) {
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    if (this.frames.length < 4000) this.frames.push(dt * 1000);
    // a phone that cannot keep up draws the live layer with fewer pixels rather than fewer frames
    // (the pictures are cut anew only once the board has come to rest: doing it mid-explosion would itself be a stutter)
    if (!this.wasQuiet) {
      this.slow = this.slow * 0.94 + (dt > 0.024 ? 1 : 0) * 0.06;
      if (this.slow > 0.55) this.tooSlow = true;
    } else if (this.tooSlow && this.idleFor > 0.15) {
      this.tooSlow = false;
      this.slow = 0;
      if (this.dpr > 1.5) {
        this.dpr = Math.max(1.5, this.dpr - 0.5);
        this.prepare();
      }
    }
    this.acc += dt;
    let n = 0;
    while (this.acc >= TICK && n++ < 5) {
      this.board.step();
      this.acc -= TICK;
    }
    if (n >= 5) this.acc = 0;
    this.clock += dt;
    if (this.wish) {
      if (this.clock > this.wish.until) this.wish = null;
      else if (this.board.swap(...this.wish.a, ...this.wish.b)) this.wish = null;
    }
    const quiet = this.board.quiet;
    if (quiet && !this.wasQuiet) this.hooks.rest();
    this.wasQuiet = quiet;
    if (this.board.score !== this.shownScore) {
      this.shownScore = this.board.score;
      this.hooks.score(this.shownScore);
    }
    this.idleFor += quiet ? dt : -this.idleFor;
    if (this.board.open && !this.hint && !this.helper && this.idleFor > (this.showHand ? 0.5 : 5)) this.hint = this.board.findMove();
    const busy = !quiet || this.bits.length || this.ghosts.length || this.flyers.length || this.rockets.length || this.rings.length || this.planes.length || this.bolts.length || this.words.length || this.pins.length || this.shake > 0;
    // at rest only the power-ups breathe: every third frame is plenty and the phone stays cool
    if (!busy && !this.hint && !this.selected && this.idleFor > 0.4 && this.skipped++ % 3) return;
    this.draw(dt);
  }

  private pic(name: string, x: number, y: number, sx = 1, sy = sx, turn = 0, alpha = 1) {
    const g = this.g, p = this.pics[name], w = p.width, h = p.height, d = this.dpr;
    g.globalAlpha = alpha;
    if (turn) {
      const cos = Math.cos(turn), sin = Math.sin(turn);
      g.setTransform(cos * sx, sin * sx, -sin * sy, cos * sy, (x + this.ox) * d, (y + this.oy) * d);
      g.drawImage(p, -w / 2, -h / 2);
      g.setTransform(1, 0, 0, 1, 0, 0);
    } else if (sx === 1 && sy === 1) g.drawImage(p, Math.round((x + this.ox) * d - w / 2), Math.round((y + this.oy) * d - h / 2));
    else g.drawImage(p, (x + this.ox) * d - (w * sx) / 2, (y + this.oy) * d - (h * sy) / 2, w * sx, h * sy);
  }
  private ox = 0;
  private oy = 0;

  private draw(dt: number) {
    const { g, board } = this;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    g.clearRect(0, 0, this.live.width, this.live.height);
    this.shake = Math.max(0, this.shake - dt * 2.6);
    this.ox = this.shake > 0 ? Math.sin(this.clock * 78) * this.shake * this.shake * 7 : 0;
    this.oy = this.shake > 0 ? Math.cos(this.clock * 63) * this.shake * this.shake * 7 : 0;
    this.still.style.transform = this.shake > 0 ? `translate3d(${this.ox}px,${this.oy}px,0)` : "none";

    for (let r = 0; r < board.rows; r++) {
      const row = board.at[r];
      for (let c = 0; c < board.cols; c++) {
        const p = row[c];
        if (p) this.piece(p);
      }
    }
    for (let r = 0; r < board.rows; r++)
      for (let c = 0; c < board.cols; c++) {
        const ice = board.cells[r][c].ice;
        if (ice > 0) {
          this.pic("ice", this.cx(c), this.cy(r));
          if (ice > 1) this.pic("ice", this.cx(c), this.cy(r));
        }
      }
    if (this.helper) this.aim();
    this.effects(dt);
    if (this.showHand && this.hint) this.hand();
    g.globalAlpha = 1;
  }

  private piece(p: Piece) {
    const s = this.s;
    let x = p.x, y = p.y, sx = 1, sy = 1, turn = 0, lift = 0;
    if (p.state === "swap" || p.state === "back") {
      const q = Math.min(1, (p.t + this.acc) / 0.15);
      if (p.state === "swap") {
        const e = inOut(q);
        x = p.sx + (p.c - p.sx) * e;
        y = p.sy + (p.r - p.sy) * e;
      } else {
        // there and back: the neighbour it was pushed at is in `twin`
        const full = Math.min(1, (p.t + this.acc) / 0.3), k = Math.sin(Math.PI * full) * 0.42, d = this.push(p);
        x = p.c + d[1] * k;
        y = p.r + d[0] * k;
      }
      sx = sy = 1 + Math.sin(Math.PI * q) * 0.1;
    } else if (p.state === "fall") {
      y = Math.min(p.r, p.y + p.vy * this.acc);
      const k = Math.min(1, p.vy / 23);
      sy = 1 + k * 0.1;
      sx = 1 - k * 0.07;
    } else if (p.land < 0.42) {
      const k = Math.min(1, p.sx / 16) * 0.2 * Math.exp(-p.land * 9) * Math.cos(p.land * 26);
      sy = 1 - k;
      sx = 1 + k * 0.8;
      lift = (k * s) / 2;
    }
    if (p.born < 0.36) {
      const q = p.born / 0.36;
      const k = p.pow ? outBack(q) : outCubic(q);
      sx *= 0.3 + 0.7 * k;
      sy *= 0.3 + 0.7 * k;
    }
    const sel = this.selected && this.selected[0] === p.r && this.selected[1] === p.c;
    if (sel) {
      const k = 1.06 + Math.sin(this.clock * 9) * 0.05;
      sx *= k;
      sy *= k;
      turn = Math.sin(this.clock * 9) * 0.06;
    }
    const h = this.hint;
    if (h && !this.showHand && p.state === "idle") {
      const mine = h.a[0] === p.r && h.a[1] === p.c, other = h.b[0] === p.r && h.b[1] === p.c;
      if (mine || other) {
        const k = Math.max(0, Math.sin(this.clock * 4.4)) * 0.11;
        if (h.tap) {
          sx *= 1 + k;
          sy *= 1 + k;
        } else if (mine) {
          x += (h.b[1] - h.a[1]) * k;
          y += (h.b[0] - h.a[0]) * k;
        } else {
          x += (h.a[1] - h.b[1]) * k;
          y += (h.a[0] - h.b[0]) * k;
        }
      }
    }
    const px = this.bx + (x + 0.5) * s, py = this.by + (y + 0.5) * s + lift;
    // a new piece slides out from under the board's upper edge
    const top = this.first[p.c];
    if (y < top) {
      const hidden = top - y;
      if (hidden >= 1) return;
      const pic = this.pics[p.pow ?? `k${p.kind}`], g = this.g, d = this.dpr;
      const w = pic.width * sx, hh = pic.height * sy, y0 = (py + this.oy) * d - hh / 2, edge = (this.by + top * s + this.oy) * d, cut = Math.max(0, edge - y0);
      if (cut >= hh) return;
      g.globalAlpha = 1;
      g.drawImage(pic, 0, cut / sy, pic.width, pic.height - cut / sy, (px + this.ox) * d - w / 2, y0 + cut, w, hh - cut);
      return;
    }
    if (p.pow) {
      const breath = 0.72 + Math.sin(this.clock * 3.2 + p.id) * 0.2;
      this.pic("halo", px, py, 1, 1, 0, breath);
      if (p.pow === "donut") turn += this.clock * 0.9;
      else if (p.pow === "plane") turn += Math.sin(this.clock * 2.6 + p.id) * 0.08;
      else if (p.pow === "bomb") {
        const k = 1 + Math.sin(this.clock * 4 + p.id) * 0.025;
        sx *= k;
        sy *= k;
      }
      this.pic(p.pow, px, py, sx, sy, turn);
      return;
    }
    this.pic(`k${p.kind}`, px, py, sx, sy, turn);
  }
  /** The direction a refused swap was pushed in. */
  private push(p: Piece): [number, number] {
    for (const [y, x] of [[0, 1], [0, -1], [1, 0], [-1, 0]] as [number, number][]) {
      const q = this.board.get(p.r + y, p.c + x);
      if (q && q.state === "back" && Math.abs(q.t - p.t) < 0.001) return [y, x];
    }
    return [0, 0];
  }

  private effects(dt: number) {
    const { g, s } = this;
    const keep = <T,>(list: T[], f: (x: T) => boolean) => {
      let k = 0;
      for (let i = 0; i < list.length; i++) if (f(list[i])) list[k++] = list[i];
      list.length = k;
    };
    keep(this.ghosts, (q) => {
      q.t += dt;
      const k = q.t / (q.merge ? 0.15 : 0.17);
      if (k >= 1) return false;
      if (q.merge) this.pic(`k${q.kind}`, q.x + (q.tx - q.x) * k * k, q.y + (q.ty - q.y) * k * k, 1 - k * 0.35);
      else this.pic(`k${q.kind}`, q.x, q.y, k < 0.35 ? 1 + k * 0.5 : 1.18 * (1 - (k - 0.35) / 0.65));
      return true;
    });
    keep(this.bolts, (q) => {
      q.t += dt;
      const k = (q.t - q.wait) / 0.34;
      if (k < 0) return true;
      if (k >= 1) return false;
      const d = this.dpr, far = Math.min(1, k * 4);
      const x = q.x + (q.tx - q.x) * far, y = q.y + (q.ty - q.y) * far;
      g.globalAlpha = 1 - k;
      g.lineCap = "round";
      for (const [w, color] of [[s * 0.2, "rgba(255,120,220,0.55)"], [s * 0.08, "#ffffff"]] as [number, string][]) {
        g.strokeStyle = color;
        g.lineWidth = w * d;
        g.beginPath();
        g.moveTo(q.x * d, q.y * d);
        const nx = -(y - q.y) * 0.08 * Math.sin(this.clock * 40), ny = (x - q.x) * 0.08 * Math.sin(this.clock * 40);
        g.quadraticCurveTo(((q.x + x) / 2 + nx) * d, ((q.y + y) / 2 + ny) * d, x * d, y * d);
        g.stroke();
      }
      if (far >= 1) this.pic("glow", q.tx, q.ty, 1.1 - k * 0.4, undefined, 0, 1 - k);
      return true;
    });
    g.globalCompositeOperation = "lighter";
    keep(this.rings, (q) => {
      q.t += dt;
      if (q.t < 0) return true;
      const k = q.t / q.d;
      if (k >= 1) return false;
      const e = outCubic(k);
      if (q.glow) this.pic("blaze", q.x, q.y, (q.r / 2.2) * (0.5 + e * 0.6), undefined, 0, (1 - k) * 0.85);
      this.pic("ring", q.x, q.y, (q.r / 1.1) * (0.25 + e * 0.85), undefined, 0, 1 - k);
      return true;
    });
    keep(this.rockets, (q) => {
      q.t += dt;
      const go = (q.t / 0.034) * s, x = q.x + q.dx * go, y = q.y + q.dy * go;
      if (x < -s * 3 || y < -s * 3 || x > this.w + s * 3 || y > this.h + s * 3) return false;
      const turn = q.dx > 0 ? 0 : q.dx < 0 ? Math.PI : q.dy > 0 ? Math.PI / 2 : -Math.PI / 2;
      const len = Math.min(1, go / (s * 1.6));
      this.pic("tail", x - q.dx * s * 1.7 * len, y - q.dy * s * 1.7 * len, len, 1, turn);
      if (this.bits.length < 200 && Math.random() < 0.6) this.burst("gold", x - q.dx * s, y - q.dy * s, 1, 0.5);
      return true;
    });
    g.globalCompositeOperation = "source-over";
    for (const q of this.rockets) {
      const go = (q.t / 0.034) * s;
      this.pic("rocketH", q.x + q.dx * go, q.y + q.dy * go, 1.05, 1.05, q.dx > 0 ? 0.0001 : q.dx < 0 ? Math.PI : q.dy > 0 ? Math.PI / 2 : -Math.PI / 2);
    }
    keep(this.bits, (q) => {
      q.t += dt;
      const k = q.t / q.d;
      if (k >= 1) return false;
      q.vy += q.g * dt;
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      const p = q.pic, w = p.width * q.s * (1 - k * 0.6), d = this.dpr;
      g.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1;
      g.drawImage(p, q.x * d - w / 2, q.y * d - w / 2, w, w);
      return true;
    });
    keep(this.planes, (q) => {
      q.t += dt;
      const k = Math.min(1, q.t / q.d);
      if (k >= 1) return false;
      const e = inOut(k), len = Math.hypot(q.tx - q.x, q.ty - q.y) || 1;
      const at = (v: number): [number, number] => {
        const bow = Math.sin(Math.PI * v) * (s * 1.4 + len * 0.22);
        const nx = (-(q.ty - q.y) / len) * q.side, ny = ((q.tx - q.x) / len) * q.side;
        return [q.x + (q.tx - q.x) * v + nx * bow, q.y + (q.ty - q.y) * v + ny * bow - Math.sin(Math.PI * v) * s * 0.7];
      };
      const [x, y] = at(e), [x2, y2] = at(Math.min(1, e + 0.02));
      const size = 1.05 + Math.sin(Math.PI * k) * 0.45;
      if (q.carry) this.pic(q.carry, x, y + s * 0.34, 0.72);
      this.pic("plane", x, y, size, size, Math.atan2(y2 - y, x2 - x) + Math.PI / 4 + 0.0001);
      if (this.bits.length < 200 && Math.random() < 0.35) this.burst("frost", x, y, 1, 0.25);
      return true;
    });
    keep(this.pins, (q) => {
      q.t += dt;
      const k = q.t / 0.42;
      if (k >= 1) return false;
      const turn = k < 0.42 ? -0.9 + k * 0.4 : -0.75 + Math.min(1, (k - 0.42) / 0.12) * 1.3;
      this.pic("pin", q.x + s * 0.5, q.y - s * 0.5, 1, 1, turn, k > 0.8 ? (1 - k) / 0.2 : 1);
      return true;
    });
    keep(this.flyers, (q) => {
      q.t += dt;
      const k = Math.max(0, q.t / q.d);
      if (k >= 1) {
        this.hooks.goal(q.index);
        this.sound.play("goal", 0.7, 0.96 + Math.random() * 0.1);
        this.burst("gold", q.tx, q.ty, 3, 0.45);
        return false;
      }
      const e = k * k * (3 - 2 * k), a = (1 - e) * (1 - e), b2 = 2 * e * (1 - e), c = e * e;
      const x = q.x * a + q.mx * b2 + q.tx * c, y = q.y * a + q.my * b2 + q.ty * c, d = this.dpr;
      const w = q.pic.width * (1.15 - e * 0.5);
      g.globalAlpha = 1;
      g.drawImage(q.pic, x * d - w / 2, y * d - w / 2, w, w);
      return true;
    });
    keep(this.words, (q) => {
      q.t += dt;
      if (q.t > 1.05) return false;
      const k = q.t < 0.22 ? outBack(q.t / 0.22) : 1, d = this.dpr, w = q.pic.width * k, h = q.pic.height * k;
      g.globalAlpha = q.t > 0.75 ? (1.05 - q.t) / 0.3 : 1;
      g.drawImage(q.pic, q.x * d - w / 2, (q.y - q.t * 24) * d - h / 2, w, h);
      return true;
    });
  }

  private aim() {
    const g = this.g, d = this.dpr;
    g.globalAlpha = 0.5 + Math.sin(this.clock * 6) * 0.25;
    g.strokeStyle = "#ffe14d";
    g.lineWidth = 4 * d;
    g.strokeRect((this.bx - 3) * d, (this.by - 3) * d, (this.s * this.board.cols + 6) * d, (this.s * this.board.rows + 6) * d);
  }
  /** The first lesson: a fingertip shows the move. */
  private hand() {
    const h = this.hint!, g = this.g, d = this.dpr, s = this.s;
    const q = (this.clock * 0.75) % 1, k = q < 0.2 ? 0 : q < 0.65 ? inOut((q - 0.2) / 0.45) : 1;
    const x = this.cx(h.a[1]) + (h.b[1] - h.a[1]) * s * k, y = this.cy(h.a[0]) + (h.b[0] - h.a[0]) * s * k;
    this.pic("ring", x, y, 0.42, undefined, 0, 0.9);
    g.globalAlpha = q > 0.85 ? (1 - q) / 0.15 : 1;
    g.fillStyle = "#fff";
    g.strokeStyle = "#5a2c3e";
    g.lineWidth = 3 * d;
    g.beginPath();
    const u = s * 0.017 * d, X = x * d, Y = y * d;
    // a pointing hand, drawn from its fingertip
    g.moveTo(X - 9 * u, Y + 8 * u);
    g.quadraticCurveTo(X - 9 * u, Y - 4 * u, X, Y - 4 * u);
    g.quadraticCurveTo(X + 9 * u, Y - 4 * u, X + 9 * u, Y + 8 * u);
    g.lineTo(X + 9 * u, Y + 30 * u);
    g.quadraticCurveTo(X + 42 * u, Y + 30 * u, X + 42 * u, Y + 48 * u);
    g.quadraticCurveTo(X + 42 * u, Y + 82 * u, X + 14 * u, Y + 84 * u);
    g.quadraticCurveTo(X - 8 * u, Y + 84 * u, X - 26 * u, Y + 52 * u);
    g.quadraticCurveTo(X - 28 * u, Y + 42 * u, X - 18 * u, Y + 42 * u);
    g.lineTo(X - 9 * u, Y + 48 * u);
    g.closePath();
    g.fill();
    g.stroke();
  }
  get blocks() {
    return this.board.cells.some((row) => row.some(isBlock));
  }
}
