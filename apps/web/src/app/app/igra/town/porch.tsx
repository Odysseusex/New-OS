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
  /** What they dream of; nothing = no bubble. */
  dream?: Id;
  or?: Id;
  /** Which of the two is being baked for them. */
  lit?: "dream" | "or";
  /** What they are holding, and how often they have bitten into it. */
  hand?: Id;
  bites?: number;
  candle?: boolean;
  /** Just got it: glows. */
  fed?: boolean;
  /** A thing brought for the town. */
  holds?: ReactNode;
}
export interface Place { x: number; y: number; w: number; h: number; row: 0 | 1 }
export interface PorchPlan { places: Place[]; bust: number; bubble: number; above: boolean; rows: number; rowH: number; rail: number }
/** Where everybody stands: 1 row up to three, two rows from four. */
export function porchPlan(w: number, h: number, top: number, n: number): PorchPlan {
  const rows = n > 3 ? 2 : 1, W0 = Math.min(w, 760), back = rows === 2 ? Math.floor(n / 2) : 0, front = n - back, cols = Math.max(front, back), cw = W0 / cols, rowH = (h - top) / rows;
  const d1 = Math.min(cw * 0.44, rowH * 0.44, 92), side = Math.min(cw * (cols === 2 ? 0.66 : 0.74), rowH * 0.93), d2 = Math.min(cw * 0.46, 92), over = Math.min(cw * 1.02, rowH - d2 * 0.84);
  const above = over > side * 1.04, bust = Math.round(Math.min(above ? over : side, 236)), bubble = Math.round(Math.max(44, above ? d2 : Math.max(d1, 46)));
  const places: Place[] = Array.from({ length: n }, (_, i) => {
    const r = i < back ? 0 : 1, k = r ? i - back : i, count = r ? front : back, gap = count === cols ? cw : Math.min(W0 / count, cw * 1.12);
    const row = rows === 1 ? 1 : (r as 0 | 1);
    return { x: w / 2 + (k - (count - 1) / 2) * gap - cw / 2, y: top + (rows === 1 ? 0 : r * rowH), w: cw, h: rowH, row };
  });
  return { places, bust, bubble, above, rows, rowH, rail: Math.round(Math.min(48, Math.max(18, bust * 0.25))) };
}

