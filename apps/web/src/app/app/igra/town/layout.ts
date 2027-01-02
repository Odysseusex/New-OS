import { kind } from "./catalog";
import { ROAD, canPlace, cellAt, cellOf, doorOf, footprint, forecourt, middle, openLand, taken, type Spot } from "./place";
import PLAN from "./plan.json";
import { SIZE, type Cell, type Id, type Thing, type Town } from "./types";

// The griffin's eye: where a thing looks well when nobody places it by hand. First the places of the shown town (plan.json), then any
// place with air around it, its door to a street, hiding as little as possible of what stands behind. He lays the path to the door too.

interface Built { id: string; i: number; j: number; w: number; order: number }
/** Not in the shown town yet: the carousel, clear of the mill's sails on the screen. */
const LATER: Built[] = [{ id: "carousel", i: 8, j: 21, w: 3, order: 13 }];
const BUILT = [...(PLAN.buildings as Built[]), ...LATER].sort((a, b) => a.order - b.order);
/** The plan's streets; the mill's path is led on to the main street. */
export const STREETS: [number, number, 1 | 2 | 3][] = ([...PLAN.roads, [24, 17], [25, 17]] as [number, number][])
  .map(([i, j]) => [i, j, j === 17 && i < 26 ? 1 : (i === 26 && j >= 18 && j <= 25) || (j === 24 && i >= 20 && i <= 29) ? 3 : 2]);
const kindOf = (id: string): Id => (id.startsWith("home") ? "home" : id);
const same = (id: string, k: Id) => kindOf(id) === k;

/* ── what belongs together ── */
const TREES: Id[] = ["birch", "cherry", "spruce", "tree", "lilac"], ROWS: Id[] = ["tulips", "daisies", "hedge", "wattle", "fence", "bed"], STREET: Id[] = ["lamp", "bench", "sign", "barrel", "flags", "clock", "breadcart", "stone", "arch"];
const group = (id: Id) => (TREES.includes(id) ? 1 : ROWS.includes(id) ? 2 : STREET.includes(id) ? 3 : 4);

/** The place of the shown town that is still free for it. */
export function planSpot(t: Town, id: Id): Spot | null {
  const big = BUILT.find((x) => same(x.id, id) && canPlace(t, id, x.i, x.j));
  if (big) return { i: big.i, j: big.j };
  const g = group(id), small = (PLAN.small as [string, number, number][]).map(([k, i, j]) => ({ k: k === "bush" ? "bed" : k, i, j })).filter((x) => kind(id).size === 1 && canPlace(t, id, x.i, x.j) && nearBig(t, x.i, x.j) && !atDoor(t, x.i, x.j));
  const s = small.find((x) => x.k === id) ?? small.find((x) => g < 4 && group(x.k) === g);
  return s ? { i: s.i, j: s.j } : null;
}
const big = (x: Pick<Thing, "kind">) => kind(x.kind).size > 1;
/** Right before somebody's door. */
export const atDoor = (t: Town, i: number, j: number) => t.things.some((x) => ["work", "public", "home"].includes(kind(x.kind).group) && doorOf(x) === cellOf(i, j));
const nearBig = (t: Town, i: number, j: number) => t.things.some((x) => big(x) && Math.max(x.i - i, i - x.i - kind(x.kind).size + 1, x.j - j, j - x.j - kind(x.kind).size + 1) <= 3);
/** The land the plan needs next for what this level has or soon will have; null = any. */
export function planLand(t: Town, can: number[], level: number): number | null {
  for (const b of BUILT) {
    if (b.order > level + 4 || (!b.id.startsWith("home") && t.things.some((x) => x.kind === b.id))) continue;
    for (const [i, j] of footprint(kindOf(b.id), b.i, b.j)) { const p = Math.floor(i / 4) * 10 + Math.floor(j / 4); if (!t.plots.includes(p) && can.includes(p)) return p; }
  }
  return can.find((p) => (PLAN.open as [number, number][]).some(([a, b]) => a * 10 + b === p)) ?? null;
}
/** The town has grown round the bakery's own square: the plan is worth following. */
const onPlan = (t: Town) => { const b = t.things.find((x) => x.kind === "bakery"); return !b || (b.i === BUILT[0].i && b.j === BUILT[0].j); };
/** The plan's streets on opened land, or on one plot of it only. */
export function layStreets(t: Town, plot?: number, only?: 1): Town {
  if (!onPlan(t)) return t;
  const m = taken(t), roads = { ...t.roads };
  for (const [i, j, r] of STREETS) if ((plot === undefined || Math.floor(i / 4) * 10 + Math.floor(j / 4) === plot) && openLand(t, i, j) && m.get(cellOf(i, j)) === undefined) roads[cellOf(i, j)] = only ?? r;
  return { ...t, roads };
}

