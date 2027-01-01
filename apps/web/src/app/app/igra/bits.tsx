"use client";

import { useEffect, useState } from "react";
import "./bits.css";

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

/** The player's level: a soft blue star with its number (the owner's pick from six, 01.01.2027). One shape and one colour for every level, only
 * the number changes. The star is a picture (`tools/bake-art/level-star.js`), the number is drawn over it in the same 228 units. */
export function Badge({ level, size = 44 }: { level: number; size?: number }) {
  const t = { x: 100, textAnchor: "middle" as const, fontSize: level > 999 ? 46 : level > 99 ? 56 : 72 };
  return (
    <span className="hx-badge" style={{ width: size, height: size }} role="img" aria-label={`Уровень ${level}`}>
      <svg viewBox="-14 -10 228 228" aria-hidden>
        <text {...t} y={(level > 99 ? 124 : 128) + 5} fill="#0c3f97" stroke="#0c3f97" strokeWidth={13}>{level}</text>
        <text {...t} y={level > 99 ? 124 : 128} fill="#fff" stroke="#0c3f97" strokeWidth={11} paintOrder="stroke">{level}</text>
      </svg>
    </span>
  );
}
