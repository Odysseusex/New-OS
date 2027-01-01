import { random } from "./m3/rand";

// The levels of «Башня», without an end. Every one is an ORDER that can be finished: so many cakes high, or so many laid exactly — and the
// stars say how much of the cake was left uncut, so it always pays to be accurate. What changes is how the cakes come and what
// the tower does; each trick is met alone first, later two at a time. Every tenth is a wedding cake.
// Only rules here, no drawing: the game (tower.tsx) and the balance (tools/tower-balance.js) play by the same functions.

export type Twist = "gold" | "swing" | "narrow" | "sway" | "rush" | "dark";
export interface TowerLevel {
  /** Cakes to lay… */ need: number;
  /** …or to lay exactly; the height does not matter then. */ exact: boolean;
  twists: Twist[];
  /** A wedding cake: how many cakes in every tier, each tier narrower. */ tiers?: number[];
  hard: boolean;
  /** Against the usual speed. */ pace: number;
  /** Which cakes it is made of (rows of layers.webp). */ cakes: number[];
}
export const TWIST: Record<Twist, string> = {
  gold: "Золотой корж чинит торт",
  swing: "Коржи на качелях",
  narrow: "Маленький торт",
  sway: "Башня качается",
  rush: "Корж меняет скорость",
  dark: "Торт при свечах",
};
/** Cakes that look well together, light and dark in turn. */
const CAKES = [[7, 0], [6, 2, 1], [0, 6], [3, 4], [5, 3], [1, 2], [7, 4, 6], [0, 1], [2, 7], [4, 6], [3, 5, 1]];

type Row = [need: number, twists?: Twist[], exact?: boolean];
const FIRST: Row[] = [
  [5], [7], [2, [], true], [8, ["gold"]], [9],
  [6, ["swing"]], [10], [3, [], true], [7, ["narrow"]], [0],
  [7, ["sway"]], [8, ["rush"]], [4, ["gold"], true], [7, ["dark"]], [9, ["swing", "dark"]],
  [8, ["gold", "sway"]], [3, ["narrow"], true], [10, ["rush"]], [9, ["gold", "dark"]], [0, ["gold"]],
];
const ALL: Twist[] = ["gold", "swing", "narrow", "sway", "rush", "dark"];
/** These two together are no fun: one cannot see what the other does. */
const CLASH: [Twist, Twist][] = [["swing", "sway"], ["swing", "rush"], ["narrow", "sway"], ["narrow", "rush"], ["dark", "sway"]];
/** The pace of every level in hundredths, found by playing it (node tools/tower-balance.js --write): each is won about as often as TARGET says. */
const PACE: number[] = [85, 85, 95, 105, 100, 105, 105, 91, 98, 108, 128, 82, 109, 118, 101, 130, 75, 72, 130, 130, 64, 114, 90, 113, 130, 70, 84, 61, 76, 111, 108, 117, 68, 68, 130, 84, 75, 66, 89, 123, 82, 79, 78, 105, 81, 75, 61, 60, 61, 107, 75, 72, 60, 92, 83, 114, 78, 74, 107, 102, 111, 88, 67, 130, 113, 76, 80, 68, 130, 77, 63, 130, 64, 125, 78, 60, 79, 90, 100, 60, 92, 74, 60, 60, 61, 71, 60, 60, 74, 126, 92, 119, 76, 130, 81, 84, 130, 60, 119, 61, 70, 75, 60, 111, 84, 130, 101, 66, 66, 64, 60, 95, 64, 60, 130, 64, 123, 85, 89, 130, 80, 69, 90, 89, 130, 70, 82, 62, 91, 60, 74, 101, 60, 79, 76, 66, 77, 60, 84, 70, 76, 130, 60, 79, 113, 71, 130, 62, 130, 78, 110, 92, 64, 130, 130, 110, 70, 76, 102, 68, 117, 74, 66, 60, 94, 84, 130, 60, 81, 69, 98, 75, 60, 130, 80, 72, 71, 60, 64, 130, 60, 68, 68, 98, 75, 86, 90, 74, 102, 72, 85, 64, 70, 77, 130, 71, 128, 60, 71, 111];
export const COUNT = 200;
/** Never faster than this, however easy it is: the first ones are for getting used to it. */
export const TOP = (i: number) => (i < 2 ? 0.85 : i < 9 ? 1.05 : 1.3);
/** How often a middling player should win level `i`. */
export const TARGET = (i: number) => (i < 2 ? 0.97 : i < 5 ? 0.92 : i % 10 === 9 ? 0.72 : i % 5 === 4 ? 0.62 : 0.84);

