"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { mend } from "./mend";
import { capTown, newcomer, shownTown } from "./start";
import type { Thing, Town } from "./types";

// The town's own store: one blob in this browser, beside those of the two other games (`gd.m3.v8`, `ar.demo.v10`), which never read it: with
// this key deleted both games go on unchanged. Everything is done through `act`: the step is taken at once and its result comes back, so a
// screen never waits for React to learn what happened.
const KEY = "gd.town.v1", LOG = "gd.town.log.v1", LOG_MAX = 6000;
export type TownStart = "shown" | "newcomer" | "cap";
const START = { shown: shownTown, newcomer, cap: capTown };

/** One line of the log: minutes since 1970, the thing's number, its kind, i, j, mirrored. i = -1: it went into the box. `road`: cells painted. */
type Line = [number, number, string, number, number, 0 | 1] | [number, "road", string, number];
/** Every placing is written down from the first day: the town of day 1, 7, 30 is put together again from this. */
function diary(was: Town | null, now: Town) {
  if (was === now || (was && was.things === now.things && was.roads === now.roads)) return;
  const at = Math.round(Date.now() / 6e4), lines: Line[] = [], before = new Map<number, Thing>((was?.things ?? []).map((x) => [x.id, x]));
  if (was?.things !== now.things) {
    for (const x of now.things) { const o = before.get(x.id); before.delete(x.id); if (!o || o.i !== x.i || o.j !== x.j || !!o.flip !== !!x.flip || o.kind !== x.kind) lines.push([at, x.id, x.kind, x.i, x.j, x.flip ? 1 : 0]); }
    before.forEach((x) => lines.push([at, x.id, x.kind, -1, -1, 0]));
  }
  if (was && was.roads !== now.roads) {
    const by: Record<number, string[]> = {};
    for (const c of Array.from(new Set([...Object.keys(was.roads), ...Object.keys(now.roads)]))) { const r = now.roads[Number(c)] ?? 0; if (r !== (was.roads[Number(c)] ?? 0)) (by[r] ??= []).push(c); }
    for (const r in by) lines.push([at, "road", by[r].join(" "), Number(r)]);
  }
  if (!lines.length) return;
  try {
    const old = JSON.parse(localStorage.getItem(LOG) ?? "[]") as Line[];
    localStorage.setItem(LOG, JSON.stringify([...old, ...lines].slice(-LOG_MAX)));
  } catch { /* no room or storage refused: the town itself matters more */ }
}
/** A save of an earlier version, or a broken one, is mended: the town opens whatever it holds. */
function read(): Town | null {
  try { return mend(JSON.parse(localStorage.getItem(KEY) ?? "null"), Date.now()); } catch { return null; }
}
const write = (t: Town) => { try { localStorage.setItem(KEY, JSON.stringify(t)); } catch { /* private window */ } };

export interface TownStore {
  town: Town | null;
  /** The present town, also inside a callback older than the last step. */
  get: () => Town;
  /** Takes the step and saves. Returns what the step returned (null = it could not be done). */
  act: <T extends Town | [Town, ...unknown[]] | null>(f: (t: Town) => T) => T;
  /** Reads this browser's town, or makes the one the link shows. */
  load: (kind?: TownStart) => Town;
  reset: (kind?: TownStart) => Town;
}
export function useTown(): TownStore {
  const [town, setTown] = useState<Town | null>(null), now = useRef<Town | null>(null);
  const keep = useCallback((t: Town, was: Town | null) => { now.current = t; diary(was, t); write(t); setTown(t); return t; }, []);
  const load = useCallback((kind: TownStart = "shown") => {
    const old = read();
    if (old) { now.current = old; setTown(old); return old; }
    return keep(START[kind](Date.now()), null);
  }, [keep]);
  const get = useCallback(() => now.current ?? load(), [load]);
  const act = useCallback(<T extends Town | [Town, ...unknown[]] | null>(f: (t: Town) => T): T => {
    const was = get(), r = f(was), next = (Array.isArray(r) ? r[0] : r) as Town | null;
    if (next && next !== was) keep(next, was);
    return r;
  }, [get, keep]);
  const reset = useCallback((kind: TownStart = "shown") => {
    try { localStorage.removeItem(LOG); } catch { /* storage refused */ }
    return keep(START[kind](Date.now()), null);
  }, [keep]);
  return useMemo(() => ({ town, get, act, load, reset }), [town, get, act, load, reset]);
}
