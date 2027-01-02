"use client";
/* eslint-disable @next/next/no-img-element */

import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useBack } from "../back";
import { CRATES, isDairy } from "./goods";
import { crateSrc } from "./pics";
import { GROWN, SIZE, friendOf, loaded, preload, roadPictures, src } from "./road-art";
import { planOf, seats as seatsOf, wave as waveOf } from "./waves";
import { roadOf, type Stop } from "./rules";
import { sfx } from "./sfx";
import { HOP, NOD, SQUASH, move, useStage } from "./stage";
import { useSweep } from "./sweep";
import type { Crate, Rule, Town, Yard } from "./types";
import { Van, placeAt, trailerLeft, vanBox, vanPictures } from "./van";
import { W } from "./words";
import "./road.css";

// The road: one strip of country slides past, the van stops at each supplier that is needed, one sweep of the finger takes his crates, and at the end
// everything goes in at the bakery's door. Everything is placed in units of 1/390 of a phone's width, heights counted from the BOTTOM of the
// screen; React draws it once and then only the two screens of a stop change, all motion is set on the elements themselves.

export interface RoadProps {
  stops: Stop[];
  /** What stands on each place of the van and of the trailer (waves.ts `plan`). */
  van: Crate[][]; trailer: Crate[][];
  /** All places the van has, the cat's too (`seats`). */
  seats: number;
  rule?: Rule;
  /** The crate that has stood at the bakery's door since the morning. */
  door: Crate | null;
  cowsByHand: boolean;
  yards: Town["yards"];
  /** 2 = with the trailer and quicker. */
  trips: 1 | 2;
  light?: "morning" | "noon" | "gold";
  /** How many rides the player has had: the hand shows the stroke twice, then only waits. */
  rides?: number;
  onDone: () => void;
}
type Mode = "cows" | "crates" | null;
const GAP = 470, GROUP = 500, FOOT = 80, TOP = 212, MID = -56;
const FACE: Partial<Record<Yard, number>> = { mill: 3, garden: 8, station: 7 };
/** Where the crates of a yard come from before they stand on the stall. */
const FROM: Record<Yard, [number, number]> = { mill: [-24, 296], farm: [150, 322], garden: [20, 320], station: [-150, 376] };
const HEART = "center / contain no-repeat url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M12 20C5 15 3.500 11.500 4.500 8.500 6 5 10 5 12 8.500 14 5 18 5 19.500 8.500 20.500 11.500 19 15 12 20z' fill='%23ff5f7e' stroke='%23fff' stroke-width='1.600'/%3E%3C/svg%3E\")";
const STAR = "center / contain no-repeat url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M12 3l2.600 6 6.400.600-4.800 4.300 1.400 6.300L12 17l-5.600 3.200 1.400-6.300L3 9.600l6.400-.600z' fill='%23ffd23f' stroke='%23d98a12' stroke-width='1.200' stroke-linejoin='round'/%3E%3C/svg%3E\")";
const ease = (t: number) => (t < 0.45 ? t * t / 0.45 : 1 - (1 - t) ** 2 / 0.55);
const clamp01 = (t: number) => Math.max(0, Math.min(1, t));

/** A picture standing with the middle of its foot at (x, y). */
function At({ n, x, y, w, S, H, className, children, flip, z, toy }: { n?: string; x: number; y: number; w: number; S: number; H: number; className?: string; children?: ReactNode; flip?: boolean; z?: number; toy?: string }) {
  const s = n ? SIZE[n] : [1, 1], h = (w * s[1]) / s[0];
  return (
    <span className={`tn-rd-at ${className ?? ""}`} data-toy={toy} style={{ left: (GROUP / 2 + x - w / 2) * S, top: H - (y + h) * S, width: w * S, height: h * S, zIndex: z }}>
      {n && <img src={src(n)} alt="" draggable={false} style={flip ? { transform: "scaleX(-1)" } : undefined} />}
      {children}
    </span>
  );
}
/** The fewer crates on the stall, the larger they are. `air` = what a tall screen gives between the stall and the yard. */
const crateSize = (n: number, air: number, yard: Yard) => Math.min(([0, 86, 84, 74, 64][n] ?? 57) + (n < 3 ? air * 0.12 : 0), (yard === "farm" ? 66 : 78) + air);
const shelfX = (i: number, n: number, size: number) => MID + (i - (n - 1) / 2) * Math.min(size * 1.12, 216 / Math.max(1, n));
/** Out of the barn's wall, up and over into the churn. */
const PIPE = `M${GROUP / 2 + 86} 62 L${GROUP / 2 + 94} 62 C${GROUP / 2 + 108} 62 ${GROUP / 2 + 104} 48 ${GROUP / 2 + 109} 38 C${GROUP / 2 + 120} 16 ${GROUP / 2 + 152} 20 ${GROUP / 2 + 152} 52 L${GROUP / 2 + 152} 80`;

