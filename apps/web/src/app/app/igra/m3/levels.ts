// The levels of «Три в ряд». A row of `map` is a row of cells: «.» a piece, space = no cell, x / X a crate (1 / 2 blows),
// o / O chocolate, i / I ice over a piece. `jam` lies under the pieces (a digit = its layers). `moves` and `stars` are not
// typed by hand: tools/m3-balance.js plays every level a few hundred times and writes BALANCE.

import { BANK } from "./bank";
import { random } from "./rand";

/** Our own goods, each with a colour and an outline of its own (owner, 27.12.2026). */
export const KINDS = [0, 1, 2, 3, 4] as const;
export const GOODS: Record<string, string> = {
  strawberry: "Клубника", roll: "Рулет",
  vatrushka: "Ватрушка", croissant: "Круассан", oreshek: "Орешек", tiramisu: "Тирамису",
  puff: "Слойка", muffin: "Маффин", norwegian: "Норвежский", banana: "Банановый", cheesecake: "Чизкейк", napoleon: "Наполеон",
  pistachio: "Фисташка", cinnabon: "Синнабон",
};
/** Which goods stand on a board together (owner, 28.12.2026: only those that differ). At most five, always in the order red, golden, pale, chocolate,
 * green, and among them never two of one COLOUR — red (strawberry, roll), golden (vatrushka, croissant, oreshek, cheesecake, napoleon), pale (puff,
 * norwegian), chocolate (banana, tiramisu, muffin), green (pistachio, cinnabon) — and never two of one SHAPE: wedge (norwegian, banana, cheesecake),
 * cube (pistachio, tiramisu, napoleon), round bun (vatrushka, oreshek, cinnabon), spiral (roll, cinnabon), bar (puff), cup (muffin).
 * tools/bake-art/pieces-pairs.py checks it and that the two most alike differ by 23.5 or more at phone size. */
const SETS = [
  ["strawberry", "vatrushka", "puff", "banana", "pistachio"],
  ["strawberry", "croissant", "norwegian", "tiramisu", "cinnabon"],
  ["roll", "oreshek", "puff", "muffin", "pistachio"],
  ["strawberry", "cheesecake", "puff", "tiramisu", "cinnabon"],
  ["roll", "croissant", "norwegian", "muffin", "pistachio"],
  ["strawberry", "oreshek", "puff", "banana", "pistachio"],
  ["strawberry", "croissant", "puff", "muffin", "cinnabon"],
  ["roll", "vatrushka", "puff", "banana", "pistachio"],
  ["strawberry", "oreshek", "norwegian", "muffin", "pistachio"],
  ["strawberry", "cheesecake", "puff", "muffin", "pistachio"],
  ["strawberry", "vatrushka", "norwegian", "muffin", "pistachio"],
];
const FOURS = [
  ["strawberry", "vatrushka", "puff", "pistachio"],
  ["strawberry", "napoleon", "banana", "cinnabon"],
  ["strawberry", "cheesecake", "puff", "pistachio"],
];
let fours = 0;
export const JAM = -1;
export const ICE = -2;
export const CRATE = -3;
export const CHOCO = -4;
export const GOAL_NAMES: Record<number, string> = { [JAM]: "Варенье", [ICE]: "Лёд", [CRATE]: "Ящики", [CHOCO]: "Шоколад" };

export interface Level {
  map: string[];
  jam?: string[];
  kinds: number;
  goals: { k: number; n: number }[];
  /** Chocolate spreads when a move did not touch it. */
  grows?: boolean;
  /** What is new here: shown once, with a hand on the board. */
  teach?: "swap" | "rocket" | "plane" | "bomb" | "donut" | "combo" | "crate" | "jam" | "ice" | "choco";
  /** Pictures of the kinds, by number. */
  goods: string[];
  moves: number;
  stars: [number, number, number];
}
type Draft = Omit<Level, "goods" | "moves" | "stars">;
const all = (k: number) => ({ k, n: 0 });
const n = (k: number, count: number) => ({ k, n: count });
const [FIRST, SECOND, THIRD, FOURTH, FIFTH] = [0, 1, 2, 3, 4];
const box = (rows: number, cols: number) => Array.from({ length: rows }, () => ".".repeat(cols));
const jam = (map: string[], d = 1) => map.map((row) => Array.from(row, (ch) => (ch === " " ? "." : String(d))).join(""));

const ROUND = [" ...... ", "........", "........", "........", "........", "........", "........", " ...... "];
const CROSS = ["  ....  ", "  ....  ", "........", "........", "........", "........", "  ....  ", "  ....  "];
const HEART = [" ..  .. ", "........", "........", "........", "........", " ...... ", "  ....  ", "   ..   "];
const TOWER = ["  ....  ", " ...... ", " ...... ", "........", "........", "........", "........", "........"];

