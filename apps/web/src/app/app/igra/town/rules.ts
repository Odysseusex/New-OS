import { helperOf, power } from "../m3/progress";
import {
  DECOR, FEAST, FEAST_FROM, FIRST_HOMES, FOUND, GARDEN, ONCE, PAY, PLEASED, PLOTS, PUBLIC, READY, RULES, STOREY, YARD_STEPS,
  homePrice, homesAt, isFixedPlot, isOpen, kind, netAt, newsAt, plotCell, plotNeed, type News,
} from "./catalog";
import { CRATE, FLOUR_PRICE, RELEASE, YARDS, dreamPays, good, isGood, isSweet, newestGood, openGoods, standOf } from "./goods";
import { layStreets, niceSpot, path, paths, planLand, spotFor } from "./layout";
import { ROAD, canPlace, cellOf, middle, put, taken } from "./place";
import { random } from "../m3/rand";
import { SEASON, SEASON_DAYS, TILES, gift, hash, hint, makeDay, oneTrip, plan, planOf, seasonHomes, seats, shuffle, takes, wave, wished } from "./waves";
import type { Crate, Day, Game, Home, Id, Kind, Pay, Site, Thing, Town, Yard } from "./types";

// Everything that happens in the town, as pure steps: a town goes in, a new one comes out with a list of what happened, in the
// order in which it is shown. No clock and no screen here: the time and the player's level come from outside.

export interface Now {
  /** ms */
  now: number;
  level: number;
  /** The oven is hot after a purchase: work counts twice. */
  hot?: boolean;
  /** Playing has covered its part of the next gift: work adds flowers to its plinth instead of ears. */
  full?: boolean;
  /** Ears playing may still add to the next gift (rewards.ts): the evening shows what is really given. */
  room?: number;
}
/** What happened, in showing order. */
export type Did =
  | { t: "sun"; wave: 0 | 1 | 2; gold: boolean }
  | { t: "stars"; n: number; why: "suns" | "first" | "deed" | "lamps" }
  | { t: "ears"; n: number }
  | { t: "lamp"; game: Game; lit: Game[] } | { t: "lampsOut" }
  | { t: "lunch"; quarters: number }
  | { t: "fed"; site: Site; from: number; to: number; need: number }
  | { t: "built"; id: number; kind: Id; i: number; j: number } | { t: "land"; plot: number; found: Id } | { t: "storey"; home: number; storey: number }
  | { t: "tiles"; n: number; why: "held" | "help" | "lunch" | "work" | "door" }
  | { t: "help"; good: Id | "any"; from: Game | "shop" }
  | { t: "helper"; what: NonNullable<Pay["helper"]> }
  | { t: "flower"; n: number }
  | { t: "big"; begun: 0 | 1 | 2; home?: number }
  | { t: "arrived"; what: 0 | 1 | 2; kind?: Id; home?: number }
  | { t: "level"; level: number; news: News }
  | { t: "bow"; kind: Id };
export type Step = [Town, Did[]];

/* ── small things ── */
/** A calendar day in Aqtobe. */
export const dayKey = (now: number) => new Date(now + 5 * 36e5).toISOString().slice(0, 10);
const freshToday = (key: string): Town["today"] => ({ key, work: 0, taken: 0, won: {}, held: false, feast: false, big: false });
const withDay = (t: Town, d: Partial<Day>): Town => (t.day ? { ...t, day: { ...t.day, ...d } } : t);
const earn = (t: Town, n: number): Town => ({ ...t, tokens: t.tokens + n });
/** Everything new becomes a thing lying in the box: the screen takes it into the hand from there, and a closed page loses nothing. */
function boxNew(t: Town, x: Omit<Thing, "id" | "i" | "j">): [Town, Thing] {
  const thing: Thing = { id: t.nextId, i: 0, j: 0, ...x };
  return [{ ...t, nextId: t.nextId + 1, box: [...t.box, thing] }, thing];
}
const has = (t: Town, id: Id) => t.things.some((x) => x.kind === id) || t.box.some((x) => x.kind === id) || t.waiting.includes(id);

/* ════ the day ════ */
/** «Печём»: the day goes on where it was left, or a new one begins. */
export function newDay(t0: Town, c: Now): Town {
  if (t0.day) return t0;
  const t = rollDay(t0, c);
  const old = t.season.homes.length === 0 || t.days - t.season.from >= SEASON_DAYS || (t.season.homes.length < SEASON && t.homes.length > t.season.homes.length);
  const s = old ? { ...t, season: { from: t.days, homes: seasonHomes(t, t.days, c.level) } } : t;
  return { ...s, day: makeDay(s, s.days, c.level) };
}
/** The crate most of today's wishes need: what «Печём» takes when none was chosen. */
export const bestDoor = (d: Day): Crate | null => d.offer.map((k) => ({ k, n: d.waves.reduce((a, w) => a + w.guests.reduce((b, g) => b + [g.dream, g.or].filter((x) => x && good(x).crates.includes(k)).length, 0), 0) })).sort((a, b) => b.n - a.n)[0]?.k ?? null;
/** The goods of the day that need this crate: they hop when its cart is touched. */
export const needs = (d: Day, k: Crate): Id[] => dayGoods(d).filter((id) => good(id).crates.includes(k));
/** Every good wished today, for the morning's row. */
export const dayGoods = (d: Day): Id[] => Array.from(new Set(d.waves.flatMap((w) => w.guests.flatMap((g) => (g.or ? [g.dream, g.or] : [g.dream]))))).sort((a, b) => good(a).lvl - good(b).lvl);
export const takeDoor = (t: Town, k: Crate | null): Town => (t.day?.phase === "morning" ? withDay(t, { door: k && t.day.offer.includes(k) ? k : bestDoor(t.day), phase: "counter" }) : t);

