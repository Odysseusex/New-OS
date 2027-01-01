// The world: one's own bakery in place after place, without an end. Every place is a picture of it neglected and one of it finished that
// lie over one another exactly (tools/bake-art/world.py); the finished one is opened over the other region by region, a level a region.
// When all places are built they come round again: at night, in winter, for Nauryz — the same picture changing into another one of itself.
export const STEPS = 5;
export type Kind = "d" | "s" | "n" | "w";
export interface Place { /** Picture number in igra/world. */ n: number; /** By day, at Nauryz, at night, in winter. */ kind: Kind; name: string; from: string; to: string }
const V = "?v=1", at = (kind: string, n: number) => `/site/app/igra/world/${kind}${n}.webp${V}`;
const room = (k: number) => `/site/app/igra/m3/room${k}.webp?v=1`;
/** The first two were drawn earlier, with a picture of their own for every step. */
const FRAMES: Record<number, number[]> = { 19: [0, 2, 4, 6, 7, 8], 20: [9, 11, 13, 15, 16, 17] };
const NAMES: Record<number, string> = {
  19: "Первая пекарня", 20: "Летняя терраса", 1: "Ақтөбе", 2: "Юрта в степи", 3: "Астана", 4: "Алматы", 5: "Бурабай", 6: "Ақтау", 7: "Шёлковый путь", 8: "Стамбул",
  9: "Париж", 10: "Венеция", 11: "Альпы", 12: "Япония", 13: "Нью-Йорк", 14: "Северное сияние", 15: "Остров", 16: "Над облаками", 17: "Луна", 18: "Дворец пекаря",
};
const DAY = [19, 20, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18];
const NIGHT = DAY.filter((n) => n !== 14 && n !== 17), WINTER = NIGHT.filter((n) => n !== 15), SPRING = [19, 20, 1, 2, 3, 4, 7];
const day = (n: number) => (FRAMES[n] ? room(FRAMES[n][5]) : at("d", n));
const turn = (kind: Kind, word: string) => (n: number): Place => ({ n, kind, name: `${NAMES[n]} · ${word}`, from: day(n), to: at(kind, n) });
export const PLACES: Place[] = [
  ...DAY.map((n): Place => ({ n, kind: "d", name: NAMES[n], from: FRAMES[n] ? room(FRAMES[n][0]) : at("o", n), to: day(n) })),
  ...SPRING.map(turn("s", "Наурыз")), ...NIGHT.map(turn("n", "ночь")), ...WINTER.map(turn("w", "зима")),
];
/** Place number `i`, any: after the last one the world goes round again, `lap` says for which time. */
export const placeAt = (i: number): Place & { lap: number } => ({ ...PLACES[i % PLACES.length], lap: Math.floor(i / PLACES.length) + 1 });
export const placeOf = (level: number) => ({ index: Math.floor((level - 1) / STEPS), step: (level - 1) % STEPS });
/** A picture drawn for this very step, if there is one. */
export const frame = (p: Place, step: number) => (p.from.includes("/m3/") && FRAMES[p.n] && p.to.includes("/m3/") ? room(FRAMES[p.n][step]) : null);
/** Where each step happens, in percent of the picture: centre and half-axes. The last one is everything. */
export const REGIONS: [number, number, number, number][] = [[20, 36, 30, 30], [50, 5, 70, 20], [80, 28, 34, 24], [66, 50, 46, 22]];
export const maskOf = (step: number) => REGIONS.slice(0, step).map(([x, y, a, b]) => `radial-gradient(${a}% ${b}% at ${x}% ${y}%, #000 62%, transparent 100%)`).join(",");
export const pictures = (p: Place, step: number) => (frame(p, step) ? [frame(p, step)!, frame(p, Math.min(STEPS, step + 1))!] : [p.from, p.to]);
/** The same place as an island in the sky: the world's map and a new place opening. */
export const isle = (p: Place) => `/site/app/igra/isle/${p.kind}${p.n}.webp?v=1`;
/** The sky around it. */
export const skyOf = (p: Place) => (p.kind === "n" || p.n === 17 ? "#22306b" : p.n === 14 ? "#33498f" : p.n === 16 ? "#f0b9a8" : p.kind === "w" ? "#b9d6ee" : p.kind === "s" ? "#8fd9c6" : "#86cdf2");
