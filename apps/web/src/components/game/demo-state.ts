"use client";

import { useCallback, useEffect, useState } from "react";
import { GAME_STREAK_BONUS, streakBonusPercent } from "@bakery-os/shared";

// ONE invented customer for the whole design demo: the app (/app/demo) and the game (/app/igra) read the same flame,
// points, energy and cards, so a figure never differs between two screens. Kept in this browser only — no login, no API.
//
// How it all hangs together (owner, 27.12.2026: «игра просто так и игра за призы, энергия только за покупки»):
//   a purchase → points + the week's flame (a higher percent) + a card of the collection + ENERGY
//   energy     → a game for prizes: points at once by the score, and a place in the week's cup
//   free game  → no limits, no prizes: stars rebuild the player's own bakery

/** `picture` is a real product photograph (public/site/app/photo). */
export interface DemoCard { id: string; name: string; picture: string; price: number }
export interface DemoSet { id: string; name: string; gift: string; giftPicture: string; cards: DemoCard[] }
const card = (id: string, name: string, price: number, picture = id): DemoCard => ({ id, name, picture, price });

/** Sets of this month. The real ones are picked in Клиенты → «Игра»; here — goods whose photographs are ready. */
export const DEMO_SETS: DemoSet[] = [
  { id: "bake", name: "Выпечка", gift: "Ватрушка с вишней", giftPicture: "vatrushka", cards: [card("pirozhok", "Пирожок", 200, "pie-potato"), card("samsa", "Самса", 350, "samsa-beef"), card("vatrushka", "Ватрушка", 350), card("bun-nut", "С орехами", 350), card("bun-poppy", "С маком", 350), card("bun-condensed", "Со сгущёнкой", 350)] },
  { id: "bread", name: "Хлеб", gift: "Багет", giftPicture: "baguette", cards: [card("patyr", "Патыр", 290), card("village", "Деревенский", 460), card("keremet", "Керемет", 460), card("baguette", "Багет", 350), card("borodinsky", "Бородинский", 400), card("balance", "Баланс", 520)] },
  { id: "cakes", name: "Десерты", gift: "Фрамбини, кусок", giftPicture: "frambini", cards: [card("frambini", "Фрамбини", 1800), card("three-choc", "Три шоколада", 1500), card("cloud", "Облако", 1200), card("kartoshka", "Картошка", 1400), card("trifle-napoleon", "Трайфл", 1300), card("cr-pistachio", "Круассан", 1100)] },
];
export const DEMO_TOTAL_CARDS = DEMO_SETS.reduce((n, s) => n + s.cards.length, 0);
/** What «Покупка в магазине» opens, one card per press. */
const NEXT = ["pirozhok", "borodinsky", "cloud", "keremet", "kartoshka", "balance", "three-choc", "trifle-napoleon", "cr-pistachio"];

export const LEVEL_PERCENT = 3; // the example customer is «Серебро»
export const BUY_TOTAL = 1300;
/** One energy for every ENERGY_STEP tenge; the rest is carried to the next purchase, so splitting a check gives nothing. */
export const ENERGY_STEP = 1000;
export const ENERGY_MAX = 10;

/** A game for prizes: points straight to the card, by the score. */
export const CUP_REWARDS = [{ from: 0, points: 5 }, { from: 12000, points: 10 }, { from: 19000, points: 20 }] as const;
export const cupReward = (score: number) => [...CUP_REWARDS].reverse().find((x) => score >= x.from)!.points;
/** The week's cup: a fixed number of prizes, so its cost is known beforehand and a skilled player cannot win big. */
export const cupPrize = (place: number): { name: string; picture: string | null } | null =>
  place === 1 ? { name: "Торт Фрамбини", picture: "frambini" } : place <= 3 ? { name: "Кусок Фрамбини", picture: "frambini" } : place <= 10 ? { name: "300 баллов", picture: null } : null;
const RIVALS: [string, number][] = [
  ["Айгерим С.", 34200], ["Данияр К.", 31840], ["Мадина Т.", 30100], ["Ерлан А.", 28460], ["Алия Н.", 27020], ["Тимур Ж.", 25880], ["Жанна М.", 24300],
  ["Арман Б.", 22940], ["Сауле О.", 21500], ["Нурлан Е.", 19760], ["Динара В.", 18420], ["Руслан Г.", 16900], ["Камила Д.", 15240], ["Асхат И.", 13680], ["Лаура П.", 11400], ["Олжас Р.", 8920],
];
export interface CupRow { name: string; score: number; me: boolean; place: number }
export function cupTable(best: number): CupRow[] {
  const rows = [...RIVALS.map(([name, score]) => ({ name, score, me: false })), ...(best > 0 ? [{ name: "Вы", score: best, me: true }] : [])];
  return rows.sort((a, b) => b.score - a.score || (a.me ? 1 : -1)).map((x, i) => ({ ...x, place: i + 1 }));
}
/** Where the customer stands and what is missing to the next prize. */
export function cupStanding(best: number) {
  const rows = cupTable(best);
  const me = rows.find((x) => x.me) ?? null;
  const target = me && me.place <= 10 ? rows[me.place - 2] ?? null : rows[9];
  return { rows, place: me?.place ?? null, prize: me ? cupPrize(me.place) : null, need: target ? target.score - best + 10 : 0 };
}