/** A sticker is touched: chosen, or back. */
export function choose(t: Town, id: Id): Town {
  const d = t.day;
  if (d?.phase !== "counter" || (!d.chosen.includes(id) && !wished(wave(d)).includes(id))) return t;
  const chosen = d.chosen.includes(id) ? d.chosen.filter((x) => x !== id) : [...d.chosen, id];
  return withDay(t, { chosen, first: d.first && plan(chosen, wave(d), d.door, d.brought).trips === 1 });
}
/** «Подскажи»: a full answer lies on the counter. This sun will rest behind its cloud. */
export function askHint(t: Town): Town {
  const d = t.day;
  return d?.phase === "counter" ? withDay(t, { chosen: hint(wave(d), d.door), hint: true, first: false }) : t;
}
/** «Поехали» works from the first good that makes somebody happy. */
export const canGo = (d: Day | null): boolean => d?.phase === "counter" && planOf(d).lit.length > 0;
export function go(t: Town): Town {
  const d = t.day;
  if (!d || !canGo(d)) return t;
  const p = planOf(d), suns = d.suns.slice();
  if (p.trips === 2 || !p.all || d.hint) suns[d.wave] = 2;
  return withDay(t, { phase: "road", suns });
}

export interface Stop { yard: Yard; crates: { crate: Crate | "flour" | "bran"; /** 0 = no tag: a handshake, or the yard is rebuilt. */ price: number }[] }
export interface Route { stops: Stop[]; trips: 1 | 2; /** The cows are fed with the finger today for the first time. */ cows: boolean; price: number }
/** The suppliers this trip passes and what stands on their stalls. */
export function roadOf(t: Town): Route {
  const d = t.day;
  if (!d) return { stops: [], trips: 1, cows: false, price: 0 };
  const p = planOf(d);
  let left = t.tokens, price = 0;
  const tag = (n: number, y: Yard) => { const x = t.yards[y] >= 5 || left < n ? 0 : n; left -= x; price += x; return x; };
  const stops: Stop[] = [];
  for (const yard of YARDS) {
    const crates: Stop["crates"] = p.kinds.filter((k) => CRATE[k].yard === yard).map((crate) => ({ crate, price: tag(CRATE[crate].price, yard) }));
    if (yard === "mill") crates.unshift({ crate: "flour", price: tag(FLOUR_PRICE, "mill") }, { crate: "bran", price: 0 });
    if (crates.length) stops.push({ yard, crates });
  }
  return { stops, trips: p.trips, cows: !d.cowsFed && stops.some((s) => s.yard === "farm"), price };
}
/** The van is back: the crates are paid for and brought in. */
export function arrived(t: Town): Town {
  const d = t.day;
  if (d?.phase !== "road") return t;
  const r = roadOf(t), p = planOf(d);
  return withDay(earn(t, -r.price), { phase: "bake", brought: [...(d.brought ?? []), ...p.kinds], cowsFed: d.cowsFed || r.stops.some((s) => s.yard === "farm") });
}
/** The good that lies ready for the hand: the newest one without its lace, else a cake, else the newest. */
export function byHand(t: Town): Id | null {
  // not the same one again on the same day while another is in the order
  const mine = t.day?.hands ?? [], all = (t.day?.chosen ?? []).map(good).sort((x, y) => y.lvl - x.lvl), other = all.filter((g) => !mine.includes(g.id)), a = other.length ? other : all;
  return (a.find((g) => standOf(t.goods[g.id]?.clean ?? 0) === 0) ?? a.find((g) => g.family === "cake") ?? a.find((g) => isSweet(g.id)) ?? a[0])?.id ?? null;
}
export interface Made { good: Id; clean: boolean; line?: number[] }
/** Everything is out of the oven. `hand` = what was made with the finger. */
export function baked(t: Town, hand: Made | null): Town {
  const d = t.day;
  if (d?.phase !== "bake") return t;
  const goods = { ...t.goods };
  for (const id of d.chosen) {
    const g = goods[id] ?? { made: 0, clean: 0 }, mine = hand?.good === id ? hand : null, line = mine?.line?.slice(0, 64);
    goods[id] = { ...g, made: g.made + 1, clean: g.clean + (mine?.clean ? 1 : 0), ...(line ? { first: g.first ?? line, last: line } : {}) };
  }
  return withDay({ ...t, goods }, { phase: "serve", ...(hand ? { hands: [...(d.hands ?? []), hand.good] } : {}) });
}

