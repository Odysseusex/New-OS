/* eslint-disable @next/next/no-img-element */
"use client";

import { memo, useEffect, useLayoutEffect, useMemo, useRef, type CSSProperties, type ReactNode } from "react";
import { GoodPic, goodSrc } from "./pics";
import { NOD, SQUASH, move, pop } from "./stage";
import type { Id } from "./types";
import { W } from "./words";
import "./counter.css";

// The people at the door: the baker's own view over the counter onto the square. Places are fixed by the size of the screen and the number of
// people, never by what stands in the town. The same porch asks, eats and, in the evening, waves.

export const ART = "/site/app/igra/town/counter";
/** A small picture of this lane: sun, cloud, tile, box, hat, cat, can, candle, basket, stand, glove, mat, mallet, heart, plaque… */
export const Pic = ({ n, size, className }: { n: string; size?: number; className?: string }) => <img className={className} src={`${ART}/${n}.webp?v=1`} width={size} height={size} alt="" draggable={false} />;
export const faceSrc = (who: number, mood: Mood) => `/site/app/igra/town/faces/${who}${mood === "wish" ? "" : `-${mood}`}.webp?v=1`;

/** A cake is cut: the guest carries a piece of it. */
const PIECES: Record<Id, string> = { frambini: "frambini-slice", norwegian: "norwegian-slice", "three-choc": "three-choc-slice", banana: "banana-slice" };
export const pieceSrc = (id: Id) => (PIECES[id] ? `/site/app/igra/goods/${PIECES[id]}.webp` : goodSrc(id, 256));

export type Light = "morning" | "noon" | "gold" | "dusk";
export type Mood = "wish" | "glad" | "joy";
export interface PorchGuest {
  who: number;
  mood: Mood;
  /** What they dream of; nothing = no order lies before them. */
  dream?: Id;
  or?: Id;
  /** Which of the two is being baked for them. */
  lit?: "dream" | "or";
  /** What lies on their plate (`plate` = it is still on its way): 0 whole · 1 at the lips · 2, 3 bitten once, twice · 4 laid down again. */
  plate?: 1 | 2 | 3 | 4;
  hand?: Id;
  bites?: number;
  candle?: boolean;
  /** Just got it: light runs out from behind. */
  fed?: boolean;
  /** A thing brought for the town. */
  holds?: ReactNode;
}
export interface Place { /** The middle of the figure, its upper edge. */ x: number; y: number; /** Room from neighbour to neighbour. */ w: number; row: 0 | 1 }
export interface PorchPlan { places: Place[]; bust: number; /** Height of what lies before them. */ order: number; rows: number; /** Where the back counter begins. */ beam: number }
/** The chin is above this part of every figure: what lies on the counter begins here, no face is ever covered. */
const CHIN = 0.7, MOUTH = 0.62;
/** Where everybody stands: 1 row up to three (three on a tall place: one behind two), two rows from four. `line` = the upper edge of the counter before them, `low` = how far down what lies on it may reach. */
export function porchPlan(w: number, top: number, line: number, low: number, n: number): PorchPlan {
  const A = low - top, W0 = Math.min(w, 860), rows = n > 3 || (n === 3 && A > W0 * 0.78) ? 2 : 1, back = rows === 2 ? Math.floor(n / 2) : 0, front = n - back, cols = Math.max(front, back, 1), cw = W0 / cols, most = Math.min(cw * (cols < 3 ? 1 : rows === 1 ? 1.14 : 1.06), 370);
  let d = rows === 2 ? Math.max(40, Math.min(86, A * 0.172)) : Math.max(44, Math.min(96, A * 0.22)), b = 0;
  const fit = () => Math.min(most, rows === 2 ? (A - 2 * d - 5) / (2 * CHIN - 0.08) : (A - d - 2) / (CHIN - 0.03));
  // the counter hides where a figure ends
  for (let k = 0; k < 4; k++) { b = fit(); d = Math.min(d, low - line - 3 + (1 - CHIN) * b, Math.max(40, b * 0.42)); }
  b = fit();
  const spare = Math.max(0, rows === 2 ? A - 2 * d - 5 - b * (2 * CHIN - 0.08) : 0), y1 = low - 2 - d - CHIN * b, y0 = rows === 2 ? y1 + 0.05 * b - 3 - spare * 0.42 - d - CHIN * b : y1;
  const places: Place[] = Array.from({ length: n }, (_, i) => {
    const r = i < back ? 0 : 1, k = r ? i - back : i, count = r ? front : back, gap = count === cols ? cw : Math.min(W0 / count, cw * 1.12);
    return { x: w / 2 + (k - (count - 1) / 2) * gap, y: r ? y1 : y0, w: cw, row: r as 0 | 1 };
  });
  return { places, bust: Math.round(b), order: Math.round(d), rows, beam: y0 + b * 0.94 };
}

