import { random } from "./rand";
import { TOWN } from "./switch";

// The player: levels without an end, titles and what they give, today's tasks, the week's league. All of it is moved by STARS — one to
// three for a level won, some for a purchase — so a person who plays every day grows every day whatever they buy. Kept in this
// browser only (the demo): when the game goes to real customers this moves to the server.

export type Helper = "pin" | "rocket" | "bomb";
export interface Progress {
  /** «Три в ряд», level by level, and «Башня торта»: chosen freely, each goes on by itself. */
  stars: number[];
  towers: number[];
  /** Stars besides those: won twice over while the oven was hot, purchases, tasks. */
  extra: number;
  /** The level the player has been shown; the real one may be ahead (`levelOf`). */
  level: number;
  /** Losses in a row on the current level: each one brings three moves more, so everybody gets through. */
  lost: number;
  lostTower: number;
  /** Lessons already shown. */
  taught: string[];
  /** Wins in a row: the next level begins with power-ups on the board. */
  row: number;
  /** Helpers in store, besides the one of each that every level gives. */
  kit: Record<Helper, number>;
  day: { key: string; wins: number; /** Cakes laid exactly in «Башня». */ exact?: number; made: number; stars: number; taken: number[]; all: boolean };
  week: { key: string; stars: number; league: number };
}

/* ── levels ── */
/** Stars from level `n` to the next. */
export const starsFor = (n: number) => Math.min(25, 2 + Math.ceil(n * 0.6));
export const starsAll = (p: Progress) => p.stars.reduce((a, b) => a + b, 0) + p.towers.reduce((a, b) => a + b, 0) + p.extra;
const below = (level: number) => { let s = 0; for (let i = 1; i < level; i++) s += starsFor(i); return s; };
export function levelOf(stars: number) {
  let level = 1, left = stars;
  while (left >= starsFor(level)) left -= starsFor(level++);
  return { level, have: left, need: starsFor(level) };
}
/** The bar of the level shown: full when the next one is waiting. */
export const bar = (p: Progress) => { const need = starsFor(p.level); return { have: Math.max(0, Math.min(need, starsAll(p) - below(p.level))), need }; };

/* ── titles: what growing gives ── */
export interface Title { from: number; name: string; gives: string }
export const TITLES: Title[] = [
  { from: 1, name: "Ученик", gives: "2 колоска за победу" },
  { from: 5, name: "Помощник", gives: "3 колоска за победу" },
  { from: 10, name: "Пекарь", gives: "4 колоска · подарок выбираешь сам" },
  { from: 20, name: "Кондитер", gives: "5 колосков · подарок ждёт 30 дней" },
  { from: 30, name: "Мастер", gives: "6 колосков · первым пробуешь новинки" },
  { from: 45, name: "Шеф", gives: "7 колосков · к дню рождения торт с твоим именем" },
  { from: 60, name: "Маэстро", gives: "8 колосков · своё место в любой нашей пекарне" },
  { from: 80, name: "Легенда", gives: "9 колосков · имя на стене пекарни" },
];
const ROMAN = (n: number) => [["X", 10], ["IX", 9], ["V", 5], ["IV", 4], ["I", 1]].reduce((a, [s, v]) => { while (a.n >= (v as number)) { a.n -= v as number; a.t += s; } return a; }, { n, t: "" }).t;
/** Title number `i`, any: after the last one «Легенда II, III…» every 25 levels, an ear more each. */
export function titleAt(i: number): Title {
  if (i < TITLES.length) return TITLES[i];
  const k = i - TITLES.length + 2;
  return { from: 80 + (k - 1) * 25, name: `Легенда ${ROMAN(k)}`, gives: `${i + 2} колосков за победу` };
}
export const titleNo = (level: number) => { let i = 0; while (titleAt(i + 1).from <= level) i++; return i; };
/** Ears for a win. */
export const power = (level: number) => 2 + titleNo(level);
export const CHOOSER = 2; // «Пекарь» and above choose the gift themselves
export const keepDays = (level: number) => (titleNo(level) >= 3 ? 30 : 14);
/** The two roads feed each other (owner, 01.01.2027: «это как две разные миры?»): a gift received brings stars, a level reached brings ears. */
export const GIFT_STARS = 3;
/** Every level brings a helper, in turn. */
export const helperOf = (level: number): Helper => (["rocket", "bomb", "pin"] as const)[level % 3];

/* ── today's tasks ── */
export const dayKey = (shift = 0) => new Date(Date.now() + 5 * 36e5 + shift * 864e5).toISOString().slice(0, 10);
const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h ^ (h >>> 13)) >>> 0; };
export interface Task { name: string; have: number; need: number; gives: number; pic: "star" | "bomb" | "tower" | "match" }
export function tasksOf(p: Progress): Task[] {
  const h = hash(p.day.key), pick = <T,>(a: T[], k: number) => a[(h >>> k) % a.length];
  const wins = pick([3, 4, 5], 2), made = pick([8, 12, 16], 5), exact = pick([6, 8, 10], 8), stars = pick([6, 8, 10], 11);
  const list: Task[] = [
    { name: `Победи ${wins} ${wins === 5 ? "раз" : "раза"}`, have: p.day.wins, need: wins, gives: 3, pic: "match" },
    { name: `«Идеально» в башне ${exact} раз`, have: p.day.exact ?? 0, need: exact, gives: 3, pic: "tower" },
    h % 2 ? { name: `Сделай ${made} усилителей`, have: p.day.made, need: made, gives: 3, pic: "bomb" } : { name: `Собери ${stars} звёзд`, have: p.day.stars, need: stars, gives: 3, pic: "star" },
  ];
  return list.map((t) => ({ ...t, have: Math.min(t.have, t.need) }));
}
export const TASKS_ALL = 5;
export const ready = (p: Progress) => tasksOf(p).filter((t, i) => t.have >= t.need && !p.day.taken.includes(i)).length + (p.day.taken.length === 3 && !p.day.all ? 1 : 0);