export interface Served {
  /** Index in the wave. */
  guest: number;
  good: Id;
  dream: boolean;
  tiles: number;
  /** A tray sent by another game (or the shop) made it the dream. */
  help?: Game | "shop";
  /** What the guest brought for the town: a kind under a bow, or TILES. */
  gave?: Id;
  /** The family has been pleased often enough for a new sign at its house. */
  sign?: 1 | 2 | 3;
}
/** The sweep: everybody who can be served gets it. Somebody is left → the counter comes back for them. */
export function serve(t: Town): [Town, Served[]] {
  const d = t.day;
  if (d?.phase !== "serve") return [t, []];
  const w = wave(d), list: Served[] = [], homes = t.homes.slice(), helps = t.helps.slice(), waiting = t.waiting.slice();
  let tokens = t.tokens, given = t.given ?? 0, held = t.today.held, treated = false;
  // a cake that pleases anybody is kept for the one who has brought something, if they would get only the other good
  const keep = w.guests.findIndex((g) => !g.got && g.holds && takes(g, d.chosen) === g.or);
  const guests = w.guests.map((g, i) => {
    const got = g.got ? undefined : takes(g, d.chosen);
    if (!got) return g;
    const s: Served = { guest: i, good: got, dream: got === g.dream, tiles: 0 };
    if (!s.dream) {
      // a tray pleases one guest and is gone, the shop's treat one guest at each of three waves
      const can = (h: Town["helps"][number]) => !(h.from === "shop" && treated), exact = helps.findIndex((h) => h.good === g.dream && can(h)), k = exact >= 0 ? exact : i === keep || keep < 0 ? helps.findIndex((h) => h.good === "any" && can(h)) : -1;
      if (k >= 0) { s.help = helps[k].from; s.good = g.dream; s.dream = true; if (helps[k].from === "shop") treated = true; else helps.splice(k, 1); }
    }
    s.tiles = s.dream ? dreamPays(s.good) : good(s.good).pays;
    if (s.dream && homes[g.home]) {
      const pleased = homes[g.home].pleased + 1, sign = PLEASED.indexOf(pleased as 3 | 7 | 15);
      homes[g.home] = { ...homes[g.home], pleased };
      if (sign >= 0) s.sign = (sign + 1) as 1 | 2 | 3;
    }
    if (s.dream && g.holds) {
      s.gave = g.holds;
      if (g.holds === TILES) s.tiles += PAY.held; else { waiting.push(g.holds); given++; held = true; }
    }
    tokens += s.tiles;
    list.push(s);
    return { ...g, got: s.good };
  });
  const waves = d.waves.slice();
  waves[d.wave] = { ...w, guests };
  const left = guests.some((g) => !g.got);
  return [{ ...t, tokens, homes, helps, waiting, given, today: { ...t.today, held }, day: { ...d, waves, ...(left ? { phase: "counter" as const, chosen: [] } : {}) } }, list];
}
export interface Closed { gold: boolean; /** Passers-by: one tile each. */ tiles: number; /** Everybody got the dream. */ dreams: boolean; /** The trailer never showed while choosing. */ first: boolean; /** Waves in a row «с первого раза» with this van; `best` = a new best. */ run?: { seats: number; now: number; best: boolean } }
/** Everybody has eaten: the sun takes its place, the next people walk up, or the evening comes. Null = not yet. */
export function closeWave(t: Town): [Town, Closed] | null {
  const d = t.day, w = d && wave(d);
  if (!d || !w || d.phase !== "serve" || w.guests.some((g) => !g.got)) return null;
  const gold = d.suns[d.wave] !== 2, suns = d.suns.slice(), first = gold && d.first && !d.hint, n = seats(w), tiles = Math.min(4, new Set(w.guests.map((g) => g.got)).size * 2);
  suns[d.wave] = gold ? 1 : 2;
  const c: Closed = { gold, tiles, dreams: w.guests.every((g) => g.got === g.dream), first };
  let runs = t.runs;
  if (d.wave > 0) {
    const r = runs[n] ?? { now: 0, best: 0 }, now = first ? r.now + 1 : 0;
    runs = { ...runs, [n]: { now, best: Math.max(r.best, now) } };
    c.run = { seats: n, now, best: now > r.best };
  }
  const helps = t.helps.map((h) => (h.from === "shop" ? { ...h, left: h.left - 1 } : h)).filter((h) => h.left > 0);
  const party = d.wave === 2 && w.rule === "birthday" && t.party !== undefined && w.guests.some((g) => g.candle && g.home === t.party) ? t.party : undefined;
  const homes = party !== undefined ? t.homes.map((h, i) => (i === party ? { ...h, garland: 1 as const } : h)) : t.homes;
  const next: Day = d.wave < 2 ? { ...d, suns, wave: (d.wave + 1) as 1 | 2, chosen: [], first: true, hint: false, brought: [], phase: "counter" } : { ...d, suns, chosen: [], phase: "evening" };
  const { party: old, ...rest } = t;
  return [{ ...rest, ...(old !== undefined && party === undefined ? { party: old } : {}), homes, helps, runs, tokens: t.tokens + tiles, day: next }, c];
}

