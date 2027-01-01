"use client";

import { useCallback, useEffect, useState } from "react";
import { GAME_STREAK_BONUS, streakBonusPercent } from "@bakery-os/shared";

// ONE invented customer for the whole design demo: the app (/app/demo) and the game (/app/igra) read the same state, so a
// figure never differs between two screens. Kept in this browser only — no login, no API.
//
// The whole system (owner's yes, 01.01.2027): winning is rewarded OFTEN and small, buying adds up to something BIG.
//   a level won     → 1…3 stars. They are never spent. Every STARS_GIFT of them = a small gift and a new thing in the bakery
//   the small gift  → is handed over with a purchase, one to a check; the bigger the check, the better the gift. So whoever plays
//                     day and night may win as many as they like, and each one still costs us about 3 % of a check in raw materials
//   the bakery      → grows with the gifts won (SMALL_GIFTS): every level opens a better small gift
//   the big dessert → its ingredients fill up cell by cell: a purchase fills what it pays for, a win one cell, and playing covers at
//                     most PLAY_PART of the road. It costs BUY_SHARE of the purchases of somebody who does not play, BAKE_SHARE at most.
// Playing alone brings nothing real, so a score forged on a phone is worth nothing. Levels are free without limits. A purchase
// heats the oven for a day: wins count twice.

/** Stars to one small gift: four or five wins. */
export const STARS_GIFT = 10;
export interface SmallGift { level: number; /** Gifts won that open it. */ from: number; name: string; photo: string; /** The check it is given with, tenge. */ min: number }
/** Our cost: 62, 131, 243 and 470 tenge (December 2026). */
export const SMALL_GIFTS: SmallGift[] = [
  { level: 1, from: 0, name: "Булочка с посыпкой", photo: "bun-crumb", min: 2000 },
  { level: 2, from: 4, name: "Ватрушка с вишней", photo: "vatrushka", min: 5000 },
  { level: 3, from: 8, name: "Круассан Nutella", photo: "cr-nutella", min: 10000 },
  { level: 4, from: 13, name: "Круассан «Фисташка»", photo: "cr-pistachio", min: 15000 },
];
export const levelOf = (gifts: number) => SMALL_GIFTS.filter((x) => gifts >= x.from).length;
/** The level on the sign: one more once every gift is open, when the big recipe comes. */
export const bakeryLevel = (gifts: number) => levelOf(gifts) + (RECIPES.some((r) => r.room != null && gifts >= r.room) ? 1 : 0);
/** What a check of `total` brings with a small gift in hand. */
export const giftFor = (total: number, level: number) => SMALL_GIFTS.filter((x) => x.level <= level && total >= x.min).pop() ?? null;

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
/** A purchase heats the oven for a day. */
export const HOT_HOURS = 24;
const S = (icon: string, name: string, acc: string, came: string): BakeStep => ({ icon, name, add: `Добавить ${acc}`, came: `${name} ${came}` });
const recipe = (id: string, name: string, mine: string, price: number, photo: string, art: string | null, steps: BakeStep[], room?: number): Recipe => {
  const raw = price / BUY_SHARE / Math.max(1, steps.length), round = raw > 5000 ? 1000 : 500;
  return { id, name, mine, price, photo, art, steps, room, cost: Math.ceil(raw / round - 0.01) * round };
};
export const RECIPES: Recipe[] = [
  recipe("cloud", "Десерт «Облако»", "Твоё «Облако»", 1200, "cloud", "cl", [S("cocoa", "Какао", "какао", "приехало"), S("butter", "Масло", "масло", "приехало"), S("cream", "Сливки", "сливки", "приехали")]),
  recipe("frambini", "Порционный «Фрамбини»", "Твой «Фрамбини»", 1800, "frambini-slice", "fr", [S("cocoa", "Какао", "какао", "приехало"), S("cream", "Сливки", "сливки", "приехали"), S("jam", "Малина", "малину", "приехала"), S("chocolate", "Шоколад", "шоколад", "приехал"), S("berry", "Ягода", "ягоду", "приехала")], 17),
  recipe("san-sebastian", "Десерт «Сан-Себастьян»", "", 1200, "san-sebastian", null, []),
  recipe("trifle-napoleon", "Трайфл «Наполеон»", "", 1300, "trifle-napoleon", null, []),
];
export const recipeOf = (id: string) => RECIPES.find((r) => r.id === id)!;

