"use client";

import { useMemo, useState, type ReactNode } from "react";
import { Counter } from "./counter";
import { Evening, type NextGift } from "./evening";
import { spotFor } from "./layout";
import { Morning } from "./morning";
import { askHint, buildable, choose, chooseSite, closeWave, evening, go, needOf, serve, takeDoor, type Did, type Now } from "./rules";
import { Serve } from "./serve";
import type { Id, Pay, Town } from "./types";
import type { Offer } from "./works";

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
  gift?: NextGift;
}
/** What the builders could begin with this evening: buildings that find a place, then land and a second storey. Three at most, the quickest first. */
function offersOf(t: Town, level: number): Offer[] {
  if (t.site || t.lunches < 1) return [];
  const b = buildable(t, level), r: Offer[] = [], add = (o: Omit<Offer, "need">) => r.push({ ...o, need: needOf(t, o) / 4 });
  for (const k of b.buildings.slice().sort((x, y) => (x.lunches ?? 9) - (y.lunches ?? 9))) { const s = spotFor(t, k.id); if (s) add({ kind: "building", ref: k.id, i: s.i, j: s.j }); }
  if (r.length < 3 && b.plots.length) add({ kind: "plot", ref: b.plots[0] });
  if (r.length < 3 && b.storeys.length) add({ kind: "storey", ref: b.storeys[0] });
  return r.slice(0, 3);
}
export function DayScreens({ town, now, onTown, onEvening, onBack, level, holdPic, gift }: DayScreensProps) {
  const d = town.day, phase = d?.phase;
  const sale = useMemo(() => { if (phase !== "serve") return null; const [next, served] = serve(town), c = closeWave(next); return { served, closed: c?.[1] ?? null, next: c?.[0] ?? next }; }, [town, phase]);
  const night = useMemo(() => (phase === "evening" ? evening(town, now) : null), [town, phase]); // eslint-disable-line react-hooks/exhaustive-deps
  const offers = useMemo(() => (night ? offersOf(night[0], now.level) : []), [night, now.level]), [more, setMore] = useState<[Town, Did[]] | null>(null);
  if (!d) return null;
  const taught = (k: string) => (town.taught[k] ?? 0) < 2, learn = (t: Town, k: string): Town => ({ ...t, taught: { ...t.taught, [k]: (t.taught[k] ?? 0) + 1 } }), key = `${d.n}.${d.wave}`;
  if (phase === "morning") return <Morning key={key} day={d} onBack={onBack} teach={taught("door")} onDoor={(c) => onTown(learn(takeDoor(town, c), "door"))} />;
  if (phase === "counter") return <Counter key={`c${key}`} day={d} goods={town.goods} tokens={town.tokens} holdPic={holdPic} teach={taught("pick")} onBack={onBack} onChoose={(id) => onTown(choose(town, id))} onHint={() => onTown(askHint(town))} onGo={() => onTown(learn(go(town), "pick"))} />;
  if (sale) return <Serve key={`s${key}.${sale.served.map((s) => s.guest).join()}`} day={d} tokens={town.tokens} served={sale.served} closed={sale.closed} goods={town.goods} teach={taught("sweep")} holdPic={holdPic} onBack={onBack} onDone={() => onTown(learn(sale.next, "sweep"))} />;
  if (night) {
    const end = (again: boolean) => onEvening(more?.[0] ?? night[0], night[1], more ? [...night[2], ...more[1]] : night[2], again);
    return <Evening key={key} day={d} pay={night[1]} did={night[2]} homes={town.homes} goods={town.goods} level={level} gift={gift} offers={offers} onPick={(o) => { const r = chooseSite(night[0], o, now.level); if (!r) return []; setMore(r); return r[1]; }} onNew={() => end(true)} onTown={() => end(false)} />;
  }
  return null;
}