const Guest = memo(function Guest({ g, i, place, plan, born, step, wide }: { g: PorchGuest; i: number; place: Place; plan: PorchPlan; born: number; step: number; /** The screen. */ wide: number }) {
  const bust = useRef<HTMLSpanElement>(null), order = useRef<HTMLSpanElement>(null), plate = useRef<HTMLSpanElement>(null), was = useRef<PorchGuest | null>(null);
  const { bust: b, order: d } = plan;
  // they walk up to the door, and only then the order is laid down
  useLayoutEffect(() => {
    if (born < 0) return;
    move(bust.current, [{ transform: "translateY(70%) rotate(-3deg)", opacity: 0 }, { transform: "scale(0.96, 1.08) rotate(1.5deg)", opacity: 1, offset: 0.55 }, { transform: "translateY(2%) scale(1.03, 0.97)", offset: 0.8 }, { transform: "none" }], 520, { delay: born + i * 90 });
    pop(order.current, born + 430 + i * 90);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    const w = was.current;
    was.current = g;
    if (!w) return;
    if (g.mood !== w.mood && g.mood === "glad" && w.mood === "wish") move(bust.current, NOD, 460, { delay: step * 110 });
    else if (g.mood !== w.mood && g.mood === "wish") move(bust.current, [{ transform: "none" }, { transform: "scale(1.03, 0.95)" }, { transform: "none" }], 260);
    if (g.lit !== w.lit) move(order.current, SQUASH, 420, { delay: g.lit ? step * 110 : 0 });
    if (g.plate && !w.plate) pop(plate.current);
    const bite = g.bites ?? 0;
    if (bite > (w.bites ?? 0) && bite > 1 && bite < 4) move(bust.current, [{ transform: "none" }, { transform: "translateY(2%) scale(1.03, 0.965)" }, { transform: "scale(0.985, 1.02)" }, { transform: "none" }], 240);
  }, [g, step]);
  const two = !!g.or && !g.lit, or = Math.max(11, Math.min(19, d * 0.27)), mid = or * 2.15, one = two ? Math.min(d - 4, (place.w - mid - 12) / 2) : d - 6, W = two ? one * 2 + mid + 8 : d + 2;
  const left = Math.max(4, Math.min(wide - W - 4, place.x - W / 2)) - (place.x - b / 2), shown = g.lit === "or" ? g.or : g.dream;
  const size = Math.min(b * 0.5, d * 1.06), pw = Math.min(place.w - 8, d * 1.5, b * 0.82), ph = pw * 0.5, py = CHIN * b + d - ph, held = Math.min(b * 0.36, place.w * 0.3, 74);
  return (
    <div className={`tn-guest ${g.mood}${g.lit ? " lit" : ""}${g.fed ? " fed" : ""}`} data-guest={i} data-land={`${place.x},${place.y + py + ph * 0.62 - size / 2},${size},${place.y + MOUTH * b}`} style={{ left: place.x - b / 2, top: place.y, width: b, height: b, "--b": `${b}px`, "--d": `${d}px`, "--i": i, "--z": place.row * 4 + 1, "--step": `${step * 110}ms` } as CSSProperties}>
      <span className="tn-halo"><i /></span>
      <span ref={bust} className="tn-bust">
        <i className="breath">
          {(["wish", "glad", "joy"] as Mood[]).map((m) => <img key={m} className={m === g.mood ? "on" : ""} src={faceSrc(g.who, m)} alt="" draggable={false} />)}
        </i>
      </span>
      {g.holds && <span className="tn-holds" style={{ left: Math.max(4, place.x - b * 0.5 - held * 0.3) - (place.x - b / 2), top: b * 0.34, width: held, height: held, "--h": (held * 0.84) / 44 } as CSSProperties}><i>{g.holds}</i><Pic n="bow" className="bow" /></span>}
      {g.plate && (
        <span ref={plate} className="tn-plate" style={{ left: (b - pw) / 2, top: py, width: pw, height: ph }}>
          <Pic n={`plate-${g.plate}`} />
          {g.hand && <span className={`tn-eaten b${Math.min(2, Math.max(0, (g.bites ?? 0) - 1))}${g.bites && g.bites < 4 ? " up" : ""}`} data-hand={i} style={{ left: (pw - size) / 2, top: ph * 0.62 - size, width: size, height: size, "--up": `${MOUTH * b - size * 0.06 - (py + ph * 0.62 - size)}px` } as CSSProperties}><img src={pieceSrc(g.hand)} alt="" draggable={false} /></span>}
        </span>
      )}
      {shown && (
        <span ref={order} className={`tn-order${g.lit ? " lit" : ""}`} style={{ left, top: CHIN * b, width: W, height: d }}>
          <i className="tail" style={{ left: b / 2 - left }} /><i className="disc" />
          {g.or && g.lit && <em className="gone"><GoodPic id={g.lit === "or" ? g.dream! : g.or} size={Math.round(one * 0.8)} /></em>}
          <em key={shown}><GoodPic id={shown} size={Math.round(one)} />{g.candle && <Pic n="candle" size={Math.round(d * 0.62)} className="tn-candle" />}</em>
          {two && <><b style={{ width: mid, fontSize: or }}>{W_OR}</b><em><GoodPic id={g.or!} size={Math.round(one)} /></em></>}
        </span>
      )}
    </div>
  );
}, (a, b) => a.place === b.place && a.plan === b.plan && a.step === b.step && !a.g.holds === !b.g.holds && KEYS.every((k) => a.g[k] === b.g[k]));
const KEYS = ["who", "mood", "dream", "or", "lit", "hand", "bites", "candle", "fed", "plate"] as const, W_OR = W.or;


