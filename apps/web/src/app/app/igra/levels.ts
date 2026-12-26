// The levels of «Три в ряд». `moves` and `stars` are not guessed: tools/m3-balance.js plays every level a few hundred
// times with a middling player and says how often it is won — change a goal, run it, copy the figures.

export const N = 8;
export const KINDS = ["berry", "banana", "baguette", "samsa", "vatrushka", "pistachio"] as const;
export const KIND_NAMES = ["Малиновый торт", "Банан в шоколаде", "Багет", "Самса", "Ватрушка", "Фисташковый торт"];
export const CREAM = -1;
const K = { berry: 0, banana: 1, baguette: 2, samsa: 3, vatrushka: 4, pistachio: 5 };

export type Goal = { k: number; n: number };
/** `cream` says how many layers of cream lie on a cell (0, 1 or 2). */
export type Level = { moves: number; goals: Goal[]; cream?: (r: number, c: number) => number; stars: [number, number, number] };

const on = (test: (r: number, c: number) => boolean, layers = 1) => (r: number, c: number) => (test(r, c) ? layers : 0);
const ring = (r: number, c: number) => Math.min(r, c, N - 1 - r, N - 1 - c);
const far = (r: number, c: number) => Math.abs(r - 3.5) + Math.abs(c - 3.5);
const heart = ["01100110", "11111111", "11111111", "11111111", "01111110", "00111100", "00011000", "00000000"];
const cup = ["11111111", "10000001", "10000001", "10000001", "10000001", "01000010", "00111100", "00000000"];
const pic = (rows: string[], layers = 1) => (r: number, c: number) => (rows[r][c] === "1" ? layers : 0);
const cream: Goal = { k: CREAM, n: 0 };
const g = (k: keyof typeof K, n: number): Goal => ({ k: K[k], n });

type Draft = Omit<Level, "moves" | "stars">;
export const DRAFTS: Draft[] = [
  { goals: [g("samsa", 12)] },
  { goals: [g("berry", 14), g("banana", 14)] },
  { goals: [cream], cream: on((r, c) => r >= 2 && r <= 5 && c >= 2 && c <= 5) },
  { goals: [g("baguette", 24)] },
  { goals: [cream, g("vatrushka", 14)], cream: on((r) => r === 3 || r === 4) },
  { goals: [g("pistachio", 28)] },
  { goals: [cream], cream: on((r, c) => far(r, c) <= 3) },
  { goals: [g("berry", 24), g("samsa", 24)] },
  { goals: [cream], cream: on((r, c) => ring(r, c) === 1) },
  { goals: [g("banana", 26), g("baguette", 26)] },
  // the first double cream
  { goals: [cream], cream: on((r, c) => r >= 3 && r <= 4 && c >= 2 && c <= 5, 2) },
  { goals: [g("vatrushka", 20), g("pistachio", 20), g("samsa", 20)] },
  { goals: [cream], cream: pic(heart) },
  { goals: [cream, g("berry", 20)], cream: on((r, c) => ring(r, c) > 0 && (r + c) % 2 === 0) },
  { goals: [g("baguette", 40)] },
  { goals: [cream], cream: on((r, c) => (c === 2 || c === 5) && r > 0 && r < 7, 2) },
  { goals: [cream, g("pistachio", 24)], cream: on((r, c) => ring(r, c) > 0 && (r === c || r + c === N - 1)) },
  { goals: [g("banana", 30), g("samsa", 30)] },
  { goals: [cream], cream: on((r) => r >= 2 && r <= 5) },
  { goals: [cream], cream: pic(cup) },
  { goals: [g("berry", 26), g("vatrushka", 26), g("baguette", 26)] },
  { goals: [cream], cream: (r, c) => (ring(r, c) === 3 ? 2 : ring(r, c) === 2 ? 1 : 0) },
  { goals: [cream, g("samsa", 30)], cream: on((r) => r === 2 || r === 5) },
  { goals: [g("pistachio", 42)] },
  { goals: [cream], cream: on((r, c) => (r === 1 || r === 2) && c > 0 && c < 7, 2) },
  { goals: [cream, g("banana", 26)], cream: on((r, c) => (r < 3 && c < 3) || (r > 4 && c > 4)) },
  { goals: [g("samsa", 34), g("vatrushka", 34)] },
  { goals: [cream], cream: on((r, c) => far(r, c) <= 3, 2) },
  { goals: [cream, g("berry", 20), g("pistachio", 20)], cream: on((r, c) => c === 3 || c === 4) },
  { goals: [cream], cream: pic(heart, 2) },
  { goals: [g("baguette", 32), g("banana", 32), g("samsa", 20)] },
  { goals: [cream], cream: on((r, c) => ring(r, c) === 1 || ring(r, c) === 3) },
  { goals: [cream, g("vatrushka", 34)], cream: on((r, c) => ring(r, c) > 0 && (r + c) % 3 === 0) },
  { goals: [cream], cream: on((r, c) => ring(r, c) > 0 && (r + c) % 2 === 0, 2) },
  { goals: [g("berry", 40), g("pistachio", 40)] },
  { goals: [cream], cream: on((r, c) => ring(r, c) === 1, 2) },
  { goals: [cream, g("baguette", 30), g("samsa", 30)], cream: on((r, c) => r > 3 && r < 7 && c > 0 && c < 7) },
  { goals: [g("banana", 34), g("vatrushka", 34), g("pistachio", 34)] },
  { goals: [cream], cream: (r, c) => (ring(r, c) === 0 ? 0 : r > 3 ? 2 : 1) },
  { goals: [cream], cream: on((r, c) => ring(r, c) > 0, 2) },
];
/** How often the middling player should win: easy at first, a harder one every few levels, a rest after it. */
export const TARGET = (i: number) => (i < 3 ? 0.97 : i < 8 ? 0.85 : (i + 1) % 10 === 0 ? 0.45 : (i + 1) % 5 === 0 ? 0.55 : (i + 1) % 10 === 1 ? 0.85 : 0.68);

