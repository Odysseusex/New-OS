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

/** The player's level: for now the bare number. Four badges were thrown out by the owner; the next one is put in only after he has picked it
 * from a picture (01.01.2027: «варианты скинь, потом я сам выберу»). */
export function Badge({ level, size = 44 }: { level: number; size?: number; metal?: number }) {
  return <span className={`hx-badge${size > 80 ? " big" : ""}`} style={{ width: size, height: size, fontSize: size * (level > 99 ? 0.44 : 0.56) }} role="img" aria-label={`Уровень ${level}`}>{level}</span>;
}