/* ════ a piece of work is done, in any game ════ */
/** «Дело дня»: how many works, out of how many, and the next reward. */
export const deedOf = (t: Town) => { const done = t.today.work / 4; return { done, all: PAY.deed[PAY.deed.length - 1][0], steps: PAY.deed.map(([n, stars]) => ({ n, stars, taken: done >= n })) }; };
function work(t: Town, game: Game, c: Now, did: Did[]): { t: Town; stars: number; quarters: number } {
  const q = PAY.quarters[game], before = t.today.work, after = before + q, first = !t.today.won[game];
  let stars = 0, taken = t.today.taken, lamps = t.lamps;
  const give = (n: number, why: "first" | "deed" | "lamps") => { stars += n; did.push({ t: "stars", n, why }); };
  if (first) give(PAY.first.stars, "first");
  for (const [n, s] of PAY.deed) if (before < n * 4 && after >= n * 4) { give(s, "deed"); taken++; }
  // a game already lit again: only its own lamp stays
  lamps = lamps.includes(game) ? [game] : [...lamps, game];
  did.push({ t: "lamp", game, lit: lamps });
  if (lamps.length === 3) { give(PAY.lamps, "lamps"); did.push({ t: "lampsOut" }); lamps = []; }
  return { t: { ...t, lamps, today: { ...t.today, work: after, taken, won: { ...t.today.won, [game]: (t.today.won[game] ?? 0) + 1 } } }, stars, quarters: q + (first ? PAY.first.quarters : 0) };
}
function flower(t: Town, c: Now, did: Did[]): Town {
  if (!c.full || t.gift.flowers >= 12) return t;
  did.push({ t: "flower", n: t.gift.flowers + 1 });
  return { ...t, gift: { ...t.gift, flowers: t.gift.flowers + 1 } };
}
/** In these first days even clouded suns pay in full: every one of them ends with something new to bake. */
const quick = (day: number) => day > 0 && day < 5;
/** The day is over: suns become stars, lunch goes to the builders. `Pay` is everything the day brings. */
export function evening(t0: Town, c: Now): [Town, Pay, Did[]] {
  const d = t0.day, did: Did[] = [];
  if (d?.phase !== "evening") return [t0, { stars: 0, ears: 0, quarters: 0, tokens: 0, opened: [] }, did];
  let t = rollDay(t0, c);
  const gold = d.suns.filter((x) => x === 1).length, suns = Math.max(quick(t.days) ? 3 : 1, gold) * (c.hot ? 2 : 1), ears = c.full ? 0 : Math.min(c.room ?? Infinity, power(c.level) * (c.hot ? 2 : 1)), had = t.tokens, waiting = t.waiting.length;
  d.suns.forEach((x, w) => did.push({ t: "sun", wave: w as 0 | 1 | 2, gold: x === 1 }));
  did.push({ t: "stars", n: suns, why: "suns" });
  if (ears) did.push({ t: "ears", n: ears });
  const r = work(t, "town", c, did);
  t = r.t;
  const helper = gold === 3 && !t.today.helper ? helperOf(d.n) : undefined;
  if (helper) { did.push({ t: "helper", what: helper }); t = { ...t, today: { ...t.today, helper: true } }; }
  did.push({ t: "lunch", quarters: r.quarters });
  t = feed({ ...t, lunches: t.lunches + r.quarters }, c.level, did);
  t = flower(t, c, did);
  // the evening after the third work of a real day is the big one: something begins for the next visit
  if (!t.today.big && t.today.work >= 12) {
    let what = ((t.begun ?? 0) % 3) as 0 | 1 | 2;
    if (what === 2 && (!t.homes.length || c.level < RULES[0][1])) what = 0;
    const home = what === 2 ? Math.floor(random(hash(`${t.seed}:party:${t.begun ?? 0}`))() * t.homes.length) : undefined;
    did.push({ t: "big", begun: what, ...(home !== undefined ? { home } : {}) });
    t = { ...t, today: { ...t.today, big: true }, next: what, nextFrom: t.today.key, nextHome: home, begun: (t.begun ?? 0) + 1 };
  }
  t = { ...t, day: null, days: t.days + 1 };
  return [t, { stars: suns + r.stars, ears, quarters: r.quarters, tokens: t.tokens - had, opened: t.waiting.slice(waiting), ...(helper ? { helper } : {}) }, did];
}
/** A level of «Три в ряд» or «Башня» is won. Its own stars and ears are paid by that game as before: `Pay` holds only what the
 * town adds (the day's first win, «Дело дня», lamps, lunch, tiles). `board` = goods that lay on that board. */
export function onWin(t0: Town, game: "m3" | "tower", c: Now, board: Id[] = []): [Town, Pay, Did[]] {
  const did: Did[] = [], had = t0.tokens, waiting = t0.waiting.length, r = work(rollDay(t0, c), game, c, did), n = r.t.today.won[game]!;
  let t = r.t;
  // the first and every third board sends a tray, the first and every eighth tower a cake
  if (n === 1 || n % (game === "m3" ? 3 : 8) === 0) {
    const known = board.map(ourGood).filter((id) => isGood(id) && good(id).lvl <= Math.min(c.level, RELEASE.level)), lying = t.helps.map((h) => h.good);
    t = help(t, { from: game, good: game === "tower" ? "any" : known.find((id) => !lying.includes(id)) ?? known[0] ?? newestGood(c.level).id, left: 1 }, did);
  }
  const tiles = Math.round(netAt(c.level) * PAY.tokens[game]);
  did.push({ t: "tiles", n: tiles, why: "work" }, { t: "lunch", quarters: r.quarters });
  t = feed({ ...t, tokens: t.tokens + tiles, lunches: t.lunches + r.quarters }, c.level, did);
  t = flower(t, c, did);
  return [t, { stars: r.stars, ears: 0, quarters: r.quarters, tokens: t.tokens - had, opened: t.waiting.slice(waiting) }, did];
}
/** Names of the pieces of «Три в ряд» and of the shelf, as the town's goods. */
const PIECES: Record<Id, Id> = { croissant: "cr-nutella", pistachio: "pistachio-dessert", cheesecake: "san-sebastian" };
const ourGood = (id: Id): Id => { const x = id.replace(/-(slice|half)$/, ""); return PIECES[x] ?? x; };
function help(t: Town, h: Town["helps"][number], did: Did[]): Town {
  if (t.helps.length >= 3) { did.push({ t: "tiles", n: PAY.help, why: "help" }); return earn(t, PAY.help); }
  did.push({ t: "help", good: h.good, from: h.from });
  return { ...t, helps: [...t.helps, h] };
}

