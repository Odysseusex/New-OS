"use client";

import { useCallback, useEffect, useState } from "react";
import { GAME_STREAK_BONUS, streakBonusPercent } from "@bakery-os/shared";
import { TOWN } from "@/app/app/igra/m3/switch";

// ONE invented customer for the whole design demo: the app (/app/demo) and the game (/app/igra) read the same state, so a
// figure never differs between two screens. Kept in this browser only — no login, no API.
//
// The system (owner, 01.01.2027: «ненавижу ограничения… человек должен расти»). Two things grow, neither has an end:
//   THE ROAD OF GIFTS (here)   — real goods one after another, a whole cake at the end of every six, and on. One moves along it by
//                                buying (1 ear of wheat for every EAR tenge) and by winning; it never runs out (`giftAt`, any number).
//   THE PLAYER (m3/progress.ts) — levels, titles and what they give, a world of bakeries; moved by stars, which playing brings without limit.
// What it costs (525 customers of December 2026, 60 % of them not playing, a year): 3.2 % of their purchases in raw materials, 4.3 % if
// everybody played. Playing may cover at most PLAY_PART of a gift, so whoever only plays grows without end but takes nothing for
// nothing, and a score forged on a phone is worth nothing. No luck anywhere: every gift is seen from the start and everybody gets it.

/** Tenge of purchases to one ear of wheat. */
export const EAR = 100;
/** The part of a gift's road that wins may cover. */
export const PLAY_PART = 0.4;
/** A purchase heats the oven for a day: wins count twice. */
export const HOT_HOURS = 24;
/** What part of the purchases goes back as gifts, in raw materials (at full road length, without playing). */
const SHARE = 0.027;

/** `cost` = our raw materials, tenge, December 2026 (the three marked * are worked out from the price: no recipe card yet). */
export interface Good { id: string; name: string; cost: number; /** No photograph of ours yet: drawn only. */ drawn?: boolean }
const G = (id: string, name: string, cost: number, drawn = false): Good => ({ id, name, cost, drawn });
/** Six places of a chapter; within a place the goods get better from chapter to chapter and then go round. */
const SLOTS: Good[][] = [
  [G("bun-crumb", "Булочка с посыпкой", 62), G("bun-nut", "Булочка с орехами", 112), G("muffin", "Шоколадный маффин", 153, true), G("bun-poppy", "Булочка с маком", 111)],
  [G("vatrushka", "Ватрушка с вишней", 133), G("cinnabon", "Синнабон «Карамель»", 530, true), G("bun-nut", "Булочка с орехами", 112)],
  [G("cr-nutella", "Круассан «Шоколад и орех»", 243), G("cr-banoffee", "Круассан «Баноффи»", 401), G("puff-banana", "Слойка с бананом", 437)],
  [G("norwegian-slice", "Норвежский, порционный", 425), G("three-choc-slice", "Три шоколада, порционный", 654), G("banana-slice", "Банановый, порционный", 626), G("frambini-slice", "Фрамбини, порционный", 1055)],
  [G("cr-pistachio", "Круассан «Фисташка»", 470), G("san-sebastian", "Сан-Себастьян", 500), G("cloud", "Десерт «Облако»", 562), G("tiramisu", "Тирамису", 580), G("pistachio-dessert", "Десерт «Фисташка»", 500)],
  [G("honey-cream", "Целый медовик", 1045), G("meringue-roll", "Меренговый рулет", 1141), G("raspberry-pie", "Творожно-малиновый торт", 2147), G("royal", "Королевский торт", 2223), G("norwegian", "Норвежский торт", 2553), G("banana", "Торт «Банан в шоколаде»", 3753), G("three-choc", "Торт «Три шоколада»", 3925), G("frambini", "Торт «Фрамбини»", 4781)],
];
export const CHAPTER = SLOTS.length;
/** The first six are quick on purpose: the first gift comes with the first visit. */
const FIRST = [20, 45, 90, 150, 180, 420];
export const isCake = (i: number) => i % CHAPTER === CHAPTER - 1;
const pool = (i: number) => SLOTS[i % CHAPTER];
/** Gift number `i` (any: the road has no end). `swap` = another good of the same place the player has chosen. */
export function giftAt(i: number, swap?: Record<number, string>): Good {
  const p = pool(i);
  return p.find((g) => g.id === swap?.[i]) ?? p[Math.floor(i / CHAPTER) % p.length];
}
export const otherGifts = (i: number) => pool(i);
const need = (i: number, g: Good) => (i < CHAPTER && giftAt(i).id === g.id ? FIRST[i] : Math.max(i < CHAPTER ? FIRST[i] : 30, Math.round(g.cost / SHARE / EAR / 5) * 5));
export const earsTo = (i: number, swap?: Record<number, string>) => need(i, giftAt(i, swap));

