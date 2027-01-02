import PLAN from "./plan.json";
import { isKind, kind, plotAt } from "./catalog";
import { isGood } from "./goods";
import { dayKey } from "./rules";
import { STREETS, layStreets, path } from "./layout";
import { cellOf, doorOf, footprint } from "./place";
import { TILES, comers, makeDay, makeWave, seasonHomes } from "./waves";
import { random } from "../m3/rand";
import type { Crate, Home, Id, Thing, Town, Wave } from "./types";

// The three towns one can begin with: the one the link shows, the same with the played part of the gift full, and a newcomer's meadow.

/** What the two other states must hold for the shown town: level 12, three stars short of 13 (the carousel), four ears short of
 * «Норвежский, порционный». */
export const SHOWN = { level: 12, short: 3, road: { i: 3, buy: 96, play: 50 } } as const;
export const CAP = { level: 12, short: 3, road: { i: 3, buy: 20, play: 60 } } as const;
/** Opening view: the cell in the middle of the free part of the screen, and the zoom on a phone and on a tablet. */
export const CAMERA = { i: PLAN.camera.i, j: PLAN.camera.j, zoom: PLAN.camera.zoom, tablet: 0.72 };

const empty = (seed: string, now: number): Town => ({
  v: 1, seed, born: dayKey(now), things: [], box: [], nextId: 1, roads: {}, plots: [], homes: [], season: { from: 0, homes: [] }, site: null, lunches: 0, waiting: [], tokens: 0,
  yards: { mill: 0, farm: 0, garden: 0, station: 0 }, day: null, days: 0, goods: {}, runs: {}, today: { key: dayKey(now), work: 0, taken: 0, won: {}, held: false, feast: false, big: false },
  lamps: [], helps: [], next: null, gift: { monuments: [], flowers: 0 }, griffin: "auto", placed: 0, seen: now, taught: {}, level: 1, given: 0, begun: 0,
});
const add = (t: Town, kind: Id, i: number, j: number, more: Partial<Thing> = {}) => { t.things.push({ id: t.nextId++, kind, i, j, ...more }); };
const home = (look: Home["look"], roof: Home["roof"], who: number, likes: string, more: Partial<Home> = {}): Home => ({ look, roof, who, likes: likes.split(" "), storey: 0, garden: 0, pleased: 0, ...more });

/** In the order of the homes in plan.json. */
const FAMILIES: Home[] = [
  home(0, 0, 3, "frambini patyr cr-pistachio baguette", { pleased: 15, storey: 1, garden: 1 }), home(1, 1, 0, "frambini vatrushka norwegian cr-pistachio", { pleased: 8, storey: 1 }),
  home(2, 2, 2, "cloud frambini cr-nutella bun-crumb", { pleased: 7, garden: 1 }), home(3, 0, 5, "cr-nutella patyr vatrushka cloud", { pleased: 4 }), home(4, 1, 8, "norwegian baguette bun-crumb cr-pistachio", { pleased: 3 }),
  home(0, 2, 10, "patyr cloud norwegian vatrushka", { pleased: 2 }), home(1, 0, 6, "bun-crumb frambini baguette cr-nutella", { pleased: 1 }), home(2, 1, 4, "vatrushka cloud patyr cr-nutella"),
];
/** The plan's round bushes, each something else. */
const BUSHES: Id[] = ["bed", "barrel", "daisies", "lilac"];
/** Nothing small right before a door. */
const DOORS = PLAN.buildings.map((x) => doorOf({ kind: x.id.startsWith("home") ? "home" : x.id, i: x.i, j: x.j }));
const SMALL = (PLAN.small as [string, number, number][]).filter(([, i, j]) => !DOORS.includes(cellOf(i, j)));
const MONUMENTS: [Id, string, number][] = [["bun-crumb", "2026-12-04", 4], ["vatrushka", "2026-12-15", 8], ["cr-nutella", "2026-12-27", 12]];