/* ════ building ════ */
export interface Buildable { buildings: Kind[]; plots: number[]; storeys: number[] }
/** What the builders could work at now: public buildings of the level, land beside the opened one, homes that may grow (indices). */
export function buildable(t: Town, level: number): Buildable {
  const on = t.site;
  return {
    buildings: PUBLIC.filter((k) => isOpen(k, level) && !has(t, k.id) && !(on?.kind === "building" && on.ref === k.id)),
    plots: openable(t).filter((p) => !(on?.kind === "plot" && on.ref === p)),
    storeys: t.homes.map((_, i) => i).filter((i) => t.homes[i].storey < RELEASE.storeys && !(on?.kind === "storey" && on.ref === i) && t.things.some((x) => x.home === i)),
  };
}
/** Meadow that touches the opened land (rail and river are crossed by their bridges), the nearest to the middle first. */
export function openable(t: Town): number[] {
  const own = new Set(t.plots), m = middle(t), r: number[] = [];
  const at = (a: number, b: number): boolean => {
    for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      let p = a + x, q = b + y;
      while (p >= 0 && q >= 0 && p < PLOTS && q < PLOTS && isFixedPlot(p * PLOTS + q)) { p += x; q += y; }
      if (p >= 0 && q >= 0 && p < PLOTS && q < PLOTS && own.has(p * PLOTS + q)) return true;
    }
    return false;
  };
  for (let p = 0; p < PLOTS * PLOTS; p++) if (!own.has(p) && !isFixedPlot(p) && at(Math.floor(p / PLOTS), p % PLOTS)) r.push(p);
  const far = (p: number) => { const [i, j] = plotCell(p); return Math.hypot(i + 2 - m.i, j + 2 - m.j); };
  return r.sort((a, b) => far(a) - far(b) || a - b);
}
/** Plots opened by the builders so far (the first ones were there from the start). */
export const START_PLOTS = 18;
export const plotsWon = (t: Town) => Math.max(0, t.plots.length - START_PLOTS);
/** Quarters of a lunch something needs. */
export function needOf(t: Town, s: Pick<Site, "kind" | "ref">): number {
  return 4 * (s.kind === "building" ? kind(s.ref as Id).lunches ?? 1 : s.kind === "plot" ? plotNeed(plotsWon(t)) : STOREY[t.homes[s.ref as number]?.storey ? 1 : 0]);
}
/** «Строить здесь». Lunches eaten at a site that is left go back on the table. What lies there is eaten at once. */
export function chooseSite(t: Town, s: Pick<Site, "kind" | "ref" | "i" | "j" | "flip">, level: number, /** Nobody eats yet: the place is still being looked for (`feedSite`). */ wait = false): Step | null {
  const did: Did[] = [], b = buildable(t, level), free: Town = { ...t, lunches: t.lunches + (t.site?.fed ?? 0), site: null };
  const ok = s.kind === "building" ? b.buildings.some((k) => k.id === s.ref) && s.i != null && s.j != null && canPlace(free, s.ref as Id, s.i, s.j, undefined, s.flip) : s.kind === "plot" ? b.plots.includes(s.ref as number) : b.storeys.includes(s.ref as number);
  if (!ok) return null;
  const next: Town = { ...free, site: { ...s, fed: 0, need: needOf(t, s) } };
  return [wait ? next : feed(next, level, did), did];
}
/** The place has been found: what lies on the table is eaten. */
export function feedSite(t: Town, level: number): Step { const did: Did[] = []; return [feed(t, level, did), did]; }
/** The three shared pictures of a growing building, and the flags on it inside a stage. */
export const siteStage = (s: Site): 1 | 2 | 3 => (s.fed * 3 < s.need ? 1 : s.fed * 3 < s.need * 2 ? 2 : 3);
/** The builders eat what lies on their table. */
function feed(t: Town, level: number, did: Did[]): Town {
  const s = t.site;
  if (s && t.lunches > 0) {
    const n = Math.min(t.lunches, s.need - s.fed), to = s.fed + n;
    t = { ...t, lunches: t.lunches - n, site: { ...s, fed: to } };
    did.push({ t: "fed", site: s, from: s.fed, to, need: s.need });
    if (to >= s.need) t = finish(t, did);
  }
  // nothing anywhere to build: a lunch is worth tiles
  if (!t.site && t.lunches >= 4) {
    const b = buildable(t, level);
    if (!b.buildings.length && !b.plots.length && !b.storeys.length) {
      const n = Math.floor(t.lunches / 4) * PAY.lunch;
      did.push({ t: "tiles", n, why: "lunch" });
      t = { ...t, lunches: t.lunches % 4, tokens: t.tokens + n };
    }
  }
  return t;
}
function finish(t: Town, did: Did[]): Town {
  const s = t.site!;
  if (s.kind === "building") {
    const x: Thing = { id: t.nextId, kind: s.ref as Id, i: s.i!, j: s.j!, ...(s.flip ? { flip: 1 as const } : {}) };
    did.push({ t: "built", id: x.id, kind: x.kind, i: x.i, j: x.j });
    return { ...t, site: null, nextId: t.nextId + 1, things: [...t.things, x] };
  }
  if (s.kind === "plot") {
    const found = FOUND[plotsWon(t) % FOUND.length];
    did.push({ t: "land", plot: s.ref as number, found });
    const open = { ...t, site: null, plots: [...t.plots, s.ref as number], waiting: [...t.waiting, found] };
    return griffinOn(t) ? layStreets(open, s.ref as number) : open;
  }
  const i = s.ref as number, storey = Math.min(2, t.homes[i].storey + 1) as 1 | 2;
  did.push({ t: "storey", home: i, storey });
  return { ...t, site: null, homes: t.homes.map((h, k) => (k === i ? { ...h, storey } : h)) };
}

