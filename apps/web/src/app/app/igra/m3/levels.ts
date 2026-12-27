// The levels of «Три в ряд». A row of `map` is a row of cells: «.» a piece, space = no cell, x / X a crate (1 / 2 blows),
// o / O chocolate, i / I ice over a piece. `jam` lies under the pieces (a digit = its layers). `moves` and `stars` are not
// typed by hand: tools/m3-balance.js plays every level a few hundred times and writes BALANCE.

/** Our own goods, each with a colour and an outline of its own (owner, 27.12.2026). */
export const KINDS = ["strawberry", "samsa", "lemonade", "kartoshka", "frambini", "cloud"] as const;
export const KIND_NAMES = ["Клубника", "Самса", "Лимонад", "Картошка", "Фрамбини", "Облако"];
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
  moves: number;
  stars: [number, number, number];
}
type Draft = Omit<Level, "moves" | "stars">;
const all = (k: number) => ({ k, n: 0 });
const n = (k: number, count: number) => ({ k, n: count });
const [STRAWBERRY, SAMSA, LEMONADE, KARTOSHKA, FRAMBINI, CLOUD] = [0, 1, 2, 3, 4, 5];
const box = (rows: number, cols: number) => Array.from({ length: rows }, () => ".".repeat(cols));
const jam = (map: string[], d = 1) => map.map((row) => Array.from(row, (ch) => (ch === " " ? "." : String(d))).join(""));

const ROUND = [" ...... ", "........", "........", "........", "........", "........", "........", " ...... "];
const CROSS = ["  ....  ", "  ....  ", "........", "........", "........", "........", "  ....  ", "  ....  "];
const HEART = [" ..  .. ", "........", "........", "........", "........", " ...... ", "  ....  ", "   ..   "];
const TOWER = ["  ....  ", " ...... ", " ...... ", "........", "........", "........", "........", "........"];

