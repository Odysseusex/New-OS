import { DECOR, MORNING_FROM, ONCE, guestsAt, isOpen, placesAt, ruleOf, ruleTakes } from "./catalog";
import { CRATES, CRATE, good, isDairy, isDark, isPuff, isSweet, newestGood, openGoods, yardOf } from "./goods";
import { random } from "../m3/rand";
import type { Crate, Day, Guest, Id, Rule, Town, Wave, Yard } from "./types";

// The three times a day people come to the door, and the one question: can everybody be made happy with one trip?
// Everything comes from the town's seed: a reload changes nothing. Proved by tools/town-sim.js.

/* ── bits: a set of crates, a set of the wave's goods ── */
const bitOf = Object.fromEntries(CRATES.map((c, i) => [c, 1 << i])) as Record<Crate, number>;
const DAIRY = CRATES.filter(isDairy).reduce((a, c) => a | bitOf[c], 0);
const masks = new Map<Id, number>();
const crateMask = (id: Id) => { let m = masks.get(id); if (m === undefined) masks.set(id, (m = good(id).crates.reduce((a, c) => a | bitOf[c], 0))); return m; };
const ones = (x: number) => { let n = 0; while (x) { x &= x - 1; n++; } return n; };
const placesFor = (m: number, rule?: Rule) => (rule === "dairy" && m & DAIRY ? ones(m & ~DAIRY) + 1 : ones(m));
export const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h ^ (h >>> 13)) >>> 0; };
type Rnd = () => number;
const pick = <T,>(a: T[], r: Rnd): T => a[Math.floor(r() * a.length)];
export const shuffle = <T,>(a: T[], r: Rnd): T[] => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };

/* ── what the counter asks ── */
/** What a guest takes from these goods: the dream, else the other one. */
export const takes = (g: Guest, goods: Id[]): Id | undefined => (goods.includes(g.dream) ? g.dream : g.or && goods.includes(g.or) ? g.or : undefined);
/** Every good wished in the wave, by family and level: the stickers, at most ten. Those who have got theirs wish nothing more. */
export const wished = (w: Wave): Id[] => Array.from(new Set(w.guests.filter((g) => !g.got).flatMap((g) => (g.or ? [g.dream, g.or] : [g.dream])))).sort((a, b) => good(a).lvl - good(b).lvl);
export interface Plan {
  /** Kinds of crates to buy, in the order the road passes them. */
  kinds: Crate[];
  /** The van's places, each with what stands on it (a can on «Молоковоз» evenings holds several); what does not fit rides in the trailer. */
  van: Crate[][];
  trailer: Crate[][];
  places: number;
  trips: 1 | 2;
  /** Indices of guests who will get something, and of those who will get the dream. */
  lit: number[];
  dreams: number[];
  /** Everybody is lit. */
  all: boolean;
}
/** What these goods mean. `door` = the crate of the morning, `brought` = what an earlier trip of this wave has brought: neither takes a place. */
export function plan(chosen: Id[], w: Wave, door: Crate | null, brought: Crate[] = []): Plan {
  const need = new Set(chosen.flatMap((id) => good(id).crates)), kinds = CRATES.filter((c) => need.has(c) && c !== door && !brought.includes(c)).sort(byRoad);
  const dairy = w.rule === "dairy" ? kinds.filter(isDairy) : [], slots: Crate[][] = [...(dairy.length ? [dairy] : []), ...kinds.filter((c) => !dairy.includes(c)).map((c) => [c])];
  const wait = w.guests.map((g, i) => ({ g, i })).filter((x) => !x.g.got), lit = wait.filter((x) => takes(x.g, chosen)).map((x) => x.i);
  return {
    kinds, van: slots.slice(0, w.places), trailer: slots.slice(w.places), places: w.places, trips: slots.length > w.places || w.guests.some((g) => g.got) ? 2 : 1,
    lit, dreams: wait.filter((x) => chosen.includes(x.g.dream)).map((x) => x.i), all: lit.length === wait.length,
  };
}
const ROAD: Yard[] = ["mill", "farm", "garden", "station"];
const byRoad = (a: Crate, b: Crate) => ROAD.indexOf(yardOf(a)) - ROAD.indexOf(yardOf(b)) || CRATES.indexOf(a) - CRATES.indexOf(b);
export const wave = (d: Day): Wave => d.waves[d.wave];
export const planOf = (d: Day): Plan => plan(d.chosen, wave(d), d.door, d.brought);
/** A sticker of the counter. `paid` crates shine: they stand in the van or at the door already, so they cost nothing more. */
export interface Sticker { id: Id; on: boolean; crates: { crate: Crate; paid: boolean }[]; /** Places it would take now. */ more: number }
export function stickers(d: Day): Sticker[] {
  const w = wave(d), now = plan(d.chosen, w, d.door, d.brought), have = new Set<Crate>([...now.kinds, ...(d.brought ?? []), ...(d.door ? [d.door] : [])]), used = now.van.length + now.trailer.length;
  return wished(w).map((id) => {
    const on = d.chosen.includes(id), next = on ? now : plan([...d.chosen, id], w, d.door, d.brought);
    return { id, on, crates: good(id).crates.map((crate) => ({ crate, paid: have.has(crate) })), more: next.van.length + next.trailer.length - used };
  });
}
/** How many places the van really has (one may be the cat's, one is missing behind the milk can). */
export const seats = (w: Wave) => w.places + ruleTakes(w.rule);

