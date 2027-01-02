"use client";

import { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";
import { UNDO, moveSite, paint, put, toBox, undo as back, type Edit } from "./place";
import { SITE_ID } from "./item";
import { TownView, type Act, type MapEvent, type MapMode, type Road } from "./view";
import type { Id, Town } from "./types";
import "./map.css";

// The town on the screen. It is mounted once and lives in a plain class: React is told only when something has happened.
// Use it through map-lazy.tsx (no server rendering).

export type { Act, MapEvent, MapMode, Road } from "./view";
export interface TownMapProps {
  town: Town;
  /** look: touch and carry; build: every tap lifts; roads: one finger paints; away: stands still, nothing is drawn. */
  mode?: MapMode;
  /** What the brush lays in "roads": 0 grass, 1 earth, 2 stone, 3 tile. */
  road?: Road;
  /** 0 morning, 0.5 noon, 1 evening. */
  light?: number;
  /** Nothing moves and nothing is drawn: a game, a sheet or another tab is over it. */
  paused?: boolean;
  /** Parts of the screen under the frame's bars, css px. */
  top?: number;
  bottom?: number;
  /** Opening view. */
  camera?: { i: number; j: number; zoom: number };
  /** The three buttons of the hand are drawn by the map itself; where they stand above the lower edge, css px. */
  lift?: number;
  plain?: boolean;
  /** One step back. Given = a small arrow offers it for a few seconds after something was moved by hand in "look". */
  onUndo?: () => void;
  onEvent?: (e: MapEvent) => void;
}
export interface TownMapHandle {
  view: TownView;
  /** Takes a thing in hand by its number: from the map, or from the box (then it comes to the middle of the view). */
  take(id: number, at?: { i: number; j: number }): boolean;
  drop(): boolean;
  cancel(): void;
  flyTo: TownView["flyTo"];
  spot: TownView["spot"];
  morning: TownView["morning"];
  show(a: Act): Promise<void>;
  /** Keeps a DOM element (position absolute, left 0, top 0) over a thing or a cell. Returns its end. */
  pin: TownView["pin"];
}
interface InHand { id: number; kind: Id; ok: boolean; turns: boolean; fresh: boolean }

export const TownMap = forwardRef<TownMapHandle, TownMapProps>(function TownMap({ town, mode = "look", road = 2, light = 0.5, paused = false, top = 0, bottom = 0, camera, lift = 24, plain, onUndo, onEvent }, ref) {
  const host = useRef<HTMLDivElement>(null), view = useRef<TownView | null>(null), tell = useRef(onEvent), boxBtn = useRef<HTMLButtonElement>(null);
  tell.current = onEvent;
  const [hand, setHand] = useState<InHand | null>(null);
  const [ready, setReady] = useState(false);
  const [moved, setMoved] = useState(0), watch = useRef(mode);
  watch.current = mode;
  const first = useRef({ camera, light, town });

  useLayoutEffect(() => {
    const v = new TownView(host.current!, { force2d: plain });
    view.current = v;
    const c = first.current.camera;
    if (c) void v.flyTo({ i: c.i, j: c.j }, c.zoom, 0);
    v.light(first.current.light, true);
    const off = v.listen((e) => {
      if (e.type === "hand") setHand({ id: e.id, kind: e.kind, ok: e.ok, turns: e.turns, fresh: e.fresh });
      else if ((e.type === "put" || e.type === "box") && watch.current === "look") setMoved(Date.now());
      else if (e.type === "empty") setHand(null);
      else if (e.type === "ready") setReady(true);
      tell.current?.(e);
    });
    if (process.env.NODE_ENV !== "production") (window as unknown as { __town: TownView }).__town = v;
    return () => { off(); if (v.inHand) tell.current?.({ type: "empty", back: true }); v.stop(); view.current = null; };
  }, [plain]);
  useEffect(() => { if (!moved) return; const t = setTimeout(() => setMoved(0), 5000); return () => clearTimeout(t); }, [moved]);
  useLayoutEffect(() => { view.current?.inset(top, bottom); }, [top, bottom, plain]);
  useLayoutEffect(() => { view.current?.set(town); }, [town, plain]);
  useEffect(() => { const v = view.current; if (!v) return; if (mode !== v.mode) v.cancel(); v.mode = mode; v.road = road; }, [mode, road, plain]);
  useEffect(() => { view.current?.light(light); }, [light, plain]);
  useEffect(() => { const v = view.current; if (!v) return; if (paused || mode === "away") v.pause(); else v.play(); }, [paused, mode, plain]);
  useImperativeHandle(ref, () => ({
    get view() { return view.current!; },
    take: (id, at) => view.current?.lift(id, at) ?? false,
    drop: () => view.current?.drop() ?? true,
    cancel: () => view.current?.cancel(),
    flyTo: (...a) => view.current?.flyTo(...a) ?? Promise.resolve(),
    spot: (...a) => view.current?.spot(...a) ?? null,
    morning: (ms) => view.current?.morning(ms) ?? Promise.resolve(),
    show: (a) => view.current?.show(a) ?? Promise.resolve(),
    pin: (p) => view.current?.pin(p) ?? (() => {}),
  }), []);

  const box = () => {
    const r = boxBtn.current?.getBoundingClientRect(), h = host.current?.getBoundingClientRect();
    view.current?.store(r && h ? { x: r.left + r.width / 2 - h.left, y: r.top + r.height / 2 - h.top } : undefined);
  };
  return (
    <div className="tn-map" data-ready={ready || undefined}>
      <div className="tn-map-host" ref={host} />
      {onUndo && moved > 0 && !hand && mode === "look" && <button type="button" className="tn-hb tn-hb-back" aria-label="Вернуть" style={{ bottom: bottom + 10 }} onClick={() => { setMoved(0); onUndo(); }}><BackIcon /></button>}
      <div className="tn-hand" data-on={hand ? "" : undefined} style={{ bottom: lift }} aria-hidden={!hand}>
        {!hand?.fresh && <button type="button" className="tn-hb tn-hb-box" aria-label="Вернуть" onClick={() => view.current?.cancel()}><BackIcon /></button>}
        <button ref={boxBtn} type="button" className="tn-hb tn-hb-box" aria-label="Ящик" disabled={!hand || hand.id === SITE_ID} onClick={box}><BoxIcon /></button>
        <button type="button" className="tn-hb tn-hb-turn" aria-label="Повернуть" disabled={!hand?.turns} onClick={() => view.current?.turn()}><TurnIcon /></button>
        <button type="button" className="tn-hb tn-hb-ok" aria-label="Готово" data-no={hand && !hand.ok ? "" : undefined} onClick={() => view.current?.drop()}><TickIcon /></button>
      </div>
    </div>
  );
});

/** Twenty steps back, and the town changed by what the map tells. Everything else goes through to `more`. */
export function useEdits(town: Town, change: (f: (t: Town) => Town) => void) {
  const steps = useRef<Edit[]>([]), now = useRef(town), [n, setN] = useState(0);
  now.current = town;
  const keep = useCallback((r: [Town, Edit] | null) => {
    if (!r) return false;
    steps.current = [...steps.current, r[1]].slice(-UNDO);
    now.current = r[0];
    change(() => r[0]);
    setN(steps.current.length);
    return true;
  }, [change]);
  const onEvent = useCallback((e: MapEvent) => {
    const t = now.current;
    if (e.type === "put") {
      if (e.id === SITE_ID) { const s = moveSite(t, e.i, e.j, e.flip); if (s) { now.current = s; change(() => s); } return; }
      const x = t.things.find((y) => y.id === e.id);
      if (x && x.i === e.i && x.j === e.j && !!x.flip === !!e.flip) return;
      keep(put(t, e.id, e.i, e.j, e.flip));
    } else if (e.type === "box") keep(toBox(t, e.id));
    else if (e.type === "paint") keep(paint(t, e.cells, e.road));
  }, [change, keep]);
  const undo = useCallback(() => {
    const e = steps.current.pop();
    setN(steps.current.length);
    const t = e && back(now.current, e);
    if (t) { now.current = t; change(() => t); }
    return !!t;
  }, [change]);
  return { onEvent, undo, steps: n };
}

const TickIcon = () => <svg viewBox="0 0 48 48" aria-hidden="true"><path d="M11 25.5 20.5 35 38 14" fill="none" stroke="#2f6f0c" strokeOpacity=".45" strokeWidth="9.5" strokeLinecap="round" strokeLinejoin="round" transform="translate(0 2)" /><path d="M11 25.5 20.5 35 38 14" fill="none" stroke="#fff" strokeWidth="8.5" strokeLinecap="round" strokeLinejoin="round" /></svg>;
const TurnIcon = () => (
  <svg viewBox="0 0 48 48" aria-hidden="true">
    <g fill="none" stroke="#fff" strokeWidth="5.6" strokeLinecap="round" strokeLinejoin="round"><path d="M37.5 20.5A14.5 14.5 0 0 0 12 15.4" /><path d="M10.5 27.5A14.5 14.5 0 0 0 36 32.6" /></g>
    <path d="M39.6 11.4v11.4H28.2z" fill="#fff" stroke="#fff" strokeWidth="2.6" strokeLinejoin="round" /><path d="M8.4 36.6V25.2h11.4z" fill="#fff" stroke="#fff" strokeWidth="2.6" strokeLinejoin="round" />
  </svg>
);
const BackIcon = () => <svg viewBox="0 0 48 48" aria-hidden="true"><g fill="none" stroke="#7a4216" strokeWidth="5.6" strokeLinecap="round" strokeLinejoin="round"><path d="M12 19h17a9.5 9.5 0 0 1 0 19h-8" /><path d="M20 10.500 11.500 19 20 27.500" /></g></svg>;
const BoxIcon = () => (
  <svg viewBox="0 0 48 48" aria-hidden="true">
    <path d="M7 24h34v14.5a3.5 3.5 0 0 1-3.5 3.5h-27A3.5 3.5 0 0 1 7 38.5z" fill="#c77a35" /><path d="M7 24h34v6.5H7z" fill="#a75f24" /><path d="M7 32.2h34" stroke="#a75f24" strokeWidth="1.6" /><path d="M7 20.5a2.5 2.5 0 0 1 2.5-2.5h29a2.5 2.5 0 0 1 2.5 2.5V26H7z" fill="#e7a257" /><path d="M9.5 20h29" stroke="#ffd9a3" strokeWidth="1.8" strokeLinecap="round" />
    <path d="M24 3.5v17M16.8 14 24 21.2 31.2 14" fill="none" stroke="#7a4216" strokeWidth="8.2" strokeLinecap="round" strokeLinejoin="round" /><path d="M24 3.5v17M16.8 14 24 21.2 31.2 14" fill="none" stroke="#fff" strokeWidth="4.8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
