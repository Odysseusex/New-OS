import { kind, isFixedPlot, plotAt } from "./catalog";
import { niceSpot } from "./layout";
import { SIZE, type Cell, type Id, type Thing, type Town } from "./types";

// Where things stand. Nothing here costs, scores or loses anything: whatever leaves the map lies in the box.
// A thing in hand is still on the map in the data until it is put down, so a closed page loses nothing.

export interface Spot { i: number; j: number; flip?: 1 }
/** In `taken`: the builders' site, a road. */
export const SITE = -1, ROAD = -2;
export const cellOf = (i: number, j: number): Cell => i * SIZE + j;
export const cellAt = (c: Cell): [number, number] => [Math.floor(c / SIZE), c % SIZE];
const inside = (i: number, j: number) => i >= 0 && j >= 0 && i < SIZE && j < SIZE;
/** The paved yard in front of the bakery's door: 2 x 4. */
export function forecourt(i: number, j: number, size: number, flip?: 1): [number, number][] {
  const r: [number, number][] = [];
  for (let a = 0; a < size; a++) for (let d = 0; d < 2; d++) r.push(flip ? [i + a, j + size + d] : [i + size + d, j + a]);
  return r;
}
/** Every cell a thing needs, its forecourt among them. */
export function footprint(id: Id, i: number, j: number, flip?: 1): [number, number][] {
  const k = kind(id), r: [number, number][] = [];
  for (let a = 0; a < k.size; a++) for (let b = 0; b < k.size; b++) r.push([i + a, j + b]);
  return k.forecourt ? [...r, ...forecourt(i, j, k.size, k.flipLess ? undefined : flip)] : r;
}
const memo = new WeakMap<Town, Map<Cell, number>>();
/** What every cell is taken by: a thing's id, SITE or ROAD. */
export function taken(t: Town): Map<Cell, number> {
  let m = memo.get(t);
  if (!m) {
    m = new Map();
    for (const c in t.roads) m.set(Number(c), ROAD);
    for (const x of t.things) for (const [i, j] of footprint(x.kind, x.i, x.j, x.flip)) m.set(cellOf(i, j), x.id);
    if (t.site?.kind === "building") for (const [i, j] of footprint(t.site.ref as Id, t.site.i!, t.site.j!, t.site.flip)) m.set(cellOf(i, j), SITE);
    memo.set(t, m);
  }
  return m;
}
export const openLand = (t: Town, i: number, j: number) => inside(i, j) && !isFixedPlot(plotAt(i, j)) && t.plots.includes(plotAt(i, j));
/** The cells that would be red under it. `skip` = the thing in hand (or SITE). */
export function redCells(t: Town, id: Id, i: number, j: number, skip?: number, flip?: 1): Cell[] {
  const m = taken(t);
  return footprint(id, i, j, flip).filter(([a, b]) => { const x = inside(a, b) ? m.get(cellOf(a, b)) : undefined; return !openLand(t, a, b) || (x !== undefined && x !== skip); }).map(([a, b]) => cellOf(a, b));
}
export const canPlace = (t: Town, id: Id, i: number, j: number, skip?: number, flip?: 1) => redCells(t, id, i, j, skip, flip).length === 0;