/** The town of the link: level 12, the first screen of plan.jpg, a day about to begin with butter at the door. */
export function shownTown(now: number): Town {
  const t = empty("aqtobe", now);
  let h = 0, m = 0, b = 0;
  for (const x of PLAN.buildings) {
    if (x.id === "market") { t.site = { kind: "building", ref: "market", fed: 12, need: 16, i: x.i, j: x.j }; continue; }
    if (x.id.startsWith("home")) { add(t, "home", x.i, x.j, { home: h }); t.homes.push(FAMILIES[h++]); } else add(t, x.id, x.i, x.j);
  }
  for (const x of PLAN.fixed) add(t, x.id, x.i, x.j);
  for (const x of PLAN.spots) { const g = x.id === "monument" ? MONUMENTS[m++] : null; add(t, x.id, x.i, x.j, g ? { good: g[0], date: g[1], grown: g[2] } : {}); }
  for (const [k, i, j] of SMALL) add(t, k === "bush" ? BUSHES[b++ % BUSHES.length] : k, i, j);
  // the bakery's square is laid with our ornament, the mill's path is earth, the rest is stone
  for (const [i, j, r] of STREETS) t.roads[cellOf(i, j)] = r;
  const land = new Set<number>();
  for (const x of t.things) if (x.kind !== "station") for (const [i, j] of footprint(x.kind, x.i, x.j, x.flip)) land.add(plotAt(i, j));
  for (const [i, j] of footprint("market", t.site!.i!, t.site!.j!)) land.add(plotAt(i, j));
  for (const c in t.roads) land.add(plotAt(Math.floor(Number(c) / 40), Number(c) % 40));
  // two free meadows: the carousel comes on the first evening and must find its place
  for (const p of [24, 25]) land.add(p);
  t.plots = Array.from(land).sort((x, y) => x - y);
  // every door has its path
  for (const x of t.things.filter((y) => ["work", "public", "home"].includes(kind(y.kind).group) && y.kind !== "station" && y.kind !== "bakery")) t.roads = path({ ...t }, x).roads;
  t.level = SHOWN.level; t.days = 24; t.tokens = 180; t.given = 9; t.begun = 5; t.griffin = "off"; t.placed = 7;
  t.gift = { monuments: ["shown-1", "shown-2", "shown-3"], flowers: 2 };
  t.goods = Object.fromEntries(([["patyr", 31, 12], ["bun-crumb", 24, 10], ["cr-nutella", 22, 9], ["baguette", 14, 4], ["vatrushka", 19, 6], ["frambini", 16, 5], ["cloud", 11, 3], ["norwegian", 6, 2], ["cr-pistachio", 2, 0]] as [Id, number, number][]).map(([id, made, clean]) => [id, { made, clean }]));
  t.runs = { 3: { now: 2, best: 2 }, 4: { now: 1, best: 5 }, 5: { now: 2, best: 6 } };
  t.season = { from: 24, homes: seasonHomes(t, 24, SHOWN.level) };
  // the first wave by hand: «Фрамбини» + круассан is one trip, «Облако» costs nothing more and makes all four dreams come true
  const offer: Crate[] = ["butter", "berries", "choc"], r = random(20270102), fam = comers(t, SHOWN.level), who = (i: number) => ({ home: i, who: t.homes[i].who });
  const first: Wave = { places: 5, guests: [{ ...who(0), dream: "frambini" }, { ...who(1), dream: "frambini", or: "vatrushka" }, { ...who(2), dream: "cloud", or: "frambini" }, { ...who(3), dream: "cr-nutella", or: "patyr" }] };
  const noon = makeWave(SHOWN.level, 1, fam, offer, undefined, false, r), late = makeWave(SHOWN.level, 2, fam, offer, "birthday", false, r);
  const day = makeDay(t, 24, SHOWN.level), g = noon.guests.findIndex((x) => x.home >= 0);
  noon.guests[Math.max(0, g)] = { ...noon.guests[Math.max(0, g)], holds: "lamp" };
  t.day = { ...day, offer, door: "butter", waves: [first, noon, late], phase: "counter" };
  return t;
}
/** «полный колос»: the same town at its evening, the played part of the gift's road already full. */
export function capTown(now: number): Town {
  const t = shownTown(now), d = t.day!;
  return { ...t, gift: { ...t.gift, flowers: 7 }, day: { ...d, wave: 2, suns: [1, 1, 1], chosen: [], phase: "evening", waves: d.waves.map((w) => ({ ...w, guests: w.guests.map((g) => ({ ...g, got: g.dream })) })) } };
}
/** «с нуля»: a meadow, four suppliers' yards and two homes stand; the bakery lies in the box, to be put down first. */
export function newcomer(now: number): Town {
  const t = empty(`n${now.toString(36)}`, now), at = (id: Id) => PLAN.buildings.find((x) => x.id === id)!;
  // room for everything the first levels bring: the three baking houses, the garden, the café
  t.plots = [33, 34, 35, 43, 44, 45, 46, 47, 53, 54, 55, 56, 57, 63, 64, 65, 74, 75];
  for (const id of ["mill", "farm"]) add(t, id, at(id).i, at(id).j);
  for (const x of PLAN.fixed) add(t, x.id, x.i, x.j);
  t.homes = [home(0, 0, 3, "patyr bun-crumb"), home(1, 1, 0, "bun-crumb patyr")];
  add(t, "home", at("home-a").i, at("home-a").j, { home: 0 });
  add(t, "home", at("home-b").i, at("home-b").j, { home: 1 });
  const plinth = PLAN.spots.find((x) => x.id === "plinth")!;
  add(t, "plinth", plinth.i, plinth.j);
  // earth only: stone and ornament are the player's to lay
  t.roads = layStreets(t, undefined, 1).roads;
  for (const x of t.things.filter((y) => ["mill", "farm", "home"].includes(y.kind))) t.roads = path({ ...t }, x).roads;
  for (const [k, i, j] of SMALL) if (["birch", "cherry", "lilac"].includes(k) && t.plots.includes(plotAt(i, j))) add(t, k, i, j);
  t.box.push({ id: t.nextId++, kind: "bakery", i: at("bakery").i, j: at("bakery").j });
  t.doorBox = 40;
  return t;
}
/** «Где встанет пекарня?»: the bakery still lies in the box. Its `i, j` is a free place to begin from. */
export const bakeryToPlace = (t: Town): Thing | null => (t.things.some((x) => x.kind === "bakery") ? null : t.days === 0 ? t.box.find((x) => x.kind === "bakery") ?? null : null);