export const DRAFTS: Draft[] = [
  { teach: "swap", kinds: 4, map: box(6, 6), goals: [n(STRAWBERRY, 12)] },
  { teach: "rocket", kinds: 4, map: box(7, 7), goals: [n(SAMSA, 18), n(LEMONADE, 18)] },
  { teach: "crate", kinds: 5, map: ["........", "........", "........", "........", "..xxxx..", "..xxxx..", "........", "........"], goals: [all(CRATE)] },
  { teach: "plane", kinds: 5, map: ROUND, goals: [n(KARTOSHKA, 24), n(STRAWBERRY, 24)] },
  { teach: "jam", kinds: 5, map: box(8, 8), jam: ["........", "........", "........", "..1111..", "..1111..", "..1111..", "........", "........"], goals: [all(JAM)] },
  { teach: "bomb", kinds: 5, map: ["........", "........", "........", "xxx..xxx", "xxx..xxx", "........", "........", "........"], goals: [all(CRATE)] },
  { kinds: 5, map: CROSS, goals: [n(FRAMBINI, 26), n(SAMSA, 26)] },
  { teach: "donut", kinds: 4, map: box(8, 8), goals: [n(LEMONADE, 45), n(STRAWBERRY, 45)] },
  { teach: "ice", kinds: 5, map: ["........", "........", "........", "........", "..iiii..", "..iiii..", "........", "........"], goals: [all(ICE)] },
  { kinds: 5, map: HEART, jam: jam(HEART), goals: [all(JAM)] },
  { teach: "combo", kinds: 5, map: ["........", "........", "........", "........", "XXXXXXXX", "........", "........", "........"], goals: [all(CRATE)] },
  { kinds: 6, map: ROUND, goals: [n(CLOUD, 24), n(KARTOSHKA, 24), n(SAMSA, 24)] },
  { teach: "choco", kinds: 5, grows: true, map: ["........", "........", "........", "........", "........", "...oo...", "...oo...", "........"], goals: [all(CHOCO)] },
  { kinds: 5, map: TOWER, jam: TOWER.map((_, r) => (r > 4 ? "11111111" : "........")), goals: [all(JAM), n(STRAWBERRY, 25)] },
  { kinds: 5, map: ["........", "........", ".xx..xx.", ".xx..xx.", "........", ".xx..xx.", ".xx..xx.", "........"], goals: [all(CRATE), n(LEMONADE, 25)] },
  { kinds: 5, map: ["........", "........", ".i.i.i.i", "i.i.i.i.", ".i.i.i.i", "i.i.i.i.", "........", "........"], goals: [all(ICE)] },
  { kinds: 5, map: ["...  ...", "...  ...", "........", "........", "........", "........", "...  ...", "...  ..."], goals: [n(FRAMBINI, 35), n(KARTOSHKA, 35)] },
  { kinds: 5, map: ["........", "........", "........", "..XXXX..", "..XxxX..", "..XxxX..", "..XXXX..", "........"], goals: [all(CRATE)] },
  { kinds: 5, map: box(8, 8), jam: ["........", ".222222.", ".2....2.", ".2....2.", ".2....2.", ".2....2.", ".222222.", "........"], goals: [all(JAM)] },
  { kinds: 5, grows: true, map: ["........", "........", "........", "........", "........", "oooooooo", "........", "........"], goals: [all(CHOCO)] },
  { kinds: 4, map: ROUND, goals: [n(STRAWBERRY, 60), n(LEMONADE, 60)] },
  { kinds: 5, map: ["........", "........", "........", "IIIIIIII", "IIIIIIII", "........", "........", "........"], goals: [all(ICE)] },
  { kinds: 5, map: ["   ..   ", "  ....  ", " ...... ", "........", "........", " ...... ", "  ....  ", "   ..   "], jam: ["........", "........", "...11...", "..1111..", "..1111..", "...11...", "........", "........"], goals: [all(JAM), n(KARTOSHKA, 24)] },
  { kinds: 5, map: ["........", "........", "x......x", "xx....xx", "xxx..xxx", "xx....xx", "x......x", "........"], jam: ["........", "........", "........", "...11...", "...11...", "...11...", "........", "........"], goals: [all(CRATE), all(JAM)] },
  { kinds: 6, map: box(8, 8), goals: [n(CLOUD, 32), n(FRAMBINI, 32)] },
  { kinds: 5, grows: true, map: ["........", "........", "........", "...oo...", "..oooo..", "...oo...", "........", "........"], jam: ["........", "........", "........", "...11...", "..1111..", "...11...", "........", "........"], goals: [all(CHOCO), all(JAM)] },
  { kinds: 5, map: ["........", "........", "..i..i..", ".ixiixi.", "..i..i..", ".ixiixi.", "..i..i..", "........"], goals: [all(ICE), all(CRATE)] },
  { kinds: 5, map: CROSS, jam: jam(CROSS), goals: [all(JAM)] },
  { kinds: 5, map: ["........", "........", "........", "XX....XX", "XX....XX", "XX....XX", "........", "........"], goals: [all(CRATE), n(SAMSA, 30)] },
  { kinds: 5, map: HEART, jam: jam(HEART, 2), goals: [all(JAM)] },
  { kinds: 4, map: box(8, 8), goals: [n(SAMSA, 55), n(KARTOSHKA, 55)] },
  { kinds: 5, grows: true, map: ["........", "........", "........", "........", "ii....ii", "io....oi", "oo....oo", "oo....oo"], goals: [all(CHOCO), all(ICE)] },
  { kinds: 5, map: ["...  ...", "...  ...", "...  ...", "........", "........", "xxx..xxx", "xxx..xxx", "xxx..xxx"], goals: [all(CRATE), n(STRAWBERRY, 28)] },
  { kinds: 5, map: ["........", "........", ".iIIIIi.", ".i....i.", ".i....i.", ".iIIIIi.", "........", "........"], goals: [all(ICE)] },
  { kinds: 6, map: ROUND, jam: ROUND.map((_, r) => (r > 1 && r < 6 ? "..1111.." : "........")), goals: [all(JAM), n(CLOUD, 30)] },
  { kinds: 5, map: ["........", "........", "X.X..X.X", "........", "X.X..X.X", "........", "X.X..X.X", "........"], goals: [all(CRATE), n(FRAMBINI, 30)] },
  { kinds: 5, grows: true, map: TOWER.map((row, r) => (r === 5 || r === 6 ? "..oOOo.." : row)), goals: [all(CHOCO), n(LEMONADE, 30)] },
  { kinds: 5, map: box(8, 8), jam: jam(box(8, 8)), goals: [all(JAM)] },
  { kinds: 5, map: ["........", "........", "..iiii..", "XX.XX.XX", "..iiii..", "........", "........", "........"], goals: [all(CRATE), all(ICE)] },
  { kinds: 5, map: ["........", "........", ".XX..XX.", ".XX..XX.", "...OO...", ".XX..XX.", ".XX..XX.", "........"], jam: ["........", "........", "...22...", "...22...", ".22..22.", "...22...", "...22...", "........"], goals: [all(CRATE), all(JAM), all(CHOCO)] },
];

