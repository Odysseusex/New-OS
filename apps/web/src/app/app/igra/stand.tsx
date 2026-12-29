"use client";

import { recipeOf, stageArt, type Bake } from "@/components/game/demo-state";
import "./bake.css";

// The heart of it all: the cake stand with the dessert this customer is baking. The same piece stands on the app's home
// screen, opens with it into the game, and is what everything in the game adds to.

/** `done` shows an earlier step than the state has (while an ingredient is still in the air). */
export function Stand({ bake, done, className = "" }: { bake: Bake | null; done?: number; className?: string }) {
  const r = bake ? recipeOf(bake.id) : null;
  const n = done ?? bake?.done ?? 0;
  const art = r ? stageArt(r, n) : null;
  return (
    <span className={`bk ${className}`} aria-hidden="true">
      <svg className="bk-stand" viewBox="0 0 300 130">
        <defs>
          <linearGradient id="bk-a" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#fffdf8" /><stop offset=".55" stopColor="#f6e6cd" /><stop offset="1" stopColor="#d3b28a" /></linearGradient>
          <radialGradient id="bk-b" cx=".4" cy=".3" r=".8"><stop offset="0" stopColor="#ffffff" /><stop offset=".7" stopColor="#fbf0de" /><stop offset="1" stopColor="#e7cfab" /></radialGradient>
          <radialGradient id="bk-c"><stop offset="0" stopColor="#2a0f02" stopOpacity=".5" /><stop offset="1" stopColor="#2a0f02" stopOpacity="0" /></radialGradient>
        </defs>
        <ellipse cx="150" cy="117" rx="118" ry="13" fill="url(#bk-c)" />
        <path d="M136 52c2 26-4 42-34 50-10 3-12 9-3 11 30 6 72 6 102 0 9-2 7-8-3-11-30-8-36-24-34-50z" fill="url(#bk-a)" />
        <path d="M6 32c4 18 60 34 144 34s140-16 144-34z" fill="url(#bk-a)" />
        <ellipse cx="150" cy="31" rx="146" ry="27" fill="url(#bk-b)" />
        <ellipse cx="150" cy="30" rx="122" ry="20" fill="none" stroke="#d98c4a" strokeWidth="2.500" opacity=".75" />
      </svg>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {r && art && <img key={art} className={`bk-cake bk-${r.art}`} src={art} alt="" draggable={false} />}
    </span>
  );
}
