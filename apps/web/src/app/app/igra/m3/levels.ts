// The levels of «Три в ряд». A row of `map` is a row of cells: «.» a piece, space = no cell, x / X a crate (1 / 2 blows),
// o / O chocolate, i / I ice over a piece. `jam` lies under the pieces (a digit = its layers). `moves` and `stars` are not
// typed by hand: tools/m3-balance.js plays every level a few hundred times and writes BALANCE.

/** Our own goods, each with a colour and an outline of its own (owner, 27.12.2026). */
export const KINDS = [0, 1, 2, 3, 4] as const;
export const GOODS: Record<string, string> = { strawberry: "Клубника", vatrushka: "Ватрушка", cloud: "Облако", norwegian: "Норвежский", croissant: "Круассан", pistachio: "Фисташка", oreshek: "Орешек" };
/** What the five kinds look like on a level: one red, one vanilla, one sunny slice, one green and a golden one that changes
 * from level to level (never two golden ones together). */
const BAKED = ["vatrushka", "croissant", "oreshek", "pistachio"];
const goodsOf = (i: number, kinds: number) => ["strawberry", BAKED[kinds < 5 ? i % 4 : i % 3], "cloud", "norwegian", "pistachio"];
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
const [STRAWBERRY, BAKED_1, CLOUD, NORWEGIAN, BAKED_5] = [0, 1, 2, 3, 4];
const box = (rows: number, cols: number) => Array.from({ length: rows }, () => ".".repeat(cols));
const jam = (map: string[], d = 1) => map.map((row) => Array.from(row, (ch) => (ch === " " ? "." : String(d))).join(""));

const ROUND = [" ...... ", "........", "........", "........", "........", "........", "........", " ...... "];
const CROSS = ["  ....  ", "  ....  ", "........", "........", "........", "........", "  ....  ", "  ....  "];
const HEART = [" ..  .. ", "........", "........", "........", "........", " ...... ", "  ....  ", "   ..   "];
const TOWER = ["  ....  ", " ...... ", " ...... ", "........", "........", "........", "........", "........"];