/* ── a place by eye ── */
/** Steps over free ground to the nearest street or paved yard. */
function toStreet(t: Town): Float64Array {
  const m = taken(t), far = new Float64Array(SIZE * SIZE).fill(99), q: Cell[] = [];
  const start = (c: Cell) => { if (far[c] > 0) { far[c] = 0; q.push(c); } };
  for (const c in t.roads) start(Number(c));
  for (const x of t.things) if (kind(x.kind).forecourt) for (const [i, j] of forecourt(x.i, x.j, kind(x.kind).size, x.flip)) start(cellOf(i, j));
  for (let n = 0; n < q.length; n++) {
    const [i, j] = cellAt(q[n]);
    for (const [x, y] of [[i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1]]) { const c = cellOf(x, y); if (openLand(t, x, y) && m.get(c) === undefined && far[c] > far[q[n]] + 1) { far[c] = far[q[n]] + 1; q.push(c); } }
  }
  return far;
}
/** Places the plan keeps for what is still to come, and its streets; nothing where the bakery stands elsewhere. */
function keeps(t: Town, but?: Id): Set<Cell> {
  const kept = new Set<Cell>();
  if (!onPlan(t)) return kept;
  for (const b of BUILT) if (!b.id.startsWith("home") && b.id !== but && !t.things.some((x) => x.kind === b.id) && t.site?.ref !== b.id) for (const [i, j] of footprint(b.id, b.i, b.j)) kept.add(cellOf(i, j));
  for (const [i, j] of STREETS) kept.add(cellOf(i, j));
  return kept;
}
/** The best free place for it, null = no room at all. `street`: a house only where a path to a street can be laid. */
export function niceSpot(t: Town, id: Id, near?: { i: number; j: number }, street = false): Spot | null {
  const k = kind(id), n = k.size, m = taken(t), mid = middle(t), plan = BUILT.find((x) => same(x.id, id) && !t.things.some((y) => y.i === x.i && y.j === x.j)), at = near ?? (plan && !k.id.startsWith("home") ? { i: plan.i + n / 2, j: plan.j + n / 2 } : mid);
  const stand = [...t.things.filter((x) => big(x)).map((x) => ({ kind: x.kind, i: x.i, j: x.j, flip: x.flip })), ...(t.site?.kind === "building" ? [{ kind: t.site.ref as Id, i: t.site.i!, j: t.site.j!, flip: t.site.flip }] : [])].map((x) => ({ ...x, n: kind(x.kind).size as number }));
  const bits = t.things.filter((x) => !big(x)), far = toStreet(t), doors = new Set<Cell>(), before = new Set<Cell>(), kept = keeps(t, id);
  for (const x of stand) { const c = doorOf(x), [i, j] = cellAt(c); doors.add(c); before.add(x.flip ? cellOf(i, Math.min(SIZE - 1, j + 1)) : cellOf(Math.min(SIZE - 1, i + 1), j)); }
  const found: { s: number; at: Spot; steps: number }[] = [];
  for (let i = 0; i <= SIZE - n; i++) for (let j = 0; j <= SIZE - n; j++) for (const flip of n > 1 && !k.flipLess && !k.forecourt ? ([undefined, 1] as const) : ([undefined] as const)) {
    if (m.get(cellOf(i, j)) !== undefined || !openLand(t, i, j) || !canPlace(t, id, i, j, undefined, flip)) continue;
    const ci = i + n / 2, cj = j + n / 2, cells = footprint(id, i, j, flip).map(([a, b]) => cellOf(a, b));
    if (cells.some((c) => doors.has(c))) continue;
    let steps = 0, s = Math.hypot(ci - at.i, cj - at.j) * (n > 1 ? 1 : 0.25) + cells.filter((c) => kept.has(c)).length * 4 + (cells.some((c) => before.has(c)) ? 4 : 0);
    for (const x of stand) {
      const gi = Math.max(x.i - i - n, i - x.i - x.n), gj = Math.max(x.j - j - n, j - x.j - x.n), homes = id === "home" && x.kind === "home";
      if (n > 1 && Math.max(gi, gj) < 1) s += homes ? 3 : 8;
      // who stands in front of whom on the screen: columns run along i - j, depth along i + j
      const u = Math.abs(ci - cj - (x.i - x.j)) / ((n + x.n) * 0.75), v = Math.abs(ci + cj - (x.i + x.j + x.n));
      if (n > 1 && u < 1 && v < (n + x.n) / 2 + 5) s += (homes ? 2.5 : 5) * (1 - u);
    }
    if (n > 1) {
      const d = doorOf({ kind: id, i, j, ...(flip ? { flip } : {}) }), on = m.get(d);
      if (k.group === "home" || k.group === "public" || k.group === "work") { if (on !== undefined && on !== ROAD) continue; if (!openLand(t, ...cellAt(d))) continue; steps = far[d]; s += far[d] > 12 ? 30 : far[d] * 1.3; }
      if (flip) s += 0.4;
    } else {
      const c = cellOf(i, j), g = group(id), beside = [[i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1]].some(([a, b]) => t.roads[cellOf(a, b)]);
      if (!nearBig(t, i, j)) s += 6;
      if (g === 3) s += beside ? 0 : 5; else s += Math.min(4, far[c]) < 2 ? 1 : 0;
      for (const x of bits) {
        const r = Math.hypot(x.i - i, x.j - j);
        if (g === 2 && x.kind === id && r === 1) s -= bits.filter((y) => y.kind === id && Math.hypot(y.i - i, y.j - j) <= 2).length < 3 ? 2.5 : -2;
        else s += (r < 1.5 ? 2 : r < 3 ? 1 : 0) + (x.kind === id && r < 5 ? (g === 1 ? 0.5 : 2) : 0);
      }
      // not right in front of somebody's windows
      for (const x of stand) if (j === x.j + x.n && i >= x.i && i < x.i + x.n) s += g === 1 ? 4 : 1;
    }
    found.push({ s, steps, at: { i, j, ...(flip ? { flip } : {}) } });
  }
  found.sort((a, b) => a.s - b.s);
  // a house must be reached: of the best places the first from which a path leads to a street
  if (!needsStreet(id)) return found[0]?.at ?? null;
  return found.filter((x) => x.steps <= 13).slice(0, 40).find((x) => reached(t, id, x.at))?.at ?? (street ? null : found[0]?.at ?? null);
}
const needsStreet = (id: Id) => ["home", "public", "work"].includes(kind(id).group) && !kind(id).forecourt;
/** Its door stands on a street, or a path to one could be laid if it stood here. */
const reached = (t: Town, id: Id, at: Spot) => { const y = { ...t, things: [...t.things, { id: 0, kind: id, ...at }] }; return !!t.roads[doorOf({ kind: id, ...at })] || path(y, { kind: id, ...at }) !== y; };
export function spotFor(t: Town, id: Id, street = false): Spot | null {
  const s = planSpot(t, id);
  return s && (!street || !needsStreet(id) || reached(t, id, s)) ? s : niceSpot(t, id, undefined, street);
}
/** Paths to all doors that have none and can have one now: land was opened, something was carried away. */
export const paths = (t: Town): Town => t.things.reduce((a, x) => (needsStreet(x.kind) && !kind(x.kind).fixed && !a.roads[doorOf(x)] ? path(a, x) : a), t);

