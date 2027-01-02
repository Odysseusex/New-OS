"use client";

import { useEffect, useRef, useState } from "react";
import { LazyTownMap } from "../../town/map-lazy";
import type { TownMapHandle } from "../../town/map";
import { levelOf } from "../../m3/progress";
import { griffin, levelUp, onWin, settle } from "../../town/rules";
import { CAMERA, newcomer, shownTown } from "../../town/start";
import type { Town } from "../../town/types";

// Bench of the rules on the real map: a town grows by wins of «Три в ряд» alone. ?new=1 from the meadow, &wins=40 that many at once, &clean=1 no buttons, &z=0.4 zoom.
// window.__rules = { town, set(town), win(n) }.
interface State { town: Town; stars: number; log: string }
function win(s: State, now: number): State {
  const c = { now, level: levelOf(s.stars).level }, [a, pay] = onWin(s.town, "m3", c, ["vatrushka", "cloud"]), stars = s.stars + 2 + pay.stars, b = levelUp(a, levelOf(stars).level)[0], g = griffin({ ...b, griffin: "on" }, { now, level: levelOf(stars).level });
  return { town: g?.[0] ?? b, stars, log: `level ${levelOf(stars).level} · ${g ? `${g[1].t} ${g[1].kind}` : "nothing"}` };
}
export default function Page() {
  const map = useRef<TownMapHandle>(null), [s, setS] = useState<State | null>(null), [opt, setOpt] = useState({ clean: false, zoom: CAMERA.zoom });
  const last = useRef(s); last.current = s;
  useEffect(() => {
    const q = new URLSearchParams(location.search), now = Date.now();
    let a: State = q.has("new") ? { town: settle(newcomer(now), { now, level: 1 })[0], stars: 0, log: "" } : { town: shownTown(now), stars: 51, log: "" };
    for (let k = 0; k < Number(q.get("wins") ?? 0); k++) a = win(a, now);
    setOpt({ clean: q.has("clean"), zoom: Number(q.get("z") ?? CAMERA.zoom) });
    setS(a);
    (window as unknown as { __rules: unknown }).__rules = { get town() { return last.current?.town; }, get view() { return map.current?.view; }, set: (town: Town) => setS((x) => ({ ...x!, town })), win: (n = 1) => setS((x) => { let y = x!; for (let k = 0; k < n; k++) y = win(y, Date.now()); return y; }) };
  }, []);
  if (!s) return null;
  return (
    <>
      <LazyTownMap ref={map} town={s.town} mode="look" camera={{ i: CAMERA.i, j: CAMERA.j, zoom: opt.zoom }} />
      {!opt.clean && <button type="button" onClick={() => setS(win(s, Date.now()))} style={{ position: "absolute", left: 8, bottom: 8, zIndex: 4, padding: "8px 12px", borderRadius: 12, background: "#ff9600", color: "#fff", fontSize: 13 }}>+1 · {s.log}</button>}
    </>
  );
}