/** `H` = the line the yard stands on, `F` = that of the stall and the road: on a tall screen they move apart. */
function Yardstick({ stop, S, H, F, grown, k, next, along }: { stop: Stop; S: number; H: number; F: number; grown: number; k: number; next: Yard | null; along?: string }) {
  const y = stop.yard, p = { S, H }, front = { S, H: F }, face = FACE[y], n = stop.crates.length, size = crateSize(n, (F - H) / S, y);
  return (
    <>
      {/* where the train comes down nothing grows */}
      {y !== "station" && <At n={["oak", "birch", "spruce", "cherry"][k % 4]} x={-228} y={352} w={k % 2 ? 92 : 112} toy="tree" {...p} />}
      {next !== "station" && <At n={["spruce", "cherry", "birch", "oak"][k % 4]} x={236} y={338} w={k % 2 ? 122 : 86} toy="tree" {...p} />}
      {y === "mill" && (
        <>
          <At n="mill" x={12} y={250} w={338} toy="mill" {...p} />
          <span className="tn-rd-at tn-rd-hub" style={{ left: (GROUP / 2 - 66) * S, top: H - 458 * S, width: 0, height: 0 }}>
            <img className="tn-rd-sails" src={src("sails")} alt="" draggable={false} style={{ width: 196 * S, height: 196 * S, left: -98 * S, top: -98 * S }} />
          </span>
        </>
      )}
      {y === "farm" && (
        <>
          <At n="farm" x={-22} y={276} w={326} toy="farm" {...p} />
          <svg className="tn-rd-pipe back" viewBox={`0 0 ${GROUP} 200`} style={{ width: GROUP * S, height: 200 * S, top: H - 450 * S, zIndex: 1 }} aria-hidden>
            <path d={PIPE} className="rim" /><path d={PIPE} className="glass" /><path d={PIPE} className="milk" pathLength={1} /><path d={PIPE} className="flow" /><path d={PIPE} className="shine" />
            <rect x={GROUP / 2 + 82} y={52} width={9} height={20} rx={3.5} className="brass" /><rect x={GROUP / 2 + 142} y={54} width={20} height={9} rx={3.5} className="brass" />
          </svg>
          {[0, 1, 2].map((i) => (
            <At key={i} x={-130 + i * 82} y={300} w={80} z={2} className="tn-rd-cow" toy="cow" {...p}>
              {["", "-half", "-eats", "-glad"].map((m) => { const s = SIZE[`cow-1${m}`]; return <img key={m} className={`m${m || "-look"}`} src={src(`cow-${i + 1}${m}`)} alt="" draggable={false} style={{ width: (s[0] / 249) * 80 * S, height: (s[1] / 249) * 80 * S }} />; })}
              <i data-cow={i} />
            </At>
          ))}
          <At n="bran" x={-45} y={307} w={250} z={3} className="tn-rd-bran" {...p} />
          <i className="tn-rd-shade" style={{ left: (GROUP / 2 - 196) * S, top: H - 292 * S, width: 302 * S, height: 24 * S, zIndex: 1 }} />
          <i className="tn-rd-shade" style={{ left: (GROUP / 2 + 112) * S, top: H - 314 * S, width: 88 * S, height: 24 * S, zIndex: 1 }} />
          {[-160, 52].map((x) => <i key={x} className="tn-rd-leg" style={{ left: (GROUP / 2 + x) * S, top: H - 284 * S, width: 17 * S, height: 10 * S, zIndex: 3 }} />)}
          <At n="trough" x={-45} y={280} w={270} z={4} {...p} />
          <At n="churn" x={152} y={300} w={66} toy="churn" z={4} className="tn-rd-churn" {...p}><i className="dry" /></At>
        </>
      )}
      {y === "garden" && (
        <>
          <At n="garden" x={10} y={250} w={352} toy="garden" {...p} />
          <svg className="tn-rd-tap" viewBox="0 0 20 24" style={{ left: (GROUP / 2 + 13) * S, top: H - 406 * S, width: 20 * S, height: 24 * S }} aria-hidden>
            <ellipse cx="10" cy="21" rx="8" ry="2.6" fill="#3a1c06" opacity="0.35" /><path d="M8 21V9h4v12z" fill="#d48a1e" stroke="#8a520c" /><path d="M3.5 9.5h13l-3-5h-7z" fill="#ffc64a" stroke="#8a520c" strokeLinejoin="round" /><path d="M6.5 7.5l1-2h2" stroke="#fff3c4" strokeWidth="1.3" fill="none" strokeLinecap="round" />
          </svg>
          <span className="tn-rd-at tn-rd-rain" style={{ left: (GROUP / 2 + 23) * S, top: H - 404 * S }}>{Array.from({ length: 22 }, (_, i) => <i key={i} style={{ "--a": -77 + (i % 11) * 15.4, "--d": `${(-(i * 0.37) % 1).toFixed(2)}s` } as CSSProperties} />)}</span>
          {[0, 1, 2].map((i) => (
            <span key={i} className={`tn-rd-fly f${i}`} style={{ left: (GROUP / 2 - 96 + i * 88) * S, top: H - (356 + (i % 2) * 62) * S }}>
              {[0, 1].map((k) => <svg key={k} viewBox="0 0 12 22" style={{ width: 12.5 * S, height: 23 * S }} aria-hidden><path d="M12 11C10 2 3 0 1 3s2 8 11 8zM12 11C6 10 2 14 3.5 18s7 2 8.5-7z" className="wing" /><path d="M9.5 9C8 5.500 5 3.5 3.5 4.500M10 12.5c-2 0-4 2-3.800 3.800" className="vein" /></svg>)}
            </span>
          ))}
        </>
      )}
      {y === "station" && (
        <>
          <At n="station" x={40} y={258} w={322} toy="station" {...p} />
          {/* where the line comes from is hidden in the trees */}
          <At n="spruce" x={-338} y={424} w={64} {...p} z={1} /><At n="oak" x={-300} y={420} w={78} {...p} z={1} />
          <svg className="tn-rd-rails" viewBox="0 0 300 180" style={{ left: (GROUP / 2 - 258) * S, top: H - 430 * S, width: 300 * S, height: 180 * S }} aria-hidden>
            {Array.from({ length: 16 }, (_, k) => k - 3).map((i) => <path key={i} d={`M${4 + i * 21} ${34 + i * 12.1} l26 -15`} stroke="#8a5a30" strokeWidth="6" strokeLinecap="round" />)}
            <path d="M-62 -9.7 L262 177 M-42 -21.2 L282 165.5" stroke="#6d5a50" strokeWidth="5" /><path d="M-62 -11.2 L262 175.5 M-42 -22.7 L282 164" stroke="#d9cfc6" strokeWidth="2.2" />
            <path d="M262 178v-17M283 166v-17" stroke="#5f3414" strokeWidth="6" strokeLinecap="round" /><path d="M255 164l35 -20" stroke="#8a4a18" strokeWidth="11" strokeLinecap="round" /><path d="M255 162.5l35 -20" stroke="#e0542f" strokeWidth="7.5" strokeLinecap="round" /><path d="M264 157.5l6 -3.400M278 149.5l6 -3.400" stroke="#fff3dc" strokeWidth="7.5" />
          </svg>
          <span className="tn-rd-train" style={{ zIndex: 2, transformOrigin: `${(GROUP / 2 - 94) * S}px ${H - 300 * S}px` }}>
            <At n="wagon" x={-178} y={346} w={104} {...p} />
            <At n="engine" x={-94} y={296} w={108} className="tn-rd-engine" toy="engine" {...p}>{[0, 1, 2].map((i) => <i key={i} className="smoke" style={{ animationDelay: `${i * -0.5}s` }} />)}</At>
          </span>
        </>
      )}
      {/* the one who came along is not standing here as well */}
      {GROWN[y].slice(0, Math.min(4, grown)).filter(([g]) => g !== along).map(([g, x, yy, w]) => <At key={g} n={g} x={x} y={yy} w={w} {...(yy < 60 ? front : p)} z={1} toy={yy < 60 ? g : "tree"} />)}
      {/* the stall, behind it who sells, on it what is to be taken */}
      <span className="tn-rd-seller" data-seller data-toy="seller" style={{ left: (GROUP / 2 + 62) * S, top: F - 312 * S, width: 112 * S, height: 112 * S }}>
        {face === undefined ? ["", "-glad"].map((m) => <img key={m} className={m && "glad"} src={src(`farmer${m}`)} alt="" draggable={false} style={{ width: 96 * S, height: 112 * S, left: 8 * S }} />) : (
          <>
            <img src={`/site/app/igra/town/faces/${face}.webp?v=1`} alt="" draggable={false} />
            <img className="glad" src={`/site/app/igra/town/faces/${face}-glad.webp?v=1`} alt="" draggable={false} />
          </>
        )}
      </span>
      <At n={`stall-${y}`} x={0} y={131} w={346} z={6} {...front} />
      {stop.crates.map((c, i) => <i key={c.crate} className="tn-rd-glow" data-glow={i} style={{ left: (GROUP / 2 + shelfX(i, n, size) - size * 0.84) * S, top: F - (TOP + size * 1.3) * S, width: size * 1.68 * S, height: size * 1.5 * S }} />)}
      {stop.crates.map((c, i) => (
        <span key={c.crate} className="tn-rd-crate" data-crate={i} style={{ left: (GROUP / 2 + shelfX(i, n, size) - size / 2) * S, top: F - (TOP + size * 0.974) * S, width: size * S, height: size * S }}>
          <img src={crateSrc(c.crate)} alt="" draggable={false} />
          {c.price > 0 && <b className="tag" style={{ fontSize: (13 + size * 0.06) * S }}><img src="/site/app/igra/town/counter/tile.webp?v=1" alt="" draggable={false} style={{ width: (15 + size * 0.07) * S, height: (15 + size * 0.07) * S }} />{c.price}</b>}
          <i className="hit" />
        </span>
      ))}
      <At n={k % 2 ? "hydrangea" : "stone"} x={-226} y={158} w={56} {...front} z={6} />
    </>
  );
}
/** Mounted once the road is there, so it lies above the «Back» of the screen that holds it. */
const Back = ({ on }: { on: () => void }) => { useBack(on); return null; };
function Home({ S, H, door }: { S: number; H: number; door: Crate | null }) {
  const p = { S, H };
  return (
    <>
      <At n="birch" x={-216} y={346} w={96} toy="tree" {...p} />
      <At n="oak" x={214} y={350} w={112} toy="tree" {...p} />
      <At n="bakery" x={0} y={166} w={372} toy="bakery" className="tn-rd-bakery" {...p}>
        <i className="inside" />
        {[0, 1, 2].map((i) => <i key={i} className="smoke" style={{ animationDelay: `${i * -1.1}s` }} />)}
      </At>
      {door && <span className="tn-rd-crate" data-door style={{ left: (GROUP / 2 - 78) * S, top: H - 282 * S, width: 54 * S, height: 54 * S, zIndex: 7 }}><img src={crateSrc(door)} alt="" draggable={false} /></span>}
    </>
  );
}