/* ── carrying ── */
/** One step that can be taken back. */
export type Edit = { id: number; was: Spot | null } | { roads: [Cell, 0 | 1 | 2 | 3][] };
/** How many steps back the screen keeps. */
export const UNDO = 20;
export const thingOf = (t: Town, id: number): Thing | undefined => t.things.find((x) => x.id === id);
export const boxed = (t: Town, id: number): Thing | undefined => t.box.find((x) => x.id === id);
export const movable = (x: Thing) => !kind(x.kind).fixed;
const spotOf = (x: Thing): Spot => ({ i: x.i, j: x.j, ...(x.flip ? { flip: 1 as const } : {}) });
const stand = (x: Thing, s: Spot): Thing => { const r = { ...x, i: s.i, j: s.j }; if (s.flip && !kind(x.kind).flipLess) r.flip = 1; else delete r.flip; return r; };
/** Puts something from the map or from the box down here; null = the place is taken. `byHand` false = the griffin did it. */
export function put(t: Town, id: number, i: number, j: number, flip?: 1, byHand = true): [Town, Edit] | null {
  const old = thingOf(t, id), x = old ?? boxed(t, id);
  if (!x || !movable(x) || !canPlace(t, x.kind, i, j, id, flip)) return null;
  const now = stand(x, { i, j, flip }), placed = t.placed + (byHand ? 1 : 0);
  return [old ? { ...t, placed, things: t.things.map((y) => (y.id === id ? now : y)) } : { ...t, placed, things: [...t.things, now], box: t.box.filter((y) => y.id !== id) }, { id, was: old ? spotOf(old) : null }];
}
export function toBox(t: Town, id: number): [Town, Edit] | null {
  const x = thingOf(t, id);
  return x && movable(x) ? [{ ...t, things: t.things.filter((y) => y.id !== id), box: [...t.box, x] }, { id, was: spotOf(x) }] : null;
}
/** The builders' site moves as freely as a building. */
export function moveSite(t: Town, i: number, j: number, flip?: 1): Town | null {
  const s = t.site;
  return s?.kind === "building" && canPlace(t, s.ref as Id, i, j, SITE, flip) ? { ...t, site: { kind: s.kind, ref: s.ref, fed: s.fed, need: s.need, i, j, ...(flip && !kind(s.ref as Id).flipLess ? { flip: 1 as const } : {}) } } : null;
}
/** Draws a road over free cells (0 = grass again); what is taken or closed stays as it is. Null = nothing changed. */
export function paint(t: Town, cells: Cell[], road: 0 | 1 | 2 | 3): [Town, Edit] | null {
  const m = taken(t), roads = { ...t.roads }, was: [Cell, 0 | 1 | 2 | 3][] = [];
  for (const c of Array.from(new Set(cells))) {
    const [i, j] = cellAt(c), x = m.get(c), old = t.roads[c] ?? 0;
    if (old === road || (x !== undefined && x !== ROAD) || (!old && !openLand(t, i, j))) continue;
    was.push([c, old]);
    if (road) roads[c] = road; else delete roads[c];
  }
  return was.length ? [{ ...t, roads }, { roads: was }] : null;
}
/** One step back. A place taken meanwhile: the thing stays where it is. Null = nothing to do. */
export function undo(t: Town, e: Edit): Town | null {
  if ("roads" in e) {
    let now: Town | null = null;
    for (const [c, r] of e.roads) now = paint(now ?? t, [c], r)?.[0] ?? now;
    return now;
  }
  return (e.was ? put(t, e.id, e.was.i, e.was.j, e.was.flip, false) : toBox(t, e.id))?.[0] ?? null;
}

