"use client";

import { useCallback, useEffect, useState } from "react";
import { GAME_STREAK_BONUS, streakBonusPercent } from "@bakery-os/shared";

// ONE invented customer for the whole design demo: the app (/app/demo) and the game (/app/igra) read the same state, so a
// figure never differs between two screens. Kept in this browser only — no login, no API.
//
// The whole system is ONE thing (27.12.2026, the owner made me its director): the customer bakes a real dessert.
//   buying  → part of every purchase goes into the dessert: full steps bring its next ingredient
//   playing → puts the ingredient in (a level won), and the dessert grows on the stand
//   baked   → the real one is collected in the bakery, or given to somebody
// What playing is worth (30.12.2026, the owner: the game must bring an advantage, and never take us into the red): every level
// won fills one of the next ingredient's CELLS (a guest of the day two), a purchase fills as many as it pays for, but playing
// covers at most PLAY_PART of the road — the rest is bought. So a gift costs BUY_SHARE of the purchases of somebody who
// does not play and never more than BAKE_SHARE of anybody's; whoever plays day and night without buying gets nothing real,
// and a score forged on a phone is worth nothing. Levels are free without limits: no lives, no energy to run out of.
// The other way round a purchase makes the game better, not possible: the oven stays hot for a day, wins count twice.

export interface BakeStep { icon: string; name: string; add: string; came: string }
export interface Recipe {
  id: string; name: string; mine: string; price: number; photo: string;
  /** Pictures <art>1…N.webp in public/site/app/igra/bake: the dessert after each step. Null = not drawn yet. */
  art: string | null; steps: BakeStep[];
  /** The road to one ingredient, in tenge. */
  cost: number;
  /** Opens with a finished room of the bakery, not with a purchase: the bigger gift for whoever got that far. */
  room?: number;
}
/** What part of the purchases comes back as baked desserts, at the shop's price: without playing, and at the most. */
export const BUY_SHARE = 0.03;
export const BAKE_SHARE = 0.05;
/** The part of an ingredient's road that levels may cover. */
export const PLAY_PART = 1 - BUY_SHARE / BAKE_SHARE;
/** An ingredient fills up cell by cell; what a win is worth is SHOWN as cells, never as tenge (owner, 01.01.2027: «−100 ₸» on a
 * play button reads as a charge and puts people off). */
export const CELLS = 10;
export const WIN_CELLS = 1;
export const GUEST_CELLS = 2;
/** A purchase heats the oven for a day. */
export const HOT_HOURS = 24;
const S = (icon: string, name: string, acc: string, came: string): BakeStep => ({ icon, name, add: `Добавить ${acc}`, came: `${name} ${came}` });
const recipe = (id: string, name: string, mine: string, price: number, photo: string, art: string | null, steps: BakeStep[], room?: number): Recipe => {
  const raw = price / BUY_SHARE / Math.max(1, steps.length), round = raw > 5000 ? 1000 : 500;
  return { id, name, mine, price, photo, art, steps, room, cost: Math.ceil(raw / round - 0.01) * round };
};
export const RECIPES: Recipe[] = [
  recipe("vatrushka", "Ватрушка с вишней", "Твоя ватрушка", 350, "vatrushka", "va", [S("flour", "Мука", "муку", "приехала"), S("curd", "Творог", "творог", "приехал"), S("cherry", "Вишня", "вишню", "приехала"), S("crumb", "Посыпка", "посыпку", "приехала")]),
  recipe("cloud", "Десерт «Облако»", "Твоё «Облако»", 1200, "cloud", "cl", [S("cocoa", "Какао", "какао", "приехало"), S("butter", "Масло", "масло", "приехало"), S("cream", "Сливки", "сливки", "приехали")]),
  recipe("frambini", "Порционный «Фрамбини»", "Твой «Фрамбини»", 1800, "frambini-slice", "fr", [S("cocoa", "Какао", "какао", "приехало"), S("cream", "Сливки", "сливки", "приехали"), S("jam", "Малина", "малину", "приехала"), S("chocolate", "Шоколад", "шоколад", "приехал"), S("berry", "Ягода", "ягоду", "приехала")], 17),
  recipe("san-sebastian", "Десерт «Сан-Себастьян»", "", 1200, "san-sebastian", null, []),
  recipe("cr-pistachio", "Круассан «Фисташка»", "", 1100, "cr-pistachio", null, []),
  recipe("trifle-napoleon", "Трайфл «Наполеон»", "", 1300, "trifle-napoleon", null, []),
];
export const recipeOf = (id: string) => RECIPES.find((r) => r.id === id)!;

export const LEVEL_PERCENT = 3; // the example customer is «Серебро»