/** Where the customer stands: gift `i` is next, `buy` and `play` ears have been gathered for it. */
export interface Road { i: number; buy: number; play: number; swap?: Record<number, string>; /** Played ears above what playing may cover of this gift (a cheaper one was chosen): they wait for the next. */ spare?: number }
export const earsOf = (r: Road) => Math.min(earsTo(r.i, r.swap), r.buy + r.play);
/** How many ears of a gift may be played. */
export const playPart = (i: number, swap?: Record<number, string>) => Math.round(earsTo(i, swap) * PLAY_PART);
/** What playing may still add now: never more than its part of this gift, never more than is missing. Nothing = the rest is bought. */
export const playRoom = (r: Road) => Math.max(0, Math.min(playPart(r.i, r.swap) - r.play, earsTo(r.i, r.swap) - r.buy - r.play));
/** All played ears lie on this gift up to its part, the rest waits. */
const settled = (r: Road): Road => {
  const all = r.play + (r.spare ?? 0), play = Math.min(all, playPart(r.i, r.swap)), rest: Road = { ...r };
  delete rest.spare;
  return all > play ? { ...rest, play, spare: all - play } : { ...rest, play };
};
/** Goes along the road and passes as many gifts as the ears allow. Only bought ears go on into the next gift. */
export function walk(r: Road, add: { buy?: number; play?: number }): { road: Road; won: Good[] } {
  let road: Road = { ...r, play: r.play + Math.min(Math.max(0, add.play ?? 0), playRoom(r)) };
  road.buy += add.buy ?? 0;
  const won: Good[] = [];
  for (let n = earsTo(road.i, road.swap); road.buy + road.play >= n; n = earsTo(road.i, road.swap)) {
    won.push(giftAt(road.i, road.swap));
    road = settled({ ...road, i: road.i + 1, buy: Math.max(0, road.buy - (n - road.play)), play: 0 });
  }
  return { road, won };
}
/** Another good for gift `i`; null = it would be passed at once (the last ear is still to be earned). */
export function swapped(r: Road, i: number, id: string): Road | null {
  const swap = { ...r.swap, [i]: id };
  if (i !== r.i) return { ...r, swap };
  const road = settled({ ...r, swap });
  return road.buy + road.play < earsTo(i, swap) ? road : null;
}

export const LEVEL_PERCENT = 3; // the example customer's card is «Серебро»

export interface DemoCoupon { id: string; good: Good; given: boolean; /** Won, and not shown to the player yet. */ fresh?: boolean }
export interface DemoLine { title: string; sub: string; points: number; kind: "buy" | "spend" | "gift" }
export interface DemoState {
  streak: number; weekDone: boolean; points: number;
  road: Road;
  coupons: DemoCoupon[]; seenCoupons: number; /** Demo purchases made. */ bought?: number;
  /** The oven is hot until then (ms): wins count twice. */ hot?: number;
  sound: boolean; intro: boolean; history: DemoLine[];
}
export const DEMO_START: DemoState = {
  streak: 3, weekDone: false, points: 1240,
  // with the town: four ears short of «Норвежский, порционный», and a day of the town brings four
  road: TOWN ? { i: 3, buy: 96, play: 50 } : { i: 1, buy: 31, play: 10 },
  coupons: [], seenCoupons: 0, sound: true, intro: false,
  history: [
    { title: "Покупка · 1 300 ₸", sub: "На прошлой неделе", points: 52, kind: "buy" },
    { title: "Оплата баллами", sub: "6 декабря", points: -300, kind: "spend" },
    { title: "День рождения", sub: "29 ноября", points: 5000, kind: "gift" },
  ],
};

