"use client";

import { useEffect, useRef, useState } from "react";
import { LazyTownMap } from "../../town/map-lazy";
import { useEdits, type TownMapHandle } from "../../town/map";
import { CAMERA, newcomer, shownTown } from "../../town/start";
import { freeSpot } from "../../town/place";
import type { MapMode, Road } from "../../town/view";
import type { Town } from "../../town/types";

// Test bench of the map: the shown town, every mode, light, and the figures of a frame.
export default function Page() {
  const [town, setTown] = useState<Town | null>(null), [opt, setOpt] = useState({ plain: false, tablet: false, ui: true });
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    setOpt({ plain: q.has("2d"), tablet: innerWidth > 700, ui: !q.has("clean") });
    setTown(q.has("new") ? newcomer(Date.now()) : shownTown(Date.now()));
  }, []);
  return town ? <Bench town={town} setTown={setTown} opt={opt} /> : null;
}
function Bench({ town, setTown, opt }: { town: Town; setTown: (t: Town) => void; opt: { plain: boolean; tablet: boolean; ui: boolean } }) {
  const map = useRef<TownMapHandle>(null), [mode, setMode] = useState<MapMode>("look"), [road, setRoad] = useState<Road>(2), [light, setLight] = useState(0.5), [info, setInfo] = useState(""), [paused, setPaused] = useState(false);
  const last = useRef(town); last.current = town;
  const change = useRef((f: (t: Town) => Town) => setTown(f(last.current))).current;
  const edits = useEdits(town, change);
  useEffect(() => {
    if (map.current?.view && location.search.includes("fix")) map.current.view.fixed = true;
    (window as unknown as { __map: unknown }).__map = { map, get town() { return last.current; }, undo: edits.undo, free: (k: string, i: number, j: number) => freeSpot(last.current, k, { i, j }), setLight, setMode, setRoad, setPaused, log: [] as string[] };
    const t = setInterval(() => { const v = map.current?.view; if (!v) return; const c = v.cost.slice().sort((a, b) => a - b), s = (v as unknown as { painter: { stat: { calls: number; pics: number }; kind: string } }).painter; setInfo(`${s.kind} ${c[c.length >> 1]?.toFixed(1)} / ${c[Math.floor(c.length * 0.95)]?.toFixed(1)} ms · ${s.stat.calls} · ${s.stat.pics}`); }, 800);
    return () => clearInterval(t);
  }, [edits.undo]);
  const B = ({ on, f, children }: { on?: boolean; f: () => void; children: React.ReactNode }) => <button type="button" onClick={f} style={{ padding: "6px 9px", borderRadius: 10, background: on ? "#ff9600" : "rgba(255,250,240,.92)", fontSize: 12, color: on ? "#fff" : "#4a3320" }}>{children}</button>;
  return (
    <>
      <LazyTownMap ref={map} town={town} mode={mode} road={road} light={light} paused={paused} plain={opt.plain} top={0} bottom={opt.ui ? 46 : 0} lift={64} camera={{ i: CAMERA.i, j: CAMERA.j, zoom: opt.tablet ? CAMERA.tablet : CAMERA.zoom }} onEvent={(e) => { edits.onEvent(e); (window as unknown as { __map?: { log: string[] } }).__map?.log.push(JSON.stringify(e)); }} />
      {opt.ui && (
        <div style={{ position: "absolute", left: 8, right: 8, bottom: 8, display: "flex", flexWrap: "wrap", gap: 5, zIndex: 4 }}>
          {(["look", "build", "roads"] as const).map((m) => <B key={m} on={mode === m} f={() => setMode(m)}>{m}</B>)}
          {mode === "roads" && ([1, 2, 3, 0] as const).map((r) => <B key={r} on={road === r} f={() => setRoad(r)}>{["grass", "earth", "stone", "tile"][r]}</B>)}
          <B f={() => edits.undo()}>undo {edits.steps}</B>
          {[0, 0.5, 1].map((v) => <B key={v} on={light === v} f={() => setLight(v)}>{v}</B>)}
          <B f={() => void map.current?.morning()}>morning</B>
          <B f={() => void map.current?.show({ do: "rise", id: map.current.view.find("cakes")?.id ?? 1 })}>rise</B>
          {town.box.slice(0, 2).map((x) => <B key={x.id} f={() => map.current?.take(x.id)}>{x.kind}</B>)}
          <span style={{ fontSize: 11, background: "rgba(255,255,255,.8)", padding: "4px 6px", borderRadius: 8 }}>{info}</span>
        </div>
      )}
    </>
  );
}