/* ════ the purse: homes, decorations, gardens, yards, a feast ════ */
/** The price of the next home, null while the level has no more. */
export const nextHomePrice = (t: Town, level: number): number | null => (t.homes.length < homesAt(level) ? homePrice(Math.max(1, t.homes.length - FIRST_HOMES + 1)) : null);
/** Three families to choose from: the same three until one has moved in. */
export function families(t: Town, level: number): Home[] {
  const r = random(hash(`${t.seed}:family:${t.homes.length}`)), open = openGoods(level).map((g) => g.id), crowd = (w: number) => t.homes.filter((h) => h.who === w).length;
  const who = shuffle([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], r).sort((a, b) => crowd(a) - crowd(b)), look = shuffle([0, 1, 2, 3, 4], r), roof = shuffle([0, 1, 2], r);
  return [0, 1, 2].map((k) => {
    const likes = shuffle(open, r).slice(0, 4);
    if (k === 0 && !likes.includes(open[open.length - 1])) likes[likes.length - 1] = open[open.length - 1];
    return { look: look[k] as Home["look"], roof: roof[k] as Home["roof"], who: who[k], likes, storey: 0, garden: 0, pleased: 0 };
  });
}
/** A family is invited: its home lies in the box, ready for the hand. */
export function buyHome(t: Town, level: number, family: 0 | 1 | 2): [Town, Thing] | null {
  const price = nextHomePrice(t, level);
  if (price === null || t.tokens < price) return null;
  // they come to the door from the next day on, whoever's turn it is
  const season = t.season.homes.length < SEASON ? t.season : { ...t.season, homes: [...t.season.homes.slice(0, SEASON - 1), t.homes.length] };
  return boxNew({ ...t, season, tokens: t.tokens - price, homes: [...t.homes, families(t, level)[family]] }, { kind: "home", home: t.homes.length });
}
export function buy(t: Town, id: Id, level: number): [Town, Thing] | null {
  const k = DECOR.find((x) => x.id === id);
  return k && isOpen(k, level) && t.tokens >= k.price! ? boxNew({ ...t, tokens: t.tokens - k.price! }, { kind: id }) : null;
}
/** What waits under a bow is opened: it lies in the box, ready for the hand. */
export function unwrap(t: Town, id: Id): [Town, Thing] | null {
  const k = t.waiting.indexOf(id);
  return k < 0 ? null : boxNew({ ...t, waiting: t.waiting.filter((_, i) => i !== k) }, { kind: id });
}
/** The present on the lawn: the swing takes its place in the hand. */
export function openPresent(t: Town): [Town, Thing] | null {
  const p = t.things.find((x) => x.kind === "present");
  if (!p) return null;
  const swing: Thing = { id: p.id, kind: "swing", i: p.i, j: p.j };
  return [{ ...t, things: t.things.map((x) => (x.id === p.id ? swing : x)) }, swing];
}
export const gardenPrice = (h: Home): number | null => GARDEN[h.garden as 0 | 1 | 2] ?? null;
export function growGarden(t: Town, home: number): Town | null {
  const h = t.homes[home], p = h && gardenPrice(h);
  return h && p != null && t.tokens >= p ? { ...t, tokens: t.tokens - p, homes: t.homes.map((x, i) => (i === home ? { ...x, garden: (x.garden + 1) as Home["garden"] } : x)) } : null;
}
export const YARDS_FROM = 6;
export const yardPrice = (t: Town, y: Yard, level: number): number | null => (level >= YARDS_FROM ? YARD_STEPS[t.yards[y] as 0 | 1 | 2 | 3 | 4] ?? null : null);
export function growYard(t: Town, y: Yard, level: number): Town | null {
  const p = yardPrice(t, y, level);
  return p != null && t.tokens >= p ? { ...t, tokens: t.tokens - p, yards: { ...t.yards, [y]: (t.yards[y] + 1) as 1 } } : null;
}
export const feastPrice = (t: Town, level: number): number | null => (level >= FEAST_FROM && !t.today.feast ? FEAST : null);
/** «Праздник»: from the next day of the town on two guests more come to every wave (six find room), and flags with its date stay for ever. */
export function feast(t: Town, level: number): Town | null {
  const p = feastPrice(t, level);
  return p != null && t.tokens >= p ? boxNew({ ...t, tokens: t.tokens - p, today: { ...t.today, feast: true } }, { kind: "flags", date: t.today.key })[0] : null;
}
export interface Shop { tiles: number; /** Under a bow, first of all. */ waiting: Id[]; home: { price: number; can: boolean } | null; decor: { kind: Kind; price: number; can: boolean; own: number }[]; gardens: { home: number; price: number; can: boolean }[]; yards: { yard: Yard; step: number; price: number; can: boolean }[]; feast: { price: number; can: boolean } | null }
/** Everything «Строить» shows, with what the purse reaches now. */
export function shop(t: Town, level: number): Shop {
  const can = (price: number) => t.tokens >= price, home = nextHomePrice(t, level), f = feastPrice(t, level), own = (id: Id) => t.things.filter((x) => x.kind === id).length + t.box.filter((x) => x.kind === id).length;
  return {
    tiles: t.tokens, waiting: t.waiting, home: home === null ? null : { price: home, can: can(home) },
    decor: DECOR.filter((k) => isOpen(k, level)).map((k) => ({ kind: k, price: k.price!, can: can(k.price!), own: own(k.id) })),
    gardens: t.homes.flatMap((h, i) => { const p = gardenPrice(h); return p === null || !t.things.some((x) => x.home === i) ? [] : [{ home: i, price: p, can: can(p) }]; }),
    yards: YARDS.flatMap((y) => { const p = yardPrice(t, y, level); return p === null ? [] : [{ yard: y, step: t.yards[y] + 1, price: p, can: can(p) }]; }),
    feast: f === null ? null : { price: f, can: can(f) },
  };
}
/** Something can be done in «Строить» now: a bow, a home, a place for the builders. */
export const buildCalls = (t: Town, level: number): boolean => {
  if (t.waiting.length || t.box.some((x) => x.home != null)) return true;
  const p = nextHomePrice(t, level), b = buildable(t, level);
  return (p !== null && t.tokens >= p) || (!t.site && (b.buildings.length > 0 || (t.lunches > 0 && b.plots.length + b.storeys.length > 0)));
};

