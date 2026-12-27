import type { Level } from "./levels";

// The game for prizes. Everybody gets the SAME board: the first game of the week is the same for every player, the second
// too, and so on, pieces falling in included — so a place in the cup is won by the moves, not by a lucky board.
// (The demo counts the score on the phone. Real prizes need the server to replay the moves: seed + moves = the score.)

export const CUP_LEVEL: Level = { map: Array.from({ length: 8 }, () => "........"), kinds: 6, goals: [], moves: 20, stars: [1, 12000, 19000] };

export function cupRandom(week: string, game: number) {
  let h = 2166136261;
  for (const ch of `${week}#${game}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
