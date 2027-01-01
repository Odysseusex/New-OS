"use client";

import { useEffect, useId, useState } from "react";
import "./bits.css";
import { titleNo } from "./m3/progress";

// Small things every screen of the game shares.
export const Ear = ({ size = 22 }: { size?: number }) => (
  // eslint-disable-next-line @next/next/no-img-element
  <img className="hx-ear" src="/site/app/igra/goods/ear.webp?v=1" width={size} height={size} alt="" draggable={false} />
);
/** How far one has come; the part just won runs in after the rest. */
export function Bar({ from, to = from, need, gold = false }: { from: number; to?: number; need: number; gold?: boolean }) {
  const b = Math.min(1, to / need), [full, setFull] = useState(false), a = full ? b : Math.min(1, from / need);
  useEffect(() => {
    setFull(false);
    if (to <= from) return;
    const t = window.setTimeout(() => setFull(true), 1750);
    return () => clearTimeout(t);
  }, [from, to]);
  return (
    <span className={`hx-bar${gold ? " gold" : ""}`}>
      {b > Math.min(1, from / need) && <i className="new" style={{ width: `${b * 100}%` }} />}
      <i style={{ width: `${a * 100}%` }} />
    </span>
  );
}

/** The player's level: a baker's hat in the colour of the title with the number on it, flat and plain. Before it the owner threw out shields with
 * wings, a flat scalloped badge and a puffy star like Clash Royale's («напыщенный»). Not a picture of a cake: one would take it for a gift.
 * «Легенда» and above: chocolate with gold. */
const TONES = ["#b5784a", "#4b84b8", "#e58a17", "#d64f48", "#3d6ddb", "#8556d2", "#1a9a70", "#2e211c"];
const HAT = "M23 91V66C10 65 2 57 2 45C2 31 14 22 28 25C32 12 41 5 50 5C59 5 68 12 72 25C86 22 98 31 98 45C98 57 90 65 77 66V91Q77 96 72 96H28Q23 96 23 91Z";
export function Badge({ level, size = 44, metal }: { level: number; size?: number; metal?: number }) {
  const i = Math.min(TONES.length - 1, metal ?? titleNo(level)), ink = i === TONES.length - 1 ? "#ffd27a" : "#fff", s = level > 99 ? 36 : 46;
  return (
    <svg className="hx-badge" width={size} height={size} viewBox="0 0 100 100" role="img" aria-label={`Уровень ${level}`}>
      <g fill={TONES[i]} stroke="#fff" strokeWidth={size > 80 ? 7 : 0} strokeLinejoin="round" paintOrder="stroke"><path d={HAT} /></g>
      <path d="M23 80H77" stroke={ink} strokeOpacity="0.6" strokeWidth="4.5" />
      <text x="49.5" y={48 + s * 0.353} fontSize={s} fill={ink}>{level}</text>
    </svg>
  );
}
