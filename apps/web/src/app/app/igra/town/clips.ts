import CLIPS from "./clips.json";
import { art } from "./textures";

// Which drawn frame a figure shows: walkers by the way they have gone (so their feet never slide), the rest by time.

interface Clip { d: number[]; u?: number[]; stride?: number; ms: number | number[]; gap?: number }
const clips = CLIPS as unknown as Record<string, Clip>;
export const has = (name: string) => !!art[name] || !!art[`${name}:0`];
export const clip = (name: string): Clip | undefined => clips[name];
/** Cells of one full double step. */
export const walks = (name: string) => !!clips[name]?.stride;

/** `up` = seen from behind (up-right, or mirrored up-left). `still` = it waits with its legs together. */
export function stepOf(name: string, up: boolean, walked: number, still = false): string {
  const c = clips[name];
  if (!c) return has(`${name}:0`) ? `${name}:0` : name;
  const row = (up && c.u) || c.d;
  if (still || !c.stride) return `${name}:${row[Math.min(still ? 2 : 0, row.length - 1)]}`;
  return `${name}:${row[Math.floor((walked / c.stride) * row.length) % row.length]}`;
}
const total = new Map<string, number>();
/** `t` in ms from any beginning. */
export function frameAt(name: string, t: number): string {
  const c = clips[name];
  if (!c || c.d.length < 2) return art[`${name}:0`] ? `${name}:${c?.d[0] ?? 0}` : name;
  const ms = c.ms;
  if (typeof ms === "number") return `${name}:${c.d[Math.floor(t / ms) % c.d.length]}`;
  let all = total.get(name);
  if (!all) total.set(name, (all = ms.reduce((a, b) => a + b, 0)));
  let q = t % all;
  for (let k = 0; k < c.d.length; k++) { q -= ms[k]; if (q < 0) return `${name}:${c.d[k]}`; }
  return `${name}:${c.d[0]}`;
}
