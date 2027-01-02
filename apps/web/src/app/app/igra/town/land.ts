import { cellOf, inWorld } from "./iso";
import { isFixedPlot } from "./catalog";
import { SIZE, type Cell, type Town } from "./types";

// The ground as two small maps (8 texels a cell, 20 cells beyond the world on every side) that the painters read smoothly:
// a road cell is a soft hill in them, so roads knit, round their corners and get their edges by themselves.

export const Q = 8, LO = -20, HI = 60, SPAN = HI - LO, RES = SPAN * Q;
export const RAIL_J = 11, RIVER_A = 32.75, RIVER_B = 35.55;
/** 1 earth, 2 stone, 3 tile, 4 the bakery's yard. */
export type Paving = 0 | 1 | 2 | 3 | 4;

// how much of a cell's neighbour reaches into a texel: a box of one cell's width, run over twice
const W: [number, number, number][] = [];
const R = 0.34;
const ramp = (x: number) => { const t = Math.min(1, Math.max(0, (x + R) / (2 * R))); return t * t * (3 - 2 * t); };
for (let q = 0; q < Q; q++) { const x = (q + 0.5) / Q, a = ramp(-x), b = ramp(x - 1); W.push([a, 1 - a - b, b]); }

const wob = (x: number, s: number) => Math.sin(x * 0.9 + s) * 0.16 + Math.sin(x * 0.37 + s * 2.1) * 0.22 + Math.sin(x * 2.3 + s * 0.7) * 0.05;
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);


export class Land {
  /** R road, G water (0.5 = the bank, 1/4 a cell), B lawn, A land one may build on. */
  readonly a = new Uint8Array(RES * RES * 4);
  /** How much of each paving: earth, stone, tile, yard. */
  readonly b = new Uint8Array(RES * RES * 4);
  readonly paving = new Uint8Array(SIZE * SIZE);
  private lawn = new Uint8Array(SIZE * SIZE);
  private free = new Uint8Array(SIZE * SIZE);
  /** Opened squares of 4 x 4 one may build on. */
  plots: number[] = [];
  /** The part changed since it was last painted: texels x0, y0, x1, y1. */
  dirty: [number, number, number, number] | null = [0, 0, RES, RES];
  private first = true;

  constructor() {
    for (let y = 0; y < RES; y++) for (let x = 0; x < RES; x++) {
      const i = LO + (x + 0.5) / Q, j = LO + (y + 0.5) / Q, p = (y * RES + x) * 4;
      const d = Math.min(j - RIVER_A - wob(i, 1.3), RIVER_B + wob(i, 4.2) - j);
      this.a[p + 1] = clamp01(0.5 + d / 4) * 255;
    }
  }
  open(i: number, j: number) { return inWorld(i, j) && this.lawn[cellOf(i, j)] === 1; }

  /** Does this closed square of 4 x 4 (its middle given) touch opened land? */
  edge(i: number, j: number) { return this.open(i - 4, j) || this.open(i + 4, j) || this.open(i, j - 4) || this.open(i, j + 4); }

  /** Takes the town's plots and roads; `yards` = cells of forecourts. Returns the cells whose paving has changed. */
  set(t: Town, yards: Cell[], roads: Record<Cell, number> = t.roads): Cell[] {
    const pave = new Uint8Array(SIZE * SIZE), lawn = new Uint8Array(SIZE * SIZE), free = new Uint8Array(SIZE * SIZE);
    this.plots = t.plots.filter((p) => !isFixedPlot(p));
    for (const k in roads) pave[+k] = roads[k];
    for (const c of yards) pave[c] = 4;
    for (const p of t.plots) { const i = Math.floor(p / 10) * 4, j = (p % 10) * 4; for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) lawn[cellOf(i + a, j + b)] = 1; }
    for (let i = 0; i < SIZE; i++) for (let j = 0; j < SIZE; j++) if ((j > RAIL_J - 4 && j <= RAIL_J) || (i >= 16 && i < 20 && j >= 4 && j < 8) || (j >= 32 && j < 36)) lawn[cellOf(i, j)] = 1;
    for (const p of this.plots) { const i = Math.floor(p / 10) * 4, j = (p % 10) * 4; for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) free[cellOf(i + a, j + b)] = 1; }
    const changed: Cell[] = [];
    let i0 = SIZE, j0 = SIZE, i1 = -1, j1 = -1;
    for (let c = 0; c < pave.length; c++) if (pave[c] !== this.paving[c] || lawn[c] !== this.lawn[c] || free[c] !== this.free[c]) {
      if (pave[c] !== this.paving[c]) changed.push(c);
      const i = Math.floor(c / SIZE), j = c % SIZE;
      if (i < i0) i0 = i; if (i > i1) i1 = i; if (j < j0) j0 = j; if (j > j1) j1 = j;
    }
    this.paving.set(pave);
    this.lawn.set(lawn);
    this.free.set(free);
    if (this.first) { this.first = false; this.paint(-1, -1, SIZE + 1, SIZE + 1); this.dirty = [0, 0, RES, RES]; }
    else if (i1 >= 0) this.paint(i0 - 1, j0 - 1, i1 + 2, j1 + 2);
    return changed;
  }

  private paint(i0: number, j0: number, i1: number, j1: number) {
    const { a, b } = this, n = SIZE;
    for (let i = i0; i < i1; i++) for (let j = j0; j < j1; j++) {
      // the nine cells around
      for (let k = 0; k < 9; k++) {
        const ci = i + ((k / 3) | 0) - 1, cj = j + (k % 3) - 1, ok = ci >= 0 && cj >= 0 && ci < n && cj < n;
        P[k] = ok ? this.paving[ci * n + cj] : 0;
        L[k] = ok ? this.lawn[ci * n + cj] : 0;
        O[k] = ok ? this.free[ci * n + cj] : 0;
      }
      for (let v = 0; v < Q; v++) for (let u = 0; u < Q; u++) {
        const wi = W[u], wj = W[v], p = (((j - LO) * Q + v) * RES + (i - LO) * Q + u) * 4;
        let road = 0, lawn = 0, open = 0, e = 0, s = 0, t = 0, y = 0;
        for (let k = 0; k < 9; k++) {
          const w = wi[(k / 3) | 0] * wj[k % 3];
          if (L[k]) lawn += w;
          if (O[k]) open += w;
          const g = P[k];
          if (g) { road += w; if (g === 1) e += w; else if (g === 2) s += w; else if (g === 3) t += w; else y += w; }
        }
        a[p] = road * 255 + 0.5;
        a[p + 2] = lawn * 255 + 0.5;
        a[p + 3] = open * 255 + 0.5;
        const f = road > 0.001 ? 255 / road : 0;
        b[p] = e * f; b[p + 1] = s * f; b[p + 2] = t * f; b[p + 3] = y * f;
      }
    }
    const x0 = Math.max(0, (i0 - LO) * Q), y0 = Math.max(0, (j0 - LO) * Q), x1 = Math.min(RES, (i1 - LO) * Q), y1 = Math.min(RES, (j1 - LO) * Q), d = this.dirty;
    this.dirty = d ? [Math.min(d[0], x0), Math.min(d[1], y0), Math.max(d[2], x1), Math.max(d[3], y1)] : [x0, y0, x1, y1];
  }
}
const P = new Uint8Array(9), L = new Uint8Array(9), O = new Uint8Array(9);
