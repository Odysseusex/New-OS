import { GOODS, RELEASE } from "./goods";
import { KIND_NAMES } from "./names";
import { SIZE, type Group, type Home, type Id, type Kind, type Rule, type Size, type Thing, type Yard } from "./types";

// Everything that can stand in the town, what it costs, and the tables of growth.

/* ── buildings, homes, decorations ── */
type Row = [id: keyof typeof KIND_NAMES, size: Size, group: Group, more?: Partial<Kind>];
const ROWS: Row[] = [
  ["bakery", 4, "work", { ready: 1, forecourt: 1 }], ["mill", 3, "work", { ready: 1 }], ["farm", 4, "work", { ready: 1 }], ["station", 3, "work", { ready: 1, fixed: 1, flipLess: 1 }],
  ["puff", 3, "work", { ready: 1, lvl: 2 }], ["cakes", 3, "work", { ready: 1, lvl: 5 }], ["garden", 3, "work", { ready: 1, lvl: 5 }],
  ["flowers", 2, "public", { lvl: 2, lunches: 1 }], ["cafe", 3, "public", { lvl: 3, lunches: 1 }], ["fountain", 2, "public", { ready: 1, lvl: 6 }], ["school", 3, "public", { lvl: 7, lunches: 3 }],
  ["stage", 3, "public", { lvl: 9, lunches: 4 }], ["market", 3, "public", { lvl: 11, lunches: 4 }], ["carousel", 3, "public", { ready: 1, lvl: 13 }], ["library", 3, "public", { lvl: 15, lunches: 6 }],
  ["tea", 3, "public", { lvl: 17, lunches: 7 }], ["hall", 3, "public", { lvl: 19, lunches: 7 }], ["cinema", 3, "public", { lvl: 21, lunches: 8 }], ["museum", 3, "public", { lvl: 23, lunches: 8 }],
  ["lookout", 3, "public", { lvl: 25, lunches: 9 }], ["music", 3, "public", { lvl: 27, lunches: 10 }], ["green", 3, "public", { lvl: 29, lunches: 11 }],
  ["home", 2, "home"],
  ["present", 2, "decor"], ["swing", 2, "decor"], ["plinth", 2, "plinth"], ["monument", 2, "monument"],
  // in the order guests and levels bring them
  ["tulips", 1, "decor", { price: 5 }], ["daisies", 1, "decor", { price: 5 }],
  ["birch", 1, "decor", { price: 10 }], ["lilac", 1, "decor", { price: 10 }], ["spruce", 1, "decor", { price: 10 }], ["tree", 1, "decor", { price: 10 }],
  ["cherry", 1, "decor", { price: 20 }], ["hedge", 1, "decor", { price: 20 }], ["wattle", 1, "decor", { price: 20 }], ["fence", 1, "decor", { price: 20 }],
  ["lamp", 1, "decor", { price: 30 }], ["bench", 1, "decor", { price: 30 }], ["stone", 1, "decor", { price: 30 }], ["birdhouse", 1, "decor", { price: 30 }],
  ["bed", 1, "decor", { price: 40 }], ["barrel", 1, "decor", { price: 40 }], ["sign", 1, "decor", { price: 40, flipLess: 1 }],
  ["parasol", 1, "decor", { price: 60 }], ["sandbox", 1, "decor", { price: 60 }], ["breadcart", 1, "decor", { price: 60 }], ["birdbath", 1, "decor", { price: 60 }],
  ["flags", 1, "decor", { price: 90 }], ["arch", 1, "decor", { price: 90 }],
  ["clock", 1, "decor", { price: 120 }], ["gazebo", 2, "decor", { price: 120, lvl: 19 }],
  ["wheat", 1, "decor", { price: 200 }], ["icecream", 2, "decor", { price: 200, lvl: 20 }],
  ["pond", 2, "decor", { price: 400 }], ["yurt", 2, "decor", { price: 400 }], ["balloon", 2, "decor", { price: 400 }],
];
/** Not drawn yet: they are in no list, nothing speaks of them. Take a name out of here when its `b-…` is in art.json. */
const LATER: string[] = ["hall", "cinema", "museum", "lookout", "music", "green"];
export const KINDS: Kind[] = ROWS.filter(([id]) => !LATER.includes(id)).map(([id, size, group, more]) => ({ id, name: KIND_NAMES[id], size, group, ...more }));
const byId = new Map(KINDS.map((k) => [k.id, k]));
export const isKind = (id: Id) => byId.has(id);
export const kind = (id: Id): Kind => { const k = byId.get(id); if (!k) throw new Error(`no such kind: ${id}`); return k; };
/** Its picture is in this release and the level has it. */
export const isOpen = (k: Kind, level: number) => (k.lvl ?? 1) <= Math.min(level, RELEASE.level);
/** The decorations on sale, in their order. */
export const DECOR: Kind[] = KINDS.filter((k) => k.price);
/** One of these is enough for a town: guests, levels and the griffin bring it once. */
export const ONCE: Id[] = ["sign", "clock", "stone", "gazebo", "icecream", "yurt"];
/** Buildings the builders put up, in the order of levels. */
export const PUBLIC: Kind[] = KINDS.filter((k) => k.lunches);
/** What comes finished, under a bow. */
export const READY: Kind[] = KINDS.filter((k) => k.ready && k.lvl);
/** Where a good of this family is baked. */
export const HOUSE = { bread: "bakery", bun: "bakery", puff: "puff", cake: "cakes", dessert: "cakes" } as const;