/* ── all answers of a wave ── */
interface Answer { b: number; crates: number; goods: number; dreams: number }
function answers(want: number[], dream: number[], goods: number[]): Answer[] {
  const r: Answer[] = [], end = 1 << goods.length;
  next: for (let b = 1; b < end; b++) {
    for (const x of want) if (!(x & b)) continue next;
    let crates = 0, n = 0, dreams = 0;
    for (let i = 0; i < goods.length; i++) if ((b >> i) & 1) { crates |= goods[i]; n++; }
    for (const x of dream) if (x & b) dreams++;
    r.push({ b, crates, goods: n, dreams });
  }
  return r;
}
interface Wish { dream: Id; or?: Id }
const bits = (gs: Wish[], wish: Id[]) => ({ want: gs.map((g) => (1 << wish.indexOf(g.dream)) | (g.or ? 1 << wish.indexOf(g.or) : 0)), dream: gs.map((g) => 1 << wish.indexOf(g.dream)), goods: wish.map(crateMask) });
const wishOf = (gs: Wish[]) => Array.from(new Set(gs.flatMap((g) => (g.or ? [g.dream, g.or] : [g.dream]))));
const free = (m: number, door: Crate | null) => (door ? m & ~bitOf[door] : m);
/** Every choice that makes everybody happy in one trip, the most dreams first, then the fewest goods. */
export function oneTrip(w: Wave, door: Crate | null): Id[][] {
  const gs = w.guests.filter((g) => !g.got), wish = wishOf(gs), x = bits(gs, wish);
  return answers(x.want, x.dream, x.goods).filter((a) => placesFor(free(a.crates, door), w.rule) <= w.places)
    .sort((a, b) => b.dreams - a.dreams || a.goods - b.goods || a.b - b.b).map((a) => wish.filter((_, i) => (a.b >> i) & 1));
}
/** «Подскажи»: a full answer. After a first trip the smallest one that serves everybody left. */
export const hint = (w: Wave, door: Crate | null): Id[] => oneTrip(w, door)[0] ?? wished(w);
/** All dreams at once fit one trip: the mark for whoever looks for more than the sun. */
export const allDreams = (w: Wave, door: Crate | null) => { const a = oneTrip(w, door)[0]; return !!a && w.guests.every((g) => a.includes(g.dream)); };

/** How people choose, for the generator and the simulator: the good most faces want · …and looks at the crates · …and tries one exchange in the head · anything · the best. */
export type How = "any" | "faces" | "crates" | "swap" | "best";
export function lazy(w: Wave, door: Crate | null, how: How, rnd: Rnd = () => 0): Id[] {
  if (how === "best") return hint(w, door);
  const gs = w.guests.filter((g) => !g.got), wish = wishOf(gs), x = bits(gs, wish), g = greedy(x.want, x.goods, door, w.rule, how === "swap" ? "crates" : how, rnd), ids = wish.filter((_, i) => (g >> i) & 1);
  if (how !== "swap" || placesFor(free(join(g, x.goods), door), w.rule) <= w.places) return ids;
  const better = oneTrip(w, door).filter((a) => a.filter((id) => !ids.includes(id)).length <= 1);
  return better.length ? pick(better, rnd) : ids;
}
const join = (b: number, goods: number[]) => goods.reduce((a, m, i) => ((b >> i) & 1 ? a | m : a), 0);
function greedy(want: number[], goods: number[], door: Crate | null, rule: Rule | undefined, how: "any" | "faces" | "crates", rnd: Rnd): number {
  let b = 0, left = want, used = 0;
  while (left.length) {
    let best = -1, score = -1;
    for (let i = 0; i < goods.length; i++) {
      if ((b >> i) & 1) continue;
      let c = 0;
      for (const x of left) if ((x >> i) & 1) c++;
      if (!c) continue;
      const v = how === "any" ? rnd() : how === "faces" ? c + rnd() * 0.01 : c / (placesFor(free(used | goods[i], door), rule) - placesFor(free(used, door), rule) + 0.35) + rnd() * 0.01;
      if (v > score + 1e-9) { score = v; best = i; }
    }
    b |= 1 << best; used |= goods[best];
    left = left.filter((x) => !(x & b));
  }
  return b;
}

