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
/** The player's level: one soft shape, the colour of the title, a clear number. Nothing else (owner, 01.01.2027: shields and emblems look
 * like an old game). «Легенда» and above are black with a golden number. */
const COLORS = [["#c98b5e", "#ab6c40"], ["#7ea3c8", "#567ea8"], ["#f3a53f", "#dc7f14"], ["#ec6a5f", "#c8443e"], ["#4f81f2", "#2f5cd0"], ["#9d70ea", "#7747c8"], ["#2ab889", "#118c66"], ["#35313b", "#16131a"]];
const SHAPE = (() => {
  let d = "";
  for (let i = 0; i < 180; i++) { const t = (i / 90) * Math.PI, r = 45.5 + 2.5 * Math.cos(t * 10); d += `${i ? "L" : "M"}${(50 + r * Math.sin(t)).toFixed(1)} ${(50 - r * Math.cos(t)).toFixed(1)}`; }
  return `${d}Z`;
})();
export function Badge({ level, size = 44, metal }: { level: number; size?: number; metal?: number }) {
  const id = `n${useId().replace(/:/g, "")}`, i = Math.min(COLORS.length - 1, metal ?? titleNo(level)), s = level > 99 ? 35 : 43;
  return (
    <svg className="hx-badge" width={size} height={size} viewBox="0 0 100 100" role="img" aria-label={`Уровень ${level}`}>
      <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop stopColor={COLORS[i][0]} /><stop offset="1" stopColor={COLORS[i][1]} /></linearGradient></defs>
      <path d={SHAPE} fill={`url(#${id})`} stroke="#fff" strokeWidth={size > 80 ? 5 : 0} strokeLinejoin="round" />
      <text x="49.5" y={50 + s * 0.352} fontSize={s} fill={i === COLORS.length - 1 ? "#ffd98a" : "#fff"}>{level}</text>
    </svg>
  );
}