export interface DemoCoupon { id: string; title: string; why: string; picture: string }
export interface DemoLine { title: string; sub: string; points: number; kind: "buy" | "spend" | "gift" }
export interface DemoState {
  streak: number; weekDone: boolean; points: number; open: string[]; fresh: string | null;
  coupons: DemoCoupon[]; seenCoupons: number;
  energy: number; /** Tenge already spent toward the next energy. */ rest: number;
  /** The best score of this week's cup, how many games were played in it, and which week it is. */
  cup: { week: string; best: number; games: number };
  best: number; sound: boolean; history: DemoLine[];
}

/** Monday of the running Almaty week: a new week = a new cup. */
export const weekKey = () => {
  const d = new Date(Date.now() + 5 * 3_600_000);
  return new Date(d.getTime() - ((d.getUTCDay() + 6) % 7) * 86_400_000).toISOString().slice(0, 10);
};
const START_CUP = { week: "", best: 0, games: 0 };
export const DEMO_START: DemoState = {
  streak: 3, weekDone: false, points: 1240,
  open: ["samsa", "vatrushka", "bun-nut", "bun-poppy", "bun-condensed", "patyr", "village", "baguette", "frambini"],
  fresh: null, coupons: [], seenCoupons: 0, energy: 1, rest: 400, cup: START_CUP, best: 0, sound: true,
  history: [
    { title: "Покупка · 1 300 ₸", sub: "На прошлой неделе", points: 52, kind: "buy" },
    { title: "Оплата баллами", sub: "6 декабря", points: -300, kind: "spend" },
    { title: "День рождения", sub: "29 ноября", points: 5000, kind: "gift" },
  ],
};

const KEY = "ar.demo.v4";
function read(): DemoState {
  let s = DEMO_START;
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) s = { ...DEMO_START, ...(JSON.parse(raw) as Partial<DemoState>) };
  } catch { /* storage refused: the demo starts from its first state */ }
  const week = weekKey();
  return s.cup.week === week ? s : { ...s, cup: { ...START_CUP, week } };
}
function write(s: DemoState) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private window */ }
}

export interface DemoPurchase {
  streakFrom: number; streakTo: number; energy: number; energyNow: number; rest: number; card: DemoCard | null; set: DemoSet | null; left: number; gift: DemoCoupon | null; pointsFrom: number; pointsTo: number;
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
    const sum = state.rest + BUY_TOTAL;
    const energy = Math.min(Math.floor(sum / ENERGY_STEP), ENERGY_MAX - state.energy);
    const rest = sum % ENERGY_STEP;
    const result: DemoPurchase = { energy, energyNow: state.energy + energy, rest, streakFrom: state.streak, streakTo: state.streak + 1, card: opened, set, left, gift, pointsFrom: state.points, pointsTo: state.points + gained };
    patch((s) => ({
      ...s,
      streak: s.streak + 1, weekDone: true, points: s.points + gained, open, fresh: id,
      coupons: gift ? [gift, ...s.coupons] : s.coupons,
      energy: s.energy + energy, rest,
      history: [{ title: "Покупка · 1 300 ₸", sub: "Сегодня", points: gained, kind: "buy" as const }, ...s.history].slice(0, 6),
    }));
    return result;
  }, [state, patch]);

  /** Starts a game for prizes. */
  const spendEnergy = useCallback(() => patch((s) => ({ ...s, energy: Math.max(0, s.energy - 1), cup: { ...s.cup, games: s.cup.games + 1 } })), [patch]);
  /** The game is over: its points go to the card, the better score of the week stays. */
  const cupResult = useCallback((score: number) => {
    const won = cupReward(score);
    const result = { score, won, best: Math.max(state.cup.best, score), before: cupStanding(state.cup.best), after: cupStanding(Math.max(state.cup.best, score)) };
    patch((s) => ({
      ...s, points: s.points + won, cup: { ...s.cup, best: result.best },
      history: [{ title: "Игра за призы", sub: "Сегодня", points: won, kind: "gift" as const }, ...s.history].slice(0, 6),
    }));
    return result;
  }, [state.cup.best, patch]);
  const reset = useCallback(() => patch((s) => ({ ...DEMO_START, cup: { ...START_CUP, week: weekKey() }, best: s.best, sound: s.sound })), [patch]);
  return { state, patch, buy, spendEnergy, cupResult, reset };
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
export type CupResult = ReturnType<ReturnType<typeof useDemo>["cupResult"]>;
export const daysWord = (n: number) => (n % 10 === 1 && n % 100 !== 11 ? "день" : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? "дня" : "дней");
