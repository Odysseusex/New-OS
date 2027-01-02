import { GOOD_NAMES, INGREDIENT_NAMES } from "./names";
import type { Crate, Family, Good, Id, Show, Yard } from "./types";

// Our goods and what goes into them. Amounts are kitchen units of the game, never our real recipe cards.

export type Ingredient = keyof typeof INGREDIENT_NAMES;
/** What a tray brings. A dream pays half as much again (`dreamPays`). */
const PAYS: Record<Family, number> = { bread: 6, bun: 7, puff: 9, dessert: 10, cake: 12 };
/** Everything a supplier sells by the crate. Flour and bran ride beside the driver and are no crates. */
export const CRATE: Record<Crate, { name: string; price: number; yard: Yard }> = Object.fromEntries(
  ([["milk", 2, "farm"], ["butter", 2, "farm"], ["cream", 2, "farm"], ["curd", 2, "farm"], ["egg", 2, "farm"], ["rye", 1, "mill"], ["sugar", 2, "station"], ["nuts", 3, "station"], ["choc", 3, "station"],
    ["berries", 3, "garden"], ["banana", 3, "station"]] as [Crate, number, Yard][]).map(([id, price, yard]) => [id, { name: INGREDIENT_NAMES[id], price, yard }]),
) as Record<Crate, { name: string; price: number; yard: Yard }>;
export const CRATES = Object.keys(CRATE) as Crate[];
/** Flour and bran of one trip. */
export const FLOUR_PRICE = 1;
/** The suppliers in the order the road passes them. */
export const YARDS: Yard[] = ["mill", "farm", "garden", "station"];
export const yardOf = (c: Crate): Yard => CRATE[c].yard;
/** Made of milk: one can carries all of them on «Молоковоз» evenings. */
export const isDairy = (c: Crate): boolean => c === "milk" || c === "butter" || c === "cream" || c === "curd";

type Row = [id: keyof typeof GOOD_NAMES, lvl: number, family: Family, show: Show, recipe: string];
/** The recipe: `ingredient amount`, in the order it goes into the bowl; no amount = a pinch. The crates follow from it. */
const ROWS: Row[] = [
  ["patyr", 1, "bread", "ring", "flour 3, milk 1, sesame"],
  ["bun-crumb", 1, "bun", "strew", "flour 2, milk 1, butter 1, sugar 1"],
  ["cr-nutella", 2, "puff", "pull", "flour 2, butter 2, choc 2, nuts 1"],
  ["baguette", 3, "bread", "cut", "flour 3, starter"],
  ["vatrushka", 4, "bun", "press", "flour 2, curd 2, berries 1, egg 1"],
  ["frambini", 5, "cake", "pour", "flour 2, choc 4, cream 3, berries 3, egg 2"],
  ["cloud", 8, "dessert", "swirl", "flour 1, choc 2, egg 2, cream 3"],
  ["norwegian", 10, "cake", "tap", "flour 1, egg 4, sugar 2, cream 2, berries 2"],
  ["cr-pistachio", 12, "puff", "pull", "flour 2, butter 2, nuts 2, cream 1"],
  ["village", 14, "bread", "cut", "flour 3, rye 1, starter"],
  ["borodinsky", 16, "bread", "smooth", "rye 3, flour 1, sugar 1, starter"],
  ["tiramisu", 18, "dessert", "strew", "flour 1, cream 3, egg 2, sugar 1, choc 1"],
  // after the first showing
  ["meringue-roll", 20, "cake", "swirl", "egg 4, sugar 3, cream 2, berries 2, nuts 1"],
  ["cr-banoffee", 22, "puff", "pull", "flour 2, butter 2, banana 2, cream 1, sugar 1"],
  ["san-sebastian", 24, "dessert", "pour", "flour 1, curd 4, cream 2, egg 2, sugar 1"],
  ["three-choc", 26, "cake", "pour", "flour 1, choc 4, cream 3, milk 1, egg 2"],
  ["banana", 28, "cake", "pour", "flour 2, choc 3, banana 3, egg 2, cream 2"],
  ["pistachio-dessert", 30, "dessert", "swirl", "flour 1, nuts 3, cream 2, egg 2"],
];
/** What has its pictures: goods and buildings up to this level, homes up to this many steps of growth. Nothing above it ever appears.
 * First showing: 18 and 1; the release to customers: 30 and 2. Raise it here when the pictures are in. */
export const RELEASE: { level: number; storeys: 1 | 2 } = { level: 18, storeys: 1 };
const parts = (r: string) => r.split(", ").map((x) => x.split(" ")).map(([id, n]) => ({ id: id as Ingredient, n: Number(n ?? 0) }));
const all: (Good & { parts: { id: Ingredient; n: number }[] })[] = ROWS.map(([id, lvl, family, show, text]) => {
  const p = parts(text);
  return { id, name: GOOD_NAMES[id], lvl, family, show, pays: PAYS[family], parts: p, crates: p.map((x) => x.id).filter((x): x is Crate => x in CRATE), recipe: p.map((x) => [INGREDIENT_NAMES[x.id], x.n]) };
});
export const GOODS: Good[] = all;
const byId = new Map(all.map((g) => [g.id as Id, g]));
export const isGood = (id: Id) => byId.has(id);
export const good = (id: Id): Good => { const g = byId.get(id); if (!g) throw new Error(`no such good: ${id}`); return g; };
/** The recipe with the key of each ingredient's picture: crates, and `flour`, `sesame`, `starter`. `n` 0 = a pinch, no number. */
export const recipeOf = (id: Id): { id: Ingredient; name: string; n: number }[] => (byId.get(id)?.parts ?? []).map((x) => ({ ...x, name: INGREDIENT_NAMES[x.id] }));
/** What the level can bake, oldest first. */
export const openGoods = (level: number): Good[] => GOODS.filter((g) => g.lvl <= Math.min(level, RELEASE.level));
export const newestGood = (level: number): Good => openGoods(level).at(-1)!;
export const dreamPays = (id: Id) => Math.round(good(id).pays * 1.5);
/** Two of these in one wave cannot be told apart at the size of a bubble. */
export const isPuff = (id: Id) => good(id).family === "puff";
export const isDark = (id: Id) => id === "village" || id === "borodinsky";
export const isSweet = (id: Id) => good(id).family === "cake" || good(id).family === "dessert";

/** What a good is served on: it grows with the number of times it was made «Безупречно». */
export const STANDS = [0, 3, 10, 25] as const; // board, lace, porcelain with our ornament, golden tray
export const standOf = (clean: number): 0 | 1 | 2 | 3 => (clean >= 25 ? 3 : clean >= 10 ? 2 : clean >= 3 ? 1 : 0);
