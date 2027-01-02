import { toX, toY } from "./iso";
import type { Land } from "./land";
import type { Box } from "./order";
import { art } from "./textures";
import { SIZE } from "./types";

// What lies beyond the player's land: birch groves, fields of wheat and sunflowers, the white hill; flowers, young trees and a peg
// on every piece nobody has opened yet.

export class Plant implements Box {
  i0: number; j0: number; i1: number; j1: number; l = 0; r = 0; key = 0; deg = 0; out: Box[] = [];
  readonly x: number; readonly y: number; readonly phase: number;
  /** Height and half-width on the map, to know whether it is seen. */
  readonly h: number; readonly w: number;
  /** A grove or a field on a piece of the world: its corner. It stands only while that piece is far from the player's land… */
  cell: [number, number] | null = null;
  /** …and this grows there instead once it is near. */
  under: [number, number] | null = null;
  constructor(readonly pic: string, readonly i: number, readonly j: number, readonly half: number, readonly scale: number, readonly mirror: boolean, readonly inside: boolean) {
    this.i0 = i - half + 0.02; this.j0 = j - half + 0.02; this.i1 = i + half - 0.02; this.j1 = j + half - 0.02;
    this.x = toX(i, j); this.y = toY(i, j); this.phase = (i * 0.37 + j * 0.61) % 1;
    const s = art[pic];
    this.h = s ? (s.h / s.density) * scale : 60; this.w = s ? (s.w / s.density / 2) * scale : 40;
  }
}
const have = (names: string[]) => names.filter((n) => art[n]);
/** What grows on the squares of 4 x 4 round the world: [p, q] = [i / 4, j / 4]. */
const WHEAT = (p: number, q: number) => (p >= -3 && p <= -1 && q >= 4 && q <= 6) || (p >= 3 && p <= 5 && q >= 11 && q <= 12) || (p >= 11 && p <= 12 && q >= 5 && q <= 7) || (p >= 6 && p <= 8 && q >= -3 && q <= -2);
const SUN = (p: number, q: number) => (p >= -2 && p <= -1 && q >= 0 && q <= 1) || (p >= 7 && p <= 9 && q >= 11 && q <= 11) || (p >= 11 && p <= 12 && q === 3) || (p === 6 && q === -4);
const HILL: [number, number] = [1, -2]; // its back corner, in such squares