export const DRAFTS: Draft[] = [
  { teach: "swap", kinds: 4, map: box(6, 6), goals: [n(STRAWBERRY, 12)] },
  { teach: "rocket", kinds: 4, map: box(7, 7), goals: [n(BAKED_1, 18), n(CLOUD, 18)] },
  { teach: "crate", kinds: 5, map: ["........", "........", "........", "........", "..xxxx..", "..xxxx..", "........", "........"], goals: [all(CRATE)] },
  { teach: "plane", kinds: 5, map: ROUND, goals: [n(NORWEGIAN, 24), n(STRAWBERRY, 24)] },
  { teach: "jam", kinds: 5, map: box(8, 8), jam: ["........", "........", "........", "..1111..", "..1111..", "..1111..", "........", "........"], goals: [all(JAM)] },
  { teach: "bomb", kinds: 5, map: ["........", "........", "........", "xxx..xxx", "xxx..xxx", "........", "........", "........"], goals: [all(CRATE)] },
  { kinds: 5, map: CROSS, goals: [n(BAKED_5, 26), n(BAKED_1, 26)] },
  { teach: "donut", kinds: 4, map: box(8, 8), goals: [n(CLOUD, 45), n(STRAWBERRY, 45)] },
  { teach: "ice", kinds: 5, map: ["........", "........", "........", "........", "..iiii..", "..iiii..", "........", "........"], goals: [all(ICE)] },
  { kinds: 5, map: HEART, jam: jam(HEART), goals: [all(JAM)] },
  { teach: "combo", kinds: 5, map: ["........", "........", "........", "........", "XXXXXXXX", "........", "........", "........"], goals: [all(CRATE)] },
  { kinds: 5, map: ROUND, goals: [n(CLOUD, 24), n(NORWEGIAN, 24), n(BAKED_1, 24)] },
  { teach: "choco", kinds: 5, grows: true, map: ["........", "........", "........", "........", "........", "...oo...", "...oo...", "........"], goals: [all(CHOCO)] },
  { kinds: 5, map: TOWER, jam: TOWER.map((_, r) => (r > 4 ? "11111111" : "........")), goals: [all(JAM), n(STRAWBERRY, 25)] },
  { kinds: 5, map: ["........", "........", ".xx..xx.", ".xx..xx.", "........", ".xx..xx.", ".xx..xx.", "........"], goals: [all(CRATE), n(CLOUD, 25)] },
  { kinds: 5, map: ["........", "........", ".i.i.i.i", "i.i.i.i.", ".i.i.i.i", "i.i.i.i.", "........", "........"], goals: [all(ICE)] },
  { kinds: 5, map: ["...  ...", "...  ...", "........", "........", "........", "........", "...  ...", "...  ..."], goals: [n(BAKED_5, 35), n(NORWEGIAN, 35)] },
  { kinds: 5, map: ["........", "........", "........", "..XXXX..", "..XxxX..", "..XxxX..", "..XXXX..", "........"], goals: [all(CRATE)] },
  { kinds: 5, map: box(8, 8), jam: ["........", ".222222.", ".2....2.", ".2....2.", ".2....2.", ".2....2.", ".222222.", "........"], goals: [all(JAM)] },
  { kinds: 5, grows: true, map: ["........", "........", "........", "........", "........", "oooooooo", "........", "........"], goals: [all(CHOCO)] },
  { kinds: 4, map: ROUND, goals: [n(STRAWBERRY, 60), n(CLOUD, 60)] },
  { kinds: 5, map: ["........", "........", "........", "IIIIIIII", "IIIIIIII", "........", "........", "........"], goals: [all(ICE)] },
  { kinds: 5, map: ["   ..   ", "  ....  ", " ...... ", "........", "........", " ...... ", "  ....  ", "   ..   "], jam: ["........", "........", "...11...", "..1111..", "..1111..", "...11...", "........", "........"], goals: [all(JAM), n(NORWEGIAN, 24)] },
  { kinds: 5, map: ["........", "........", "x......x", "xx....xx", "xxx..xxx", "xx....xx", "x......x", "........"], jam: ["........", "........", "........", "...11...", "...11...", "...11...", "........", "........"], goals: [all(CRATE), all(JAM)] },
  { kinds: 5, map: box(8, 8), goals: [n(CLOUD, 32), n(BAKED_5, 32)] },
  { kinds: 5, grows: true, map: ["........", "........", "........", "...oo...", "..oooo..", "...oo...", "........", "........"], jam: ["........", "........", "........", "...11...", "..1111..", "...11...", "........", "........"], goals: [all(CHOCO), all(JAM)] },
  { kinds: 5, map: ["........", "........", "..i..i..", ".ixiixi.", "..i..i..", ".ixiixi.", "..i..i..", "........"], goals: [all(ICE), all(CRATE)] },
  { kinds: 5, map: CROSS, jam: jam(CROSS), goals: [all(JAM)] },
  { kinds: 5, map: ["........", "........", "........", "XX....XX", "XX....XX", "XX....XX", "........", "........"], goals: [all(CRATE), n(BAKED_1, 30)] },
  { kinds: 5, map: HEART, jam: jam(HEART, 2), goals: [all(JAM)] },
  { kinds: 4, map: box(8, 8), goals: [n(BAKED_1, 55), n(NORWEGIAN, 55)] },
  { kinds: 5, grows: true, map: ["........", "........", "........", "........", "ii....ii", "io....oi", "oo....oo", "oo....oo"], goals: [all(CHOCO), all(ICE)] },
  { kinds: 5, map: ["...  ...", "...  ...", "...  ...", "........", "........", "xxx..xxx", "xxx..xxx", "xxx..xxx"], goals: [all(CRATE), n(STRAWBERRY, 28)] },
  { kinds: 5, map: ["........", "........", ".iIIIIi.", ".i....i.", ".i....i.", ".iIIIIi.", "........", "........"], goals: [all(ICE)] },
  { kinds: 5, map: ROUND, jam: ROUND.map((_, r) => (r > 1 && r < 6 ? "..1111.." : "........")), goals: [all(JAM), n(CLOUD, 30)] },
  { kinds: 5, map: ["........", "........", "X.X..X.X", "........", "X.X..X.X", "........", "X.X..X.X", "........"], goals: [all(CRATE), n(BAKED_5, 30)] },
  { kinds: 5, grows: true, map: TOWER.map((row, r) => (r === 5 || r === 6 ? "..oOOo.." : row)), goals: [all(CHOCO), n(CLOUD, 30)] },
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
export const LEVELS: Level[] = DRAFTS.map((d, i) => ({ ...d, goods: goodsOf(i, d.kinds), moves: BALANCE[i]?.[0] ?? 25, stars: BALANCE[i]?.[1] ?? [2000, 9000, 15000] }));
export const isHard = (i: number) => (i + 1) % 5 === 0 && i > 5;
/** After the last level the road goes on: the later levels come round again, on fresh boards. */
export const levelAt = (i: number): Level => (i < LEVELS.length ? LEVELS[i] : LEVELS[15 + ((i - LEVELS.length) % (LEVELS.length - 15))]);
