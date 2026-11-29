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

export interface GameCardDto {
  id: string;
  name: string;
  picture: string | null;
  opened: boolean;
  /** When the first purchase that opened it was made. */
  openedAt: string | null;
}

export interface GameSetDto {
  id: string;
  name: string;
  /** Name of the gift for the whole set, when one is set. */
  gift: string | null;
  cards: GameCardDto[];
  complete: boolean;
}

/** What the customer's «Игра» screen shows. */
export interface ClubGameDto {
  /** False while the bakery has not set up any cards. */
  enabled: boolean;
  streak: GameStreakDto;
  sets: GameSetDto[];
  opened: number;
  total: number;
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