/** How often the middling player should win: nearly always at first, a hard one every fifth and tenth, a rest after it. */
export const TARGET = (i: number) => (i < 5 ? 0.98 : i < 9 ? 0.9 : (i + 1) % 10 === 0 ? 0.45 : (i + 1) % 5 === 0 ? 0.58 : (i + 1) % 10 === 1 ? 0.9 : 0.74);

// BALANCE (tools/m3-balance.js writes these lines)
const BALANCE: [number, [number, number, number]][] = [
  [10, [2000, 10500, 14000]],
  [11, [4500, 17000, 26500]],
  [12, [2500, 12000, 16500]],
  [20, [5500, 22000, 28500]],
  [15, [5500, 16500, 22000]],
  [14, [3500, 15500, 21500]],
  [20, [6000, 19000, 25000]],
  [13, [10000, 38500, 53500]],
  [15, [4000, 15000, 21000]],
  [21, [8500, 25000, 32000]],
  [21, [6000, 21000, 28500]],
  [27, [6500, 19000, 26000]],
  [9, [3000, 9500, 14000]],
  [19, [7000, 23500, 29000]],
  [15, [6000, 20000, 25000]],
  [21, [7000, 24500, 32500]],
  [26, [8500, 23000, 30000]],
  [22, [6500, 22500, 30000]],
  [21, [7500, 30000, 39500]],
  [8, [2500, 9500, 16000]],
  [17, [13000, 48500, 63500]],
  [43, [14500, 41000, 51000]],
  [18, [5000, 16500, 20500]],
  [17, [6000, 20000, 28000]],
  [28, [7500, 22000, 27500]],
  [13, [4000, 15500, 20000]],
  [17, [5000, 19000, 26000]],
  [24, [9500, 25500, 31500]],
  [25, [9500, 28000, 38000]],
  [33, [14000, 41000, 47000]],
  [15, [14000, 48000, 61000]],
  [29, [10000, 36500, 45500]],
  [24, [7000, 21500, 28000]],
  [37, [9500, 33000, 42000]],
  [25, [7000, 21000, 27500]],
  [21, [6000, 26000, 34000]],
  [22, [8500, 23500, 29500]],
  [25, [12000, 36500, 44500]],
  [18, [5000, 18500, 24500]],
  [22, [9000, 27000, 35500]],
];
export const LEVELS: Level[] = DRAFTS.map((d, i) => ({ ...d, moves: BALANCE[i]?.[0] ?? 25, stars: BALANCE[i]?.[1] ?? [2000, 9000, 15000] }));
export const isHard = (i: number) => (i + 1) % 5 === 0 && i > 5;
/** After the last level the road goes on: the later levels come round again, on fresh boards. */
export const levelAt = (i: number): Level => (i < LEVELS.length ? LEVELS[i] : LEVELS[15 + ((i - LEVELS.length) % (LEVELS.length - 15))]);
