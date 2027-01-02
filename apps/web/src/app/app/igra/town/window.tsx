/* eslint-disable @next/next/no-img-element */
"use client";

import { useEffect, useState } from "react";
import { FacePic, GoodPic } from "./pics";
import type { Id } from "./types";
import { W } from "./words";

// The round window over the bakery: what is being made there this minute, and who is waiting for it. A touch begins the day.
const K = "/site/app/igra/town/window/";
/** How many pictures a good has, from dough to ready (tools/town-art/window.py). */
const STAGES: Record<Id, number> = { patyr: 4, vatrushka: 4, "bun-crumb": 3, baguette: 3, village: 3, "cr-nutella": 3, "cr-pistachio": 3, "cr-banoffee": 3, norwegian: 3, banana: 3, frambini: 3, borodinsky: 2, cloud: 2, "meringue-roll": 2, tiramisu: 2, "three-choc": 2, "pistachio-dessert": 2, "san-sebastian": 2 };
export function Window({ good, who, onGo }: { good: Id; who: number; onGo: () => void }) {
  const n = STAGES[good] ?? 0, src = (i: number) => `${K}${good}-${i + 1}.webp?v=1`, [whole, setWhole] = useState("");
  // it comes when all of it is here: half of its pictures would show a cake without its chocolate
  useEffect(() => {
    let dead = false;
    void Promise.all(Array.from({ length: n }, (_, i) => { const im = new Image(); im.src = src(i); return im.decode().catch(() => undefined); })).then(() => { if (!dead) setWhole(good); });
    return () => { dead = true; };
  }, [good, n]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!whole) return null;
  return (
    <button type="button" className="tn-f-window" aria-label={W.bake} onClick={onGo}>
      <span className="glass">
        {n
          ? <span className="make" key={good}>{Array.from({ length: n }, (_, i) => <img key={i} className={i === n - 1 ? "done" : !i ? "" : good === "frambini" || good === "banana" ? "choc" : `mid ${n === 3 ? "only" : `m${i}`}`} src={src(i)} alt="" draggable={false} />)}</span>
          : <span className="steam"><GoodPic id={good} size={74} /></span>}
      </span>
      <span className="guest"><FacePic who={who} glad size={50} /></span>
      <i className="tail" />
    </button>
  );
}
