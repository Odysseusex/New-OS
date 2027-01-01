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
/** The player's level on the emblem of their title (rank/1…12.webp, tools/bake-art/rank.py); past «Легенда» the diamond one. `y`: the
 * middle of the enamel in % of the picture, `s`: the height of two figures. */
const RANK = [[56, 40], [45, 38], [42, 38], [52, 39], [48, 36], [53, 33], [48, 33], [50, 35], [52.500, 34]];
const GEMS = 4; // 9…12.webp: the diamond in four colours, one after another for «Легенда II, III…»
export function Badge({ level, size = 44, metal }: { level: number; size?: number; metal?: number }) {
  const id = `n${useId().replace(/:/g, "")}`, i = metal ?? titleNo(level), last = RANK.length - 1, [y, h] = RANK[Math.min(last, i)], s = h * (level > 99 ? 0.8 : level < 10 ? 1.14 : 1), at = { x: 50, y: y + s * 0.345, fontSize: s };
  return (
    <span className="hx-badge" style={{ width: size, height: size }} role="img" aria-label={`Уровень ${level}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/site/app/igra/rank/${i < last ? i + 1 : last + 1 + ((i - last) % GEMS)}.webp?v=1`} alt="" draggable={false} />
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset=".35" stopColor="#fff" /><stop offset=".95" stopColor="#ffdf9a" /></linearGradient></defs>
        <text {...at} y={at.y + s * 0.045} fill="#2a0f04" stroke="#2a0f04" strokeWidth={s * (size > 80 ? 0.15 : 0.2)}>{level}</text>
        <text {...at} fill={`url(#${id})`}>{level}</text>
      </svg>
    </span>
  );
}