/* ── questions ── */
/** Which neighbours a road joins: 1 = up-left (i - 1), 2 = up-right (j - 1), 4 = down-right (i + 1), 8 = down-left (j + 1). */
export function roadJoins(t: Town, c: Cell): number {
  const [i, j] = cellAt(c);
  return ([[i - 1, j], [i, j - 1], [i + 1, j], [i, j + 1]] as const).reduce((a, [x, y], n) => a | (inside(x, y) && t.roads[cellOf(x, y)] ? 1 << n : 0), 0);
}
/** The middle of the door's side and the cell before it. */
export function doorOf(x: Pick<Thing, "kind" | "i" | "j" | "flip">): Cell {
  const n = kind(x.kind).size, m = Math.floor(n / 2);
  return x.flip ? cellOf(x.i + m, Math.min(SIZE - 1, x.j + n)) : cellOf(Math.min(SIZE - 1, x.i + n), x.j + m);
}
function byRoad(t: Town, id: Id, i: number, j: number) {
  const n = kind(id).size;
  for (let a = 0; a < n; a++) for (const [x, y] of [[i + a, j - 1], [i + a, j + n], [i - 1, j + a], [i + n, j + a]]) if (inside(x, y) && t.roads[cellOf(x, y)]) return true;
  return false;
}
export { planSpot } from "./layout";
/** Free room for a thing: the nearest to `near` (what the eye rests on), by a road if there is such a place; without it, the place where it looks best. */
export function freeSpot(t: Town, id: Id, near?: { i: number; j: number }): Spot | null {
  const nice = near ? null : niceSpot(t, id);
  if (nice) return nice;
  const n = kind(id).size, at = near ?? middle(t);
  const doors = new Set(t.things.filter((x) => kind(x.kind).size > 1).map(doorOf));
  let best: Spot | null = null, far = Infinity;
  for (let i = 0; i <= SIZE - n; i++) for (let j = 0; j <= SIZE - n; j++) {
    let d = Math.hypot(i + n / 2 - at.i, j + n / 2 - at.j);
    if (d >= far || !canPlace(t, id, i, j)) continue;
    if (n > 1 && !byRoad(t, id, i, j)) d += 8;
    if (footprint(id, i, j).some(([a, b]) => doors.has(cellOf(a, b)))) d += 12;
    if (d < far) { far = d; best = { i, j }; }
  }
  return best;
}
/** The bakery, else the middle of the opened land. */
export function middle(t: Town): { i: number; j: number } {
  const b = t.things.find((x) => x.kind === "bakery");
  if (b) return { i: b.i + 2, j: b.j + 2 };
  const p = t.plots.length || 1;
  return { i: t.plots.reduce((a, x) => a + Math.floor(x / 10) * 4 + 2, 0) / p, j: t.plots.reduce((a, x) => a + (x % 10) * 4 + 2, 0) / p };
}
/** A walk from cell to cell: along the player's roads where they lead there, over the grass otherwise, past a flower bed if there is
 * no other way, never through a house. Empty = walled in. */
export function walkWay(t: Town, from: Cell, to: Cell): Cell[] {
  const m = taken(t), cost = new Float64Array(SIZE * SIZE).fill(Infinity), back = new Int32Array(SIZE * SIZE).fill(-1), done = new Uint8Array(SIZE * SIZE), heap: [number, Cell][] = [[0, from]];
  const [ti, tj] = cellAt(to), small = new Set(t.things.filter((x) => kind(x.kind).size === 1).map((x) => x.id));
  const own = new Set(t.plots.filter((p) => !isFixedPlot(p)));
  cost[from] = 0;
  while (heap.length) {
    let b = 0;
    for (let k = 1; k < heap.length; k++) if (heap[k][0] < heap[b][0]) b = k;
    const c = heap[b][1];
    heap[b] = heap[heap.length - 1]; heap.pop();
    if (c === to) break;
    if (done[c]) continue;
    done[c] = 1;
    const [i, j] = cellAt(c);
    for (const [x, y] of [[i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1]]) {
      if (!inside(x, y)) continue;
      const n = cellOf(x, y), on = m.get(n);
      // nobody strolls over the river or a meadow nobody has opened; the rails are crossed at the station only
      if (n !== to && !t.roads[n] && !own.has(plotAt(x, y)) && !(y >= 8 && y < 12 && x >= 16 && x < 23)) continue;
      if (done[n] || (on !== undefined && on !== ROAD && n !== to && !yardCell(t, on, x, y) && !small.has(on))) continue;
      const w = cost[c] + (on === undefined ? 3 : on !== ROAD && small.has(on) ? 14 : 1);
      if (w < cost[n]) { cost[n] = w; back[n] = c; heap.push([w + Math.abs(x - ti) + Math.abs(y - tj), n]); }
    }
  }
  if (back[to] < 0) return from === to ? [from] : [];
  const way = [to];
  while (way[0] !== from) way.unshift(back[way[0]]);
  return way;
}
/** People cross the bakery's paved yard. */
function yardCell(t: Town, id: number, i: number, j: number) {
  const x = id > 0 ? thingOf(t, id) : undefined;
  return !!x && !!kind(x.kind).forecourt && forecourt(x.i, x.j, kind(x.kind).size, x.flip).some(([a, b]) => a === i && b === j);
}
