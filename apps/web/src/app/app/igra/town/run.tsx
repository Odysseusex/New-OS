"use client";

import { useEffect, useState } from "react";
import { useBack } from "../back";
import { DayScreens } from "./day";
import { Kitchen, type KitchenResult } from "./kitchen";
import { RoadScreen, preloadRoad } from "./road";
import { arrived, baked, type Did, type Now } from "./rules";
import { setPhrase } from "./sfx";
import { ArtPic } from "./ui";
import { seats, wave } from "./waves";
import type { TownStore } from "./state";
import type { Id, Pay, Town } from "./types";

// A day of the town from the first cart to the last lamp: one screen after another, each written to the store the moment it ends, so a closed
// page goes on from there. What a screen shows is its own file's business; here is only what follows what.

export interface DayRunProps {
  store: TownStore;
  now: () => Now;
  /** The blue star before the evening. */
  level: { n: number; have: number; need: number };
  /** The evening has passed: what it pays beyond the town itself, what it did, and whether the next day is wanted at once. */
  onEvening: (pay: Pay, did: Did[], again: boolean) => void;
  /** Back to the town: the day waits where it is. */
  onClose: () => void;
}
const held = (id: Id) => <ArtPic n={`d-${id}`} size={44} />;
const learn = (t: Town, k: string): Town => ({ ...t, taught: { ...t.taught, [k]: (t.taught[k] ?? 0) + 1 } });

export function DayRun({ store, now, level, onEvening, onClose }: DayRunProps) {
  const town = store.town!, d = town.day, phase = d?.phase, w = d ? wave(d) : null;
  // the time and the level of this day's evening do not change while it is on the screen
  const [clock] = useState(now);
  useBack(onClose);
  useEffect(() => { setPhrase(phase === "evening" ? 3 : phase === "morning" ? 0 : d?.wave ?? 0); return () => setPhrase(-1); }, [phase, d?.wave]);
  useEffect(() => { if (phase === "counter" && w) preloadRoad(seats(w), undefined, 0, w.rule); }, [phase, w]);
  if (!d || !phase || !w) return null;
  const again = w.guests.some((g) => g.got);
  return (
    <div className="tn-f-run" data-phase={phase}>
      {phase === "road" ? <RoadScreen key={`r${d.wave}.${again}`} town={town} onDone={() => store.act((t) => learn(arrived(t), "road"))} />
        : phase === "bake" ? <Kitchen key={`k${d.wave}.${again}`} trays={d.chosen} goods={town.goods} level={level.n} fast={again} onDone={(r: KitchenResult) => store.act((t) => baked(t, { good: r.hand, clean: r.clean, line: r.line }))} />
          : <DayScreens town={town} now={clock} level={level} holdPic={held} onBack={onClose} onTown={(next) => store.act(() => next)} onEvening={(next, pay, did, more) => { store.act(() => next); onEvening(pay, did, more); }} />}
    </div>
  );
}