export const LEVEL_PERCENT = 3; // the example customer is «Серебро»

/** `done` steps are in the dessert, `have` ingredients wait to be put in; toward the next one `money` came from purchases and
 * `play` from levels won. */
export interface Bake { id: string; done: number; have: number; money: number; play?: number }
/** `small` = won with stars: what it is, the check decides. */
export interface DemoCoupon { id: string; title: string; photo: string; given: boolean; small?: boolean }
export interface DemoLine { title: string; sub: string; points: number; kind: "buy" | "spend" | "gift" }
export interface DemoState {
  streak: number; weekDone: boolean; points: number;
  bake: Bake | null; /** Tenge left over from the last dessert, waiting for the next. */ spare: number;
  /** Recipes open: the products this customer has bought at least once. */
  open: string[]; fresh: string | null; baked: Record<string, number>;
  coupons: DemoCoupon[]; seenCoupons: number; /** Demo purchases made. */ bought?: number;
  /** The oven is hot until then (ms): wins count twice. */ hot?: number;
  sound: boolean; intro: boolean; history: DemoLine[];
}
export const DEMO_START: DemoState = {
  streak: 3, weekDone: false, points: 1240,
  bake: { id: "cloud", done: 1, have: 0, money: 9800 }, spare: 0,
  open: ["cloud"], fresh: null, baked: {},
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

const KEY = "ar.demo.v9";
function read(): DemoState {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...DEMO_START, ...(JSON.parse(raw) as Partial<DemoState>) };
  } catch { /* storage refused: the demo starts from its first state */ }
  return DEMO_START;
}
function write(s: DemoState) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private window */ }
}

export interface DemoPurchase { total: number; gained: number; streakTo: number; came: BakeStep[]; before: Bake | null; after: Bake | null; gift: SmallGift | null }
/** Checks the demo button goes through: everyday ones, and now and then a big one. */
const CHECKS = [5400, 2850, 10600, 3900, 15800];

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

  /** Pretends a purchase happened, a week after the previous one. A small gift in hand goes with it. */
  const buy = useCallback((level: number): DemoPurchase => {
    const b = state.bake, n = state.bought ?? 0, total = CHECKS[n % CHECKS.length];
    // the percent of the run the customer CAME with, like the real programme
    const gained = Math.round((total * (LEVEL_PERCENT + streakBonusPercent(state.streak))) / 100);
    const d = b ? deliver(b, total) : null, paper = state.coupons.find((c) => c.small), gift = paper ? giftFor(total, level) : null;
    patch((s) => ({
      ...s, bought: n + 1, hot: Date.now() + HOT_HOURS * 36e5, streak: s.streak + 1, weekDone: true, points: s.points + gained,
      bake: d?.bake ?? null, spare: s.spare + (d ? d.spare : total),
      coupons: gift ? s.coupons.filter((c) => c !== paper) : s.coupons, seenCoupons: gift ? Math.max(0, s.seenCoupons - 1) : s.seenCoupons,
      history: [{ title: `Покупка · ${fmt(total)} ₸`, sub: gift ? `Сегодня · подарок: ${gift.name}` : "Сегодня", points: gained, kind: "buy" as const }, ...s.history].slice(0, 6),
    }));
    return { total, gained, streakTo: state.streak + 1, came: d?.steps ?? [], before: b, after: d?.bake ?? null, gift };
  }, [state, patch]);
  /** Ten stars more: a small gift to the next purchase. */
  const win = useCallback(() => patch((s) => ({ ...s, coupons: [{ id: `small-${Date.now()}`, title: "Подарок к покупке", photo: "bun-crumb", given: false, small: true }, ...s.coupons] })), [patch]);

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
  return { state, loaded, patch, buy, win, closer, openFor, addStep, collect, pick, reset };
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
