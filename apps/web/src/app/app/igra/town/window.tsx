"use client";

import { FacePic, GoodPic } from "./pics";
import type { Id } from "./types";
import { W } from "./words";

// The round window over the bakery: what is being made there this minute, and who is waiting for it. A touch begins the day.
const K = "/site/app/igra/town/kitchen/";
export function Window({ good, who, onGo }: { good: Id; who: number; onGo: () => void }) {
  return (
    <button type="button" className="tn-f-window" aria-label={W.bake} onClick={onGo}>
      <span className="glass">
        {/* eslint-disable @next/next/no-img-element */}
        {good === "frambini"
          ? <span className="pour"><img src={`${K}frambini-white.webp`} alt="" draggable={false} /><img className="choc" src={`${K}frambini-smooth.webp`} alt="" draggable={false} /><img className="done" src={`${K}frambini-done.webp`} alt="" draggable={false} /></span>
          : <span className="steam"><GoodPic id={good} size={74} /></span>}
        {/* eslint-enable @next/next/no-img-element */}
      </span>
      <span className="guest"><FacePic who={who} glad size={50} /></span>
      <i className="tail" />
    </button>
  );
}