/* ════ the real shop ════ */
/** A real gift was received: its plinth is unveiled for ever, the next one stands nearby. The same coupon changes nothing twice. */
export function onGift(t: Town, coupon: string, goodId: Id, date: string): Step {
  if (t.gift.monuments.includes(coupon)) return [t, []];
  const did: Did[] = [], p = t.things.find((x) => x.kind === "plinth"), extra = { kind: "monument", good: goodId, date, ...(t.gift.flowers ? { grown: t.gift.flowers } : {}) };
  let n: Town = { ...t, gift: { monuments: [...t.gift.monuments, coupon], flowers: 0 } };
  if (p) { n = { ...n, things: n.things.map((x) => (x.id === p.id ? { ...x, ...extra } : x)) }; did.push({ t: "built", id: p.id, kind: "monument", i: p.i, j: p.j }); } else {
    const inBox = n.box.find((x) => x.kind === "plinth");
    n = inBox ? { ...n, box: n.box.map((x) => (x.id === inBox.id ? { ...x, ...extra } : x)) } : boxNew(n, extra)[0];
  }
  const s = niceSpot(n, "plinth", p && { i: p.i + 1, j: p.j + 1 });
  n = s ? { ...n, nextId: n.nextId + 1, things: [...n.things, { id: n.nextId, kind: "plinth", i: s.i, j: s.j }] } : boxNew(n, { kind: "plinth" })[0];
  return [n, did];
}
/** A purchase: the good on the check pleases guests of the next waves too. Once a day. */
export function onPurchase(t: Town, goods: Id[], c: Now): Step {
  const s = rollDay(t, c), did: Did[] = [];
  if (s.today.shop) return [s, did];
  const g = goods.map(ourGood).find((id) => isGood(id) && good(id).lvl <= Math.min(c.level, RELEASE.level)) ?? "any";
  return [help({ ...s, today: { ...s.today, shop: true } }, { from: "shop", good: g, left: 3 }, did), did];
}

/* ════ coming back, growing ════ */
const rollDay = (t: Town, c: Now): Town => (t.today.key === dayKey(c.now) ? t : { ...t, today: freshToday(dayKey(c.now)) });
/** On opening, on coming back to the page and once a minute. What was begun on an earlier day happens, the level's news comes, the
 * box at the door fills while nobody is here. Called twice it does nothing twice. */
export function settle(t0: Town, c: Now): Step {
  const did: Did[] = [], key = dayKey(c.now), hours = t0.seen ? (c.now - t0.seen) / 36e5 : 0;
  let t = rollDay(t0, c);
  if (hours >= 3) {
    const most = Math.round(netAt(c.level) / 2), n = Math.min(most, (t.doorBox ?? 0) + Math.floor((Math.min(hours, 12) / 12) * most));
    if (n > (t.doorBox ?? 0)) t = { ...t, doorBox: n };
  }
  if (t.seen !== c.now) t = { ...t, seen: c.now };
  // any other day: a clock that was wrong and has been put right must not make it wait
  if (t.next !== null && t.nextFrom !== key) {
    const what = t.next;
    const home = t.nextHome;
    t = { ...t, next: null, nextFrom: undefined, nextHome: undefined };
    if (what === 2 && home !== undefined && t.homes[home]) {
      t = { ...t, party: home };
      did.push({ t: "arrived", what, home });
    } else {
      const k = gift(t.given ?? 0, c.level);
      t = { ...t, given: (t.given ?? 0) + 1, waiting: [...t.waiting, k] };
      did.push({ t: "arrived", what, kind: k });
    }
  }
  const [n, more] = levelUp(t, c.level);
  return [n, [...did, ...more]];
}
/** The box at the door is emptied with one tap. */
export const takeBox = (t: Town): [Town, number] => { const n = t.doorBox ?? 0; return n ? [{ ...t, doorBox: 0, tokens: t.tokens + n }, n] : [t, 0]; };
/** A quarter of the homes, two at least, takes to a new good in place of the oldest it loves that somebody else loves too. Changes the list. */
export function takeTo(homes: Home[], id: Id) {
  const age = (h: Home) => Math.max(0, ...h.likes.map((x) => good(x).lvl)), love = homes.map((_, i) => i).filter((i) => !homes[i].likes.includes(id)).sort((a, b) => age(homes[a]) - age(homes[b]) || a - b);
  for (const i of love.slice(0, Math.max(2, Math.ceil(homes.length / 4)))) {
    const likes = homes[i].likes.slice();
    if (likes.length > 3) likes.splice(Math.max(0, likes.findIndex((x) => homes.some((h, j) => j !== i && h.likes.includes(x)))), 1);
    homes[i] = { ...homes[i], likes: [...likes, id] };
  }
}
/** The town hears that the player has grown: new houses stand under a bow, a quarter of the homes takes to the new good. */
export function levelUp(t: Town, level: number): Step {
  const did: Did[] = [];
  for (let l = (t.level ?? 0) + 1; l <= level; l++) {
    const news = newsAt(l), homes = t.homes.slice(), waiting = t.waiting.slice();
    for (const id of news.goods) takeTo(homes, id);
    for (const k of READY) if (k.lvl === l && isOpen(k, l) && !has({ ...t, waiting }, k.id)) { waiting.push(k.id); did.push({ t: "bow", kind: k.id }); }
    if (news.decor) { waiting.push(news.decor); did.push({ t: "bow", kind: news.decor }); }
    t = { ...t, homes, waiting, level: l };
    did.push({ t: "level", level: l, news });
  }
  return [t, did];
}

