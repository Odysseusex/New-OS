"use client";

import { useEffect, useRef, useState } from "react";
import { CHAPTER, earsOf, earsTo, earsWord, fmt, giftAt, goodArt, isCake, otherGifts, playRoom, type Road } from "@/components/game/demo-state";
import { Bar, Ear } from "./bits";
import { GiftBox } from "./icons";
import type { Fx } from "./fx";
import { OnTop } from "./m3/level";
import { Panel } from "./panels";

/** The road of gifts: everything that will be given, in order, as far as one cares to scroll. */
export function RoadView({ road, chooser, fx, onSwap }: { road: Road; /** May choose the gifts. */ chooser: boolean; fx: Fx; onSwap: (i: number, id: string) => void }) {
  /** This six and the next: what is further comes into sight with the way (owner, 01.01.2027: «не надо все показывать»). */
  const shown = (Math.floor(road.i / CHAPTER) + 2) * CHAPTER, [change, setChange] = useState<number | null>(null);
  const box = useRef<HTMLDivElement>(null), here = useRef<HTMLDivElement>(null);
  useEffect(() => { if (box.current && here.current) box.current.scrollTop = road.i ? (here.current.previousElementSibling as HTMLElement).offsetTop + (here.current.parentElement as HTMLElement).offsetTop - 84 : 0; }, []);
  const first = Math.max(0, road.i - 2), now = earsOf(road);
  let far = -now;
  return (
    <div className="hx-page" ref={box}>
      <h1>Дорога подарков</h1>
      <div className="rd">
        {Array.from({ length: shown - first }, (_, k) => {
          const i = first + k, g = giftAt(i, road.swap), n = earsTo(i, road.swap), past = i < road.i, mine = i === road.i;
          if (!past) far += n;
          return (
            <div key={i} ref={mine ? here : undefined} className={`rd-i${past ? " past" : ""}${mine ? " now" : ""}${isCake(i) ? " cake" : ""}`}>
              <i className="dot">{past ? "✓" : i + 1}</i>
              <div className="card">
                {isCake(i) && !past && <span className="gd-rays" />}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={goodArt(g.id)} alt="" loading="lazy" draggable={false} />
                <div>
                  {isCake(i) && <small>{i < CHAPTER ? "Первый торт" : `Торт № ${Math.floor(i / CHAPTER) + 1}`}</small>}
                  <b>{g.name}</b>
                  {past ? <span>Получен</span> : mine ? <><Bar gold from={now} need={n} /><span>{fmt(now)} из {fmt(n)}<Ear size={18} />{playRoom(road) ? "" : " · дальше за покупку"}</span></> : <span>ещё {fmt(far)}<Ear size={18} /></span>}
                </div>
                {!past && chooser && otherGifts(i).length > 1 && <button onClick={() => { fx.tap(); setChange(i); }} aria-label="Поменять подарок"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.800" strokeLinecap="round" strokeLinejoin="round"><path d="M4 9h14l-4-4M20 15H6l4 4" /></svg></button>}
              </div>
            </div>
          );
        })}
        <div className="rd-i more"><i className="dot">…</i><div className="card"><GiftBox size={54} /><b>Дальше новые подарки</b></div></div>
      </div>
      {change != null && (
        <OnTop><Panel title="Что хочешь?" onClose={() => { fx.tap(); setChange(null); }}>
          <div className="rd-pick">
            {otherGifts(change).map((g) => {
              const n = earsTo(change, { ...road.swap, [change]: g.id }), on = giftAt(change, road.swap).id === g.id, off = change === road.i && n <= road.buy + road.play && !on;
              return (
                <button key={g.id} className={on ? "on" : ""} disabled={off} onClick={() => { fx.pop(); onSwap(change, g.id); setChange(null); }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={goodArt(g.id)} alt="" /><b>{g.name}</b><span>{fmt(n)} {earsWord(n)}</span>
                </button>
              );
            })}
          </div>
        </Panel></OnTop>
      )}
    </div>
  );
}
