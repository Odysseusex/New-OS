"use client";

import { useMemo, type ReactNode } from "react";
import { Counter } from "./counter";
import { Evening } from "./evening";
import { Morning } from "./morning";
import { askHint, choose, closeWave, evening, go, serve, takeDoor, type Did, type Now } from "./rules";
import { Serve } from "./serve";
import type { Id, Pay, Town } from "./types";

// The day's screens that stand at the door: morning, counter, serving, evening. Road and oven are other files: in those two phases nothing is drawn here.

export interface DayScreensProps {
  town: Town;
  now: Now;
  /** The next town: save it. */
  onTown: (next: Town) => void;
  /** The evening is over and applied: `town` is the new one, the pay is still to be given to the other stores. */
  onEvening: (next: Town, pay: Pay, did: Did[], again: boolean) => void;
  onBack: () => void;
  level: { n: number; have: number; need: number };
  holdPic?: (id: Id) => ReactNode;
}
export function DayScreens({ town, now, onTown, onEvening, onBack, level, holdPic }: DayScreensProps) {
  const d = town.day, phase = d?.phase;
  const sale = useMemo(() => { if (phase !== "serve") return null; const [next, served] = serve(town), c = closeWave(next); return { served, closed: c?.[1] ?? null, next: c?.[0] ?? next }; }, [town, phase]);
  const night = useMemo(() => (phase === "evening" ? evening(town, now) : null), [town, phase]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!d) return null;
  const taught = (k: string) => (town.taught[k] ?? 0) < 2, learn = (t: Town, k: string): Town => ({ ...t, taught: { ...t.taught, [k]: (t.taught[k] ?? 0) + 1 } }), key = `${d.n}.${d.wave}`;
  if (phase === "morning") return <Morning key={key} day={d} onBack={onBack} onDoor={(c) => onTown(takeDoor(town, c))} />;
  if (phase === "counter") return <Counter key="counter" day={d} tokens={town.tokens} holdPic={holdPic} teach={taught("pick")} onBack={onBack} onChoose={(id) => onTown(choose(town, id))} onHint={() => onTown(askHint(town))} onGo={() => onTown(learn(go(town), "pick"))} />;
  if (sale) return <Serve key={`s${key}.${sale.served.map((s) => s.guest).join()}`} day={d} tokens={town.tokens} served={sale.served} closed={sale.closed} teach={taught("sweep")} holdPic={holdPic} onBack={onBack} onDone={() => onTown(learn(sale.next, "sweep"))} />;
  if (night) return <Evening key={key} day={d} pay={night[1]} level={level} onNew={() => onEvening(night[0], night[1], night[2], true)} onTown={() => onEvening(night[0], night[1], night[2], false)} />;
  return null;
}