/** A path from its door to the nearest street, as straight as it goes; the same town if there is one or none is possible. */
export function path(t: Town, x: Pick<Thing, "kind" | "i" | "j" | "flip">): Town {
  const m = taken(t), kept = keeps(t), street = new Set(STREETS.map(([i, j]) => cellOf(i, j))), from = doorOf(x), ends = new Set<Cell>(Object.keys(t.roads).map(Number));
  for (const y of t.things) if (kind(y.kind).forecourt) for (const [i, j] of forecourt(y.i, y.j, kind(y.kind).size, y.flip)) ends.add(cellOf(i, j));
  const free = (i: number, j: number) => openLand(t, i, j) && m.get(cellOf(i, j)) === undefined;
  if (!ends.size || ends.has(from) || !free(...cellAt(from))) return t;
  const STEP = [[1, 0], [-1, 0], [0, 1], [0, -1]], cost = new Map<number, number>([[from * 4 + (x.flip ? 2 : 0), 0]]), back = new Map<number, number>(), open = new Set(cost.keys()), done = new Set<number>();
  while (open.size) {
    let s = -1, c = Infinity;
    for (const o of Array.from(open)) { const v = cost.get(o)!; if (v < c) { c = v; s = o; } }
    open.delete(s); done.add(s);
    const [i, j] = cellAt(s >> 2);
    for (let d = 0; d < 4; d++) {
      const a = i + STEP[d][0], b = j + STEP[d][1], to = cellOf(a, b);
      if (a < 0 || b < 0 || a >= SIZE || b >= SIZE) continue;
      if (ends.has(to)) {
        const way = [s >> 2]; let y = s;
        while (back.has(y)) { y = back.get(y)!; way.push(y >> 2); }
        if (way.length > 14) return t;
        const roads = { ...t.roads }, r = t.roads[to] === 1 ? 1 : 2;
        for (const w of way) roads[w] = r;
        return { ...t, roads };
      }
      const n = to * 4 + d, v = c + (street.has(to) ? 0.5 : kept.has(to) ? 12 : 1) + (d === (s & 3) ? 0 : 1.6);
      if (free(a, b) && !done.has(n) && v < (cost.get(n) ?? Infinity)) { cost.set(n, v); back.set(n, s); open.add(n); }
    }
  }
  return t;
}
