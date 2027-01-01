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
/** The player's level as in Clash Royale (the owner's word, 01.01.2027), in the bakery's way: a ten-pointed star baked of biscuit, the title's
 * colour is its icing, and a heavy white number with a dark rim. The figures are drawn here. «Легенда» and above: chocolate, a golden number. */
const ICING = [["#f2b27a", "#c26c35"], ["#8fd0f5", "#3b86cf"], ["#ffd24d", "#f2960f"], ["#ff8f86", "#dc3b3b"], ["#6fa6ff", "#2b5be0"], ["#c79bff", "#7f3fe0"], ["#5fe3b0", "#129a6c"], ["#6a5560", "#21161b"]];
/** Width and outline of 0…9, 80 high. */
const FIGURES: [number, string][] = [
  [58, "M14 2L46 0L58 12L59 68L47 80L12 80L1 69L0 14ZM23 22L23 59L36 59L35 21Z"], [40, "M0 13L19 0L38 0L40 80L14 80L14 29L3 33Z"], [58, "M2 5L44 0L57 12L56 37L34 56L58 55L58 80L1 80L0 58L31 33L31 24L4 30Z"],
  [57, "M3 4L44 0L55 11L54 32L47 39L57 47L57 68L45 80L1 80L2 57L32 57L32 50L14 50L14 31L31 30L31 23L3 27Z"], [62, "M22 0L51 0L51 41L62 41L62 62L51 62L51 80L26 80L26 63L0 63L0 43ZM27 21L18 43L27 43Z"],
  [58, "M4 1L54 0L53 23L28 24L28 30L46 29L57 40L58 68L45 80L1 80L2 57L32 57L32 51L4 52Z"], [58, "M14 2L51 0L51 21L26 23L26 30L46 29L57 40L58 69L46 80L12 80L1 69L1 14ZM24 46L24 61L35 61L35 46Z"],
  [57, "M1 2L57 0L57 24L39 80L11 80L29 26L2 28Z"], [58, "M14 1L45 0L56 10L55 32L49 39L57 47L58 69L47 80L12 80L1 69L2 47L9 39L3 32L3 11ZM24 17L24 30L35 30L35 17ZM23 49L23 62L36 62L36 49Z"],
  [58, "M45 78L8 80L8 59L33 57L33 50L13 51L2 40L1 11L13 0L47 0L58 11L58 66ZM35 34L35 19L24 19L24 34Z"],
];
const star = (out: number, into: number, y: number) =>
  `M${Array.from({ length: 20 }, (_, i) => { const t = (i / 10) * Math.PI, r = i % 2 ? into : out; return `${(50 + r * Math.sin(t)).toFixed(1)} ${(y - r * Math.cos(t)).toFixed(1)}`; }).join("L")}Z`;
const BISCUIT = star(46, 37, 47.5), SIDE = star(46, 37, 52.5), TOP = star(38, 30, 47), DIP = star(38, 30, 48.8);
export function Badge({ level, size = 44, metal }: { level: number; size?: number; metal?: number }) {
  const id = `n${useId().replace(/:/g, "")}`, i = Math.min(ICING.length - 1, metal ?? titleNo(level)), digits = String(level).split("").map(Number), face = i === ICING.length - 1 ? "#ffd24d" : "#fff";
  const wide = digits.reduce((w, d) => w + FIGURES[d][0] + 5, -5), k = Math.min(0.44, 50 / wide), rim = (size < 60 ? 6.5 : 5.5) / k;
  const at = (dy: number) => `translate(${(50 - (wide * k) / 2).toFixed(2)} ${(46.5 - 40 * k + dy).toFixed(2)}) scale(${k.toFixed(4)})`;
  let x = 0;
  const number = digits.map((d, n) => { const g = <path key={n} transform={`translate(${x} 0)`} d={FIGURES[d][1]} />; x += FIGURES[d][0] + 5; return g; });
  return (
    <svg className="hx-badge" width={size} height={size} viewBox="0 0 100 100" role="img" aria-label={`Уровень ${level}`} strokeLinejoin="round" fillRule="evenodd">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop stopColor={ICING[i][0]} /><stop offset="1" stopColor={ICING[i][1]} /></linearGradient>
        <linearGradient id={`${id}b`} x1="0" y1="0" x2="0" y2="1"><stop stopColor="#ffdd9c" /><stop offset="1" stopColor="#e39540" /></linearGradient>
        <clipPath id={`${id}c`}><path d={TOP} /></clipPath>
      </defs>
      <path d={SIDE} fill="#43200f" stroke="#43200f" strokeWidth="6" />
      <path d={SIDE} fill="#a85c20" />
      <path d={BISCUIT} fill={`url(#${id}b)`} stroke={`url(#${id}b)`} strokeWidth="1.5" />
      <path d={DIP} fill="#8a4512" opacity="0.35" stroke="#8a4512" strokeWidth="4" />
      <path d={TOP} fill={`url(#${id})`} stroke={`url(#${id})`} strokeWidth="4" />
      <path d="M0 0H100V37Q50 50 0 37Z" clipPath={`url(#${id}c)`} fill="#fff" opacity="0.22" />
      <g fill="#1c1018" stroke="#1c1018" strokeWidth={rim}><g transform={at(3)}>{number}</g><g transform={at(0)}>{number}</g></g>
      <g transform={at(0)} fill={face} stroke={face} strokeWidth="3">{number}</g>
    </svg>
  );
}