/* ── the week's league: the demo's rivals are invented, their week is worked out from its date ── */
export const LEAGUES = [
  { name: "Лига булочек", art: "bun-crumb" }, { name: "Лига круассанов", art: "cr-nutella" }, { name: "Лига маффинов", art: "muffin" }, { name: "Лига десертов", art: "cloud" },
  { name: "Лига тортов", art: "norwegian" }, { name: "Лига «Фрамбини»", art: "frambini" },
];
export const UP = 5;
const PEOPLE = "Айгерим К.,Данияр М.,Алия С.,Нурлан Б.,Виктория П.,Ерасыл Т.,Мадина Ж.,Руслан А.,Аружан Е.,Тимур Н.,Динара О.,Сергей В.,Жанель Р.,Арман К.,Ольга Д.,Бекзат С.,Камила Н.,Ильяс Г.,Сания М.,Максим Л.,Гульнара А.,Асхат Ж.,Томирис Б.,Роман К.,Дана И.,Санжар У.,Ляззат Т.,Артём Ш.,Меруерт К.".split(",");
export const weekKey = () => { const d = new Date(Date.now() + 5 * 36e5); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d.toISOString().slice(0, 10); };
/** 0 on Monday morning, 1 at the week's end. */
export const weekPart = () => Math.min(1, (Date.now() + 5 * 36e5 - Date.parse(weekKey())) / (7 * 864e5));
export const weekLeft = () => Math.max(1, Math.ceil((1 - weekPart()) * 7));
export interface Rival { name: string; stars: number; me?: boolean }
export function table(week: Progress["week"], part = weekPart()): Rival[] {
  const rnd = random(hash(week.key) + week.league * 977);
  const rest: Rival[] = PEOPLE.map((name) => { const full = (14 + week.league * 12) * (0.35 + 1.9 * Math.pow(rnd(), 1.7)), pace = 0.75 + rnd() * 0.5; return { name, stars: Math.round(full * Math.pow(part, pace)) }; });
  return [...rest, { name: "Ты", stars: week.stars, me: true }].sort((a, b) => b.stars - a.stars || (b.me ? 1 : 0) - (a.me ? 1 : 0));
}
export const rankOf = (week: Progress["week"], part?: number) => table(week, part).findIndex((x) => x.me) + 1;

/* ── kept in the browser ── */
const KEY = "gd.m3.v8";
const freshDay = (): Progress["day"] => ({ key: dayKey(), wins: 0, exact: 0, made: 0, stars: 0, taken: [], all: false });
/** The demo opens in the middle of the road, a win from the next level and from a gift: whoever judges it sees at once how it works
 * (owner, 31.12.2026). A real newcomer starts at level 1 with nothing. `short` = stars missing to the next level. */
export interface Start { level: number; short: number }
const SHOWN: Start = TOWN ? { level: 12, short: 3 } : { level: 13, short: 3 };
const start = ({ level, short }: Start = SHOWN): Progress => {
  const fresh = level === 1;
  return { stars: [], towers: [], extra: fresh ? 0 : below(level) + starsFor(level) - short, level, lost: 0, lostTower: 0, taught: [], row: fresh ? 0 : 1, kit: fresh ? { pin: 0, rocket: 0, bomb: 0 } : { pin: 1, rocket: 2, bomb: 1 }, day: freshDay(), week: { key: weekKey(), stars: fresh ? 0 : 19, league: fresh ? 0 : 1 } };
};
export function readProgress(): Progress {
  let p = start();
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<Progress> | null;
    if (v && Array.isArray(v.stars)) p = { ...p, ...v };
  } catch { /* storage refused */ }
  return today(p);
}
/** A new day brings new tasks, a new week a new league: up for the first five. Nobody goes down. */
export function today(p: Progress): Progress {
  const week = weekKey();
  return { ...p, day: p.day.key === dayKey() ? p.day : freshDay(), week: p.week.key === week ? p.week : { key: week, stars: 0, league: p.week.league + (p.week.stars > 0 && rankOf(p.week, 1) <= UP ? 1 : 0) } };
}
export function saveProgress(p: Progress) {
  try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* private window */ }
}
export const resetProgress = (from?: Start) => saveProgress(start(from));
/** Stars won, wherever they came from: for the level, the day and the week at once. */
export const withStars = (p: Progress, n: number): Progress => ({ ...p, extra: p.extra + n, day: { ...p.day, stars: p.day.stars + n }, week: { ...p.week, stars: p.week.stars + n } });
/** Moves added after losses: a level may be hard, but it never stands between a customer and the gift. */
export const helpMoves = (lost: number) => Math.min(lost, 4) * 3;