export function towerLevel(no: number): TowerLevel {
  // after the last of them they come round again, without the lessons
  const i = no < COUNT ? no : FIRST.length + ((no - FIRST.length) % (COUNT - FIRST.length));
  const rnd = random(i * 7919 + 17), pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)], hard = i % 5 === 4 && i % 10 !== 9 && i > 3, wedding = i % 10 === 9;
  let [need, twists = [], exact = false] = FIRST[i] ?? [0];
  let tiers: number[] | undefined;
  if (!FIRST[i]) {
    const before = i > FIRST.length ? towerLevel(i - 1).twists : [];
    const first = pick(ALL.filter((t) => !before.includes(t)));
    twists = [first];
    if (hard || rnd() < 0.35) twists.push(pick(ALL.filter((t) => t !== first && !CLASH.some((c) => c.includes(t) && c.includes(first)))));
    exact = !wedding && (i % 10 === 2 || i % 10 === 7);
    need = exact ? 3 + Math.floor(rnd() * 3) : 8 + Math.floor(rnd() * 5);
    if (wedding && twists.includes("narrow")) twists = ["gold"];
  }
  if (wedding) { tiers = i < 10 ? [4, 3, 2] : pick([[4, 4, 3], [5, 4, 3], [5, 3, 3]]); need = tiers.reduce((a, b) => a + b, 0); exact = false; }
  return { need, exact, twists, tiers, hard, pace: (PACE[i] ?? 100) / 100, cakes: wedding ? [3, 6] : CAKES[(i * 4 + (i >> 3)) % CAKES.length] };
}

/* ── the rules ── */
/** The whole width of cake number `n` (0 = the one the tower starts from), as a share of the widest. */
export function wide(s: TowerLevel, n: number) {
  if (s.tiers) { let k = 0, left = n - 1; while (k < s.tiers.length - 1 && left >= s.tiers[k]) left -= s.tiers[k++]; return 1 - k * 0.27; }
  return s.twists.includes("narrow") ? 0.62 : 1;
}
const nth = (n: number, every: number, from: number) => n >= from && (n - from) % every === 0;
/** Cake number `n` is a golden one: it brings back what was cut. */
export const isGold = (s: TowerLevel, n: number) => s.twists.includes("gold") && nth(n, 4, 3);
/** What each of them is worth, in shares of the whole width. */
export const GOLD = 0.3, EXACT = 0.04;
/** Stars for what is left of the cake. */
export const STAR_AT = [0, 0.3, 0.58] as const;
export const starsFor = (left: number) => STAR_AT.filter((x) => left >= x).length;
/** Laid exactly: this close, in pixels of a screen 360 wide. */
export const NEAR = 7;

/** What moves: `x` is its left edge, `a` the phase of a swing. */
export interface Mover { x: number; w: number; dir: number; a: number; t: number }
export function enter(s: TowerLevel | null, n: number, w: number, W: number): Mover {
  const dir = n % 2 ? 1 : -1;
  return { x: dir > 0 ? -w * 0.35 : W - w * 0.65, w, dir, a: -Math.PI / 2, t: 0 };
}
/** One step of time. `n`: cakes on the tower already, the first one counted. */
export function move(s: TowerLevel | null, c: Mover, n: number, dt: number, W: number, pace: number, time: number) {
  c.t += dt;
  let v = (W / 360) * pace * (s ? Math.min(200 + n * 9, 320) * s.pace : Math.min(170 + n * 13, 560) * (n >= 12 ? 1 + 0.22 * Math.sin(time * 2.7) : 1));
  if (s?.twists.includes("swing")) {
    const A = W / 2 - c.w * 0.15, side = n % 2 ? 1 : -1;
    c.a += (v / A) * 1.18 * dt;
    const x = W / 2 - c.w / 2 + side * A * Math.sin(c.a);
    c.dir = x > c.x ? 1 : -1;
    c.x = x;
    return;
  }
  if (s?.twists.includes("rush")) v *= 1 + 0.62 * Math.sin(c.t * 4.2);
  c.x += c.dir * v * dt;
  const lo = -c.w * 0.35, hi = W - c.w * 0.65;
  if (c.x < lo) { c.x = lo; c.dir = 1; } else if (c.x > hi) { c.x = hi; c.dir = -1; }
}
/** How far cake number `i` leans out at this moment. */
export const lean = (s: TowerLevel | null, i: number, time: number, W: number) => (s?.twists.includes("sway") ? W * 0.085 * Math.min(1.5, (i / 7) ** 1.2) * Math.sin(time * 1.55) : 0);

export interface Landing { x: number; w: number; /** Cut off: where it starts and how wide. */ cut: [number, number] | null; exact: boolean; combo: number }
/** A cake let go over the tower's top (both in the same coordinates). `full`: the widest this cake may be. Null = missed. */
export function land(top: { x: number; w: number }, c: { x: number; w: number }, full: number, near: number, combo: number, gold: boolean, widest: number, grow = false): Landing | null {
  const left = Math.max(c.x, top.x), right = Math.min(c.x + c.w, top.x + top.w), over = right - left;
  if (over <= 4) return null;
  const exact = Math.abs(c.x + c.w / 2 - top.x - top.w / 2) <= near;
  let x = exact ? top.x + top.w / 2 - c.w / 2 : left, w = exact ? c.w : over;
  const cut: [number, number] | null = exact || c.w - over < 0.5 ? null : c.x < top.x ? [c.x, c.w - over] : [right, c.w - over];
  const more = (gold ? GOLD * widest : 0) + (exact && grow && combo > 0 ? EXACT * widest : 0);
  if (more) { const to = Math.min(full, w + more); x -= (to - w) / 2; w = to; }
  return { x, w, cut, exact, combo: exact ? combo + 1 : 0 };
}
