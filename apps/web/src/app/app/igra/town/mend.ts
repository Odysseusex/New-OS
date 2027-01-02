import PLAN from "./plan.json";
import { READY, YARD_STEPS, isFixedPlot, isKind, isOpen, kind, plotAt } from "./catalog";
import { isGood, openGoods } from "./goods";
import { cellOf, footprint, openLand } from "./place";
import { dayKey, takeTo } from "./rules";
import { FIRST_PLOTS, empty } from "./start";
import { TILES } from "./waves";
import { SIZE, type Day, type Game, type Guest, type Home, type Id, type Site, type Thing, type Town, type Wave } from "./types";

// A town kept in the browser: written by an earlier version, cut off half-way, or broken by anything else. What is sound stays exactly as it
// was; what this version does not know is left out; what is missing comes back. Nothing a player has won is ever lost: a thing that cannot
// stand where the save says lies in the box.

type Raw = Record<string, unknown>;
const isRaw = (x: unknown): x is Raw => !!x && typeof x === "object" && !Array.isArray(x);
const list = (x: unknown): unknown[] => (Array.isArray(x) ? x : []);
const raws = (x: unknown): Raw[] => list(x).filter(isRaw);
const whole = (x: unknown): x is number => Number.isInteger(x) && (x as number) >= 0 && (x as number) < 1e13;
const nat = (x: unknown, or = 0) => (whole(x) ? x : or);
const upTo = (x: unknown, most: number) => Math.min(most, nat(x));
const text = (x: unknown): x is string => typeof x === "string" && x.length > 0;
const ours = (x: unknown): x is Id => text(x) && isGood(x);
const flag = (x: unknown) => x === true;
const line = (x: unknown) => (Array.isArray(x) && x.length > 1 && x.every((n) => typeof n === "number" && Number.isFinite(n)) ? (x as number[]) : undefined);
/** Only the fields that say something: an absent one stays absent. */
const some = <T extends object>(x: T): T => Object.fromEntries(Object.entries(x).filter(([, v]) => v !== undefined)) as T;
const record = <T,>(x: unknown, f: (v: Raw, k: string) => T | null): Record<string, T> => Object.fromEntries(Object.entries(isRaw(x) ? x : {}).flatMap(([k, v]) => { const y = isRaw(v) ? f(v, k) : null; return y === null ? [] : [[k, y]]; }));
const PHASES: Day["phase"][] = ["morning", "counter", "road", "bake", "serve", "evening"], GAMES: Game[] = ["town", "m3", "tower"];
const YARD = ["mill", "farm", "garden", "station"] as const;

