"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useBack } from "../back";
import { DayScreens } from "./day";
import type { NextGift } from "./evening";
import { boxOf, given } from "./handover";
import { Kitchen, type KitchenResult } from "./kitchen";
import { RoadScreen } from "./road";
import { arrived, baked, byHand, type Did, type Now } from "./rules";
import { setPhrase } from "./sfx";
import { ArtPic } from "./ui";
import { sceneReady, warmNext } from "./warm";
import { wave } from "./waves";
import type { TownStore } from "./state";
import type { Id, Pay, Town } from "./types";

// A day of the town from the first cart to the last lamp: one screen after another, each written to the store the moment it ends, so a closed
// page goes on from there. What a screen shows is its own file's business; here is only what follows what, and how one turns into the next:
// the old scene stays until the new one can be drawn whole, and for a moment both are there.

export interface DayRunProps {
  store: TownStore;
  now: () => Now;
  /** The blue star before the evening. */
  level: { n: number; have: number; need: number };
  gift?: NextGift;
  /** The evening has passed: what it pays beyond the town itself, what it did, and whether the next day is wanted at once. */
  onEvening: (pay: Pay, did: Did[], again: boolean) => void;
  /** Back to the town: the day waits where it is. */
  onClose: () => void;
}
const held = (id: Id) => <ArtPic n={`d-${id}`} size={44} />;
const learn = (t: Town, k: string): Town => ({ ...t, taught: { ...t.taught, [k]: (t.taught[k] ?? 0) + 1 } });
/** Each scene of the day by its name. */
const sceneOf = (t: Town) => { const d = t.day; return d ? `${d.phase} ${d.n}.${d.wave}.${wave(d).guests.filter((g) => g.got).length}` : ""; };
/** How long the old scene stays under the new one. */
const OVER = 460;

export function DayRun({ store, now, level, gift, onEvening, onClose }: DayRunProps) {
  const town = store.town!, key = sceneOf(town), phase = town.day?.phase;
  // the time and the level of this day's evening do not change while it is on the screen
  const [clock] = useState(now), [shown, setShown] = useState({ /** Nothing yet: the town is still seen. */ key: "", town }), [old, setOld] = useState<{ key: string; town: Town } | null>(null), [slow, setSlow] = useState(false);
  const live = useRef(key), at = useRef(shown);
  live.current = key;
  // the scene that goes keeps the town as it last was in it
  if (key === shown.key) at.current = { key, town }; else if (at.current.key !== shown.key) at.current = shown;
  useBack(onClose);
  useEffect(() => { setPhrase(phase === "evening" ? 3 : phase === "morning" ? 0 : town.day?.wave ?? 0); return () => setPhrase(-1); }, [phase, town.day?.wave]);
  useEffect(() => {
    warmNext(town);
    if (key === at.current.key || !key) return;
    let dead = false;
    const late = setTimeout(() => setSlow(true), 420), last = at.current, go = () => { if (dead) return; dead = true; clearTimeout(late); clearTimeout(most); setSlow(false); if (last.key) setOld(last); setShown({ key, town }); }, most = setTimeout(go, 9000);
    void sceneReady(town).then(go);
    return () => { dead = true; clearTimeout(late); clearTimeout(most); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  useEffect(() => { if (!old) return; const t = setTimeout(() => setOld(null), OVER); return () => clearTimeout(t); }, [old]);
  const scene = (k: string, t: Town): ReactNode => {
    const d = t.day;
    if (!d) return null;
    // what has passed or is not there yet says nothing any more
    const act = (f: Parameters<TownStore["act"]>[0]) => { if (live.current === k) store.act(f); }, shows = (id: Id | null) => t.taught[`show.${id}`] ?? 0, hand = byHand(t);
    if (d.phase === "road") return <RoadScreen town={t} onDone={() => act((n: Town) => learn(arrived(n), "road"))} />;
    if (d.phase === "bake") return <Kitchen trays={d.chosen} hand={hand ?? undefined} shows={Object.fromEntries(d.chosen.map((id) => [id, shows(id)]))} goods={t.goods} level={level.n} fast={wave(d).guests.some((g) => g.got) || (d.hands ?? []).includes(hand ?? "")} onDone={(r: KitchenResult) => act((n: Town) => learn(baked(n, { good: r.hand, clean: r.clean, line: r.line }), `show.${r.hand}`))} />;
    return <DayScreens town={t} now={clock} level={level} gift={gift} holdPic={held} onBack={onClose} onTown={(next) => act(() => next)} onEvening={(next, pay, did, more) => { if (live.current !== k) return; store.act(() => next); onEvening(pay, did, more); }} />;
  };
  const now2 = at.current;
  if (!now2.town.day || !key && !now2.key) return null;
  return (
    <div className={`tn-f-run${old ? " turning" : ""}`} data-phase={phase}>
      {old && <Scene key={old.key} name={old.key} gone>{scene(old.key, old.town)}</Scene>}
      {now2.key && <Scene key={now2.key} name={now2.key} from={old?.key}>{scene(now2.key, now2.town)}</Scene>}
      {slow && <span className="tn-f-wait"><img src="/site/app/igra/town/frame/griffin-basket.webp?v=1" alt="" draggable={false} /></span>}
    </div>
  );
}
/** One scene. Out of the counter the road comes through the van's own window, everything else fades over what was there. */
function Scene({ name, from, gone, children }: { name: string; from?: string; gone?: boolean; children: ReactNode }) {
  const el = useRef<HTMLDivElement>(null), inner = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const e = el.current!;
    if (!from || gone) return;
    const win = name.startsWith("road") ? given.window : undefined, van = given.van;
    if (!win || !van) { const a = e.animate([{ opacity: 0 }, { opacity: 1 }], { duration: name.startsWith("evening") ? OVER : 300, easing: "ease-out", fill: "backwards" }); return () => a.cancel(); }
    const box = e.getBoundingClientRect(), clip = `inset(${win.y - box.top}px ${box.right - win.x - win.w}px ${box.bottom - win.y - win.h}px ${win.x - box.left}px round 15px)`, o: KeyframeAnimationOptions = { duration: OVER - 20, easing: "cubic-bezier(0.55, 0, 0.3, 1)", fill: "both" };
    const a = e.animate([{ clipPath: clip }, { clipPath: clip, offset: 0.06 }, { clipPath: "inset(0px 0px 0px 0px round 0px)" }], o);
    let b: Animation | undefined;
    e.style.background = "linear-gradient(#63b2f7, #bfe3fa 40%, #9ccb56 56%, #86bb47)";
    // the van of the road begins exactly where the one in the window stood
    const raf = requestAnimationFrame(() => { const r = boxOf(e.querySelector(".tn-rd-van .tn-van")); if (r) b = inner.current!.animate([{ transform: `translate3d(${van.x + van.w / 2 - r.x - r.w / 2}px, ${van.y + van.h - r.y - r.h}px, 0)` }, { transform: "none" }], o); });
    void a.finished.then(() => { a.cancel(); b?.cancel(); }, () => undefined);
    return () => { cancelAnimationFrame(raf); a.cancel(); b?.cancel(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <div ref={el} className={`tn-f-scene${gone ? " gone" : ""}`}><div ref={inner}>{children}</div></div>;
}
export { warmDay } from "./warm";