// BALANCE (tools/m3-balance.js writes these lines)
const BALANCE: [number, [number, number, number]][] = [
  [21, [3000, 12000, 15000]],
  [25, [3500, 14500, 18000]],
  [36, [7000, 21000, 25000]],
  [29, [5000, 17500, 22000]],
  [37, [6000, 21500, 26000]],
  [32, [5000, 19500, 24000]],
  [31, [5000, 18500, 23500]],
  [32, [5000, 19000, 24000]],
  [31, [5000, 18000, 22500]],
  [25, [6000, 17000, 21000]],
  [25, [3500, 15000, 18500]],
  [25, [4500, 15500, 20500]],
  [36, [7000, 20500, 26000]],
  [28, [4500, 17000, 21000]],
  [37, [6500, 24000, 29500]],
  [32, [6500, 20000, 24000]],
  [29, [5500, 18000, 22500]],
  [34, [6000, 21000, 26500]],
  [36, [6500, 21000, 26500]],
  [32, [6000, 19000, 23500]],
  [34, [6500, 21000, 26500]],
  [19, [3500, 11500, 14500]],
  [38, [7000, 23000, 29000]],
  [42, [7500, 25500, 31500]],
  [21, [3500, 11000, 14500]],
  [52, [11000, 30000, 35500]],
  [37, [7000, 23500, 29000]],
  [36, [7500, 22500, 27500]],
  [28, [5500, 17000, 21500]],
  [43, [8500, 26000, 33500]],
  [39, [8000, 24000, 29500]],
  [34, [6500, 20500, 25000]],
  [36, [6500, 22500, 28000]],
  [43, [8500, 26500, 32000]],
  [40, [7500, 27000, 33000]],
  [45, [8500, 27000, 32500]],
  [36, [7500, 22500, 27500]],
  [39, [8000, 25000, 30000]],
  [42, [8500, 26000, 33000]],
  [37, [6500, 23500, 29000]],
];
export const LEVELS: Level[] = DRAFTS.map((d, i) => ({ ...d, moves: BALANCE[i]?.[0] ?? 25, stars: BALANCE[i]?.[1] ?? [5000, 10000, 15000] }));
