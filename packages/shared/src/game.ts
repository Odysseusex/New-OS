// «Игра» in the customer app (the bright section of the bonus app). Everything a customer has
// here is computed from their real checks; the pure rules live in this file so the server and
// the phone agree.

/** Almaty has no summer time: a fixed UTC+5. */
const ALMATY_OFFSET_MS = 5 * 3_600_000;
const DAY_MS = 86_400_000;

/** The Almaty calendar day of a moment, YYYY-MM-DD. */
export function almatyDayKey(at: Date | string | number): string {
  return new Date(new Date(at).getTime() + ALMATY_OFFSET_MS).toISOString().slice(0, 10);
}

/** Monday of the week a day (YYYY-MM-DD) belongs to. */
export function weekStartKey(dayKey: string): string {
  const day = new Date(`${dayKey}T00:00:00Z`);
  const sinceMonday = (day.getUTCDay() + 6) % 7;
  return new Date(day.getTime() - sinceMonday * DAY_MS).toISOString().slice(0, 10);
}

export interface GameStreakDto {
  /** Weeks in a row with a purchase, counted up to this week (or to last week while this one is still open). */
  weeks: number;
  /** A purchase was already made this week. */
  thisWeekDone: boolean;
  /** Days left in this week including today (7 on Monday, 1 on Sunday). */
  daysLeft: number;
  /** The longest run this customer ever had. */
  best: number;
}

/**
 * The weekly «огонёк». A week (Monday–Sunday, Almaty) counts when it holds at least one purchase.
 * While the current week has no purchase yet the run of the weeks before it still stands — it is
 * lost only when a whole week passes empty.
 */
export function gameStreak(purchaseDayKeys: string[], todayKey: string): GameStreakDto {
  const weeks = new Set(purchaseDayKeys.map(weekStartKey));
  const thisWeek = weekStartKey(todayKey);
  const back = (weekKey: string, n: number) => new Date(new Date(`${weekKey}T00:00:00Z`).getTime() - n * 7 * DAY_MS).toISOString().slice(0, 10);
  const thisWeekDone = weeks.has(thisWeek);
  let run = 0;
  for (let i = thisWeekDone ? 0 : 1; weeks.has(back(thisWeek, i)); i++) run++;
  let best = 0;
  for (const week of weeks) {
    if (weeks.has(back(week, -1))) continue; // not the last week of its run
    let length = 0;
    while (weeks.has(back(week, length))) length++;
    best = Math.max(best, length);
  }
  const daysLeft = 7 - ((new Date(`${todayKey}T00:00:00Z`).getUTCDay() + 6) % 7);
  return { weeks: run, thisWeekDone, daysLeft, best: Math.max(best, run) };
}

/**
 * What the flame is FOR (owner, 30.11.2026): while it burns, every purchase earns more bonus points.
 * The extra percent is added to the member's own percent; a lost streak loses it.
 */
export const GAME_STREAK_BONUS = [
  { weeks: 2, percent: 1 },
  { weeks: 4, percent: 2 },
  { weeks: 8, percent: 3 },
] as const;

/** Extra percent of bonus points a run of this many weeks gives. */
export function streakBonusPercent(weeks: number): number {
  return GAME_STREAK_BONUS.reduce((best, step) => (weeks >= step.weeks ? step.percent : best), 0);
}

/** The next step of the bonus ahead of a run, null at the top. */
export function nextStreakBonus(weeks: number): { atWeeks: number; percent: number; left: number } | null {
  const step = GAME_STREAK_BONUS.find((s) => s.weeks > weeks);
  return step ? { atWeeks: step.weeks, percent: step.percent, left: step.weeks - weeks } : null;
}

/** The season of the collection: one Almaty calendar month. */
export function gameSeason(todayKey: string): { key: string; startDay: string; endDay: string; daysLeft: number } {
  const [y, m] = todayKey.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const key = todayKey.slice(0, 7);
  return { key, startDay: `${key}-01`, endDay: `${key}-${String(last).padStart(2, "0")}`, daysLeft: last - Number(todayKey.slice(8, 10)) + 1 };
}

export interface GameCardShape { id: string; setId: string }
export interface GameOpening { cardId: string; day: string }

/**
 * Which cards a customer has opened. ONE new card a day at most, however many products were
 * bought: the game counts days with a purchase, not the size of the basket. When a day holds
 * several new cards, the one whose set is closest to its gift opens (then the order of the cards).
 * `cards` is in display order; `bought` = the cards whose products were bought on each day.
 */
export function openGameCards(cards: GameCardShape[], bought: { day: string; cardIds: string[] }[]): { opened: GameOpening[]; heldBack: Record<string, number> } {
  const order = new Map(cards.map((c, i) => [c.id, i]));
  const setOf = new Map(cards.map((c) => [c.id, c.setId]));
  const left = new Map<string, number>();
  for (const c of cards) left.set(c.setId, (left.get(c.setId) ?? 0) + 1);
  const byDay = new Map<string, Set<string>>();
  for (const b of bought) {
    const set = byDay.get(b.day) ?? new Set<string>();
    for (const id of b.cardIds) if (order.has(id)) set.add(id);
    byDay.set(b.day, set);
  }
  const have = new Set<string>();
  const opened: GameOpening[] = [];
  const heldBack: Record<string, number> = {};
  for (const day of [...byDay.keys()].sort()) {
    const fresh = [...byDay.get(day)!].filter((id) => !have.has(id));
    if (!fresh.length) continue;
    fresh.sort((a, b) => left.get(setOf.get(a)!)! - left.get(setOf.get(b)!)! || order.get(a)! - order.get(b)!);
    const pick = fresh[0];
    have.add(pick);
    left.set(setOf.get(pick)!, left.get(setOf.get(pick)!)! - 1);
    opened.push({ cardId: pick, day });
    if (fresh.length > 1) heldBack[day] = fresh.length - 1;
  }
  return { opened, heldBack };
}

export interface GameCardDto {
  id: string;
  name: string;
  picture: string | null;
  opened: boolean;
  /** The Almaty day (YYYY-MM-DD) it was opened on. */
  openedDay: string | null;
}

export interface GameSetDto {
  id: string;
  name: string;
  /** Name of the gift for the whole set, when one is set. */
  gift: string | null;
  /** Picture of the card the gift product belongs to, when it is one of the cards. */
  giftPicture: string | null;
  cards: GameCardDto[];
  complete: boolean;
}

/** What the customer's «Игра» screen shows. */
export interface ClubGameDto {
  /** False while the bakery has not set up any cards. */
  enabled: boolean;
  streak: GameStreakDto;
  /** Extra percent of bonus points the flame gives now, and its next step (null at the top). */
  streakBonus: { percent: number; next: { atWeeks: number; percent: number; left: number } | null };
  /** The collection's season: this calendar month. */
  season: { key: string; endDay: string; daysLeft: number };
  sets: GameSetDto[];
  opened: number;
  total: number;
  /** A card was opened today. */
  openedToday: string | null;
  /** New cards bought today beyond the one that opened (they need another day's purchase). */
  heldBackToday: number;
}

/** The configuration as the bakery edits it. */
export interface GameConfigCardDto {
  id?: string;
  name: string;
  picture: string | null;
  productIds: string[];
  productNames?: string[];
}
export interface GameConfigSetDto {
  id?: string;
  name: string;
  giftProductId: string | null;
  giftProductName?: string | null;
  cards: GameConfigCardDto[];
}
export const GAME_MAX_SETS = 12;
export const GAME_MAX_CARDS_PER_SET = 12;
export const GAME_MAX_PRODUCTS_PER_CARD = 20;