export const DRAFTS: Draft[] = [
  { teach: "swap", kinds: 4, map: box(6, 6), goals: [n(FIRST, 12)] },
  { teach: "rocket", kinds: 4, map: box(7, 7), goals: [n(SECOND, 18), n(THIRD, 18)] },
  { teach: "crate", kinds: 5, map: ["........", "........", "........", "........", "..xxxx..", "..xxxx..", "........", "........"], goals: [all(CRATE)] },
  { teach: "plane", kinds: 5, map: ROUND, goals: [n(FOURTH, 24), n(FIRST, 24)] },
  { teach: "jam", kinds: 5, map: box(8, 8), jam: ["........", "........", "........", "..1111..", "..1111..", "..1111..", "........", "........"], goals: [all(JAM)] },
  { teach: "bomb", kinds: 5, map: ["........", "........", "........", "xxx..xxx", "xxx..xxx", "........", "........", "........"], goals: [all(CRATE)] },
  { kinds: 5, map: CROSS, goals: [n(FIFTH, 26), n(SECOND, 26)] },
  { teach: "donut", kinds: 4, map: box(8, 8), goals: [n(THIRD, 45), n(FIRST, 45)] },
  { teach: "ice", kinds: 5, map: ["........", "........", "........", "........", "..iiii..", "..iiii..", "........", "........"], goals: [all(ICE)] },
  { kinds: 5, map: HEART, jam: jam(HEART), goals: [all(JAM)] },
  { teach: "combo", kinds: 5, map: ["........", "........", "........", "........", "XXXXXXXX", "........", "........", "........"], goals: [all(CRATE)] },
  { kinds: 5, map: ROUND, goals: [n(THIRD, 24), n(FOURTH, 24), n(SECOND, 24)] },
  { teach: "choco", kinds: 5, grows: true, map: ["........", "........", "........", "........", "........", "...oo...", "...oo...", "........"], goals: [all(CHOCO)] },
  { kinds: 5, map: TOWER, jam: TOWER.map((_, r) => (r > 4 ? "11111111" : "........")), goals: [all(JAM), n(FIRST, 25)] },
  { kinds: 5, map: ["........", "........", ".xx..xx.", ".xx..xx.", "........", ".xx..xx.", ".xx..xx.", "........"], goals: [all(CRATE), n(THIRD, 25)] },
  { kinds: 5, map: ["........", "........", ".i.i.i.i", "i.i.i.i.", ".i.i.i.i", "i.i.i.i.", "........", "........"], goals: [all(ICE)] },
  { kinds: 5, map: ["...  ...", "...  ...", "........", "........", "........", "........", "...  ...", "...  ..."], goals: [n(FIFTH, 35), n(FOURTH, 35)] },
  { kinds: 5, map: ["........", "........", "........", "..XXXX..", "..XxxX..", "..XxxX..", "..XXXX..", "........"], goals: [all(CRATE)] },
  { kinds: 5, map: box(8, 8), jam: ["........", ".222222.", ".2....2.", ".2....2.", ".2....2.", ".2....2.", ".222222.", "........"], goals: [all(JAM)] },
  { kinds: 5, grows: true, map: ["........", "........", "........", "........", "........", "oooooooo", "........", "........"], goals: [all(CHOCO)] },
  { kinds: 4, map: ROUND, goals: [n(FIRST, 60), n(THIRD, 60)] },
  { kinds: 5, map: ["........", "........", "........", "IIIIIIII", "IIIIIIII", "........", "........", "........"], goals: [all(ICE)] },
  { kinds: 5, map: ["   ..   ", "  ....  ", " ...... ", "........", "........", " ...... ", "  ....  ", "   ..   "], jam: ["........", "........", "...11...", "..1111..", "..1111..", "...11...", "........", "........"], goals: [all(JAM), n(FOURTH, 24)] },
  { kinds: 5, map: ["........", "........", "x......x", "xx....xx", "xxx..xxx", "xx....xx", "x......x", "........"], jam: ["........", "........", "........", "...11...", "...11...", "...11...", "........", "........"], goals: [all(CRATE), all(JAM)] },
  { kinds: 5, map: box(8, 8), goals: [n(THIRD, 32), n(FIFTH, 32)] },
  { kinds: 5, grows: true, map: ["........", "........", "........", "...oo...", "..oooo..", "...oo...", "........", "........"], jam: ["........", "........", "........", "...11...", "..1111..", "...11...", "........", "........"], goals: [all(CHOCO), all(JAM)] },
  { kinds: 5, map: ["........", "........", "..i..i..", ".ixiixi.", "..i..i..", ".ixiixi.", "..i..i..", "........"], goals: [all(ICE), all(CRATE)] },
  { kinds: 5, map: CROSS, jam: jam(CROSS), goals: [all(JAM)] },
  { kinds: 5, map: ["........", "........", "........", "XX....XX", "XX....XX", "XX....XX", "........", "........"], goals: [all(CRATE), n(SECOND, 30)] },
  { kinds: 5, map: HEART, jam: jam(HEART, 2), goals: [all(JAM)] },
  { kinds: 4, map: box(8, 8), goals: [n(SECOND, 55), n(FOURTH, 55)] },
  { kinds: 5, grows: true, map: ["........", "........", "........", "........", "ii....ii", "io....oi", "oo....oo", "oo....oo"], goals: [all(CHOCO), all(ICE)] },
  { kinds: 5, map: ["...  ...", "...  ...", "...  ...", "........", "........", "xxx..xxx", "xxx..xxx", "xxx..xxx"], goals: [all(CRATE), n(FIRST, 28)] },
  { kinds: 5, map: ["........", "........", ".iIIIIi.", ".i....i.", ".i....i.", ".iIIIIi.", "........", "........"], goals: [all(ICE)] },
  { kinds: 5, map: ROUND, jam: ROUND.map((_, r) => (r > 1 && r < 6 ? "..1111.." : "........")), goals: [all(JAM), n(THIRD, 30)] },
  { kinds: 5, map: ["........", "........", "X.X..X.X", "........", "X.X..X.X", "........", "X.X..X.X", "........"], goals: [all(CRATE), n(FIFTH, 30)] },
  { kinds: 5, grows: true, map: TOWER.map((row, r) => (r === 5 || r === 6 ? "..oOOo.." : row)), goals: [all(CHOCO), n(THIRD, 30)] },
  { kinds: 5, map: box(8, 8), jam: jam(box(8, 8)), goals: [all(JAM)] },
  { kinds: 5, map: ["........", "........", "..iiii..", "XX.XX.XX", "..iiii..", "........", "........", "........"], goals: [all(CRATE), all(ICE)] },
  { kinds: 5, map: ["........", "........", ".XX..XX.", ".XX..XX.", "...OO...", ".XX..XX.", ".XX..XX.", "........"], jam: ["........", "........", "...22...", "...22...", ".22..22.", "...22...", "...22...", "........"], goals: [all(CRATE), all(JAM), all(CHOCO)] },
];

