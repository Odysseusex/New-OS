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
/** The player's level on a shield that changes its metal with the titles. */
const METAL = [["#f2b07a", "#a9572a"], ["#dfe9f2", "#7f93a8"], ["#ffe07a", "#d98a08"], ["#ffb199", "#cf3b1f"], ["#9fe3ff", "#1f7fc4"], ["#d9b3ff", "#7a35c9"], ["#a8f0b8", "#1f9a52"], ["#fff0a0", "#e0480f"]];
export function Badge({ level, size = 44, metal }: { level: number; size?: number; metal?: number }) {
  const [a, b] = METAL[(metal ?? [5, 10, 20, 30, 45, 60, 80].filter((x) => level >= x).length) % METAL.length], id = `bg-${a.slice(1)}`;
  return (
    <span className="hx-badge" style={{ width: size, height: size, fontSize: size * (level > 99 ? 0.32 : 0.42) }}>
      <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden="true">
        <defs><linearGradient id={id} x1=".2" y1="0" x2=".7" y2="1"><stop offset="0" stopColor={a} /><stop offset="1" stopColor={b} /></linearGradient></defs>
        <path d="M32 3l8 5 10-1 3 10 8 6-3 10 2 10-9 5-4 9-10 0-5 5-5-5-10 0-4-9-9-5 2-10-3-10 8-6 3-10 10 1z" fill={`url(#${id})`} stroke="#6b3410" strokeWidth="3" strokeLinejoin="round" />
        <circle cx="32" cy="31" r="18.500" fill="#fff8ea" fillOpacity=".95" stroke="#6b3410" strokeOpacity=".35" strokeWidth="2" />
      </svg>
      <b>{level}</b>
    </span>
  );
}
