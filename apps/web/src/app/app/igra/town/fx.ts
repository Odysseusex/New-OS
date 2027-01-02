import type { Camera } from "./camera";
import { rgba, type Painter } from "./paint";
import { BITS_FILE, art, bit, type Textures } from "./textures";

// Small short-lived things: smoke, dust, confetti, leaves, sparks, rings, flying tiles. One pool, no objects made per frame.

interface Mote {
  on: boolean; pic: string; x: number; y: number; vx: number; vy: number; g: number; drag: number;
  a: number; va: number; flip: number; size: number; grow: number; t: number; d: number;
  r: number; gr: number; b: number; al: number; own: number; glow: boolean; late: number; sway: number; flat: number; over: boolean;
}
export interface Flight { pic: string; file?: string; w: number; x0: number; y0: number; mx: number; my: number; x1: number; y1: number; t: number; d: number; spin: number; land?: () => void }

const CONFETTI: [number, number, number][] = [[1, 0.42, 0.3], [1, 0.78, 0.22], [0.25, 0.75, 0.72], [1, 0.98, 0.92], [0.96, 0.5, 0.7], [0.55, 0.82, 0.3]];
const MAX = 160;

export class Fx {
  private pool: Mote[] = Array.from({ length: MAX }, () => ({ on: false, pic: "", x: 0, y: 0, vx: 0, vy: 0, g: 0, drag: 1, a: 0, va: 0, flip: 0, size: 1, grow: 0, t: 0, d: 1, r: 1, gr: 1, b: 1, al: 1, own: 0, glow: false, late: 0, sway: 0, flat: 1, over: false }));
  private next = 0;
  flights: Flight[] = [];
  live = 0;
  constructor(private tex: Textures) {}