/** How often the middling player should win: nearly always at first, a hard one every fifth and tenth, a rest after it. */
export const TARGET = (i: number) => (i < 5 ? 0.98 : i < 9 ? 0.9 : (i + 1) % 10 === 0 ? 0.45 : (i + 1) % 5 === 0 ? 0.58 : (i + 1) % 10 === 1 ? 0.9 : 0.74);

// BALANCE (tools/m3-balance.js writes these lines)
const BALANCE: [number, [number, number, number]][] = [
  [10, [3000, 11500, 16500]],
  [12, [3000, 18000, 25500]],
  [15, [4500, 15000, 19500]],
  [22, [6500, 23500, 30500]],
  [15, [5000, 16000, 21000]],
  [18, [5500, 19500, 26000]],
  [21, [5500, 20500, 25500]],
  [13, [9500, 40500, 54000]],
  [16, [3500, 16000, 22000]],
  [20, [7000, 23000, 28500]],
  [22, [6500, 22500, 30000]],
  [15, [5000, 19000, 24500]],
  [8, [2500, 9500, 15000]],
  [19, [5500, 22500, 30000]],
  [14, [5000, 18500, 26000]],
  [20, [6000, 22500, 31000]],
  [25, [8000, 23000, 29000]],
  [22, [8000, 23000, 30000]],
  [21, [8000, 28500, 39000]],
  [8, [2000, 10500, 15500]],
  [18, [13500, 47500, 64500]],
  [39, [13000, 39000, 48000]],
  [16, [4000, 15000, 19000]],
  [19, [7500, 23500, 30000]],
  [15, [7000, 21500, 28000]],
  [11, [4000, 15000, 19500]],
  [19, [4500, 19500, 26500]],
  [23, [8500, 26000, 32000]],
  [25, [10000, 29000, 37500]],
  [32, [13000, 39000, 47000]],
  [15, [13000, 44500, 65000]],
  [29, [12000, 34500, 46000]],
  [24, [7000, 23000, 29000]],
  [33, [7000, 30500, 37500]],
  [13, [7000, 19500, 26500]],
  [22, [6000, 27000, 34500]],
  [21, [7500, 24500, 31500]],
  [24, [11500, 33500, 46000]],
  [18, [4500, 17500, 24500]],
  [22, [10000, 28000, 36500]],
];
export const LEVELS: Level[] = DRAFTS.map((d, i) => ({ ...d, goods: d.kinds < 5 ? FOURS[fours++ % FOURS.length] : SETS[i % SETS.length], moves: BALANCE[i]?.[0] ?? 25, stars: BALANCE[i]?.[1] ?? [2000, 9000, 15000] }));
export const isHard = (i: number) => (i + 1) % 5 === 0 && i > 5;