const Guest = memo(function Guest({ g, i, place, plan, born, step }: { g: PorchGuest; i: number; place: Place; plan: PorchPlan; born: number; step: number }) {
  const bust = useRef<HTMLSpanElement>(null), bub = useRef<HTMLSpanElement>(null), was = useRef<{ mood: Mood; lit?: string; hand?: Id; bites?: number } | null>(null), root = useRef<HTMLDivElement>(null);
  const { bust: b, bubble: d, above } = plan;
  // they walk up to the door, and only then the bubble opens
  useLayoutEffect(() => {
    if (born < 0) return;
    move(bust.current, [{ transform: "translateY(70%) rotate(-3deg)", opacity: 0 }, { transform: "scale(0.96, 1.08) rotate(1.5deg)", opacity: 1, offset: 0.55 }, { transform: "translateY(2%) scale(1.03, 0.97)", offset: 0.8 }, { transform: "none" }], 520, { delay: born + i * 90 });
    pop(bub.current, born + 430 + i * 90);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    const w = was.current;
    was.current = { mood: g.mood, lit: g.lit, hand: g.hand, bites: g.bites };
    if (!w) return;
    if (g.mood !== w.mood && g.mood !== "wish") move(bust.current, NOD, 460, { delay: step * 110 });
    else if (g.mood !== w.mood) move(bust.current, [{ transform: "none" }, { transform: "scale(1.03, 0.95)" }, { transform: "none" }], 260);
    if (g.lit !== w.lit && g.lit) move(bub.current, SQUASH, 420, { delay: step * 110 });
    if ((g.bites ?? 0) > (w.bites ?? 0)) move(bust.current, [{ transform: "none" }, { transform: "translateY(3%) scale(1.05, 0.95)" }, { transform: "scale(0.98, 1.02)" }, { transform: "none" }], 240);
  }, [g.mood, g.lit, g.hand, g.bites, step]);
  const cx = above ? place.w / 2 : Math.max(0, (place.w - b * 0.78 - d * 0.86) / 2) + b * 0.4, top = place.h - b + (place.row ? b * 0.05 : 0);
  const bx = above ? (g.or ? Math.max(2, place.w / 2 - d * 0.86) : place.w / 2 - d * 0.36) : Math.min(place.w - d - 1, cx + b * 0.3), pill = g.or ? Math.max(30, d * 0.56) : 0, by = above ? Math.max(0, top - d * 0.8) : Math.max(0, Math.min(top + b * 0.02, place.h - d * 0.8 - pill - 5));
  const shown = g.lit === "or" ? g.or : g.dream;
  return (
    <div ref={root} className={`tn-guest ${g.mood}${g.lit ? " lit" : ""}${g.fed ? " fed" : ""}${above ? " above" : ""}`} data-guest={i} style={{ left: place.x, top: place.y, width: place.w, height: place.h, zIndex: place.row * 4 + 1, "--b": `${b}px`, "--d": `${d}px`, "--i": i, "--step": `${step * 110}ms` } as CSSProperties}>
      <span className="tn-halo" style={{ left: cx - b * 0.68, top: top - b * 0.14 }} />
      <span ref={bust} className="tn-bust" style={{ left: cx - b / 2, top }}>
        <i className="breath">
          {(["wish", "glad", "joy"] as Mood[]).map((m) => <img key={m} className={m === g.mood ? "on" : ""} src={faceSrc(g.who, m)} alt="" draggable={false} />)}
        </i>
      </span>
      {g.holds && <span className="tn-holds" style={{ left: cx - b * 0.5, top: top + b * 0.56 }}>{g.holds}</span>}
      {g.hand && <span className={`tn-eaten b${g.bites ?? 0}`} data-hand={i} style={{ left: cx - b * 0.02, top: top + b * 0.5 }}><img src={pieceSrc(g.hand)} width={Math.round(b * 0.46)} height={Math.round(b * 0.46)} alt="" draggable={false} /></span>}
      {shown && (
        <span ref={bub} className={`tn-bubble${g.lit ? " lit" : ""}`} style={{ left: bx, top: by }}>
          <i className="tail" /><i className="disc" />
          {g.or && g.lit === "or" && <em className="gone"><GoodPic id={g.dream!} size={Math.round(d * 0.8)} /></em>}
          <em key={shown} className={g.lit === "or" ? "jump" : ""}><GoodPic id={shown} size={Math.round(d * 0.84)} /></em>
          {g.candle && <Pic n="candle" size={Math.round(d * 0.5)} className="tn-candle" />}
          {g.or && <span className={`tn-or${g.lit ? " off" : ""}`}><b>{W.or}</b><GoodPic id={g.or} size={Math.max(30, Math.round(d * 0.56))} /></span>}
        </span>
      )}
    </div>
  );
}, (a, b) => a.place === b.place && a.plan === b.plan && a.step === b.step && !a.g.holds === !b.g.holds && KEYS.every((k) => a.g[k] === b.g[k]));
const KEYS = ["who", "mood", "dream", "or", "lit", "hand", "bites", "candle", "fed"] as const;


/** `born`: ms before they come (−1 = they stand there already). `steps`: the order in which faces light up just now. */
export function Porch({ w, h, top, light, guests, born = 0, steps, children, areaRef, onPointerDown }: {
  w: number; h: number; top: number; light: Light; guests: PorchGuest[]; born?: number; steps?: number[]; children?: ReactNode; areaRef?: React.Ref<HTMLDivElement>; onPointerDown?: (e: React.PointerEvent) => void;
}) {
  const plan = useMemo(() => porchPlan(w, h, top, guests.length), [w, h, top, guests.length]), size = Math.max(w, h * 1.16), drop = plan.rows === 2 ? top + plan.rowH : 0;
  return (
    <div ref={areaRef} className={`tn-porch ${light}`} style={{ height: h }} onPointerDown={onPointerDown}>
      <img className="tn-square" src={`${ART}/${light === "morning" ? "noon" : light}.webp?v=1`} alt="" draggable={false} style={{ width: size, height: size, left: (w - size) / 2, top: Math.min(0, Math.max(h - size, -size * 0.085)) }} />
      {plan.rows === 2 && <span className="tn-tier" style={{ top: drop - plan.bust * 0.07, "--r": `${Math.max(plan.rail, plan.rowH * 0.21)}px` } as CSSProperties} />}
      {guests.map((g, i) => <Guest key={i} g={g} i={i} place={plan.places[i]} plan={plan} born={born} step={steps ? Math.max(0, steps.indexOf(i)) : 0} />)}
      {children}
    </div>
  );
}
