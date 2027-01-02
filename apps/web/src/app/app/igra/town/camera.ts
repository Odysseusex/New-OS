import { toI, toJ, toX, toY } from "./iso";
import { SIZE, TH, TW } from "./types";

export const ZOOM_MAX = 1;
const EDGE = 2.5; // the middle of the view stays this many cells inside the world

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const ease = (q: number) => (q < 0.5 ? 4 * q * q * q : 1 - Math.pow(-2 * q + 2, 3) / 2);

/** What the eye looks at: a world point in the middle of the free part of the screen. */
export class Camera {
  x = toX(22.3, 21.6);
  y = toY(22.3, 21.6);
  zoom = 0.53;
  min = 0.42;
  w = 1;
  h = 1;
  /** Parts of the screen covered by the frame round the map. */
  top = 0;
  bottom = 0;
  /** Changed since the last look at it. */
  moved = true;
  private vx = 0;
  private vy = 0;
  private fly: { x0: number; y0: number; z0: number; x: number; y: number; z: number; t: number; d: number; done: () => void } | null = null;

  resize(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.min = clamp(Math.max(0.42, h / (SIZE * TH * 1.36), w / (SIZE * TW * 0.9)), 0.36, 0.8);
    this.zoom = clamp(this.zoom, this.min, ZOOM_MAX);
    this.moved = true;
  }
  get cx() { return this.w / 2; }
  get cy() { return this.top + (this.h - this.top - this.bottom) / 2; }
  toWorldX(sx: number) { return this.x + (sx - this.cx) / this.zoom; }
  toWorldY(sy: number) { return this.y + (sy - this.cy) / this.zoom; }
  toScreenX(x: number) { return (x - this.x) * this.zoom + this.cx; }
  toScreenY(y: number) { return (y - this.y) * this.zoom + this.cy; }

  /** How far the middle is outside, in cells. */
  private over(x: number, y: number): [number, number] {
    const i = toI(x, y), j = toJ(x, y);
    return [i - clamp(i, EDGE, SIZE - EDGE), j - clamp(j, EDGE, SIZE - EDGE)];
  }
  /** One finger has moved by so many screen px. Beyond the edge the land gets heavy. */
  pan(dx: number, dy: number) {
    this.stop();
    const nx = this.x - dx / this.zoom, ny = this.y - dy / this.zoom;
    const [a, b] = this.over(nx, ny), far = Math.hypot(a, b);
    const k = far > 0 ? Math.max(0.12, 0.55 / (1 + far * 0.5)) : 1;
    this.x += (nx - this.x) * k;
    this.y += (ny - this.y) * k;
    this.moved = true;
  }
  fling(vx: number, vy: number) {
    const v = Math.hypot(vx, vy), k = v > 3.2 ? 3.2 / v : 1;
    if (v < 0.06) return;
    this.vx = (-vx * k) / this.zoom;
    this.vy = (-vy * k) / this.zoom;
  }
  /** Two fingers: the world point under their middle stays under it. */
  pinch(sx: number, sy: number, scale: number, dx: number, dy: number) {
    this.stop();
    const wx = this.toWorldX(sx - dx), wy = this.toWorldY(sy - dy);
    let z = this.zoom * scale;
    if (z > ZOOM_MAX && scale > 1) z = this.zoom * (1 + (scale - 1) * Math.max(0, 1 - (z - ZOOM_MAX) / 0.22) * 0.5);
    if (z < this.min && scale < 1) z = this.zoom * (1 + (scale - 1) * Math.max(0, 1 - (this.min - z) / 0.1) * 0.5);
    this.zoom = z;
    this.x = wx - (sx - this.cx) / z;
    this.y = wy - (sy - this.cy) / z;
    this.moved = true;
  }
  stop() {
    this.vx = this.vy = 0;
    if (this.fly) { const f = this.fly; this.fly = null; f.done(); }
  }
  flyTo(x: number, y: number, zoom = this.zoom, ms = 600): Promise<void> {
    this.stop();
    return new Promise((done) => {
      if (ms <= 0) { this.x = x; this.y = y; this.zoom = zoom; this.moved = true; done(); return; }
      this.fly = { x0: this.x, y0: this.y, z0: this.zoom, x, y, z: clamp(zoom, this.min, ZOOM_MAX), t: 0, d: ms, done };
    });
  }
  /** A carried thing near the edge of the screen: the map glides, the nearer the faster. Returns world px moved. */
  glide(sx: number, sy: number, dt: number): [number, number] {
    const B = 54, V = 0.62;
    const k = (v: number, a: number, b: number) => (v < a + B ? -Math.pow(clamp((a + B - v) / B, 0, 1), 1.4) : v > b - B ? Math.pow(clamp((v - b + B) / B, 0, 1), 1.4) : 0);
    let dx = (k(sx, 0, this.w) * V * dt) / this.zoom, dy = (k(sy, this.top, this.h - this.bottom) * V * dt) / this.zoom;
    if (!dx && !dy) return [0, 0];
    const [a, b] = this.over(this.x + dx, this.y + dy);
    if (a || b) { const x = this.x + dx - toX(a, b), y = this.y + dy - toY(a, b); dx = x - this.x; dy = y - this.y; }
    this.x += dx;
    this.y += dy;
    this.moved = true;
    return [dx, dy];
  }
  /** Returns true while it moves by itself. `held` = a finger is on the map. */
  step(dt: number, held: boolean): boolean {
    const f = this.fly;
    if (f) {
      f.t += dt;
      const q = ease(Math.min(1, f.t / f.d));
      // zoom is felt as a ratio, so it runs along a ratio
      this.zoom = f.z0 * Math.pow(f.z / f.z0, q);
      this.x = f.x0 + (f.x - f.x0) * q;
      this.y = f.y0 + (f.y - f.y0) * q;
      this.moved = true;
      if (f.t >= f.d) { this.fly = null; f.done(); }
      return true;
    }
    if (held) return false;
    let live = false;
    if (this.vx || this.vy) {
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      const [a, b] = this.over(this.x, this.y);
      const k = Math.pow(a || b ? 0.985 : 0.9968, dt);
      this.vx *= k;
      this.vy *= k;
      if (Math.hypot(this.vx, this.vy) * this.zoom < 0.012) this.vx = this.vy = 0;
      live = true;
    }
    const z = clamp(this.zoom, this.min, ZOOM_MAX);
    if (Math.abs(z - this.zoom) > 0.0004) { this.zoom += (z - this.zoom) * (1 - Math.pow(0.988, dt)); live = true; } else this.zoom = z;
    const [a, b] = this.over(this.x, this.y);
    if (Math.abs(a) + Math.abs(b) > 0.004) {
      const k = 1 - Math.pow(0.99, dt);
      this.x -= toX(a, b) * k;
      this.y -= toY(a, b) * k;
      live = true;
    }
    if (live) this.moved = true;
    return live;
  }
}
