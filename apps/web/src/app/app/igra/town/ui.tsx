/* eslint-disable @next/next/no-img-element */
"use client";

import { useEffect, useRef, type CSSProperties, type ReactNode, type RefObject } from "react";
import { spriteOf } from "./catalog";
import type { TownMapHandle } from "./map";
import { ROOT, art } from "./textures";
import type { Home, Id } from "./types";

// Small things the frame is built of.

/** An icon of the frame (tools/town-art/frame_icons.py). */
export const Icon = ({ n, size, className }: { n: string; size: number; className?: string }) => <img className={`tn-f-ic${className ? ` ${className}` : ""}`} src={`${ROOT}frame/${n}.webp?v=1`} width={size} height={size} alt="" draggable={false} />;
/** A picture of the day's screens. */
export const CounterPic = ({ n, size, className }: { n: string; size: number; className?: string }) => <img className={`tn-f-ic${className ? ` ${className}` : ""}`} src={`${ROOT}counter/${n}.webp?v=1`} width={size} height={size} alt="" draggable={false} />;
/** How full the box of tiles looks. */
export const boxPic = (tokens: number) => (tokens < 1 ? "box" : tokens < 60 ? "box-1" : tokens < 300 ? "box-2" : "box-3");
/** A number of lunches in quarters, as it is read. */
export const lunchText = (q: number) => `${q >= 4 || !q ? Math.floor(q / 4) : ""}${["", "¼", "½", "¾"][q % 4]}`;
/** A thing of the map as a DOM picture, whole inside its square. `shade`: not reached yet. */
export function ArtPic({ n, size, shade }: { n: string; size: number; shade?: boolean }) {
  const s = art[n];
  if (!s) return <span className="tn-f-art" style={{ width: size, height: size }} />;
  const k = Math.min(size / s.w, size / s.h), style: CSSProperties = { width: s.w * k, height: s.h * k };
  // a cell of a sheet: the whole file, shifted
  return <span className={`tn-f-art${shade ? " shade" : ""}`} style={{ width: size, height: size }}>{s.x === undefined ? <img src={ROOT + s.file} style={style} alt="" draggable={false} loading="lazy" /> : <span className="cell" style={style}><img src={ROOT + s.file} style={{ transform: `scale(${k}) translate(${-s.x}px, ${-(s.y ?? 0)}px)` }} alt="" draggable={false} loading="lazy" /></span>}</span>;
}
/** A kind (or a home of its look) as it stands on the map. */
export const KindPic = ({ kind, home, homes, size, shade }: { kind: Id; home?: number; homes?: Home[]; size: number; shade?: boolean }) => <ArtPic n={spriteOf({ kind, home }, homes)} size={size} shade={shade} />;
/** Honey tiles. */
export const Price = ({ n, can = true }: { n: number; can?: boolean }) => <span className={`tn-f-price${can ? "" : " no"}`}><CounterPic n="tile" size={20} />{n}</span>;
/** Lunches: whole baskets, the one being eaten fills from below. `fed`, `need` are quarters. */
export function Lunches({ fed, need, size = 30 }: { fed: number; need: number; size?: number }) {
  // many of them are read as a number
  if (need > 24) return <span className="tn-f-lunch sum"><CounterPic n="basket" size={Math.max(24, size)} /><b style={{ fontSize: Math.max(15, size * 0.58) }}>{Math.floor(fed / 4)}<small>/{need / 4}</small></b></span>;
  return <span className="tn-f-lunch">{Array.from({ length: need / 4 }, (_, i) => { const q = Math.max(0, Math.min(4, fed - i * 4)) / 4; return <i key={i} style={{ width: size, height: size }}><CounterPic n="basket" size={size} className="off" />{q > 0 && <span style={{ clipPath: `inset(${(1 - q) * 100}% 0 0 0)` }}><CounterPic n="basket" size={size} /></span>}</i>; })}</span>;
}
/** Keeps its children over a thing of the map (or a cell): moved by the map itself, never by React. */
export function Pinned({ map, id, i, j, up = 0, className = "", children }: { map: RefObject<TownMapHandle>; id?: number; i?: number; j?: number; /** World px above its middle. */ up?: number; className?: string; children: ReactNode }) {
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => map.current?.pin({ el: el.current!, id, i, j, up }), [map, id, i, j, up]);
  return <div ref={el} className={`tn-f-pin ${className}`}>{children}</div>;
}
