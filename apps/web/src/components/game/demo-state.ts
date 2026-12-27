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
// So the gift depends on purchases alone: nobody wins it by skill or by luck, everybody who comes gets it, the cost is one
// percent (BAKE_SHARE), and a score forged on a phone is worth nothing. Levels are free without limits.

export type StepGame = "match" | "tower";
export interface BakeStep { icon: string; name: string; add: string; came: string; game: StepGame }
export interface Recipe {
  id: string; name: string; mine: string; price: number; photo: string;
  /** Pictures <art>1…N.webp in public/site/app/igra/bake: the dessert after each step. Null = not drawn yet. */
  art: string | null; steps: BakeStep[];
  /** Tenge of purchases that bring one ingredient. */
  cost: number;
}
/** What part of the purchases comes back as baked desserts, at the shop's price. */
export const BAKE_SHARE = 0.04;
const S = (icon: string, name: string, acc: string, came: string, game: StepGame = "match"): BakeStep => ({ icon, name, add: `Добавить ${acc}`, came: `${name} ${came}`, game });
const recipe = (id: string, name: string, mine: string, price: number, photo: string, art: string | null, steps: BakeStep[]): Recipe => {
  const raw = price / BAKE_SHARE / Math.max(1, steps.length), round = raw > 5000 ? 1000 : 500;
  return { id, name, mine, price, photo, art, steps, cost: Math.round(raw / round) * round };
};
export const RECIPES: Recipe[] = [
  recipe("vatrushka", "Ватрушка с вишней", "Твоя ватрушка", 350, "vatrushka", "va", [S("flour", "Мука", "муку", "приехала"), S("curd", "Творог", "творог", "приехал"), S("cherry", "Вишня", "вишню", "приехала"), S("crumb", "Посыпка", "посыпку", "приехала")]),
  recipe("cloud", "Десерт «Облако»", "Твоё «Облако»", 1200, "cloud", "cl", [S("cocoa", "Какао", "какао", "приехало", "tower"), S("butter", "Масло", "масло", "приехало"), S("cream", "Сливки", "сливки", "приехали")]),
  recipe("frambini", "Кусочек «Фрамбини»", "Твой «Фрамбини»", 1800, "frambini", "fr", [S("cocoa", "Какао", "какао", "приехало", "tower"), S("cream", "Сливки", "сливки", "приехали"), S("jam", "Малина", "малину", "приехала", "tower"), S("chocolate", "Шоколад", "шоколад", "приехал"), S("berry", "Ягода", "ягоду", "приехала")]),
  recipe("kartoshka", "Картошка", "Твоя «Картошка»", 1400, "kartoshka", "ka", [S("cookie", "Печенье", "печенье", "приехало"), S("chocolate", "Шоколад", "шоколад", "приехал", "tower"), S("pistachio", "Фисташки", "фисташки", "приехали")]),
  recipe("three-choc", "Три шоколада", "", 1500, "three-choc", null, []),
  recipe("cr-pistachio", "Круассан «Фисташка»", "", 1100, "cr-pistachio", null, []),
  recipe("trifle-napoleon", "Трайфл «Наполеон»", "", 1300, "trifle-napoleon", null, []),
  recipe("samsa", "Самса говяжья", "", 350, "samsa-beef", null, []),
];
export const recipeOf = (id: string) => RECIPES.find((r) => r.id === id)!;

export const LEVEL_PERCENT = 3; // the example customer is «Серебро»

/** `done` steps are in the dessert, `have` ingredients wait to be put in, `money` is what is saved toward the next one. */
export interface Bake { id: string; done: number; have: number; money: number }
export interface DemoCoupon { id: string; title: string; photo: string; given: boolean }
export interface DemoLine { title: string; sub: string; points: number; kind: "buy" | "spend" | "gift" }
export interface DemoState {
  streak: number; weekDone: boolean; points: number;
  bake: Bake | null; /** Tenge left over from the last dessert, waiting for the next. */ spare: number;
  /** Recipes open: the products this customer has bought at least once. */
  open: string[]; fresh: string | null; baked: Record<string, number>;
  coupons: DemoCoupon[]; seenCoupons: number;
  sound: boolean; intro: boolean; history: DemoLine[];
}
export const DEMO_START: DemoState = {
  streak: 3, weekDone: false, points: 1240,
  bake: { id: "vatrushka", done: 2, have: 1, money: 600 }, spare: 0,
  open: ["vatrushka", "cloud", "frambini"], fresh: null, baked: {},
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
/** What a purchase of `sum` would bring. */
export function deliver(b: Bake, sum: number) {
  const r = recipeOf(b.id), room = r.steps.length - b.done - b.have, total = b.money + sum;
  const got = Math.min(room, Math.floor(total / r.cost));
  const left = total - got * r.cost;
  return { steps: r.steps.slice(b.done + b.have, b.done + b.have + got), bake: { ...b, have: b.have + got, money: got === room ? 0 : left }, spare: got === room ? left : 0 };
}
export const stageArt = (r: Recipe, done: number) => (r.art && done > 0 ? `/site/app/igra/bake/${r.art}${Math.min(done, r.steps.length)}.webp` : null);
export const ingredient = (icon: string) => `/site/app/igra/bake/${icon}.webp`;

const KEY = "ar.demo.v5";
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
    const total = b && step ? Math.max(2000, recipeOf(b.id).cost - b.money) : 2000;
    // the percent of the run the customer CAME with, like the real programme
    const gained = Math.round((total * (LEVEL_PERCENT + streakBonusPercent(state.streak))) / 100);
    const d = b ? deliver(b, total) : null;
    const opened = RECIPES.find((r) => r.art && !state.open.includes(r.id)) ?? null;
    const result: DemoPurchase = { total, gained, streakTo: state.streak + 1, came: d?.steps ?? [], before: b, after: d?.bake ?? null, opened };
    patch((s) => ({
      ...s, streak: s.streak + 1, weekDone: true, points: s.points + gained,
      bake: d?.bake ?? null, spare: s.spare + (d ? d.spare : total),
      open: opened ? [...s.open, opened.id] : s.open, fresh: opened?.id ?? s.fresh,
      history: [{ title: `Покупка · ${fmt(total)} ₸`, sub: "Сегодня", points: gained, kind: "buy" as const }, ...s.history].slice(0, 6),
    }));
    return result;
  }, [state, patch]);

  /** A level is won: the waiting ingredient goes into the dessert. */
  const addStep = useCallback(() => patch((s) => (s.bake && s.bake.have > 0 ? { ...s, bake: { ...s.bake, done: s.bake.done + 1, have: s.bake.have - 1 } } : s)), [patch]);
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
  return { state, loaded, patch, buy, addStep, collect, pick, reset };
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
