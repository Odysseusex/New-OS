"use client";

// How far the player has come: the stars of every level won and the steps of the renovation paid with them. Kept in this
// browser only (the demo): when the game goes to real customers this moves to the server.

export interface Progress {
  stars: number[];
  /** Steps of the renovation already done. */
  built: number;
  /** Losses in a row on the current level: each one brings three moves more, so everybody gets through. */
  lost: number;
  /** Lessons already shown. */
  taught: string[];
}
export interface Task {
  name: string;
  cost: number;
  /** Where on the picture it happens, in percent: the light opens from here. */
  at: [number, number];
}
/** The bakery, step by step: picture room<N>.webp shows it after N steps. */
export const TASKS: Task[] = [
  { name: "Растопить печь", cost: 2, at: [20, 38] },
  { name: "Новое окно", cost: 3, at: [81, 30] },
  { name: "Потолок и лампа", cost: 4, at: [51, 12] },
  { name: "Стены и полка", cost: 5, at: [50, 32] },
  { name: "Паркет", cost: 6, at: [52, 78] },
  { name: "Торт под куполом", cost: 7, at: [54, 48] },
  { name: "Витрина", cost: 9, at: [84, 60] },
  { name: "Столик для гостей", cost: 10, at: [21, 65] },
];
export const room = (step: number) => `/site/app/igra/m3/room${step}.webp?v=1`;

const KEY = "gd.m3.v5";
/** The invented customer has played before: seven levels behind, and the stars for the next step are in hand. */
const START: Progress = { stars: [3, 3, 3, 3, 2, 3, 3], built: 4, lost: 0, taught: [] };
export function readProgress(): Progress {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<Progress> | null;
    return v && Array.isArray(v.stars) ? { stars: v.stars.map((x) => Number(x) || 0), built: Math.min(TASKS.length, Number(v.built) || 0), lost: Number(v.lost) || 0, taught: v.taught ?? [] } : START;
  } catch {
    return START;
  }
}
export function saveProgress(p: Progress) {
  try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* private window */ }
}
export const resetProgress = () => saveProgress(START);
export const spent = (built: number) => TASKS.slice(0, built).reduce((a, t) => a + t.cost, 0);
/** Stars in hand. */
export const purse = (p: Progress) => p.stars.reduce((a, b) => a + b, 0) - spent(p.built);
/** Moves added after losses: a level may be hard, but it never stands between a customer and the dessert. */
export const helpMoves = (lost: number) => Math.min(lost, 4) * 3;