/** `done` steps are in the dessert, `have` ingredients wait to be put in; toward the next one `money` came from purchases and
 * `play` from levels won. */
export interface Bake { id: string; done: number; have: number; money: number; play?: number }
export interface DemoCoupon { id: string; title: string; photo: string; given: boolean }
export interface DemoLine { title: string; sub: string; points: number; kind: "buy" | "spend" | "gift" }
export interface DemoState {
  streak: number; weekDone: boolean; points: number;
  bake: Bake | null; /** Tenge left over from the last dessert, waiting for the next. */ spare: number;
  /** Recipes open: the products this customer has bought at least once. */
  open: string[]; fresh: string | null; baked: Record<string, number>;
  coupons: DemoCoupon[]; seenCoupons: number;
  /** The oven is hot until then (ms): wins count twice. */ hot?: number;
  sound: boolean; intro: boolean; history: DemoLine[];
}
export const DEMO_START: DemoState = {
  streak: 3, weekDone: false, points: 1240,
  bake: { id: "vatrushka", done: 2, have: 1, money: 600 }, spare: 0,
  open: ["vatrushka", "cloud"], fresh: null, baked: {},
  coupons: [], seenCoupons: 0, sound: true, intro: false,
  history: [
    { title: "Покупка · 1 300 ₸", sub: "На прошлой неделе", points: 52, kind: "buy" },
    { title: "Оплата баллами", sub: "6 декабря", points: -300, kind: "spend" },
    { title: "День рождения", sub: "29 ноября", points: 5000, kind: "gift" },
  ],
};

/** The step the next ingredient belongs to, or null when all of them are here. */
export const nextStep = (b: Bake | null) => (b ? recipeOf(b.id).steps[b.done + b.have] ?? null : null);
/** The ingredient that can be put in right now. */
export const readyStep = (b: Bake | null) => (b && b.have > 0 ? recipeOf(b.id).steps[b.done] : null);
/** What is still to be bought for the next ingredient. */
export const toBuy = (b: Bake) => Math.max(0, recipeOf(b.id).cost - b.money - (b.play ?? 0));
export const playLimit = (r: Recipe) => Math.round(r.cost * PLAY_PART);
/** Full cells of the ingredient on its way. */
export const cellsOf = (b: Bake) => Math.min(CELLS, Math.floor(((b.money + (b.play ?? 0)) / recipeOf(b.id).cost) * CELLS + 0.001));
/** What a purchase of `sum` would bring; what was won by playing shortens the ingredient it was won for. */
export function deliver(b: Bake, sum: number) {
  const r = recipeOf(b.id), room = r.steps.length - b.done - b.have;
  let left = b.money + sum, play = b.play ?? 0, got = 0;
  while (got < room && left + play >= r.cost) {
    left -= r.cost - play;
    play = 0;
    got++;
  }
  return { steps: r.steps.slice(b.done + b.have, b.done + b.have + got), bake: { ...b, have: b.have + got, money: got === room ? 0 : left, play }, spare: got === room ? left : 0 };
}
/** What a won level would add now, in tenge of the road (`cells` of it): nothing when all ingredients are here or playing has given all it may. */
export function playGain(b: Bake | null, cells: number) {
  if (!b || !nextStep(b)) return 0;
  const r = recipeOf(b.id);
  return Math.max(0, Math.min((r.cost * cells) / CELLS, playLimit(r) - (b.play ?? 0), r.cost - b.money - (b.play ?? 0)));
}
export const hotLeft = (s: DemoState) => Math.max(0, (s.hot ?? 0) - Date.now());
export const stageArt = (r: Recipe, done: number) => (r.art && done > 0 ? `/site/app/igra/bake/${r.art}${Math.min(done, r.steps.length)}.webp` : null);
export const ingredient = (icon: string) => `/site/app/igra/bake/${icon}.webp`;

const KEY = "ar.demo.v8", BEFORE = "ar.demo.v7";
function read(): DemoState {
  try {
    const raw = localStorage.getItem(KEY), old = raw ? null : localStorage.getItem(BEFORE);
    // what the game is about is told again: it has changed
    if (old) return { ...DEMO_START, ...(JSON.parse(old) as Partial<DemoState>), intro: false };
    if (raw) return { ...DEMO_START, ...(JSON.parse(raw) as Partial<DemoState>) };
  } catch { /* storage refused: the demo starts from its first state */ }
  return DEMO_START;
}
function write(s: DemoState) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private window */ }
}

export interface DemoPurchase { total: number; gained: number; streakTo: number; came: BakeStep[]; before: Bake | null; after: Bake | null; opened: Recipe | null }