/** The picture of a thing in art.json. A monument = this plus the good standing on it. */
export function spriteOf(t: Pick<Thing, "kind" | "home">, homes: Home[] = []): string {
  const k = kind(t.kind), h = t.home == null ? undefined : homes[t.home];
  if (k.group === "home") return `h-${(h?.look ?? 0) + 1}-${Math.min(h?.storey ?? 0, RELEASE.storeys)}${h?.roof ? `-${h.roof}` : ""}`;
  if (k.group === "work" || k.group === "public") return `b-${k.id}`;
  return ({ present: "s-cloth-2", swing: "s-swing", plinth: "m-plinth", monument: "m-plinth" } as Record<Id, string>)[k.id] ?? `d-${k.id}`;
}

/* ── the van, the guests, the evening's rule ── */
export const placesAt = (level: number) => { const l = Math.min(level, RELEASE.level); return l <= 1 ? 3 : l <= 4 ? 4 : l <= 15 ? 5 : l <= 23 ? 6 : 7; };
/** Which of the four vans: index for VAN_NAMES and the pictures. */
export const vanAt = (places: number): 0 | 1 | 2 | 3 => (places <= 3 ? 0 : places === 4 ? 1 : places <= 6 ? 2 : 3);
export const guestsAt = (level: number, wave: number) => (level <= 1 ? 3 : level <= 4 ? (wave ? 4 : 3) : level <= 7 ? (wave ? 5 : 4) : wave ? 6 : 4);
/** From this level a supplier brings one crate to the door in the morning. */
export const MORNING_FROM = 8;
export const RULES: [Rule, number][] = [["birthday", 6], ["dairy", 9], ["cat", 12], ["new", 15]];
export const ruleOf = (level: number, day: number): Rule | undefined => { const r = RULES.filter((x) => x[1] <= level); return r.length ? r[day % r.length][0] : undefined; };
/** Places a rule takes away. */
export const ruleTakes = (rule?: Rule) => (rule === "dairy" || rule === "cat" ? 1 : 0);

/* ── homes, land, gardens, yards ── */
export const HOMES_MAX = 30, FIRST_HOMES = 2;
export const homesAt = (level: number) => Math.min(HOMES_MAX, FIRST_HOMES + level);
/** Price of the n-th home bought (the first is 1). */
export const homePrice = (n: number) => Math.min(600, Math.round((20 + 18 * n) / 10) * 10);
/** A family pleased with its dream so often: a cat on the porch, a bench with the family, its good over the door. */
export const PLEASED = [3, 7, 15] as const;
/** Lunches for one step of a home upwards. */
export const STOREY = [4, 8] as const;
export const GARDEN = [200, 400, 800] as const;
/** Four things one sees at every stop; the fifth rebuilds the yard and its crates have no tag for ever. */
export const YARD_STEPS = [300, 600, 1000, 1600, 2500] as const;
export const FEAST = 500;
export const FEAST_FROM = 5;
/** Lunches for the land, `n` plots already won. */
export const plotNeed = (n: number) => (n < 10 ? 3 : n < 25 ? 4 : n < 45 ? 5 : 6);