export function Road({ stops: given, van, trailer, seats, rule, door, cowsByHand, yards, trips, light = "noon", rides = 9, onDone }: RoadProps) {
  const { stage, root, w, h, layer } = useStage();
  // bran is bought for the cows only
  const stops = useMemo(() => { const farm = given.some((s) => s.yard === "farm"); return given.map((s) => ({ ...s, crates: s.crates.filter((c) => farm || c.crate !== "bran") })); }, [given]);
  const S = w ? Math.min(w / 390, h / 620) : 0;
  // a tall screen: what is left over is shared by the sky, the grass under the road and the lawn between the stall and the yard
  const over = S ? Math.max(0, Math.min(240, h / S - 640)) : 0, air = over * 0.34, F = h - over * 0.36 * S, H = F - air * S, tail = trips === 2 ? Math.max(2, Math.min(4, trailer.length)) : 0;
  const box = vanBox(seats), vs = Math.min(0.392, 364 / (box.w + (tail ? trailerLeft(tail) : 0)));
  const shift = rule === "dairy" ? 1 : 0;
  const places = useMemo(() => {
    const r: (Crate | null)[] = Array(seats + tail).fill(null);
    van.forEach((c, i) => { if (!(shift && isDairy(c[0]))) r[i + (van.some((v) => shift && isDairy(v[0])) ? 1 : shift)] = c[0]; });
    trailer.forEach((c, i) => { r[seats + i] = c[0]; });
    return r;
  }, [van, trailer, seats, tail, shift]);
  const canIn = rule === "dairy" && van.some((c) => isDairy(c[0]));

  const list = useMemo(() => [...roadPictures(stops.map((s) => s.yard), seats, tail, rule, rides), ...stops.flatMap((s) => s.crates.map((c) => crateSrc(c.crate)))], [stops, seats, tail, rule, rides]);
  const [ready, setReady] = useState(() => loaded(list)), [mode, setMode] = useState<Mode>(null), [idle, setIdle] = useState(0), [auto, setAuto] = useState(false), [word, setWord] = useState(0);
  const friend = friendOf(rides);
  const st = useRef({ S, H: F, w, air, at: -1, left: new Set<number>(), done: null as (() => void) | null, auto: false, fast: trips === 2 ? 1.5 : rides < 8 ? 1 : 1.15, x: 0, cam: 0, roll: 0, taken: 0, stroke: 0, whole: 0, px: friend.x - 260, pv: 0, run: 0, rests: false, dip: 0, dipV: 0, tilt: 0, move: null as null | { a: number; cam: number; b: number; gone: number; ms: number; near?: () => void; done: () => void } });
  Object.assign(st.current, { S, H: F, w, air });
  const groups = useRef<(HTMLDivElement | null)[]>([]), vanEl = useRef<HTMLDivElement>(null), far = useRef<HTMLDivElement>(null), ground = useRef<HTMLDivElement>(null), sky = useRef<HTMLDivElement>(null), lane = useRef<HTMLDivElement>(null), near = useRef<HTMLDivElement>(null), pal = useRef<HTMLDivElement>(null), spin = useRef<number[]>([]);
  const end = useRef(onDone);
  end.current = onDone;
  const gone = useRef(false), finish = () => { if (!gone.current) { gone.current = true; end.current(); } };
  const hurry = () => { if (!st.current.auto) { st.current.auto = true; st.current.fast = Math.max(st.current.fast, 1.7); setAuto(true); } };

  useEffect(() => {
    let live = true;
    const go = () => { if (live) setReady(true); }, t = window.setTimeout(go, 2600);
    void preload(list).then(go);
    return () => { live = false; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ── the frame: the van and the country ── */
  useEffect(() => {
    if (!ready || !S) return;
    let raf = 0, was = performance.now(), dust = 0;
    const wheels = Array.from(vanEl.current!.querySelectorAll<HTMLElement>(".tn-van__wheel")), bodies = Array.from(vanEl.current!.querySelectorAll<HTMLElement>(".tn-van__body"));
    const sails = groups.current.map((g) => g?.querySelector<HTMLElement>(".tn-rd-sails") ?? null), turn = groups.current.map(() => 0);
    const strips = (el: HTMLDivElement | null, x: number, width: number) => { if (!el) return; const k = el.children, o = ((x % width) + width) % width; for (let i = 0; i < k.length; i++) { const e = k[i] as HTMLElement, l = i * width - o; e.style.transform = `translate3d(${l.toFixed(2)}px,0,0)`; e.style.visibility = l > st.current.w || l + width < 0 ? "hidden" : "visible"; } };
    const frame = (now: number) => {
      // taken off the page already, its clean-up comes a frame later
      if (!vanEl.current) return;
      raf = requestAnimationFrame(frame);
      const c = st.current, dt = Math.min(0.05, (now - was) / 1000), m = c.move, x0 = c.x;
      was = now;
      if (m) {
        // counted by frames: after a hitch it goes on, it does not jump
        m.gone += dt * 1000;
        const t = clamp01(m.gone / m.ms);
        const e = (k: number) => (m.cam === m.a ? ease(k) : 1 - (1 - k) ** 2.1);
        c.x = m.a + (m.b - m.a) * e(t);
        c.cam = m.cam + (m.b - m.cam) * (m.cam === m.a ? ease(clamp01((t - 0.07) / 0.93)) : ease(t));
        if (m.near && m.gone > m.ms - 330) { m.near(); m.near = undefined; }
        if (t === 1) { c.move = null; m.done(); }
      }
      const v = (c.x - x0) / Math.max(dt, 0.001), u = c.S;
      // the body sits on springs: it leans back when starting, forward when braking, and dips under every crate
      c.dipV += (-c.dip * 420 - c.dipV * 17) * dt; c.dip += c.dipV * dt;
      const wish = Math.max(-1.5, Math.min(1.5, ((v - c.roll) / Math.max(dt, 0.001)) * 0.0009));
      c.roll = v; c.tilt += (wish - c.tilt) * Math.min(1, dt * 11);
      const fast = Math.min(1, v / 500), bob = Math.sin(now / 47) * fast * 0.9 + (v < 1 ? Math.sin(now / 36) * 0.22 : 0), deg = ((c.x / (55.8 * vs)) * 180) / Math.PI;
      const left = (c.x - c.cam) * u + c.w / 2 - ((box.w - (tail ? trailerLeft(tail) : 0)) / 2) * vs * u;
      vanEl.current!.style.transform = `translate3d(${left.toFixed(2)}px,0,0)`;
      for (const b of bodies) b.style.transform = `translate3d(0,${((c.dip + bob) * u).toFixed(2)}px,0) rotate(${(-c.tilt).toFixed(3)}deg)`;
      for (const q of wheels) q.style.transform = `rotate(${deg.toFixed(1)}deg)`;
      strips(far.current, c.cam * 0.22 * u, 1024 * u);
      strips(ground.current, c.cam * u, 1024 * u);
      strips(lane.current, c.cam * u, 1024 * u);
      strips(near.current, c.cam * 1.32 * u, 1024 * u);
      sky.current!.style.transform = `translate3d(${(-c.cam * 0.07 * u).toFixed(2)}px,0,0)`;
      groups.current.forEach((g, i) => {
        if (!g) return;
        const off = (i * GAP - c.cam) * u, seen = Math.abs(off) < c.w / 2 + (GROUP / 2) * u;
        g.style.transform = `translate3d(${(off + c.w / 2 - (GROUP / 2) * u).toFixed(2)}px,0,0)`;
        if ((g.style.visibility !== "hidden") !== seen) g.style.visibility = seen ? "visible" : "hidden";
        const s = sails[i];
        if (s && seen) { spin.current[i] = (spin.current[i] ?? 34) + ((c.at === i ? 150 : 34) - (spin.current[i] ?? 34)) * Math.min(1, dt * 3); turn[i] += spin.current[i] * dt; s.style.transform = `rotate(${turn[i].toFixed(2)}deg)`; }
      });
      const p = pal.current;
      if (p) {
        const strip = p.firstElementChild as HTMLElement;
        let frame = 0;
        if (friend.rest) {
          // runs after the van, falls behind when it starts, catches up when it stops
          const was = c.px;
          c.px = Math.max(c.cam - 138, c.px + (c.x + friend.x * (1 - fast * 0.55) - c.px) * Math.min(1, dt * 9));
          c.pv = (c.px - was) / Math.max(dt, 0.001); c.run += Math.abs(c.px - was);
          const rests = Math.abs(c.pv) < 34;
          if (rests !== c.rests) { c.rests = rests; p.classList.toggle("rests", rests); if (rests) move(p.lastElementChild, SQUASH, 320); }
          frame = Math.floor(c.run / 34) % 4;
          p.style.transform = `translate3d(${((c.px - c.cam) * u + c.w / 2).toFixed(2)}px,0,0)`;
        } else {
          // the swallow: crosses the sky in waves, a few strokes and a glide, comes again from behind
          const a = ((now / 4600 + 0.3) % 1), beat = (now / 78) % 19, wave = a * Math.PI * 3, dx = a * 620 - 310;
          frame = beat < 12 ? [0, 1, 2, 1][Math.floor(beat) % 4] : 3;
          p.style.transform = `translate3d(${(dx * Math.max(u, c.w / 520) + c.w / 2).toFixed(2)}px,${(-Math.sin(wave) * 34 * u).toFixed(2)}px,0) rotate(${(-Math.cos(wave) * 11).toFixed(1)}deg)`;
        }
        strip.style.transform = `translate3d(${-25 * frame}%,0,0)`;
      }
      if (v > 130 && now - dust > 75) {
        dust = now;
        const px = left + box.wheels[0][0] * vs * u - 16 * u, py = c.H - (FOOT + 3) * u;
        stage.burst({ x: px, y: py }, { n: 2, colors: ["radial-gradient(closest-side, rgba(244,220,178,0.9), rgba(240,212,166,0))"], size: 26 * u, spread: 20 * u, up: 13 * u, fall: -6 * u, ms: 420 });
      }
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, S > 0]);

  /* ── the ride ── */
  const q = (sel: string, i = st.current.at) => groups.current[i]?.querySelector<HTMLElement>(sel) ?? null;
  const placeOf = (c: Crate | "flour" | "bran"): HTMLElement | null => {
    const v = vanEl.current!;
    if (c === "flour" || c === "bran") return v.querySelector(`[data-sack="${c === "flour" ? 0 : 1}"]`);
    if (canIn && isDairy(c) && van.some((g) => g.includes(c))) return v.querySelector("[data-can]");
    return v.querySelector(`[data-place="${places.indexOf(c)}"]`);
  };
  /** Crates jump out of the mill's door, the churn, the wagon onto the stall. */
  const setOut = (i: number) => {
    const c = st.current, g = groups.current[i], all = g ? Array.from(g.querySelectorAll<HTMLElement>("[data-crate]")) : [], yard = stops[i - 1].yard, [fx, fy] = FROM[yard], n = all.length, size = crateSize(n, c.air, yard);
    all.forEach((el, k) => {
      const dx = (fx - shelfX(k, n, size)) * c.S, dy = -(fy + c.air - TOP) * c.S;
      el.classList.add("out");
      move(el, [{ transform: `translate(${dx}px, ${dy}px) scale(0.2)`, opacity: 0 }, { transform: `translate(${dx * 0.5}px, ${dy - 46 * c.S}px) scale(0.8)`, opacity: 1, offset: 0.45 }, { transform: "scale(1.12, 0.84)", offset: 0.78 }, { transform: "scale(0.96, 1.06)", offset: 0.9 }, { transform: "none" }], 460, { delay: k * 65, easing: "linear" });
      stage.after(k * 65 + 340, () => sfx("put", k, 0.5));
    });
  };
  /** All of it in one stroke of the finger: everybody is pleased. */
  const inOne = (byHand: boolean) => { const c = st.current; c.whole = byHand && (c.whole === 0 || c.whole === c.stroke) ? c.stroke : -1; return c.left.size === 0 && c.whole > 0; };
  const hurrah = (at: { x: number; y: number }) => {
    const c = st.current;
    c.dipV -= 150; sfx("sun", 0, 0.8);
    stage.burst(at, { n: 12, colors: [STAR], size: 25 * c.S, spread: 110 * c.S, up: 92 * c.S, fall: 52 * c.S, ms: 720 });
    move(pal.current?.lastElementChild, HOP, 420);
  };
  const take = (k: number, byHand = false) => {
    const c = st.current, s = stops[c.at - 1], item = s?.crates[k], el = q(`[data-crate="${k}"]`);
    if (!item || !el || !c.left.delete(k)) return;
    const pic = el.querySelector(":scope > img"), to = placeOf(item.crate), tile = el.querySelector(".tag img"), seller = q("[data-seller]"), nth = c.taken++, last = c.left.size === 0, whole = inOne(byHand) && s.crates.length > 1;
    sfx("lift", nth, 0.7);
    void stage.fly({ pic, from: stage.at(pic), to: stage.at(to), ms: 350 / Math.min(1.25, c.fast), arc: 64 * c.S, spin: k % 2 ? 7 : -7 }).then(() => {
      to?.classList.add("have");
      move(to, SQUASH, 340);
      c.dipV += 62;
      sfx("crate", nth);
      const at = stage.at(to);
      stage.burst({ x: at.x, y: at.y + (at.size ?? 30) * 0.4 }, { n: 6, colors: ["#fff3c9", "#ffd773", "#f2c48a"], size: 5 * c.S, spread: 30 * c.S, up: 18 * c.S, fall: 20 * c.S, ms: 380 });
      if (whole) { const b = stage.at(vanEl.current!.querySelector(".tn-van__body")); hurrah({ x: b.x - 30 * c.S, y: b.y }); }
      if (last) { const d = c.done; c.done = null; setMode(null); stage.after(70 / c.fast, () => d?.()); }
    });
    for (let i = 0; i < item.price; i++) {
      const a = stage.at(tile), b = stage.at(seller);
      void stage.fly({ pic: tile, from: a, to: { x: b.x + 6 * c.S, y: b.y + 40 * c.S, size: 20 * c.S }, ms: 430, delay: 40 + i * 70, arc: 44 * c.S, spin: 200 }).then(() => { sfx("tile", i, 0.7); seller?.classList.add("paid"); move(seller, HOP, 300); });
    }
    el.classList.add("gone");
    q(`[data-glow="${k}"]`)?.classList.add("gone");
  };
  const fill = (g: HTMLElement | null) => {
    const churn = g?.querySelector(".tn-rd-churn"), c = st.current, at = stage.at(churn);
    g?.classList.add("flows");
    stage.after(280, () => {
      churn?.classList.add("full"); move(churn, SQUASH, 320);
      stage.burst({ x: at.x, y: at.y - 28 * c.S }, { n: 11, colors: ["#ffffff", "#fffaf0", "#e9f4ff"], size: 8 * c.S, spread: 36 * c.S, up: 44 * c.S, fall: 40 * c.S, ms: 520 });
    });
    stage.after(1500, () => g?.classList.remove("flows"));
  };
  const feed = (k: number, byHand = false) => {
    const c = st.current, el = groups.current[c.at]?.querySelectorAll<HTMLElement>(".tn-rd-cow")[k];
    if (!el || !c.left.delete(k)) return;
    const whole = inOne(byHand), fed = 3 - c.left.size, at = stage.at(el), cow = (m: string) => { el.dataset.m = m; };
    cow("half"); sfx("moo", k);
    stage.burst({ x: at.x + 22 * c.S, y: at.y + 36 * c.S }, { n: 9, colors: ["#e9a83c", "#f6c766", "#c97f22"], size: 6 * c.S, spread: 30 * c.S, up: 34 * c.S, fall: 24 * c.S, ms: 460 });
    stage.after(85, () => cow("eats"));
    stage.after(620, () => {
      cow("glad"); move(el, SQUASH, 300);
      stage.burst({ x: at.x + 18 * c.S, y: at.y - 34 * c.S }, { n: 3, colors: [HEART], size: 22 * c.S, spread: 26 * c.S, up: 40 * c.S, fall: -26 * c.S, ms: 760 });
      if (whole && fed === 3) hurrah(stage.at(groups.current[c.at]?.querySelectorAll(".tn-rd-cow")[1]));
    });
    const pipe = q(".tn-rd-pipe .milk");
    stage.after(260, () => { if (pipe) pipe.style.strokeDashoffset = String([1, 0.5, 0.3, 0][fed]); sfx("milk", k, 0.7); if (fed === 3) fill(groups.current[c.at]); });
    if (!c.left.size) { const d = c.done; c.done = null; setMode(null); stage.after(720, () => d?.()); }
  };
  // a tap on the van, not on a crate behind it: it does the rest by itself
  const tap = useRef({ x: 0, y: 0, on: false, hit: false });
  /** Everything along the road answers a tap. */
  const poke = (x: number, y: number) => {
    const c = st.current, i = groups.current.findIndex((g, k) => g && g.style.visibility === "visible" && Math.abs((k * GAP - c.cam) * c.S - (x - (root.current?.getBoundingClientRect().left ?? 0) - c.w / 2)) < (GAP / 2) * c.S);
    const over = (el: Element | null | undefined) => { const r = el?.getBoundingClientRect(); return !!r && x > r.left && x < r.right && y > r.top && y < r.bottom; };
    const own = pal.current && over(pal.current) ? pal.current : null, el = own ?? Array.from(root.current?.querySelectorAll<HTMLElement>(".tn-rd-sky [data-toy]") ?? []).find(over) ?? Array.from(groups.current[i]?.querySelectorAll<HTMLElement>("[data-toy]") ?? []).reverse().find(over);
    if (!el) return;
    const toy = own ? friend.rest ?? "bird" : el.dataset.toy!, at = stage.at(el), puff = (colors: string[], dy: number) => stage.burst({ x: at.x, y: at.y + dy * c.S }, { n: 9, colors, size: 9 * c.S, spread: 60 * c.S, up: 52 * c.S, fall: 46 * c.S, ms: 620 });
    if (toy === "seller") { move(el, NOD, 380); el.classList.add("paid"); return sfx("tick", 2); }
    if (toy === "cow" || toy === "calf" || toy === "cow-lies") { move(own ? el.lastElementChild : el, HOP, 420); stage.burst({ x: at.x, y: at.y - 24 * c.S }, { n: 2, colors: [HEART], size: 21 * c.S, spread: 20 * c.S, up: 36 * c.S, fall: -24 * c.S, ms: 720 }); return sfx("moo", toy === "cow" ? 0 : 3, 0.8); }
    if (toy === "bird") { c.dipV -= 1; stage.burst(at, { n: 5, colors: ["#fff", "#cfe4ff"], size: 8 * c.S, spread: 34 * c.S, up: 26 * c.S, fall: 30 * c.S }); return sfx("string", 5, 0.7); }
    if (toy === "dog-sits" || toy === "hen" || toy === "balloon") { move(own ? el.lastElementChild : el, HOP, 440); return sfx("lift", toy === "hen" ? 5 : 2); }
    if (toy === "mill") { spin.current[i] = 760; puff(["#fff", "#fff3d6"], 30); return sfx("sails"); }
    if (toy === "engine") { move(el, HOP, 380); puff(["#fff", "#eef3f7"], -40); return sfx("train"); }
    if (toy === "tree" || toy === "garden") { move(el, [{ transform: "none" }, { transform: "rotate(-1.6deg) scale(1.01, 0.99)" }, { transform: "rotate(1.3deg)" }, { transform: "rotate(-0.7deg)" }, { transform: "none" }], 480); puff(["#ff9fc0", "#fff", "#8fd04f"], -20); return sfx("leaf"); }
    move(el, [{ transform: "none" }, { transform: "scale(1.025, 0.965)", offset: 0.3 }, { transform: "scale(0.988, 1.02)", offset: 0.65 }, { transform: "none" }], 340);
    sfx(toy === "farm" ? "moo" : toy === "churn" ? "milk" : "string", 1, 0.7);
  };
  const sweep = useSweep({
    on: mode !== null, idle: auto ? 40 : idle, step: auto ? 85 : 170, pad: 2, early: true,
    targets: () => { const c = st.current, g = groups.current[c.at]; return g && mode ? Array.from(c.left).sort((a, b) => a - b).map((id) => ({ id, el: g.querySelector(mode === "cows" ? `[data-cow="${id}"]` : `[data-crate="${id}"] .hit`)! })).filter((t) => t.el) : []; },
    onHit: (id, byHand) => { if (byHand) { tap.current.on = false; tap.current.hit = true; } if (mode === "cows") feed(id, byHand); else take(id, byHand); },
  });
  useEffect(() => {
    if (!ready || !st.current.S) return;
    let live = true;
    const c = st.current, wait = (ms: number) => stage.wait(ms / c.fast), patience = rides < 2 ? 4200 : rides < 5 ? 2400 : 1700;
    const drive = (i: number, near?: () => void) => new Promise<void>((done) => {
      c.at = i; sfx("engine");
      c.move = { a: c.x, cam: c.cam, b: i * GAP, gone: 0, ms: (c.x === c.cam ? 880 : 1080) / c.fast, near, done };
    });
    const ask = (m: Mode, n: number) => new Promise<void>((done) => {
      c.left = new Set(Array.from({ length: n }, (_, k) => k)); c.done = done; c.taken = m === "crates" ? c.taken : 0; c.whole = 0;
      if (m === "crates") groups.current[c.at]?.classList.add("here");
      setIdle(patience); setMode(m);
    });
    const farm = async (hand: boolean, i: number) => {
      const g = groups.current[i]!, cows = Array.from(g.querySelectorAll<HTMLElement>(".tn-rd-cow")), pipe = g.querySelector<HTMLElement>(".tn-rd-pipe .milk"), bran = g.querySelector<HTMLElement>(".tn-rd-bran"), sack = vanEl.current!.querySelector<HTMLElement>('[data-sack="1"]'), a = stage.at(sack), b = stage.at(bran);
      // the sack of bran goes from the roof along the trough
      if (sack?.classList.contains("have")) {
        sack.classList.remove("have");
        const s = a.size ?? 30;
        void stage.fly({ pic: sack.querySelector("img"), from: a, to: { x: b.x - 60 * c.S, y: b.y - 24 * c.S, size: s * 1.25 }, ms: 330, arc: 30 * c.S });
        await stage.wait(330);
        if (!live) return;
        void stage.fly({ pic: sack.querySelector("img"), from: { x: b.x - 60 * c.S, y: b.y - 24 * c.S, size: s * 1.25 }, to: { x: b.x + 80 * c.S, y: b.y - 24 * c.S, size: s * 1.2 }, ms: 330, arc: 0, spin: 100, fade: true });
        sfx("strew");
      }
      bran?.classList.add("full");
      await stage.wait(240);
      if (!live) return;
      if (hand) { await ask("cows", 3); if (!live) return; setWord((n) => n + 1); } else {
        cows.forEach((el, k) => stage.after(k * 70, () => { el.dataset.m = "eats"; stage.after(560, () => { el.dataset.m = "glad"; }); }));
        if (pipe) pipe.style.strokeDashoffset = "0";
        fill(g);
        sfx("moo", 1, 0.7); sfx("milk");
        await wait(260);
      }
      g.querySelector(".tn-rd-churn")?.classList.add("works");
      setOut(i);
    };
    void (async () => {
      for (let i = 1; i <= stops.length && live; i++) {
        const s = stops[i - 1], g = groups.current[i], own = s.yard === "farm";
        await drive(i, () => {
          if (s.yard === "station") { g?.classList.add("train"); sfx("train"); }
          if (s.yard === "mill") sfx("sails");
          if (!own) setOut(i);
        });
        if (!live) return;
        if (own) { await farm(cowsByHand, i); if (!live) return; }
        await stage.wait((s.crates.length * 65 + (own ? 380 : 40)) / c.fast);
        if (!live) return;
        await ask("crates", s.crates.length);
      }
      if (!live) return;
      /* home: everything goes in at the door */
      const i = stops.length + 1, v = vanEl.current!;
      await drive(i);
      if (!live) return;
      const house = groups.current[i]!.querySelector<HTMLElement>(".tn-rd-bakery"), inside = house?.querySelector(".inside"), d = groups.current[i]!.querySelector<HTMLElement>("[data-door]");
      const all = [v.querySelector<HTMLElement>('[data-sack="0"].have'), ...Array.from(v.querySelectorAll<HTMLElement>("[data-place].have, [data-can].have")), d].filter(Boolean) as HTMLElement[], step = Math.min(105, 620 / all.length) / Math.min(1.2, c.fast), to = { ...stage.at(inside), size: 24 * c.S };
      inside?.classList.add("open");
      await Promise.all(all.map((el, k) => stage.wait(k * step).then(() => {
        const pic = el.querySelector("img"), from = stage.at(pic);
        el.classList.remove("have"); el.classList.add("gone"); c.dipV -= 26;
        return stage.fly({ pic, from, to, ms: 440, arc: 84 * c.S, spin: k % 2 ? 16 : -16 });
      }).then(() => { sfx("string", k); move(house, [{ transform: "none" }, { transform: "scale(1.018, 0.978)" }, { transform: "scale(0.993, 1.012)" }, { transform: "none" }], 190); stage.burst(to, { n: 5, colors: ["#fff6da", "#ffe08a", "#ffffff"], size: 6 * c.S, spread: 26 * c.S, up: 24 * c.S, fall: 10 * c.S, ms: 380 }); })));
      if (!live) return;
      sfx("chord");
      move(house, [{ transform: "none" }, { transform: "scale(1.05, 0.92)", offset: 0.2 }, { transform: "scale(0.965, 1.07)", offset: 0.48 }, { transform: "scale(1.015, 0.98)", offset: 0.76 }, { transform: "none" }], 520);
      const at = stage.at(house);
      stage.burst({ x: at.x, y: at.y - 20 * c.S }, { n: 22, colors: ["#ffd84a", "#ff9c33", "#ffffff", "#ff6b57", "#57c7c2"], size: 9 * c.S, spread: 150 * c.S, up: 130 * c.S, fall: 90 * c.S, ms: 760, round: false });
      await stage.wait(330);
      if (!live) return;
      // after them through the door: the kitchen comes next
      const el = root.current!, b = stage.at(inside);
      el.style.transformOrigin = `${b.x}px ${b.y}px`;
      el.classList.add("in");
      move(el, [{ transform: "none" }, { transform: "scale(2.7)" }], 330, { easing: "cubic-bezier(0.55, 0, 0.9, 0.5)", fill: "both" });
      await stage.wait(330);
      if (live) finish();
    })();
    return () => { live = false; c.move = null; c.done = null; stage.clear(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, S > 0]);

  const strip = Array.from({ length: S ? Math.ceil(w / (1024 * S)) + 1 : 0 }, (_, i) => i);
  const palH = (friend.w * SIZE[friend.runs][1]) / SIZE[friend.runs][0];
  const scene = useMemo(() => S > 0 && (
    <>
      <div className="tn-rd-sky" ref={sky}>
        {[0, 1, 2, 3, 4].map((i) => <img key={i} src="/site/app/igra/town/counter/cloud.webp?v=1" alt="" draggable={false} style={{ width: (64 + (i % 3) * 26) * S, left: (24 + i * 190) * S, top: H - (556 + (i % 2) * 62 + (i % 3) * 22) * S }} />)}
        {over > 90 && [0, 1, 2].map((i) => <img key={`h${i}`} src="/site/app/igra/town/counter/cloud.webp?v=1" alt="" draggable={false} style={{ width: (58 + i * 20) * S, left: (36 + [0, 420, 190][i]) * S, top: (20 + i * 12) * S, opacity: 0.75 }} />)}
        {over > 90 && <span className="balloon" data-toy="balloon" style={{ left: 404 * S, top: 30 * S, width: 62 * S, height: 92 * S }}><img src={src("balloon")} alt="" draggable={false} /></span>}
      </div>
      {([["far", far, H - 562 * S, 260], ["meadow", ground, H - 380 * S, 310], ["lane", lane, F - 170 * S, 170]] as const).map(([n, r, top, high]) => (
        <div key={n} ref={r}>{strip.map((i) => <img key={i} className="tn-rd-strip" src={src(n)} alt="" draggable={false} style={{ width: 1024 * S + 1, height: high * S, top }} />)}</div>
      ))}
      {[null, ...stops, null].map((s, i) => (
        <div key={i} className={`tn-rd-group${s ? ` ${s.yard}` : " home"}`} ref={(el) => { groups.current[i] = el; }} style={{ width: GROUP * S, height: h, visibility: "hidden", zIndex: 6 - i }}>
          {s ? <Yardstick stop={s} S={S} H={H} F={F} k={i} grown={yards[s.yard]} next={stops[i]?.yard ?? null} along={friend.rest} /> : <Home S={S} H={H} door={door} />}
        </div>
      ))}
      <div ref={pal} className={`tn-rd-pal${friend.rest ? "" : " bird"}`} style={{ left: (-friend.w / 2) * S, width: friend.w * S, height: palH * S, top: friend.rest ? F - (20 + palH) * S : H - 560 * S }}>
        <span className="strip"><img src={src(friend.runs)} alt="" draggable={false} /></span>
        {friend.rest && <img className="rest" src={src(friend.rest)} alt="" draggable={false} style={{ width: friend.rw! * S, left: ((friend.w - friend.rw!) / 2) * S }} />}
      </div>
      <div ref={near} className="tn-rd-near">{strip.map((i) => <img key={i} className="tn-rd-strip" src={src("near")} alt="" draggable={false} style={{ width: 1024 * S + 1, height: Math.max(150 * S, h - F + 48 * S), top: F - 46 * S }} />)}</div>
    </>
  ), [S, H, F, h, w, stops, yards, door]); // eslint-disable-line react-hooks/exhaustive-deps
  const s0 = vs * S, can = placeAt(seats, 0, s0), can1 = placeAt(seats, 1, s0), cat = placeAt(seats, seats - 1, s0);
  const ride = useMemo(() => S > 0 && (
    <div className="tn-rd-van" ref={vanEl} style={{ top: F - FOOT * S - 391.8 * s0 }}>
      <i className="shade" style={{ top: 372 * s0, left: -6 * s0, width: (box.w + 12) * s0, height: 34 * s0 }} />
      <Van places={seats} scale={s0} trailer={tail} crates={places} sacks={["flour", stops.some((x) => x.yard === "farm") ? "bran" : null]}>
        {canIn && <span className="tn-van__place" data-can style={{ left: (can.x + can1.x) / 2 - can.size * 0.71, top: can.y - can.size * 1.4, width: can.size * 1.42, height: can.size * 1.42 }}><img src="/site/app/igra/town/counter/can.webp?v=1" alt="" draggable={false} style={{ width: "100%", height: "100%" }} /></span>}
        {rule === "cat" && <span className="tn-van__place cat" style={{ left: cat.x - cat.size * 0.56, top: cat.y - cat.size * 0.98, width: cat.size * 1.12, height: cat.size * 1.12 }}><img src="/site/app/igra/town/counter/cat.webp?v=1" alt="" draggable={false} style={{ width: "100%", height: "100%" }} /></span>}
      </Van>
    </div>
    // eslint-disable-next-line react-hooks/exhaustive-deps
  ), [S, F, seats, tail, places, canIn, rule]);
  const here = stops[st.current.at - 1], n = here?.crates.length ?? 1, size = here ? crateSize(n, air, here.yard) : 60, x0 = mode === "cows" ? -140 : shelfX(0, n, size) - 12, x1 = mode === "cows" ? 50 : shelfX(n - 1, n, size) + 12;
  return (
    <div
      ref={root} className={`tn-road ${light}${ready ? " on" : ""}${mode ? ` ask-${mode}` : ""}${auto ? " auto" : ""}`}
      style={{ "--hz": `${Math.max(40, H - 440 * S)}px`, "--s": `${S}px` } as CSSProperties}
      onPointerDown={(e) => {
        const r = vanEl.current?.getBoundingClientRect();
        st.current.stroke++;
        tap.current = { x: e.clientX, y: e.clientY, hit: false, on: !!r && e.clientX > r.left && e.clientX < r.right + 4 && e.clientY > r.top + r.height * 0.22 && e.clientY < r.bottom + 4 };
        sweep.onPointerDown(e);
      }}
      onPointerUp={(e) => { const t = tap.current; if (Math.hypot(e.clientX - t.x, e.clientY - t.y) < 12 && !t.hit) { if (t.on) hurry(); else poke(t.x, t.y); } t.on = false; }}
    >
      {scene}
      {ride}
      <i className="tn-rd-light" />
      <i className="tn-rd-door" />
      {/* «Back»: the van does the rest; once more: it is home */}
      {ready && <Back on={() => { if (!st.current.auto) return hurry(); stage.clear(); st.current.move = null; finish(); }} />}
      {mode && !auto && rides < 2 && (
        <span key={`${mode}${st.current.at}`} className="tn-rd-finger" style={{ left: w / 2 - 12 * S, top: mode === "cows" ? H - 340 * S : F - (TOP + 34) * S, width: 62 * S, height: 62 * S, "--a": `${x0 * S}px`, "--b": `${x1 * S}px` } as CSSProperties}>
          <img src="/site/app/igra/town/counter/glove.webp?v=1" alt="" draggable={false} />
        </span>
      )}
      {word > 0 && <svg key={word} className="tn-rd-word" viewBox="0 0 390 70" style={{ width: 390 * S, top: Math.max(2 * S, H - 652 * S), left: w / 2 - 195 * S }} aria-hidden><text x="195" y="46">{W.cowsFed}</text></svg>}
      <div className="tn-rd-layer" ref={layer} />
    </div>
  );
}

/** The road of the town's present day. Rules stay with the caller: `onDone` → `arrived(town)`. */
export function RoadScreen({ town, onDone }: { town: Town; onDone: () => void }) {
  const d = town.day!, [once] = useState(() => { const p = planOf(d), v = waveOf(d); return { r: roadOf(town), p, seats: seatsOf(v), rule: v.rule }; });
  return <Road stops={once.r.stops} van={once.p.van} trailer={once.p.trailer} seats={once.seats} rule={once.rule} door={d.door} cowsByHand={once.r.cows} yards={town.yards} trips={once.r.trips} light={(["morning", "noon", "gold"] as const)[d.wave]} rides={town.taught.road ?? 0} onDone={onDone} />;
}
/** Every picture of the trip the town is about to make. */
export function roadPicturesOf(town: Town): string[] {
  const d = town.day!, p = planOf(d), v = waveOf(d), r = roadOf(town), tail = r.trips === 2 ? Math.max(2, Math.min(4, p.trailer.length)) : 0;
  return [...roadPictures(r.stops.map((s) => s.yard), seatsOf(v), tail, v.rule, town.taught.road ?? 0), ...r.stops.flatMap((s) => s.crates.map((c) => crateSrc(c.crate))), ...(d.door ? [crateSrc(d.door)] : [])];
}
/** Call it while the counter is open: the pictures of every supplier, of this van and of whatever trailer it may need. */
export const preloadRoad = (seats: number, stops: Yard[] = ["mill", "farm", "garden", "station"], trailer = 0, rule?: Rule, rides = 0) => preload([...roadPictures(stops, seats, trailer, rule, rides), ...[2, 3, 4].flatMap((n) => vanPictures(seats, n)), ...CRATES.map((c) => crateSrc(c))]);