export class Wild {
  private all: Plant[] = [];
  constructor() {
    let seed = 20270102;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const wave = (p: number, q: number) => Math.sin(p * 1.13 + 0.7) * Math.cos(q * 0.97 - 1.3) + 0.5 * Math.sin((p - q) * 0.71 + 2.2);
    const trees = have(["d-birch", "d-spruce", "d-birch", "d-cherry"]), low = have(["d-lilac"]), N = SIZE / 4;
    const hill = !!art["o-hill"];
    if (hill) this.all.push(new Plant("o-hill", HILL[0] * 4 + 4, HILL[1] * 4 + 4, 4, 1, false, false));
    for (let p = -6; p < 15; p++) for (let q = -6; q < 15; q++) {
      const inside = p >= 0 && q >= 0 && p < N && q < N, i = p * 4, j = q * 4, a = rnd();
      if (q === 2 || q === 8) continue; // railway, river
      if (hill && p >= HILL[0] && p <= HILL[0] + 1 && q >= HILL[1] && q <= HILL[1] + 1) continue;
      let hidden = false;
      if (!inside) {
        const big = (pic: string, mirror = false, loose = 0) => {
          if (!art[pic]) return false;
          this.all.push(new Plant(pic, i + 2 + (rnd() - 0.5) * loose, j + 2 + (rnd() - 0.5) * loose, 2 - loose / 2, loose ? 0.86 + rnd() * 0.24 : 1, mirror, false));
          return true;
        };
        if (WHEAT(p, q) && big("o-wheat")) continue;
        if (SUN(p, q) && big("o-sunflowers")) continue;
        // the wood stands thicker the farther from the town
        const off = Math.max(-p, -q, p - N + 1, q - N + 1);
        if (wave(p, q) * 0.8 + off * 0.14 + a * 0.55 > 0.72 && big("o-birches", rnd() > 0.5, 0.9)) {
          // firs at the edge of the grove and between the trunks
          for (let k = 0; k < 3; k++) if (art["d-spruce"] && rnd() < 0.62) this.all.push(new Plant("d-spruce", i + 3.55 + rnd() * 0.5, j + 0.5 + rnd() * 3.4, 0.2, 0.9 + rnd() * 0.45, rnd() > 0.5, false));
          continue;
        }
      } else {
        // far from the town the land is not an empty lawn: groves and fields, gone as soon as the piece beside them is opened
        const far = p < 3 || p > 8 || q < 3 || q > 7;
        if (far && a < 0.62) {
          const pic = a < 0.42 ? "o-birches" : a < 0.52 ? "o-wheat" : "o-sunflowers";
          if (art[pic]) {
            const grove = pic === "o-birches", x = new Plant(pic, i + 2 + (grove ? (rnd() - 0.5) * 0.8 : 0), j + 2 + (grove ? (rnd() - 0.5) * 0.8 : 0), grove ? 1.6 : 2, grove ? 0.9 + rnd() * 0.2 : 1, grove && rnd() > 0.5, true);
            x.cell = [i, j];
            this.all.push(x);
            if (grove) for (let k = 0; k < 2; k++) if (art["d-spruce"]) { const y = new Plant("d-spruce", i + 3.55 + rnd() * 0.4, j + 0.6 + rnd() * 2.8, 0.2, 0.85 + rnd() * 0.35, rnd() > 0.5, true); y.cell = [i, j]; this.all.push(y); }
            hidden = true;
          }
        }
        if (art["s-peg"]) this.all.push(new Plant("s-peg", i + 2, j + 2, 0.2, 1, false, true));
      }
      const n = inside ? 3 : 4;
      for (let k = 0; k < n; k++) {
        const u = rnd(), v = rnd(), c = rnd(), b = rnd(), tree = c < (inside ? 0.55 : 0.75), pics = tree ? trees : low;
        if (!pics.length || (Math.abs(u - 0.5) < 0.14 && Math.abs(v - 0.5) < 0.14)) continue;
        const x = i + 0.35 + u * 3.3, y = j + 0.35 + v * 3.3;
        this.all.push(new Plant(pics[Math.floor(b * pics.length)], x, y, 0.2, tree ? (inside ? 0.72 : 0.95) + rnd() * 0.25 : 0.72 + rnd() * 0.2, rnd() > 0.5, inside));
        if (hidden) this.all[this.all.length - 1].under = [i, j];
      }
    }
  }
  /** Beside opened land, or opened itself. */
  private near(land: Land, [i, j]: [number, number]) {
    if (this.seen !== land.plots) { this.seen = land.plots; this.close = new Set(land.plots.flatMap((p) => [p, p - 10, p + 10, ...(p % 10 ? [p - 1] : []), ...(p % 10 < 9 ? [p + 1] : [])])); }
    return this.close.has((i / 4) * 10 + j / 4);
  }
  private seen: number[] | null = null;
  private close = new Set<number>();
  files() { return Array.from(new Set(this.all.map((p) => art[p.pic]?.file).filter(Boolean))) as string[]; }
  gather(into: unknown[], land: Land, L: number, R: number, T: number, B: number) {
    for (const p of this.all) {
      const foot = p.y + p.half * 37;
      if (p.x + p.w > L && p.x - p.w < R && foot > T && foot - p.h < B && !(p.cell && this.near(land, p.cell)) && !(p.under && !this.near(land, p.under)) && !(p.inside && (land.open(Math.floor(p.i), Math.floor(p.j)) || (p.pic === "s-peg" && !land.edge(p.i, p.j))))) into.push(p);
    }
  }
}