/* ── the generator ── */
/** A family that comes to the door: one of the town's homes in season, or visitors by train where the town is still small. */
export interface Comer { home: number; who: number; likes: Id[] }
export const SEASON = 9, SEASON_DAYS = 3, PEOPLE = 12;
/** Places on the porch. */
export const PORCH = 6;
/** Which homes come these three days: two that love the newest good, then anybody, the ones who were not here last time first. */
export function seasonHomes(t: Town, n: number, level: number): number[] {
  const r = random(hash(`${t.seed}:season:${n}`)), newest = newestGood(level).id, all = shuffle(t.homes.map((_, i) => i), r), love = all.filter((i) => t.homes[i].likes.includes(newest)).slice(0, 2);
  const was = (i: number) => (t.season.homes.includes(i) ? 1 : 0), faces = new Set<number>(), twins: number[] = [], r9: number[] = [];
  // a family is known by its face: two with the same one come only if nobody else is left
  for (const i of [...love, ...all.filter((i) => !love.includes(i)).sort((a, b) => was(a) - was(b))]) if (faces.has(t.homes[i].who)) twins.push(i); else { faces.add(t.homes[i].who); r9.push(i); }
  return [...r9, ...twins].slice(0, SEASON);
}
export function comers(t: Town, level: number): Comer[] {
  const r = random(hash(`${t.seed}:train:${t.season.from}:${level}`)), open = openGoods(level).map((g) => g.id), newest = open.at(-1)!;
  // nobody asks for what the level cannot bake yet
  const list: Comer[] = t.season.homes.filter((i) => t.homes[i]).map((i) => { const likes = t.homes[i].likes.filter((id) => open.includes(id)); return { home: i, who: t.homes[i].who, likes: likes.length ? likes : [open[0]] }; });
  let love = Math.max(0, 2 - list.filter((c) => c.likes.includes(newest)).length);
  while (list.length < SEASON) {
    const likes = shuffle(open, r).slice(0, 4);
    if (love > 0) { love--; if (!likes.includes(newest)) likes[0] = newest; }
    const faces = list.map((c) => c.who), who = Array.from({ length: PEOPLE }, (_, i) => i).filter((i) => !faces.includes(i));
    list.push({ home: -1, who: pick(who.length ? who : [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], r), likes });
  }
  return list;
}
interface Draft { gs: (Wish & { c: Comer })[]; lv: number; most: number }
/** One wave. `offer` = the crates of the morning: with EACH of them there is a full answer, so no choice is ever wrong. */
export function makeWave(level: number, w: 0 | 1 | 2, fam: Comer[], offer: Crate[], rule: Rule | undefined, fresh: boolean, r: Rnd, party?: number, more = 0): Wave {
  const G = Math.min(PORCH, guestsAt(level, w) + more), P = placesAt(level) - ruleTakes(rule), open = openGoods(level).map((g) => g.id), newest = open.at(-1)!, goal = w === 0 || level < 3 ? P - 1 : r() < 0.7 ? P : P - 1, doors: (Crate | null)[] = offer.length ? offer : [null];
  // how hard: 0 anything goes · 1 «what most faces want» fails · 2 looking at the crates fails too · 3 one exchange is not enough either
  const x = r(), HARD = level < 6 || w === 0 ? 0 : w === 1 ? (x < 0.35 ? 0 : x < 0.8 ? 1 : 2) : x < 0.15 ? 0 : x < 0.5 ? 1 : x < 0.85 || level < 12 ? 2 : 3;
  let best: Draft | null = null;
  const score = (d: Draft) => Math.abs(d.lv - HARD) * 3 + Math.abs(d.most - goal);
  for (let n = 0; n < (best ? 240 : 900); n++) {
    const law = n < 160, loose = n > 600;
    const one = (f: (id: Id) => boolean) => { const a = open.filter(f); return a.includes(newest) ? newest : a.length ? pick(a, r) : null; }, puff = one(isPuff), dark = one(isDark);
    const seen = (id: Id) => (!isPuff(id) || id === puff) && (!isDark(id) || id === dark), used = new Set<number>(), gs: Draft["gs"] = [];
    for (let k = 0; gs.length < G && k < 200; k++) {
      const h = Math.floor(r() * fam.length);
      if (used.has(h) && used.size < fam.length) continue;
      used.add(h);
      const f = shuffle(fam[h].likes.filter(seen), r);
      if (f.length) gs.push({ c: fam[h], dream: f[0], ...(level >= 2 && f[1] && r() >= 0.25 ? { or: f[1] } : {}) });
    }
    while (gs.length < G) gs.push({ c: fam[gs.length % fam.length], dream: pick(open.filter(seen), r) });
    const other = (g: Wish, id: Id) => { const o = [g.dream, g.or].find((y) => y && y !== id); g.dream = id; if (o) g.or = o; else delete g.or; };
    if (rule === "birthday") {
      const sweet = open.filter(isSweet);
      if (party !== undefined) { const c = fam.find((y) => y.home === party); if (c) { const at = gs.findIndex((g) => g.c === c); if (at > 0) [gs[0], gs[at]] = [gs[at], gs[0]]; gs[0] = { ...gs[0], c }; } }
      if (sweet.length) gs[0] = { c: gs[0].c, dream: pick(sweet, r) };
    }
    if (rule === "new") for (let j = 0; j < 3; j++) other(gs[j], newest);
    if (fresh && !gs.some((g) => g.dream === newest)) other(gs[1], newest);
    // what the eye can read: at most ten goods, one croissant, one dark loaf, one baguette; no two guests alike, no dream more than twice
    if (gs.filter((g) => g.dream === "baguette" || g.or === "baguette").length > 1) continue;
    const wish = wishOf(gs);
    if (wish.length > 10 || wish.filter(isPuff).length > 1 || wish.filter(isDark).length > 1) continue;
    if (open.length >= 3 && !loose && new Set(gs.map((g) => [g.dream, g.or ?? ""].sort().join())).size < (open.length >= 5 ? G : G - 1)) continue;
    if (open.length > 1 && !loose && gs.every((g) => g.dream === gs[0].dream)) continue;
    if (open.length >= 5 && gs.some((g) => gs.filter((y) => y.dream === g.dream).length > (rule === "new" ? 4 : 2))) continue;
    const m = bits(gs, wish), all = answers(m.want, m.dream, m.goods), fits = doors.map((d) => all.filter((a) => placesFor(free(a.crates, d), rule) <= P));
    if (!fits.every((a) => a.length)) continue;
    const most = Math.max(...doors.map((d) => Math.min(...all.map((a) => placesFor(free(a.crates, d), rule)))));
    const has = (a: Answer, f: (id: Id) => boolean) => wish.some((id, i) => (a.b >> i) & 1 && f(id));
    if (law && w === 1 && level >= 5 && !fits.every((a) => a.some((y) => y.dreams >= Math.ceil(G / 3)) && a.some((y) => has(y, isSweet)))) continue;
    if (fresh && !fits.every((a) => a.some((y) => has(y, (id) => id === newest)))) continue;
    const fails = (how: "faces" | "crates" | "swap") => doors.filter((d, i) => {
      const g = greedy(m.want, m.goods, d, rule, how === "swap" ? "crates" : how, () => 0);
      return how === "swap" ? !fits[i].some((y) => ones(y.b & ~g) <= 1) : placesFor(free(join(g, m.goods), d), rule) > P;
    }).length >= Math.min(2, doors.length);
    const lv = !HARD || !fails("faces") ? 0 : HARD === 1 || !fails("crates") ? 1 : HARD === 2 || !fails("swap") ? 2 : 3;
    const draft = { gs, lv, most };
    if (!best || score(draft) < score(best)) best = draft;
    if (score(best) === 0 || (n > 90 && best.lv === HARD)) break;
  }
  const gs: Draft["gs"] = best?.gs ?? Array.from({ length: G }, (_, i) => ({ c: fam[i % fam.length], dream: fresh ? newest : open[0] }));
  // two people of one house have two faces
  const faces = new Set<number>();
  const order = shuffle(gs, r), guests: Guest[] = order.map((g) => {
    let who = g.c.who;
    for (let k = 0; faces.has(who) && k < PEOPLE; k++) who = (who + 5) % PEOPLE;
    faces.add(who);
    return { home: g.c.home, who, dream: g.dream, ...(g.or ? { or: g.or } : {}), ...(rule === "birthday" && g === gs[0] ? { candle: 1 as const } : {}) };
  });
  return { guests, places: P, ...(rule ? { rule } : {}) };
}
/** Held instead of a decoration once today's has been brought: tiles. */
export const TILES = "tiles";
/** The n-th thing guests bring (and levels give), round and round the list. */
export const gift = (n: number, level: number): Id => { const a = DECOR.filter((k) => isOpen(k, level) && (n < DECOR.length - 2 || !ONCE.includes(k.id))); return a[n % a.length].id; };
/** Day number `n` of the town. Left at any point and opened again it is the same. */
export function makeDay(t: Town, n: number, level: number): Day {
  const hand = handDay(t, n, level);
  if (hand) return hand;
  const r = random(hash(`${t.seed}:day:${n}:${level}`)), fam = comers(t, level), have = new Set(fam.flatMap((c) => c.likes).filter((id) => openGoods(level).some((g) => g.id === id)).flatMap((id) => good(id).crates));
  const offer = level >= MORNING_FROM ? (["farm", "garden", "station"] as Yard[]).flatMap((y) => { const a = CRATES.filter((c) => CRATE[c].yard === y && have.has(c)); return a.length ? [pick(a, r)] : []; }) : [];
  const fresh = !t.goods[newestGood(level).id]?.made, party = t.party !== undefined && t.homes[t.party] && level >= 6 ? t.party : undefined;
  const list = party !== undefined && !fam.some((c) => c.home === party) ? [{ home: party, who: t.homes[party].who, likes: t.homes[party].likes.filter((id) => openGoods(level).some((g) => g.id === id)) }, ...fam.slice(1)] : fam;
  const waves = ([0, 1, 2] as const).map((w) => makeWave(level, w, list, offer, w === 2 ? (party !== undefined ? "birthday" : ruleOf(level, n)) : undefined, fresh && w < 2, r, party, t.today.feast ? 2 : 0));
  // at noon somebody holds a thing for the town: only a guest whose dream fits a full answer, whichever crate stands at the door
  const noon = waves[1], full = (offer.length ? offer : [null]).map((d) => oneTrip(noon, d)), can = noon.guests.filter((g) => full.every((a) => a.some((s) => s.includes(g.dream))));
  const holds = t.today.held ? TILES : gift(t.given ?? 0, level), from = can.filter((g) => g.home >= 0), who = can.length ? pick(from.length ? from : can, r) : null;
  if (who) noon.guests = noon.guests.map((g) => (g === who ? { ...g, holds } : g));
  return { n, offer, door: null, wave: 0, waves, suns: [0, 0, 0], chosen: [], first: true, hint: false, cowsFed: false, phase: offer.length ? "morning" : "counter" };
}

