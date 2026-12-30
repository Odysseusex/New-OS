// The levels of «Три в ряд». A row of `map` is a row of cells: «.» a piece, space = no cell, x / X a crate (1 / 2 blows),
// o / O chocolate, i / I ice over a piece. `jam` lies under the pieces (a digit = its layers). `moves` and `stars` are not
// typed by hand: tools/m3-balance.js plays every level a few hundred times and writes BALANCE.

/** Our own goods, each with a colour and an outline of its own (owner, 27.12.2026). */
export const KINDS = [0, 1, 2, 3, 4] as const;
export const GOODS: Record<string, string> = {
  strawberry: "Клубника", roll: "Рулет",
  vatrushka: "Ватрушка", croissant: "Круассан", oreshek: "Орешек", tiramisu: "Тирамису",
  cloud: "Облако", norwegian: "Норвежский", banana: "Банановый", cheesecake: "Чизкейк", napoleon: "Наполеон",
  pistachio: "Фисташка", cinnabon: "Синнабон",
};
/** Which goods stand on a board together (owner, 28.12.2026: only those that differ). At most five, and among them never two of
 * one COLOUR — red (strawberry, roll), green (pistachio, cinnabon), golden (vatrushka, croissant, oreshek, cheesecake, napoleon), chocolate
 * (tiramisu, banana) — and never two of one SHAPE: wedge (norwegian, banana, cheesecake), cube (pistachio, tiramisu, napoleon), round bun
 * (vatrushka, oreshek, cinnabon), spiral (roll, cinnabon). tools/bake-art/pieces-pairs.py checks it and that the two most
 * alike differ by 23.5 or more at phone size. */
const SETS = [
  ["strawberry", "vatrushka", "cloud", "norwegian", "pistachio"],
  ["strawberry", "tiramisu", "cloud", "norwegian", "cinnabon"],
  ["strawberry", "cheesecake", "cloud", "tiramisu", "cinnabon"],
  ["strawberry", "croissant", "cloud", "tiramisu", "cinnabon"],
  ["strawberry", "oreshek", "cloud", "banana", "pistachio"],
  ["roll", "croissant", "cloud", "norwegian", "pistachio"],
  ["strawberry", "croissant", "cloud", "norwegian", "cinnabon"],
  ["roll", "oreshek", "cloud", "banana", "pistachio"],
  ["strawberry", "napoleon", "cloud", "banana", "cinnabon"],
  ["roll", "vatrushka", "cloud", "banana", "pistachio"],
  ["strawberry", "oreshek", "cloud", "norwegian", "pistachio"],
];
const FOURS = [
  ["strawberry", "vatrushka", "cloud", "pistachio"],
  ["strawberry", "napoleon", "cloud", "cinnabon"],
  ["strawberry", "cheesecake", "cloud", "pistachio"],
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
/** The orders of the guests (m3/guests.ts, the same order): FIRST is always what the guest loves. */
const GUEST_GOODS = ["strawberry", "cheesecake", "oreshek", "cinnabon", "banana", "roll", "vatrushka", "tiramisu", "croissant", "norwegian", "pistachio", "napoleon"];
export const GUEST_DRAFTS: Draft[] = [
  { kinds: 5, map: ROUND, goals: [n(FIRST, 30)] },
  { kinds: 5, map: HEART, goals: [n(FIRST, 26), n(THIRD, 26)] },
  { kinds: 5, map: CROSS, goals: [n(FIRST, 32)] },
  { kinds: 5, map: ["........", "........", "........", "..xxxx..", "..xxxx..", "........", "........", "........"], goals: [n(FIRST, 28), all(CRATE)] },
  { kinds: 5, map: TOWER, goals: [n(FIRST, 34)] },
  { kinds: 5, map: box(8, 8), jam: ["........", "........", "...11...", "..1111..", "..1111..", "...11...", "........", "........"], goals: [n(FIRST, 26), all(JAM)] },
  { kinds: 5, map: ["...  ...", "........", "........", "........", "........", "........", "........", "...  ..."], goals: [n(FIRST, 30), n(FOURTH, 24)] },
  { kinds: 5, map: ["........", "........", "........", "...ii...", "..iiii..", "...ii...", "........", "........"], goals: [n(FIRST, 26), all(ICE)] },
  { kinds: 5, map: HEART, goals: [n(FIRST, 36)] },
  { kinds: 5, map: ["........", "........", "x......x", "xx....xx", "xx....xx", "x......x", "........", "........"], goals: [n(FIRST, 28), all(CRATE)] },
  { kinds: 5, map: ROUND, jam: ROUND.map((_, r) => (r === 3 || r === 4 ? ".111111." : "........")), goals: [n(FIRST, 26), all(JAM)] },
  { kinds: 5, map: box(8, 8), goals: [n(FIRST, 30), n(SECOND, 24), n(FIFTH, 24)] },
];
// GUEST_BALANCE (tools/m3-balance.js writes these lines)
const GUEST_BALANCE: [number, [number, number, number]][] = [
  [17, [6000, 20500, 26500]],
  [21, [6000, 20000, 24500]],
  [22, [7000, 21500, 28000]],
  [17, [6000, 20000, 28000]],
  [20, [7000, 22500, 29000]],
  [15, [5500, 20500, 27000]],
  [20, [5500, 21500, 27000]],
  [18, [7000, 20000, 26500]],
  [25, [7000, 24000, 29000]],
  [18, [6000, 22000, 29000]],
  [16, [5500, 19000, 26000]],
  [18, [7500, 22500, 29500]],
];
/** The set that has the guest's favourite, turned so that it stands first. */
const setWith = (good: string) => {
  const s = SETS.find((x) => x.includes(good))!, i = s.indexOf(good);
  return [...s.slice(i), ...s.slice(0, i)];
};
export const GUEST_LEVELS: Level[] = GUEST_DRAFTS.map((d, i) => ({ ...d, goods: setWith(GUEST_GOODS[i]), moves: GUEST_BALANCE[i]?.[0] ?? 25, stars: GUEST_BALANCE[i]?.[1] ?? [2000, 9000, 15000] }));
export const LEVELS: Level[] = DRAFTS.map((d, i) => ({ ...d, goods: d.kinds < 5 ? FOURS[fours++ % FOURS.length] : SETS[i % SETS.length], moves: BALANCE[i]?.[0] ?? 25, stars: BALANCE[i]?.[1] ?? [2000, 9000, 15000] }));
export const isHard = (i: number) => (i + 1) % 5 === 0 && i > 5;
/** After the last level the road goes on: the later levels come round again, on fresh boards. */
export const levelAt = (i: number): Level => (i < LEVELS.length ? LEVELS[i] : LEVELS[15 + ((i - LEVELS.length) % (LEVELS.length - 15))]);
