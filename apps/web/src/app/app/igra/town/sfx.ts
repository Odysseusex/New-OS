import { PHRASES, stepUp, TUNE } from "./tones";

// Sounds of the town by name; how they are made stands in tones.ts. They go through the game's own sound (m3/sound.ts): no audio context of our own.
export type Sfx =
  | "lift" | "tick" | "put" | "undo" | "box" | "road"
  | "oven" | "flour" | "pour" | "dough" | "cut" | "pull" | "strew" | "press"
  | "crate" | "engine" | "sails" | "moo" | "milk" | "train"
  | "bite" | "tile" | "purse" | "leaf" | "sun"
  | "chord" | "clap" | "bow" | "hammer" | "lamp" | "string";
type Out = { town(name: string, volume?: number, pitch?: number): void };
let out: Out | null = null, phrase = -1;
/** The frame gives the sound once it is there, and takes it away when the game is closed. */
export const bindSfx = (to: Out | null) => { out = to; };
/** Which phrase of the day's tune the string plays: 0 morning, 1 noon, 2 evening, 3 under the stars, -1 all of it. */
export const setPhrase = (n: number) => { phrase = n; };
/** How much a step of the scale is felt: a voice, a motor or water only leans after the tune. */
const LEAN: Partial<Record<Sfx, number>> = { moo: 0.4, engine: 0, sails: 0.3, milk: 0.5, oven: 0, flour: 0.3, strew: 0.3, train: 0, clap: 0, hammer: 0.3, bite: 0.25, dough: 0.5, press: 0.3, put: 0.6, chord: 0 };
/** `step` raises the note along the scale (0, 1, 2 …); for the string it is the number of the note in the day's tune. */
export function sfx(name: Sfx, step = 0, volume = 1): void {
  if (!out) return;
  const k = Math.max(0, Math.round(step));
  if (name === "string") {
    const list: readonly number[] = PHRASES[phrase] ?? TUNE, n = list[k % list.length], high = n >= 3;
    return out.town(high ? "string2" : "string", volume, high ? stepUp(n) / 2 : stepUp(n));
  }
  // the oven opens with a breath of heat and is ready with a bell
  if (name === "oven" && k > 1) return out.town("bell", volume);
  // a flawless one shines above the chord
  if (name === "chord" && k > 1) out.town("bell", volume * 0.7);
  out.town(name, volume, Math.pow(stepUp(Math.min(k, 9)), LEAN[name] ?? 1));
}