/* ── the first two days of a newcomer, by hand: one new gesture a wave ── */
const people = (t: Town, i: number): Pick<Guest, "home" | "who"> => { const h = i % Math.max(1, t.homes.length); return i < t.homes.length ? { home: i, who: t.homes[h].who } : { home: -1, who: Array.from({ length: PEOPLE }, (_, k) => k).filter((k) => !t.homes.some((x) => x.who === k))[i - t.homes.length] }; };
export const FIRST_DAYS: [Id, Id?][][][] = [
  [[["patyr"], ["patyr"], ["patyr"]], [["patyr"], ["patyr"], ["patyr"]], [["patyr"], ["bun-crumb"], ["bun-crumb", "patyr"]]],
  [[["bun-crumb"], ["patyr", "bun-crumb"], ["bun-crumb"]], [["cr-nutella", "bun-crumb"], ["bun-crumb"], ["patyr"]], [["cr-nutella"], ["bun-crumb", "cr-nutella"], ["cr-nutella", "bun-crumb"], ["bun-crumb", "patyr"]]],
];
function handDay(t: Town, n: number, level: number): Day | null {
  // whoever has grown in the other games first still begins here with the sweep, the sticker, the crates
  const d = FIRST_DAYS[n];
  if (!d || (n === 1 && level < 2)) return null;
  const waves: Wave[] = d.map((w) => ({ places: placesAt(level), guests: w.map(([dream, or], i) => ({ ...people(t, i), dream, ...(or ? { or } : {}) })) }));
  // the very first people find their bread ready: only the sweep is new
  return { n, offer: [], door: null, wave: 0, waves, suns: [0, 0, 0], chosen: n ? [] : ["patyr"], first: true, hint: false, cowsFed: false, phase: n ? "counter" : "serve" };
}
