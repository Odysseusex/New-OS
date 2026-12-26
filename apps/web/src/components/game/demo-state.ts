"use client";

import { useCallback, useEffect, useState } from "react";
import { GAME_STREAK_BONUS, streakBonusPercent } from "@bakery-os/shared";

// ONE invented customer for the whole design demo: the app (/app/demo) and the game (/app/igra) read the same flame,
// points, lives and cards, so a figure never differs between two screens. Kept in this browser only — no login, no API.

export interface DemoCard { id: string; name: string; picture: string }
export interface DemoSet { id: string; name: string; gift: string; giftPicture: string; cards: DemoCard[] }
const card = (id: string, name: string): DemoCard => ({ id, name, picture: id });

/** The 17 cards agreed with the owner (29.11.2026), the same list as lib/game-agreed.ts. */
export const DEMO_SETS: DemoSet[] = [
  { id: "bake", name: "Выпечка", gift: "Ватрушка с вишней", giftPicture: "vatrushka", cards: [card("pirozhok", "Пирожок"), card("samsa", "Самса"), card("vatrushka", "Ватрушка с вишней"), card("nut-bun", "Булочка с орехами"), card("bun", "Булочка с маком"), card("plushka", "Плюшка")] },
  { id: "bread", name: "Хлеб", gift: "Багет", giftPicture: "baguette", cards: [card("patyr", "Патыр"), card("village", "Деревенский"), card("keremet", "Керемет"), card("baguette", "Багет"), card("borodinsky", "Бородинский")] },
  { id: "cakes", name: "Торты", gift: "Фрамбини, кусок", giftPicture: "frambini", cards: [card("frambini", "Фрамбини"), card("banana", "Банан в шоколаде"), card("napoleon", "Наполеон"), card("cheesecake", "Испанский чизкейк"), card("norwegian", "Норвежский"), card("medovik", "Медовый")] },
];
export const DEMO_TOTAL_CARDS = DEMO_SETS.reduce((n, s) => n + s.cards.length, 0);
/** What «Покупка в магазине» opens, one card per press. */
const NEXT = ["pirozhok", "borodinsky", "keremet", "napoleon", "banana", "medovik", "cheesecake", "norwegian"];

export const LEVEL_PERCENT = 3; // the example customer is «Серебро»
export const LIVES_MAX = 5;
/** Every new day tops the lives up to this many; a purchase adds LIVES_PER_BUY on top, never above LIVES_MAX. */
export const LIVES_DAILY = 3;
export const LIVES_PER_BUY = 2;
export const BUY_TOTAL = 1300;

export interface DemoCoupon { id: string; title: string; why: string; picture: string }
export interface DemoLine { title: string; sub: string; points: number; kind: "buy" | "spend" | "gift" }
export interface DemoState {
  streak: number; weekDone: boolean; points: number; open: string[]; fresh: string | null;
  coupons: DemoCoupon[]; seenCoupons: number; lives: number; livesDay: string; best: number; sound: boolean; history: DemoLine[];
}

const dayKey = () => new Date(Date.now() + 5 * 3_600_000).toISOString().slice(0, 10);
export const DEMO_START: DemoState = {
  streak: 3, weekDone: false, points: 1240,
  open: ["samsa", "vatrushka", "nut-bun", "bun", "plushka", "patyr", "village", "baguette", "frambini"],
  fresh: null, coupons: [], seenCoupons: 0, lives: LIVES_DAILY, livesDay: "", best: 0, sound: true,
  history: [
    { title: "Покупка · 1 300 ₸", sub: "На прошлой неделе", points: 52, kind: "buy" },
    { title: "Оплата баллами", sub: "6 декабря", points: -300, kind: "spend" },
    { title: "День рождения", sub: "29 ноября", points: 5000, kind: "gift" },
  ],
};

const KEY = "ar.demo.v3";
function read(): DemoState {
  let s = DEMO_START;
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) s = { ...DEMO_START, ...(JSON.parse(raw) as Partial<DemoState>) };
  } catch { /* storage refused: the demo starts from its first state */ }
  const today = dayKey();
  return s.livesDay === today ? s : { ...s, livesDay: today, lives: Math.max(s.lives, LIVES_DAILY) };
}
function write(s: DemoState) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private window */ }
}

export interface DemoPurchase {
  streakFrom: number; streakTo: number; card: DemoCard | null; set: DemoSet | null; left: number; gift: DemoCoupon | null; pointsFrom: number; pointsTo: number;
}

export function useDemo() {
  const [state, setState] = useState<DemoState>(DEMO_START);
  useEffect(() => setState(read()), []);
  const patch = useCallback((change: (s: DemoState) => DemoState) => {
    setState((s) => {
      const next = change(s);
      write(next);
      return next;
    });
  }, []);

  /** Pretends a purchase of BUY_TOTAL happened, a week after the previous one. */
  const buy = useCallback((): DemoPurchase => {
    const id = NEXT.find((x) => !state.open.includes(x)) ?? null;
    const set = DEMO_SETS.find((s) => s.cards.some((c) => c.id === id)) ?? null;
    const opened = set?.cards.find((c) => c.id === id) ?? null;
    const open = id ? [...state.open, id] : state.open;
    const left = set ? set.cards.filter((c) => !open.includes(c.id)).length : 0;
    const gift = set && left === 0 ? { id: `set-${set.id}`, title: set.gift, why: `За набор «${set.name}»`, picture: set.giftPicture } : null;
    // the percent of the run the customer CAME with, like the real programme
    const gained = Math.round((BUY_TOTAL * (LEVEL_PERCENT + streakBonusPercent(state.streak))) / 100);
    const result: DemoPurchase = { streakFrom: state.streak, streakTo: state.streak + 1, card: opened, set, left, gift, pointsFrom: state.points, pointsTo: state.points + gained };
    patch((s) => ({
      ...s,
      streak: s.streak + 1, weekDone: true, points: s.points + gained, open, fresh: id,
      coupons: gift ? [gift, ...s.coupons] : s.coupons,
      lives: Math.min(s.lives + LIVES_PER_BUY, LIVES_MAX),
      history: [{ title: "Покупка · 1 300 ₸", sub: "Сегодня", points: gained, kind: "buy" as const }, ...s.history].slice(0, 6),
    }));
    return result;
  }, [state, patch]);

  const loseLife = useCallback(() => patch((s) => ({ ...s, lives: Math.max(0, s.lives - 1) })), [patch]);
  const reset = useCallback(() => patch((s) => ({ ...DEMO_START, livesDay: dayKey(), best: s.best, sound: s.sound })), [patch]);
  return { state, patch, buy, loseLife, reset };
}

/** Three past weeks, this one and the next, with the bonus written on the week it starts from. */
export function demoWeeks(streak: number) {
  return Array.from({ length: 5 }, (_, i) => {
    const n = Math.max(1, streak - 2) + i;
    const step = GAME_STREAK_BONUS.find((x) => x.weeks === n);
    return { n, lit: n <= streak, next: n === streak + 1, label: step ? `+${step.percent}%` : String(n) };
  });
}
export const weeksWord = (n: number) => (n % 10 === 1 && n % 100 !== 11 ? "неделя" : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? "недели" : "недель");
export const fmt = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, "\u00a0");
export const pointsWord = (n: number) => (n % 10 === 1 && n % 100 !== 11 ? "балл" : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? "балла" : "баллов");