export function useDemo() {
  const [state, setState] = useState<DemoState>(DEMO_START);
  /** False until this browser's own state is read: nothing should animate from the example figures. */
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    setState(read());
    setLoaded(true);
  }, []);
  const patch = useCallback((change: (s: DemoState) => DemoState) => {
    setState((s) => {
      const next = change(s);
      write(next);
      return next;
    });
  }, []);

  /** Pretends a purchase happened, a week after the previous one: always enough for the next ingredient. */
  const buy = useCallback((): DemoPurchase => {
    const b = state.bake, step = nextStep(b);
    const total = b && step ? Math.max(2000, toBuy(b)) : 2000;
    // the percent of the run the customer CAME with, like the real programme
    const gained = Math.round((total * (LEVEL_PERCENT + streakBonusPercent(state.streak))) / 100);
    const d = b ? deliver(b, total) : null;
    const opened = RECIPES.find((r) => r.art && !r.room && !state.open.includes(r.id)) ?? null;
    const result: DemoPurchase = { total, gained, streakTo: state.streak + 1, came: d?.steps ?? [], before: b, after: d?.bake ?? null, opened };
    patch((s) => ({
      ...s, hot: Date.now() + HOT_HOURS * 36e5, streak: s.streak + 1, weekDone: true, points: s.points + gained,
      bake: d?.bake ?? null, spare: s.spare + (d ? d.spare : total),
      open: opened ? [...s.open, opened.id] : s.open, fresh: opened?.id ?? s.fresh,
      history: [{ title: `Покупка · ${fmt(total)} ₸`, sub: "Сегодня", points: gained, kind: "buy" as const }, ...s.history].slice(0, 6),
    }));
    return result;
  }, [state, patch]);

  /** A level is won: the waiting ingredient goes into the dessert. */
  const addStep = useCallback(() => patch((s) => (s.bake && s.bake.have > 0 ? { ...s, bake: { ...s.bake, done: s.bake.done + 1, have: s.bake.have - 1 } } : s)), [patch]);
  /** A level is won: the next ingredient is closer, and may even have arrived. */
  const closer = useCallback((sum: number) => patch((s) => {
    const gain = sum;
    return s.bake && gain ? { ...s, bake: deliver({ ...s.bake, play: (s.bake.play ?? 0) + gain }, 0).bake } : s;
  }), [patch]);
  /** A finished room opens the recipe that waited for it. */
  const openFor = useCallback((built: number) => patch((s) => {
    const r = RECIPES.find((x) => x.room != null && x.room <= built && !s.open.includes(x.id));
    return r ? { ...s, open: [...s.open, r.id], fresh: r.id } : s;
  }), [patch]);
  /** The dessert is baked: a coupon for the real one, and the stand is free. */
  const collect = useCallback((given: boolean) => patch((s) => {
    if (!s.bake) return s;
    const r = recipeOf(s.bake.id);
    return { ...s, bake: null, baked: { ...s.baked, [r.id]: (s.baked[r.id] ?? 0) + 1 }, coupons: [{ id: `${r.id}-${s.coupons.length + 1}`, title: r.name, photo: r.photo, given }, ...s.coupons] };
  }), [patch]);
  /** Chooses the next dessert; what was left over from the last one goes into it. */
  const pick = useCallback((id: string) => patch((s) => {
    const d = deliver({ id, done: 0, have: 0, money: 0 }, s.spare);
    return { ...s, bake: d.bake, spare: d.spare, fresh: null };
  }), [patch]);
  const reset = useCallback(() => patch((s) => ({ ...DEMO_START, sound: s.sound, intro: s.intro })), [patch]);
  return { state, loaded, patch, buy, closer, openFor, addStep, collect, pick, reset };
}

/** Three past weeks, this one and the next, with the bonus written on the week it starts from. */
export function demoWeeks(streak: number) {
  return Array.from({ length: 5 }, (_, i) => {
    const n = Math.max(1, streak - 2) + i;
    const step = GAME_STREAK_BONUS.find((x) => x.weeks === n);
    return { n, lit: n <= streak, next: n === streak + 1, label: step ? `+${step.percent}%` : String(n) };
  });
}
const plural = (n: number, one: string, few: string, many: string) => (n % 10 === 1 && n % 100 !== 11 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? few : many);
export const weeksWord = (n: number) => plural(n, "неделя", "недели", "недель");
export const pointsWord = (n: number) => plural(n, "балл", "балла", "баллов");
export const daysWord = (n: number) => plural(n, "день", "дня", "дней");
export const stepsWord = (n: number) => plural(n, "шаг", "шага", "шагов");
export const fmt = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, "\u00a0");