/* ════ «Грифон строит» ════ */
/** One thing done by the griffin, with the cell to look at. */
export interface Act { t: "put" | "site" | "garden" | "yard"; kind: Id; i: number; j: number; id?: number; home?: number; did: Did[] }
export const griffinOn = (t: Town) => t.griffin === "on" || (t.griffin === "auto" && t.placed < 3);
const isHouse = (id: Id) => ["work", "public", "home"].includes(kind(id).group);
/** For whoever plays only the other games: after a win ONE thing happens in the town. Null = nothing to do. What stands is never moved. */
export function griffin(t: Town, c: Now): [Town, Act] | null {
  const r = griffinOn(t) ? build(t, c) : null;
  return r && [paths(r[0]), r[1]];
}
function build(t: Town, c: Now): [Town, Act] | null {
  // while there is land to open, houses stand only where a street can reach them
  const b = buildable(t, c.level), street = b.plots.length > 0 || t.site?.kind === "plot";
  const stand = (x: [Town, Thing] | null): [Town, Act] | null => {
    const s = x && spotFor(x[0], x[1].kind, street), r = s && put(x![0], x![1].id, s.i, s.j, s.flip, false);
    return r ? [isHouse(x![1].kind) ? path(r[0], { kind: x![1].kind, ...s! }) : r[0], { t: "put", kind: x![1].kind, id: x![1].id, home: x![1].home, i: s!.i, j: s!.j, did: [] }] : null;
  };
  const first = <T,>(list: T[], f: (x: T) => [Town, Act] | null) => { for (const x of list) { const r = f(x); if (r) return r; } return null; };
  // the bakery before anything, then houses that wait, then the builders' next work
  const bakery = t.box.filter((b) => b.kind === "bakery"), rest = t.box.filter((b) => b.kind !== "bakery" && (b.home != null || kind(b.kind).group === "work"));
  const house = first(bakery, (x) => stand([t, x])) ?? first(t.waiting.filter(isHouse), (id) => stand(unwrap(t, id))) ?? first(rest, (x) => stand([t, x]));
  if (house) return house;
  const price = nextHomePrice(t, c.level);
  // something waits and finds no room: land first
  const stuck = rest.length > 0 || t.waiting.some(isHouse), crowded = stuck || (price !== null && t.tokens >= price && !spotFor(t, "home", street)), built = t.things.filter((x) => kind(x.kind).lunches).length;
  if (!t.site && !stuck && !(crowded && plotsWon(t) <= 1 + 2 * built)) {
    const r = first(b.buildings, (k) => { const s = spotFor(t, k.id, street), y = s && chooseSite(t, { kind: "building", ref: k.id, ...s }, c.level); return y ? [path(y[0], { kind: k.id, ...s! }), { t: "site", kind: k.id, i: s!.i, j: s!.j, did: y[1] }] : null; });
    if (r) return r;
  }
  // people before land and storeys while the town is thinly settled
  const invite = () => (price !== null && t.tokens >= price ? stand(buyHome(t, c.level, (t.homes.length % 3) as 0 | 1 | 2)) : null);
  const family = t.homes.length < homesAt(c.level) * 0.85 ? invite() : null;
  if (family) return family;
  if (!t.site) {
    const up = t.homes.reduce((a, h) => a + h.storey, 0), plot = planLand(t, b.plots, c.level) ?? b.plots[0], home = b.storeys.slice().sort((x, y) => t.homes[x].storey - t.homes[y].storey)[0];
    // land and storeys in turn
    if (plot !== undefined && (crowded || b.buildings.length > 0 || plotsWon(t) <= up || home === undefined)) { const y = chooseSite(t, { kind: "plot", ref: plot }, c.level); if (y) { const [i, j] = plotCell(plot); return [y[0], { t: "site", kind: "plot", i: i + 2, j: j + 2, did: y[1] }]; } }
    if (home !== undefined) { const y = chooseSite(t, { kind: "storey", ref: home }, c.level), x = t.things.find((z) => z.home === home)!; if (y) return [y[0], { t: "site", kind: "home", home, i: x.i, j: x.j, did: y[1] }]; }
  }
  const more = invite();
  if (more) return more;
  const gift = first(t.waiting, (id) => stand(unwrap(t, id)));
  if (gift) return gift;
  if (price === null) {
    // all homes of the level stand: gardens, then the suppliers' yards
    const h = t.homes.map((_, i) => i).filter((i) => t.things.some((x) => x.home === i)).sort((a, b) => t.homes[a].garden - t.homes[b].garden)[0], g = h === undefined ? null : growGarden(t, h);
    if (g) { const x = t.things.find((y) => y.home === h)!; return [g, { t: "garden", kind: "home", home: h, i: x.i, j: x.j, did: [] }]; }
    for (const y of YARDS.slice().sort((a, b) => t.yards[a] - t.yards[b])) { const r = growYard(t, y, c.level), x = t.things.find((z) => z.kind === y); if (r && x) return [r, { t: "yard", kind: y, i: x.i, j: x.j, did: [] }]; }
  }
  // saving for something large: a small thing meanwhile, never more than a few to a house
  const small = t.things.filter((x) => kind(x.kind).size === 1), large = t.things.length - small.length;
  if (crowded || small.length >= large * 1.5) return null;
  const own = (id: Id) => small.filter((x) => x.kind === id).length, k = DECOR.filter((x) => x.size === 1 && isOpen(x, c.level) && x.price! * 5 <= t.tokens && !(ONCE.includes(x.id) && has(t, x.id))).sort((a, b) => own(a.id) - own(b.id) || b.price! - a.price!)[0];
  return k ? stand(buy(t, k.id, c.level)) : null;
}

/* ════ questions of the screens ════ */
/** The signs at a pleased family's house: 1 a cat, 2 a bench with the family too, 3 its good over the door too. */
export const signsOf = (h: Home): 0 | 1 | 2 | 3 => PLEASED.filter((n) => h.pleased >= n).length as 0 | 1 | 2 | 3;
/** What the next levels bring, for the level's card and the plinth of wishes. */
export const ahead = (level: number, n = 3) => Array.from({ length: n }, (_, i) => ({ level: level + 1 + i, news: newsAt(level + 1 + i) }));
/** The small sun behind the van: rises as faces light up, gold when everybody is lit, behind its cloud once the trailer is hooked on. */
export const sunNow = (d: Day): "low" | "rising" | "gold" | "cloud" => { const p = planOf(d); return d.hint || p.trips === 2 || d.suns[d.wave] === 2 ? "cloud" : p.all ? "gold" : p.lit.length ? "rising" : "low"; };
/** With which crates of the morning everybody can be pleased in one trip (always all of them: checked by the simulator). */
export const goodDoors = (d: Day): Crate[] => d.offer.filter((k) => d.waves.every((w) => oneTrip(w, k).length > 0));
/** Nothing stands in the way of a road here. */
export const freeForRoad = (t: Town, i: number, j: number) => { const x = taken(t).get(cellOf(i, j)); return x === undefined || x === ROAD; };