export const hotLeft = (s: DemoState) => Math.max(0, (s.hot ?? 0) - Date.now());
/** The drawn good (the game) and its photograph (what is handed over). */
export const goodArt = (id: string) => `/site/app/igra/goods/${id}.webp?v=1`;
export const goodPhoto = (g: Good, size: "" | "-s" = "") => (g.drawn ? null : `/site/app/photo/${g.id}${g.id.endsWith("-slice") ? "" : size}.webp`);

const KEY = "ar.demo.v10";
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
let serial = 0;
const papers = (won: Good[]): DemoCoupon[] => won.map((good) => ({ id: `${Date.now()}-${serial++}`, good, given: false, fresh: true })).reverse();

export interface DemoPurchase { total: number; gained: number; streakTo: number; before: Road; after: Road; won: Good[]; /** Ears and stars this purchase brought. */ ears: number; stars: number }
/** Checks the demo button goes through: everyday ones, and now and then a big one. */
const CHECKS = [5400, 2850, 10600, 3900, 15800, 6200];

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

  /** Pretends a purchase happened, a week after the previous one. */
  const buy = useCallback((): DemoPurchase => {
    const n = state.bought ?? 0, total = CHECKS[n % CHECKS.length], ears = Math.round(total / EAR);
    // the percent of the run the customer CAME with, like the real programme
    const gained = Math.round((total * (LEVEL_PERCENT + streakBonusPercent(state.streak))) / 100);
    const { road, won } = walk(state.road, { buy: ears });
    patch((s) => ({
      ...s, bought: n + 1, hot: Date.now() + HOT_HOURS * 36e5, streak: s.streak + 1, weekDone: true, points: s.points + gained, road,
      coupons: [...papers(won), ...s.coupons],
      history: [{ title: `Покупка · ${fmt(total)} ₸`, sub: "Сегодня", points: gained, kind: "buy" as const }, ...s.history].slice(0, 6),
    }));
    return { total, gained, streakTo: state.streak + 1, before: state.road, after: road, won, ears, stars: Math.max(1, Math.round(total / 1000)) };
  }, [state, patch]);
  /** A level is won: that many ears nearer, and the gift itself if they were the last. */
  const play = useCallback((ears: number) => patch((s) => {
    const { road, won } = walk(s.road, { play: ears });
    return { ...s, road, coupons: [...papers(won), ...s.coupons] };
  }), [patch]);
  /** The gift has been shown: kept for oneself, or sent to somebody. */
  const shown = useCallback((id: string, given: boolean) => patch((s) => ({ ...s, coupons: s.coupons.map((c) => (c.id === id ? { ...c, fresh: false, given } : c)) })), [patch]);
  /** Another good for a gift still ahead. */
  const swap = useCallback((i: number, id: string) => patch((s) => {
    const road = swapped(s.road, i, id);
    return road ? { ...s, road } : s;
  }), [patch]);
  const reset = useCallback((road: Road = DEMO_START.road) => patch((s) => ({ ...DEMO_START, road, sound: s.sound, intro: s.intro })), [patch]);
  return { state, loaded, patch, buy, play, shown, swap, reset };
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
export const earsWord = (n: number) => plural(n, "колосок", "колоска", "колосков");
export const starsWord = (n: number) => plural(n, "звезда", "звезды", "звёзд");
export const fmt = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, "\u00a0");
