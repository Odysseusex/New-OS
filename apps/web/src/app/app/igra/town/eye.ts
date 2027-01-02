import { kind } from "./catalog";
import { canPlace, cellOf, doorOf, footprint, taken, type Spot } from "./place";
import { SIZE, type Id, type Town } from "./types";

/** Where a small thing bought just now comes into the hand: the free place nearest to the middle of the view (`at`, in cells) where it is SEEN:
 * not on a path, not on a doorstep, not behind a house. Null = nothing free near by. */
export function seenSpot(t: Town, id: Id, at: { i: number; j: number }, far = 9): Spot | null {
  const n = kind(id).size, m = taken(t), high = new Set<number>(), doors = new Set<number>();
  for (const x of t.things) {
    const k = kind(x.kind);
    if (k.group !== "decor" || k.size > 1) for (const [i, j] of footprint(x.kind, x.i, x.j, x.flip)) high.add(cellOf(i, j));
    if (["work", "public", "home"].includes(k.group)) doors.add(doorOf(x));
  }
  if (t.site?.kind === "building" && t.site.i !== undefined) for (const [i, j] of footprint(t.site.ref as Id, t.site.i, t.site.j!, t.site.flip)) high.add(cellOf(i, j));
  // what stands one to three steps nearer to the eye covers it
  const hidden = (i: number, j: number) => { for (let k = 1; k <= 3; k++) for (let e = 0; e < 2; e++) if (high.has(cellOf(i + k - e, j + k)) || high.has(cellOf(i + k, j + k - e))) return true; return false; };
  let best: Spot | null = null, d = far;
  for (let i = Math.max(0, Math.floor(at.i - far)); i < Math.min(SIZE - n, at.i + far); i++) for (let j = Math.max(0, Math.floor(at.j - far)); j < Math.min(SIZE - n, at.j + far); j++) {
    const r = Math.hypot(i + n / 2 - at.i, j + n / 2 - at.j);
    if (r >= d || !canPlace(t, id, i, j) || hidden(i + n - 1, j + n - 1)) continue;
    if (footprint(id, i, j).some(([a, b]) => m.get(cellOf(a, b)) !== undefined || doors.has(cellOf(a, b)))) continue;
    best = { i, j };
    d = r;
  }
  return best;
}
