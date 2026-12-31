"use client";

// How far the player has come: the stars of every level won and the steps of the renovation paid with them. Kept in this
// browser only (the demo): when the game goes to real customers this moves to the server.

export interface Progress {
  /** «Три в ряд», level by level. */
  stars: number[];
  /** «Башня торта»: the two games are chosen freely and go on independently, their stars lie in one purse. */
  towers?: number[];
  lostTower?: number;
  /** Steps of the renovation already done. */
  built: number;
  /** Losses in a row on the current level: each one brings three moves more, so everybody gets through. */
  lost: number;
  /** Lessons already shown. */
  taught: string[];
  /** A level is won and its ingredient has not been put into the dessert yet: it waits for the next look at the bakery. */
  owed?: boolean;
  /** Stars given at the start, for the part of the room that is ready from the beginning. */
  free?: number;
  /** The last guest served, and what it brought (m3/guests.ts). */
  guest?: { day: string; id: string; stars: number };
  /** How many times each guest has been here. */
  friends?: Record<string, number>;
  /** Stars from the guests, and losses in a row on today's order. */
  extra?: number;
  lostGuest?: number;
  /** The tallest tower so far. */
  tower?: number;
  /** Demo only: days gone ahead by the «новый день» button. */
  shift?: number;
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
  // the second room, the summer terrace
  { name: "Открыть террасу", cost: 5, at: [50, 40] },
  { name: "Плитка", cost: 7, at: [50, 72] },
  { name: "Балюстрада", cost: 8, at: [62, 48] },
  { name: "Дверь и навес", cost: 9, at: [18, 30] },
  { name: "Виноград и огоньки", cost: 10, at: [55, 12] },
  { name: "Столик с зонтом", cost: 11, at: [22, 45] },
  { name: "Цветы", cost: 12, at: [56, 49] },
  { name: "Фонтан", cost: 13, at: [90, 50] },
  { name: "Тележка с мороженым", cost: 15, at: [76, 36] },
];
/** The bakery is done after BAKERY steps; from the next one the terrace is the room on the screen. */
export const BAKERY = 8;
export const room = (step: number) => `/site/app/igra/m3/room${step}.webp?v=1`;

const KEY = "gd.m3.v6", BEFORE = "gd.m3.v5";
/** The demo opens on the terrace with a purse for its first steps: whoever judges it sees the work at once (owner, 31.12.2026). A real
 * newcomer would start at { built: 4, free: 14 }, the bakery half done. */
const SHOWN = 9, PURSE = 15;
const START: Progress = { stars: [], built: SHOWN, lost: 0, taught: [], free: 51 + PURSE };
export function readProgress(): Progress {
  try {
    const old = localStorage.getItem(KEY) ? null : localStorage.getItem(BEFORE);
    const v = JSON.parse(old ?? localStorage.getItem(KEY) ?? "null") as Partial<Progress> | null;
    const p: Progress = v && Array.isArray(v.stars) ? { stars: v.stars.map((x) => Number(x) || 0), built: Math.min(TASKS.length, Number(v.built) || 0), lost: Number(v.lost) || 0, taught: v.taught ?? [], owed: !!v.owed, free: Number(v.free) || 0, guest: v.guest, friends: v.friends ?? {}, extra: Number(v.extra) || 0, lostGuest: Number(v.lostGuest) || 0, shift: Number(v.shift) || 0, tower: Number(v.tower) || 0, towers: v.towers ?? [], lostTower: Number(v.lostTower) || 0 } : START;
    if (old && p.built < SHOWN) p.built = SHOWN;
    if (old && purse(p) < PURSE) p.free = (p.free ?? 0) + PURSE - purse(p);
    return p;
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
export const purse = (p: Progress) => [...p.stars, ...(p.towers ?? [])].reduce((a, b) => a + b, 0) + (p.free ?? 0) + (p.extra ?? 0) - spent(p.built);
/** Moves added after losses: a level may be hard, but it never stands between a customer and the dessert. */
export const helpMoves = (lost: number) => Math.min(lost, 4) * 3;
