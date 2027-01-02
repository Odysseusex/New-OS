import { Item } from "./item";
import { art, solid } from "./textures";

// What is under the finger: the nearest picture that is solid there; if none, the nearest within a small circle, so that a
// lamp or a tulip can be caught with a thumb.

const TRY: [number, number][] = [[0, 0], [0, -1], [0.87, 0.5], [-0.87, 0.5], [0.87, -0.5], [-0.87, -0.5], [0, 1]];

function hit(x: Item, wx: number, wy: number): boolean {
  const s = art[x.pic];
  if (!s || x.hidden) return false;
  let px = (wx - x.bx) * s.density;
  if (x.turn < 0) px = -px;
  const py = (wy - (x.by - x.z)) * s.density + s.ay;
  return solid(x.pic, s, Math.floor(px + s.ax), Math.floor(py));
}
export function pick(sorted: readonly unknown[], wx: number, wy: number, reach: number): Item | null {
  for (const [a, b] of TRY) {
    for (let k = sorted.length - 1; k >= 0; k--) { const x = sorted[k]; if (x instanceof Item && hit(x, wx + a * reach, wy + b * reach)) return x; }
    if (!reach) return null;
  }
  return null;
}