const family = (h: Raw): Home => {
  const likes = list(h.likes).filter(ours);
  return some<Home>({ look: upTo(h.look, 4) as 0, roof: upTo(h.roof, 2) as 0, who: nat(h.who) % 12, likes: likes.length ? likes : ["patyr"], storey: upTo(h.storey, 2) as 0, garden: upTo(h.garden, 3) as 0, pleased: nat(h.pleased), garland: h.garland ? 1 : undefined });
};
/** The day goes on if all of it can be read; otherwise it begins anew. */
function dayOf(d: unknown, homes: number): Day | null {
  if (!isRaw(d) || !PHASES.includes(d.phase as Day["phase"]) || ![0, 1, 2].includes(d.wave as number)) return null;
  const guest = (g: Raw) => Number.isInteger(g.home) && (g.home as number) >= -1 && (g.home as number) < homes && whole(g.who) && g.who < 12 && ours(g.dream) && [g.or, g.got].every((x) => x === undefined || ours(x)) && (g.holds === undefined || g.holds === TILES || (text(g.holds) && isKind(g.holds)));
  const good = (w: Raw) => list(w.guests).length > 0 && raws(w.guests).length === list(w.guests).length && raws(w.guests).every(guest) && whole(w.places) && w.places > 1 && w.places < 9;
  const waves = raws(d.waves), suns = list(d.suns), lists = [d.chosen, d.offer, ...(d.brought === undefined ? [] : [d.brought])];
  if (waves.length !== 3 || !waves.every(good) || suns.length !== 3 || !suns.every((s) => s === 0 || s === 1 || s === 2) || !lists.every(Array.isArray) || !list(d.chosen).every(ours)) return null;
  const day = d as unknown as Day, at = day.waves[day.wave];
  // a phase that could not be left: nothing chosen on the road, somebody hungry in the evening
  if ((day.phase === "road" || day.phase === "bake" || day.phase === "serve") && !day.chosen.some((id) => at.guests.some((g) => !g.got && (g.dream === id || g.or === id)))) return null;
  if (day.phase === "counter" && at.guests.every((g) => g.got)) return null;
  if (day.phase === "evening" && (day.waves as Wave[]).some((w) => w.guests.some((g: Guest) => !g.got))) return null;
  return { ...day, n: nat(d.n), first: flag(d.first), hint: flag(d.hint), cowsFed: flag(d.cowsFed), ...(day.hands === undefined ? {} : { hands: list(d.hands).filter(ours) }) };
}
/** Null = no town at all. */
export function mend(raw: unknown, now: number): Town | null {
  if (!isRaw(raw) || raw.v !== 1 || !Array.isArray(raw.things) || !Array.isArray(raw.homes)) return null;
  const x = raw as Raw & { homes: unknown[] }, e = empty(text(x.seed) ? x.seed : "town", now), level = Math.max(1, nat(x.level, 1)), today = isRaw(x.today) ? x.today : {}, gift = isRaw(x.gift) ? x.gift : {}, season = isRaw(x.season) ? x.season : {}, yards = isRaw(x.yards) ? x.yards : {};
  const t: Town = {
    ...e, ...(x as unknown as Town), born: text(x.born) ? x.born : e.born, level, things: [], box: [], homes: x.homes.map((h) => family(isRaw(h) ? h : {})),
    roads: Object.fromEntries(Object.entries(isRaw(x.roads) ? x.roads : {}).filter(([c, r]) => whole(Number(c)) && Number(c) < SIZE * SIZE && (r === 1 || r === 2 || r === 3))) as Town["roads"],
    plots: Array.from(new Set(list(x.plots).filter((p): p is number => whole(p) && p < 100 && !isFixedPlot(p)))),
    lunches: nat(x.lunches), tokens: nat(x.tokens), waiting: list(x.waiting).filter((k): k is Id => text(k) && isKind(k)), days: nat(x.days), placed: nat(x.placed), seen: nat(x.seen, now), given: nat(x.given), begun: nat(x.begun),
    yards: Object.fromEntries(YARD.map((y) => [y, upTo(yards[y], YARD_STEPS.length)])) as Town["yards"],
    goods: record(x.goods, (g, id) => (isGood(id) ? some({ made: nat(g.made), clean: nat(g.clean), first: line(g.first), last: line(g.last) }) : null)),
    runs: record(x.runs, (r) => ({ now: nat(r.now), best: Math.max(nat(r.now), nat(r.best)) })),
    today: { ...e.today, ...some({ helper: today.helper ? true : undefined, shop: today.shop ? true : undefined }), key: text(today.key) ? today.key : dayKey(now), work: nat(today.work), taken: nat(today.taken), held: flag(today.held), feast: flag(today.feast), big: flag(today.big), won: isRaw(today.won) ? (Object.fromEntries(GAMES.filter((g) => whole((today.won as Raw)[g])).map((g) => [g, (today.won as Raw)[g]])) as Town["today"]["won"]) : {} },
    lamps: GAMES.filter((g) => list(x.lamps).includes(g)).sort((a, b) => list(x.lamps).indexOf(a) - list(x.lamps).indexOf(b)).slice(0, 2),
    helps: raws(x.helps).filter((h) => [...GAMES, "shop"].includes(h.from as Game) && (h.good === "any" || ours(h.good)) && whole(h.left) && h.left > 0).slice(0, 3) as Town["helps"],
    gift: { monuments: list(gift.monuments).filter(text), flowers: upTo(gift.flowers, 12) }, griffin: x.griffin === "on" || x.griffin === "off" ? x.griffin : "auto",
    taught: Object.fromEntries(Object.entries(isRaw(x.taught) ? x.taught : {}).filter(([, n]) => whole(n))) as Town["taught"],
  };
  const H = t.homes.length, house = (n: unknown) => (whole(n) && n < H ? n : undefined), set = <K extends keyof Town>(k: K, v: Town[K] | undefined) => { if (v === undefined) delete t[k]; else t[k] = v; };
  t.season = { from: nat(season.from), homes: Array.from(new Set(list(season.homes).filter((i): i is number => house(i) !== undefined))) };
  if (x.next === 0 || x.next === 1 || x.next === 2) { t.next = x.next; t.nextFrom = text(x.nextFrom) ? x.nextFrom : "2000-01-01"; } else { t.next = null; delete t.nextFrom; }
  set("nextHome", house(x.nextHome)); set("party", house(x.party)); set("doorBox", x.doorBox === undefined ? undefined : nat(x.doorBox));
  t.day = dayOf(x.day, H);

  /* ── what stands ── */
  const used = new Set<number>(), lived = new Set<number>(), cells = new Set<number>();
  t.nextId = Math.max(nat(x.nextId, 1), 1, ...[...raws(x.things), ...raws(x.box)].map((y) => nat(y.id) + 1));
  const read = (y: Raw): Thing | null => {
    if (!text(y.kind) || !isKind(y.kind)) return null;
    const home = y.kind === "home" ? house(y.home) : undefined;
    if (y.kind === "home" && (home === undefined || lived.has(home))) return null;
    if (home !== undefined) lived.add(home);
    const id = whole(y.id) && y.id > 0 && !used.has(y.id) ? y.id : t.nextId++;
    used.add(id);
    return some<Thing>({ id, kind: y.kind, i: nat(y.i, -1), j: nat(y.j, -1), flip: y.flip && !kind(y.kind).flipLess ? 1 : undefined, home, good: ours(y.good) || text(y.good) ? (y.good as Id) : undefined, date: text(y.date) ? y.date : undefined, grown: whole(y.grown) ? y.grown : undefined });
  };
  const free = (id: Id, i: number, j: number, flip?: 1) => i >= 0 && j >= 0 && footprint(id, i, j, flip).every(([a, b]) => a < SIZE && b < SIZE && !cells.has(cellOf(a, b)) && !t.roads[cellOf(a, b)] && !isFixedPlot(plotAt(a, b)));
  // where something large stands, the land was opened
  const claim = (id: Id, i: number, j: number, flip?: 1) => { for (const [a, b] of footprint(id, i, j, flip)) { cells.add(cellOf(a, b)); const p = plotAt(a, b); if (!t.plots.includes(p)) t.plots.push(p); } };
  const all = raws(x.things).map(read).filter((y): y is Thing => !!y);
  t.box = raws(x.box).map(read).filter((y): y is Thing => !!y && !kind(y.kind).fixed).map((y) => ({ ...y, i: Math.max(0, y.i), j: Math.max(0, y.j) }));
  for (const f of PLAN.fixed) { const y = all.find((z) => z.kind === f.id); t.things.push({ id: y?.id ?? t.nextId++, kind: f.id, i: f.i, j: f.j }); for (const [a, b] of footprint(f.id, f.i, f.j)) cells.add(cellOf(a, b)); }
  const order = new Map(all.map((y, n) => [y.id, n]));
  for (const y of all.filter((z) => !kind(z.kind).fixed).sort((a, b) => kind(b.kind).size - kind(a.kind).size || order.get(a.id)! - order.get(b.id)!)) {
    if (free(y.kind, y.i, y.j, y.flip) && (kind(y.kind).size > 1 || openLand(t, y.i, y.j))) { claim(y.kind, y.i, y.j, y.flip); t.things.push(y); } else t.box.push({ ...y, i: 0, j: 0 });
  }
  t.things.sort((a, b) => (order.get(a.id) ?? 1e9) - (order.get(b.id) ?? 1e9));
  const has = (id: Id) => t.things.some((y) => y.kind === id) || t.box.some((y) => y.kind === id) || t.waiting.includes(id), bring = (y: Omit<Thing, "id" | "i" | "j">) => t.box.push({ id: t.nextId++, i: 0, j: 0, ...y });
  t.homes.forEach((_, home) => { if (!lived.has(home)) bring({ kind: "home", home }); });
  for (const id of ["bakery", "mill", "farm", "plinth"]) if (!has(id)) bring({ kind: id });
  if (t.plots.length < FIRST_PLOTS.length) t.plots = Array.from(new Set([...t.plots, ...FIRST_PLOTS]));
  t.site = site(x.site, t, free);
  if (t.site?.kind === "building") claim(t.site.ref as Id, t.site.i!, t.site.j!, t.site.flip); else if (!t.site && isRaw(x.site)) t.lunches += nat(x.site.fed);
  for (const k of READY) if (isOpen(k, level) && k.lvl! <= level && !has(k.id) && t.site?.ref !== k.id) t.waiting.push(k.id);
  // goods drawn since this town was last open, at levels it had already passed: its homes hear of them now
  for (const g of openGoods(level)) if (!t.goods[g.id]?.made && !t.homes.some((h) => h.likes.includes(g.id)) && g.lvl > 1) takeTo(t.homes, g.id);
  return t;
}
function site(s: unknown, t: Town, free: (id: Id, i: number, j: number, flip?: 1) => boolean): Site | null {
  if (!isRaw(s) || !whole(s.fed) || !whole(s.need) || s.need < 4 || s.need % 4 || s.fed >= s.need) return null;
  const on = { fed: s.fed, need: s.need };
  if (s.kind === "building") {
    if (!text(s.ref) || !isKind(s.ref) || !kind(s.ref).lunches || t.things.some((y) => y.kind === s.ref) || t.box.some((y) => y.kind === s.ref) || !whole(s.i) || !whole(s.j) || !free(s.ref, s.i, s.j, s.flip ? 1 : undefined)) return null;
    return some<Site>({ kind: "building", ref: s.ref, ...on, i: s.i, j: s.j, flip: s.flip ? 1 : undefined });
  }
  if (s.kind === "plot") return whole(s.ref) && s.ref < 100 && !isFixedPlot(s.ref) && !t.plots.includes(s.ref) ? { kind: "plot", ref: s.ref, ...on } : null;
  return s.kind === "storey" && whole(s.ref) && t.homes[s.ref] && t.homes[s.ref].storey < 2 ? { kind: "storey", ref: s.ref, ...on } : null;
}