/* ── the land: plots of 4 x 4, index = (i / 4) * 10 + (j / 4) ── */
export const PLOT = 4, PLOTS = SIZE / PLOT;
export const plotAt = (i: number, j: number) => Math.floor(i / PLOT) * PLOTS + Math.floor(j / PLOT);
export const plotCell = (p: number): [number, number] => [Math.floor(p / PLOTS) * PLOT, (p % PLOTS) * PLOT];
export const RAIL = [8, 11] as const, RIVER = [32, 35] as const;
/** The square behind the station. */
export const SQUARE = 41;
/** Railway, river, the station's square: never for sale, nothing stands there but the station. */
export const isFixedPlot = (p: number) => p % PLOTS === RAIL[0] / PLOT || p % PLOTS === RIVER[0] / PLOT || p === SQUARE;
/** What lies on a piece of land that is opened, in turn. */
export const FOUND: Id[] = ["birch", "stone", "lilac", "barrel", "cherry", "bench", "spruce", "lamp", "bed"];

/* ── what a piece of work brings (stars of the two other games are paid by those games as before) ── */
export const PAY = {
  /** Quarters of a lunch and of a piece of work. */
  quarters: { town: 4, m3: 4, tower: 1 },
  /** Part of a town day's tiles. */
  tokens: { m3: 0.4, tower: 0.1 },
  /** First win of a real day in each game. */
  first: { stars: 2, quarters: 4 },
  /** «Дело дня»: pieces of work, stars. */
  deed: [[1, 1], [3, 2], [5, 3]] as [number, number][],
  /** All three lamps lit. */
  lamps: 2,
  /** A lunch nobody needs any more. */
  lunch: 20,
  /** A held thing after the first of the day, and a helper that finds no place. */
  held: 20, help: 10,
} as const;
/** What a day of the town leaves on average at a level, after the crates (tools/town-sim.js --net writes it). */
const NET = [81, 92, 94, 88, 118, 124, 123, 156, 153, 155, 154, 158, 157, 153, 148, 151, 149, 153, 154, 157, 160, 159, 158, 157, 157, 167, 164, 169, 169, 169];
export const netAt = (level: number) => NET[Math.max(1, Math.min(level, RELEASE.level, NET.length)) - 1];

/* ── what a level brings ── */
export interface News { goods: Id[]; ready: Id[]; building?: Id; places?: number; guests?: 1; morning?: 1; rule?: Rule; home?: 1; decor?: Id }
/** Everything that opens at a level: each has a picture. Never empty. */
export function newsAt(level: number): News {
  const now = level <= RELEASE.level, n: News = { goods: now ? GOODS.filter((g) => g.lvl === level).map((g) => g.id) : [], ready: now ? READY.filter((k) => k.lvl === level).map((k) => k.id) : [] };
  const b = now ? PUBLIC.find((k) => k.lvl === level) : undefined;
  if (b) n.building = b.id;
  if (placesAt(level) > placesAt(level - 1)) n.places = placesAt(level);
  if (level > 1 && guestsAt(level, 1) > guestsAt(level - 1, 1)) n.guests = 1;
  if (level === MORNING_FROM) n.morning = 1;
  const r = RULES.find((x) => x[1] === level);
  if (r) n.rule = r[0];
  if (level > 1 && homesAt(level) > homesAt(level - 1)) n.home = 1;
  if (!n.goods.length && !n.ready.length && !n.building && !n.places && !n.rule && !n.morning) { const a = DECOR.filter((k) => isOpen(k, level) && !ONCE.includes(k.id)); n.decor = a[level % a.length].id; }
  return n;
}
export const YARD_OF: Record<Yard, Id> = { mill: "mill", farm: "farm", garden: "garden", station: "station" };