/* ── and on, without an end: levels made by themselves (owner, 01.01.2027: «ненавижу ограничения») ── */
const DIAMOND = ["   ..   ", "  ....  ", " ...... ", "........", "........", " ...... ", "  ....  ", "   ..   "];
const SPLIT = ["...  ...", "...  ...", "........", "........", "........", "........", "...  ...", "...  ..."];
const RING = ["........", "........", "........", "...  ...", "...  ...", "........", "........", "........"];
const GLASS = ["........", "........", " ...... ", "  ....  ", "  ....  ", " ...... ", "........", "........"];
const CUP = [".      .", "..    ..", "...  ...", "........", "........", "........", "........", "........"];
const WINGS = [" ..  .. ", "........", "........", " ...... ", " ...... ", "........", "........", " ..  .. "];
const SHAPES = [box(8, 8), ROUND, CROSS, box(8, 8), HEART, TOWER, DIAMOND, SPLIT, box(8, 8), RING, GLASS, CUP, WINGS];
/** Level number `i` of the road after the hand-made ones: a shape, one or two obstacles laid out symmetrically, what to gather. */
export function made(i: number, /** Another layout of the same idea: the first came out too long or too hard. */ other = 0): Draft {
  const r = random(i * 7919 + 13 + other * 104729), of = (n: number) => Math.floor(r() * n);
  const map = SHAPES[(i * 5 + of(3)) % SHAPES.length].map((x) => Array.from(x)), rows = map.length, under = map.map((x) => x.map(() => "."));
  /** A symmetrical pattern of about `want` cells, never in the two rows where new goods fall in. */
  const motif = (want: number, lay: (y: number, x: number) => void) => {
    const kind = of(4), cy = 2.5 + r() * 3, free: [number, number, number][] = [];
    for (let y = 2; y < rows; y++) for (let x = 0; x < 4; x++) if (map[y][x] === "." && map[y][7 - x] === ".") {
      const far = kind === 0 ? Math.hypot(y - cy, 3.5 - x) : kind === 1 ? Math.abs(y - cy) * 3 + (3 - x) * 0.2 : kind === 2 ? (x + y) % 2 * 6 + Math.abs(y - cy) : Math.abs(x - 1.2) * 2 + Math.abs(y - cy) * 0.6;
      free.push([far + r() * 0.6, y, x]);
    }
    free.sort((a, b) => a[0] - b[0]);
    for (const [, y, x] of free.slice(0, Math.round(want / 2))) { lay(y, x); lay(y, 7 - x); }
  };
  const put = (weak: string, strong: string, part: number) => (y: number, x: number) => { map[y][x] = r() < part ? strong : weak; };
  const goals: Draft["goals"] = [], what = [0, 1, 2, 3, 4, 5, 1, 2, 6, 3][i % 10], grown = Math.min(1, i / 300);
  let grows = false;
  if (what === 1 || what === 5) { motif(8 + of(7) + grown * 4, put("x", "X", 0.15 + grown * 0.35)); goals.push(all(CRATE)); }
  if (what === 3 || what === 6) { motif(8 + of(7) + grown * 4, put("i", "I", 0.1 + grown * 0.35)); goals.push(all(ICE)); }
  if (what === 4) { motif(4 + of(4), put("o", "O", 0.3 * grown)); goals.push(all(CHOCO)); grows = true; }
  if (what === 2 || what === 5 || what === 6) { motif(12 + of(10) + grown * 6, (y, x) => { under[y][x] = r() < grown * 0.35 ? "2" : "1"; }); goals.push(all(JAM)); }
  if (what === 0) { const a = of(5), b = (a + 1 + of(4)) % 5; goals.push(n(a, 24 + of(10)), n(b, 24 + of(10))); }
  else if (goals.length === 1 && r() < 0.5) goals.push(n(of(5), 16 + of(10)));
  return { kinds: 5, map: map.map((x) => x.join("")), ...(under.some((x) => x.some((c) => c !== ".")) ? { jam: under.map((x) => x.join("")) } : {}), ...(grows ? { grows } : {}), goals };
}
/** Level number `i`, any. The made ones are weighed beforehand (bank.ts: moves, star scores / 500, which layout); past the
 * bank the same ones come with other goods. */
export function levelAt(i: number): Level {
  if (i < LEVELS.length) return LEVELS[i];
  const k = i - LEVELS.length, n = k % BANK.length, [moves, a, b, c, other] = BANK[n];
  return { ...made(n, other), goods: SETS[(k * 7 + Math.floor(k / BANK.length) * 3) % SETS.length], moves, stars: [a * 500, b * 500, c * 500] };
}