  spawn(pic: string, x: number, y: number, o: Partial<Mote>) {
    const m = this.pool[(this.next = (this.next + 1) % MAX)];
    Object.assign(m, { vx: 0, vy: 0, g: 0, drag: 1, a: 0, va: 0, flip: 0, size: 20, grow: 0, t: 0, d: 600, r: 1, gr: 1, b: 1, al: 1, own: 0, glow: false, late: 0, sway: 0, flat: 1, over: false }, o, { on: true, pic, x, y });
    return m;
  }
  smoke(x: number, y: number, big = 1) {
    const s = (11 + Math.random() * 6) * big;
    this.spawn("puff", x + (Math.random() - 0.5) * 3, y, { vx: 0.006 + Math.random() * 0.005, vy: -0.02 - Math.random() * 0.007, size: s, grow: 0.011 * big, d: 2600 + Math.random() * 900, al: 0.66, a: Math.random() * 6, va: (Math.random() - 0.5) * 0.0006, sway: 5 });
  }
  /** A ring of dust from under something that has just come down: half-width and half-height of its plot. */
  dust(x: number, y: number, hw: number, hh: number, n: number) {
    for (let k = 0; k < n; k++) {
      const a = ((k + Math.random() * 0.6) / n) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), f = 1 / (Math.abs(c) + Math.abs(s));
      this.spawn("dust", x + c * hw * f, y + s * hh * f, { vx: c * (0.05 + Math.random() * 0.04), vy: s * 0.03 - 0.012, drag: 0.9955, size: 18 + Math.random() * 12 + hw * 0.09, grow: 0.03, d: 460 + Math.random() * 300, al: 0.62, a: Math.random() * 6 });
    }
  }
  ring(x: number, y: number, size: number, rgb: [number, number, number] = [1, 0.96, 0.8], d = 480) {
    this.spawn("ring", x, y, { size, grow: size / d * 0.9, flat: 0.577, d, al: 0.9, r: rgb[0], gr: rgb[1], b: rgb[2], own: 1 });
  }
  sparks(x: number, y: number, n: number, far: number, rgb: [number, number, number] = [1, 0.86, 0.4]) {
    for (let k = 0; k < n; k++) {
      const a = Math.random() * Math.PI * 2, v = far * (0.4 + Math.random() * 0.6);
      this.spawn("spark", x, y, { vx: Math.cos(a) * v * 0.004, vy: Math.sin(a) * v * 0.003 - 0.03, drag: 0.996, g: 0.00005, size: 8 + Math.random() * 13, grow: -0.012, d: 500 + Math.random() * 400, r: rgb[0], gr: rgb[1], b: rgb[2], own: 1, glow: k % 2 === 0, va: 0.004, over: true });
    }
  }
  confetti(x: number, y: number, n = 46, power = 1) {
    for (let k = 0; k < n; k++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.9, v = (0.16 + Math.random() * 0.22) * power, c = CONFETTI[k % CONFETTI.length];
      this.spawn(k % 4 ? "paper" : "disc", x + (Math.random() - 0.5) * 20, y, { vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 0.00036, drag: 0.9965, a: Math.random() * 6, va: (Math.random() - 0.5) * 0.02, flip: 0.008 + Math.random() * 0.012, size: k % 4 ? 9 + Math.random() * 4 : 6, d: 1300 + Math.random() * 900, r: c[0], gr: c[1], b: c[2], sway: 8, own: 0.4, over: true, late: Math.random() * 90 });
    }
  }
  leaves(x: number, y: number, n: number, pic = "leaf") {
    for (let k = 0; k < n; k++) this.spawn(pic, x + (Math.random() - 0.5) * 40, y + (Math.random() - 0.5) * 26, { vx: (Math.random() - 0.5) * 0.03, vy: 0.012 + Math.random() * 0.02, g: 0.00001, a: Math.random() * 6, va: (Math.random() - 0.5) * 0.006, flip: 0.004, size: 9 + Math.random() * 4, d: 1100 + Math.random() * 800, sway: 11, over: true });
  }
  drops(x: number, y: number, n = 1, v = 1) {
    for (let k = 0; k < n; k++) this.spawn("drop", x, y, { vx: (Math.random() - 0.5) * 0.05 * v, vy: -0.10 * v - Math.random() * 0.03, g: 0.0003, size: 3.5 + Math.random() * 2, d: 620, al: 0.9, over: true });
  }
  /** Pictures that arc from one place to another (world px; `to` is asked every frame so it may stand still on the screen). */
  fly(f: Omit<Flight, "t">, late = 0) { this.flights.push({ ...f, t: -late }); }

  step(dt: number) {
    let live = 0;
    for (const m of this.pool) {
      if (!m.on) continue;
      if (m.late > 0) { m.late -= dt; live++; continue; }
      m.t += dt;
      if (m.t >= m.d) { m.on = false; continue; }
      live++;
      m.vy += m.g * dt;
      if (m.drag < 1) { const k = Math.pow(m.drag, dt); m.vx *= k; m.vy *= k; }
      m.x += m.vx * dt; m.y += m.vy * dt; m.a += m.va * dt;
      m.size = Math.max(0, m.size + m.grow * dt);
    }
    if (this.flights.length) {
      for (const f of this.flights) { f.t += dt; if (f.t >= f.d) { f.land?.(); f.t = Infinity; } }
      this.flights = this.flights.filter((f) => f.t !== Infinity);
    }
    this.live = live + this.flights.length;
  }
  draw(p: Painter, over: boolean) {
    const r = this.tex.region(BITS_FILE);
    if (!r) return;
    for (const m of this.pool) {
      if (!m.on || m.late > 0 || m.over !== over) continue;
      const b = bit[m.pic], q = m.t / m.d, al = m.al * Math.min(1, q * 9) * (q > 0.55 ? 1 - (q - 0.55) / 0.45 : 1);
      if (al <= 0.01 || m.size <= 0) continue;
      const h = m.size, w = (h * b[2]) / b[3] * (m.pic === "ring" ? 1 : 1), c = Math.cos(m.a), s = Math.sin(m.a), f = m.flip ? Math.cos(m.t * m.flip) : 1;
      const x = m.x + (m.sway ? Math.sin(m.t * 0.003 + m.size) * m.sway * q : 0), ax = c * w, ay = s * w * m.flat, bx = -s * h * f, by = c * h * f * m.flat;
      p.quad(r, b[0], b[1], b[2], b[3], x - (ax + bx) / 2, m.y - (ay + by) / 2, ax, ay, bx, by, rgba(m.r, m.gr, m.b, al, m.glow), m.own, 0, x, m.y);
    }
  }
  /** Flying pictures, above everything. */
  drawFlights(p: Painter, cam: Camera) {
    for (const f of this.flights) {
      if (f.t < 0) continue;
      const s = art[f.pic], r = this.tex.region(s ? s.file : f.file ?? BITS_FILE);
      if (!r) continue;
      const b = s ? [s.x ?? 0, s.y ?? 0, s.w, s.h] : f.file ? [0, 0, r.w, r.h] : bit[f.pic];
      const q = f.t / f.d, e = q * q * (3 - 2 * q), u = 1 - e, x = u * u * f.x0 + 2 * u * e * f.mx + e * e * f.x1, y = u * u * f.y0 + 2 * u * e * f.my + e * e * f.y1;
      const k = (f.w / cam.zoom) * (0.55 + Math.sin(Math.PI * Math.min(1, q * 1.15)) * 0.55), h = (k * b[3]) / b[2], a = f.spin * Math.sin(q * Math.PI), c = Math.cos(a), n = Math.sin(a);
      const ax = c * k, ay = n * k, bx = -n * h, by = c * h;
      p.quad(r, b[0], b[1], b[2], b[3], x - (ax + bx) / 2, y - (ay + by) / 2, ax, ay, bx, by, 0xffffffff, 1, 0, x, y);
    }
  }
}
