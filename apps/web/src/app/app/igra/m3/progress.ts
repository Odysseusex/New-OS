"use client";

// How far the player has come: the stars of every level won, and the gifts they have brought. Stars are never spent: every
// STARS_GIFT of them is one small gift and one new thing in the bakery. Kept in this browser only (the demo): when the
// game goes to real customers this moves to the server.
import { STARS_GIFT } from "@/components/game/demo-state";

export interface Progress {
  /** «Три в ряд», level by level. */
  stars: number[];
  /** «Башня торта»: the two games are chosen freely and go on independently, their stars lie in one purse. */
  towers: number[];
  /** Small gifts opened so far: the bakery's level, and its first TASKS.length of them each brought a thing into the room. */
  gifts: number;
  /** Losses in a row on the current level: each one brings three moves more, so everybody gets through. */
  lost: number;
  lostTower: number;
  /** Lessons already shown. */
  taught: string[];
  /** A level is won and its ingredient has not been put into the dessert yet: it waits for the next look at the bakery. */
  owed: boolean;
  /** Stars besides those of the levels: won twice over while the oven was hot, and the demo's own. */
  extra: number;
  /** The tallest tower so far. */
  tower: number;
}
export interface Task {
  name: string;
  /** Where on the picture it happens, in percent: the light opens from here. */
  at: [number, number];
}
/** The bakery, step by step: picture room<N>.webp shows it after N steps. */
export const TASKS: Task[] = [
  { name: "Растопить печь", at: [20, 38] },
  { name: "Новое окно", at: [81, 30] },
  { name: "Потолок и лампа", at: [51, 12] },
  { name: "Стены и полка", at: [50, 32] },
  { name: "Паркет", at: [52, 78] },
  { name: "Торт под куполом", at: [54, 48] },
  { name: "Витрина", at: [84, 60] },
  { name: "Столик для гостей", at: [21, 65] },
  // the second room, the summer terrace
  { name: "Открыть террасу", at: [50, 40] },
  { name: "Плитка", at: [50, 72] },
  { name: "Балюстрада", at: [62, 48] },
  { name: "Дверь и навес", at: [18, 30] },
  { name: "Виноград и огоньки", at: [55, 12] },
  { name: "Столик с зонтом", at: [22, 45] },
  { name: "Цветы", at: [56, 49] },
  { name: "Фонтан", at: [90, 50] },
  { name: "Тележка с мороженым", at: [76, 36] },
];
/** The bakery is done after BAKERY steps; from the next one the terrace is the room on the screen. */
export const BAKERY = 8;
export const room = (step: number) => `/site/app/igra/m3/room${step}.webp?v=1`;

const KEY = "gd.m3.v7";
/** The demo opens in the half-built bakery, one win away from a gift: whoever judges it sees at once how it works (owner,
 * 31.12.2026: what he asked for must be on the first screen). A real newcomer starts at { gifts: 0, extra: 0 }. */
const SHOWN = 6, INHAND = 8;
const START: Progress = { stars: [], towers: [], gifts: SHOWN, lost: 0, lostTower: 0, taught: [], owed: false, extra: SHOWN * STARS_GIFT + INHAND, tower: 0 };
export function readProgress(): Progress {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<Progress> | null;
    return v && Array.isArray(v.stars) ? { ...START, ...v } : START;
  } catch {
    return START;
  }
}
export function saveProgress(p: Progress) {
  try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* private window */ }
}
export const resetProgress = () => saveProgress(START);
/** How much of the room is done. */
export const builtOf = (p: Progress) => Math.min(TASKS.length, p.gifts);
/** Stars toward the next gift; STARS_GIFT and more = it is waiting. */
export const inHand = (p: Progress) => [...p.stars, ...p.towers].reduce((a, b) => a + b, 0) + p.extra - p.gifts * STARS_GIFT;
/** Moves added after losses: a level may be hard, but it never stands between a customer and the dessert. */
export const helpMoves = (lost: number) => Math.min(lost, 4) * 3;