/** A town kept in the browser since an earlier version: what this one does not know is left out, what it misses is added. A day with an
 * unknown good begins anew. Null = no town at all. */
export function mend(raw: unknown, now: number): Town | null {
  const x = raw as Town | null;
  if (!x || x.v !== 1 || !Array.isArray(x.things) || !Array.isArray(x.homes)) return null;
  const e = empty(x.seed ?? "town", now), t: Town = { ...e, level: x.level, ...x, yards: { ...e.yards, ...x.yards }, today: { ...e.today, ...x.today }, gift: { ...e.gift, ...x.gift } };
  const stands = (y: Thing) => isKind(y.kind) && (y.kind !== "home" || !!t.homes[y.home ?? -1]), known = (id?: Id) => id === undefined || isGood(id);
  const homes = t.homes.map((h) => (h.likes.every(isGood) ? h : { ...h, likes: h.likes.filter(isGood).length ? h.likes.filter(isGood) : ["patyr"] })), s = t.site;
  const day = t.day && t.day.waves?.every((w) => w.guests.every((g) => isGood(g.dream) && known(g.or) && known(g.got) && (!g.holds || g.holds === TILES || isKind(g.holds)))) && t.day.chosen.every(isGood) ? t.day : null;
  return {
    ...t, homes, day, things: t.things.filter(stands), box: (t.box ?? []).filter(stands), waiting: t.waiting.filter(isKind), helps: t.helps.filter((h) => h.good === "any" || isGood(h.good)),
    season: { ...t.season, homes: t.season.homes.filter((i) => homes[i]) }, goods: Object.fromEntries(Object.entries(t.goods).filter(([id]) => isGood(id))),
    site: s && (s.kind === "building" ? isKind(s.ref as Id) : s.kind === "plot" || !!homes[s.ref as number]) ? s : null,
  };
}
