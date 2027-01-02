import { LO, Q, RES, type Land } from "./land";
import type { Frame, Painter } from "./paint";
import type { Region } from "./textures";
import { toI, toJ, toX, toY } from "./iso";

// The map for a phone without WebGL2: the same orders carried out on a plain canvas. The ground is painted in squares, a few
// milliseconds a frame, by a short copy of the shader; water, clouds and the morning circle stand still here.

const C = 320, K = 0.7, N = 256;
interface Chunk { pic: HTMLCanvasElement; old: boolean }
type Late = [CanvasImageSource, number, number, number, number, number, number, number, number, number, number, number, boolean];
const sm = (a: number, b: number, x: number) => { const t = x <= a ? 0 : x >= b ? 1 : (x - a) / (b - a); return t * t * (3 - 2 * t); };

export class Canvas2dPainter implements Painter {
  readonly kind = "2d";
  lost = false;
  dpr = 1.5;
  private g: CanvasRenderingContext2D;
  private tiles: Uint8ClampedArray[] = [];
  private l: Land | null = null;
  private chunks = new Map<string, Chunk>();
  private tinted = new Map<string, HTMLCanvasElement>();
  private ids = new WeakMap<Region, number>();
  private last = 0;
  private late: Late[] = [];
  private over = false;
  top() { this.over = true; }
  private f!: Frame;
  private k = 1; private ox = 0; private oy = 0;
  stat = { calls: 0, pics: 0 };
  constructor(readonly canvas: HTMLCanvasElement) { this.g = canvas.getContext("2d", { alpha: false })!; }
  resize(w: number, h: number, dpr: number) { this.dpr = dpr; this.canvas.width = Math.max(1, Math.round(w * dpr)); this.canvas.height = Math.max(1, Math.round(h * dpr)); }
  ground(pic: ImageBitmap | HTMLImageElement) {
    const c = document.createElement("canvas"); c.width = c.height = N;
    const g = c.getContext("2d", { willReadFrequently: true })!;
    this.tiles = Array.from({ length: 9 }, (_, k) => { g.drawImage(pic, 0, k * pic.width, pic.width, pic.width, 0, 0, N, N); return g.getImageData(0, 0, N, N).data; });
    c.width = c.height = 1;
    this.chunks.forEach((x) => (x.old = true));
  }
  land(l: Land) {
    this.l = l;
    const d = l.dirty;
    if (!d) return;
    l.dirty = null;
    if (d[2] - d[0] >= RES) { this.chunks.forEach((x) => (x.old = true)); return; }
    const i0 = LO + d[0] / Q, j0 = LO + d[1] / Q, i1 = LO + d[2] / Q, j1 = LO + d[3] / Q;
    this.chunks.forEach((x, id) => {
      const [cx, cy] = id.split(",").map(Number), pts = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([a, b]) => [toI((cx + a) * C, (cy + b) * C), toJ((cx + a) * C, (cy + b) * C)]);
      const a = pts.map((p) => p[0]), b = pts.map((p) => p[1]);
      if (Math.min(...a) < i1 && Math.max(...a) > i0 && Math.min(...b) < j1 && Math.max(...b) > j0) x.old = true;
    });
  }
  put(_f: string, pic: ImageBitmap | HTMLImageElement, _s: boolean, into: Region) { into.bmp = pic; return true; }

  private paint(cx: number, cy: number, c: HTMLCanvasElement) {
    const n = Math.round(C * K), g = c.getContext("2d")!, out = g.createImageData(n, n), o = out.data, { a: A, b: B } = this.l!, T = this.tiles;
    const s = (t: Uint8ClampedArray, u: number, v: number) => (((Math.floor(v * N) & (N - 1)) * N + (Math.floor(u * N) & (N - 1))) * 4);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const wx = cx * C + x / K, wy = cy * C + y / K, i = toI(wx, wy), j = toJ(wx, wy);
      const u = Math.min(RES - 2, Math.max(0, (i - LO) * Q - 0.5)), v = Math.min(RES - 2, Math.max(0, (j - LO) * Q - 0.5)), ui = u | 0, vi = v | 0, fu = u - ui, fv = v - vi, p = (vi * RES + ui) * 4;
      const lerp = (m: Uint8Array, k: number) => ((m[p + k] * (1 - fu) + m[p + 4 + k] * fu) * (1 - fv) + (m[p + RES * 4 + k] * (1 - fu) + m[p + RES * 4 + 4 + k] * fu) * fv) / 255;
      const nz = T[7][s(T[7], wx / 520, wy / 520) + 1] / 255 - 0.5, big = (T[7][s(T[7], wy / 1900 + 0.37, wx / 1900 + 0.37)] / 255 - 0.5) * 1.2, lawn = sm(0.38, 0.62, lerp(A, 2) + nz * 0.5);
      const q0 = s(T[0], wx / 330, wy / 330), q1 = s(T[1], wx / 380, wy / 380), sh = 1 + big * 0.18;
      let r = (T[1][q1] * (1 - lawn) + T[0][q0] * lawn) * sh, gg = (T[1][q1 + 1] * (1 - lawn) + T[0][q0 + 1] * lawn) * (1 + big * 0.1), b = (T[1][q1 + 2] * (1 - lawn) + T[0][q0 + 2] * lawn) * (1 + big * 0.1);
      const mix = (t: number, R: number, G: number, BB: number) => { r += (R - r) * t; gg += (G - gg) * t; b += (BB - b) * t; };
      const rj = j - 11.5, ra = Math.abs(rj);
      if (ra < 0.5) {
        const q = s(T[3], i / 2.2, j / 2.2), f = i * 3 - Math.floor(i * 3);
        mix(1 - sm(0.4, 0.5, ra + nz * 0.12), T[3][q] * 0.86, T[3][q + 1] * 0.84, T[3][q + 2] * 0.88);
        if (f > 0.18 && f < 0.58 && ra < 0.34) mix(1, 132, 84, 50);
        if (Math.abs(ra - 0.19) < 0.034) mix(1, 196, 194, 200);
      }
      const road = lerp(A, 0);
      if (road > 0.3) {
        const e0 = lerp(B, 0), e1 = lerp(B, 1), e2 = lerp(B, 2), e3 = lerp(B, 3), m = Math.max(0.001, e0 + e1 + e2 + e3), hard = 1 - e0 / m, lim = 0.55 - 0.05 * hard, e = road + nz * (0.16 - 0.125 * hard);
        const a0 = s(T[3], i / 2.6, j / 2.6), a1 = s(T[4], i / 2.5, j / 2.5), a2 = s(T[5], i, j), c3 = (z: number) => (e0 * T[3][a0 + z] + (e1 + e3) * T[4][a1 + z] + e2 * T[5][a2 + z]) / m, kb = (1 - sm(lim + 0.2, lim + 0.23, road)) * hard;
        r *= 1 - 0.25 * sm(lim - 0.26, lim, e); gg *= 1 - 0.25 * sm(lim - 0.26, lim, e); b *= 1 - 0.25 * sm(lim - 0.26, lim, e);
        mix(sm(lim - 0.06, lim + 0.06, e), c3(0) * (1 - kb) + 232 * kb, c3(1) * (1 - kb) + 218 * kb, c3(2) * (1 - kb) + 194 * kb);
      }
      const d = (lerp(A, 1) - 0.5) * 4;
      if (d > -0.95) {
        const q = s(T[8], wx / 300, wy / 300), e = d + nz * 0.16, w = s(T[6], wx / 360, (wy * 1.25) / 360), dp = 1.15 - 0.34 * sm(0.12, 1.25, e);
        mix(sm(-0.62, -0.46, d + nz * 0.42), T[8][q], T[8][q + 1] * 0.97, T[8][q + 2] * 0.9);
        mix(sm(-0.02, 0.035, e), T[6][w] * dp, T[6][w + 1] * dp, T[6][w + 2] * dp);
        if (Math.abs(e - 0.05) < 0.035) mix(0.6, 240, 250, 250);
      }
      const z = (y * n + x) * 4;
      o[z] = r; o[z + 1] = gg; o[z + 2] = b; o[z + 3] = 255;
    }
    c.width = c.height = n;
    g.putImageData(out, 0, 0);
  }
  begin(f: Frame) {
    const { g } = this, cam = f.cam;
    this.f = f; this.late.length = 0; this.over = false; this.stat.calls = this.stat.pics = 0;
    const k = (this.k = cam.zoom * this.dpr);
    this.ox = cam.cx * this.dpr - cam.x * k; this.oy = cam.cy * this.dpr - cam.y * k;
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = "source-over";
    g.fillStyle = "#79b83a"; g.fillRect(0, 0, this.canvas.width, this.canvas.height);
    if (!this.l || !this.tiles.length) return;
    const x0 = Math.floor(cam.toWorldX(0) / C), x1 = Math.floor(cam.toWorldX(cam.w) / C), y0 = Math.floor(cam.toWorldY(0) / C), y1 = Math.floor(cam.toWorldY(cam.h) / C), t0 = performance.now();
    for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) {
      const id = `${cx},${cy}`;
      let c = this.chunks.get(id);
      if ((!c || c.old) && performance.now() - t0 < 14) {
        c ??= { pic: document.createElement("canvas"), old: false };
        this.paint(cx, cy, c.pic); c.old = false;
        this.chunks.delete(id); this.chunks.set(id, c);
        if (this.chunks.size > 60) { const far = this.chunks.keys().next().value as string; const p = this.chunks.get(far)!; p.pic.width = p.pic.height = 1; this.chunks.delete(far); }
      }
      if (!c) continue;
      const a = Math.floor(cx * C * k + this.ox), b = Math.floor(cy * C * k + this.oy);
      g.drawImage(c.pic, a, b, Math.ceil((cx + 1) * C * k + this.ox) - a + 1, Math.ceil((cy + 1) * C * k + this.oy) - b + 1);
      this.stat.calls++;
    }
    if (f.own > 0.01) {
      // everything but the land one owns, as one shape with holes
      const path = new Path2D(), at = (i: number, j: number): [number, number] => [toX(i, j) * k + this.ox, toY(i, j) * k + this.oy];
      path.rect(0, 0, this.canvas.width, this.canvas.height);
      for (const p of this.l.plots) { const i = Math.floor(p / 10) * 4, j = (p % 10) * 4; [[i, j], [i + 4, j], [i + 4, j + 4], [i, j + 4]].forEach(([a, b], n) => (n ? path.lineTo(...at(a, b)) : path.moveTo(...at(a, b)))); path.closePath(); }
      g.globalAlpha = f.own; g.fillStyle = "rgba(20,40,50,.13)"; g.fill(path, "evenodd"); g.globalAlpha = 1;
    }
  }
  private tint(r: Region, sx: number, sy: number, sw: number, sh: number, rgb: number): HTMLCanvasElement {
    let own = this.ids.get(r);
    if (!own) this.ids.set(r, (own = ++this.last));
    const id = `${own}:${sx},${sy}:${rgb}`;
    let c = this.tinted.get(id);
    if (!c) {
      if (this.tinted.size > 160) { this.tinted.forEach((x) => (x.width = 1)); this.tinted.clear(); }
      c = document.createElement("canvas"); c.width = sw; c.height = sh;
      const g = c.getContext("2d")!;
      g.drawImage(r.bmp!, sx, sy, sw, sh, 0, 0, sw, sh);
      g.globalCompositeOperation = "multiply"; g.fillStyle = `rgb(${rgb & 255},${(rgb >> 8) & 255},${(rgb >> 16) & 255})`; g.fillRect(0, 0, sw, sh);
      g.globalCompositeOperation = "destination-in"; g.drawImage(r.bmp!, sx, sy, sw, sh, 0, 0, sw, sh);
      this.tinted.set(id, c);
    }
    return c;
  }
  quad(r: Region, sx: number, sy: number, sw: number, sh: number, x: number, y: number, ax: number, ay: number, bx: number, by: number, col: number, own: number) {
    if (!r.bmp) return;
    const glow = col >>> 24 === 0, R = col & 255, G = (col >> 8) & 255, B = (col >> 16) & 255, a = glow ? Math.max(R, G, B) / 255 : (col >>> 24) / 255;
    if (a < 0.01) return;
    // colours are rounded to sixteen steps, so that fading smoke does not fill the memory with its shades
    const q = (v: number) => Math.min(255, Math.round((v / a) / 17) * 17), rgb = q(R) | (q(G) << 8) | (q(B) << 16);
    let pic: CanvasImageSource = r.bmp, px = sx, py = sy;
    if (rgb !== 0xffffff) { pic = this.tint(r, sx, sy, sw, sh, rgb); px = py = 0; }
    const o: Late = [pic, px, py, sw, sh, x, y, ax, ay, bx, by, a, glow];
    if (own > 0.5 || this.over) this.late.push(o); else this.lay(o);
  }
  private lay([pic, sx, sy, sw, sh, x, y, ax, ay, bx, by, a, glow]: Late) {
    const { g, k } = this;
    g.setTransform((ax * k) / sw, (ay * k) / sw, (bx * k) / sh, (by * k) / sh, x * k + this.ox, y * k + this.oy);
    g.globalAlpha = a; g.globalCompositeOperation = glow ? "lighter" : "source-over";
    g.drawImage(pic, sx, sy, sw, sh, 0, 0, sw, sh);
    this.stat.calls++; this.stat.pics++;
  }
  end() {
    const { g } = this, { mul, add } = this.f.awake, c = (v: number) => Math.round(Math.min(1, v) * 255);
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1;
    if (mul.some((v) => v < 0.98)) { g.globalCompositeOperation = "multiply"; g.fillStyle = `rgb(${c(mul[0])},${c(mul[1])},${c(mul[2])})`; g.fillRect(0, 0, this.canvas.width, this.canvas.height); }
    if (add.some((v) => v > 0.004)) { g.globalCompositeOperation = "lighter"; g.fillStyle = `rgb(${c(add[0])},${c(add[1])},${c(add[2])})`; g.fillRect(0, 0, this.canvas.width, this.canvas.height); }
    for (const o of this.late) this.lay(o);
  }
  free() { this.chunks.forEach((x) => (x.pic.width = 1)); this.tinted.forEach((x) => (x.width = 1)); this.chunks.clear(); this.tinted.clear(); this.canvas.width = this.canvas.height = 1; }
}