/** `born`: ms before they come (−1 = they stand there already). `steps`: the order in which faces light up just now. `low`: how far below the counter's edge orders and plates may reach. */
export function Porch({ w, h, top, low = h + 20, light, guests, born = 0, steps, children }: {
  w: number; /** The upper edge of the counter before them. */ h: number; top: number; low?: number; light: Light; guests: PorchGuest[]; born?: number; steps?: number[]; children?: ReactNode;
}) {
  const plan = useMemo(() => porchPlan(w, top, h, low, guests.length), [w, h, top, low, guests.length]), H = h + 10, size = Math.max(w, H * 1.16);
  return (
    <div className={`tn-porch ${light}`}>
      <span className="tn-back-of" style={{ height: H, width: w }}><img className="tn-square" src={lightSrc(light)} alt="" draggable={false} style={{ width: size, height: size, left: (w - size) / 2, top: Math.min(0, Math.max(H - size, -size * 0.085)) }} /></span>
      {plan.rows === 2 && <span className="tn-tier" style={{ width: w, top: plan.beam, height: Math.max(0, H - plan.beam), "--r": `${Math.max(26, Math.min(78, (H - plan.beam) / 3.9))}px` } as CSSProperties} />}
      {guests.map((g, i) => <Guest key={i} g={g} i={i} place={plan.places[i]} plan={plan} born={born} step={steps ? Math.max(0, steps.indexOf(i)) : 0} wide={w} />)}
      {children}
    </div>
  );
}
export const lightSrc = (light: Light) => `${ART}/${light === "morning" ? "noon" : light}.webp?v=1`;
