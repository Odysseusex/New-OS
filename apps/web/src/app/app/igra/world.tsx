"use client";

import { useEffect, useRef, useState } from "react";
import { useBack } from "./back";
import type { Fx } from "./fx";
import { OnTop } from "./m3/level";
import { placeAt, placeOf, STEPS, type Place } from "./m3/places";
import { PlaceView } from "./place";

/** The world: every bakery built, the one being built, and those ahead — without an end. */
export function WorldView({ level, fx, onHome }: { level: number; fx: Fx; onHome: () => void }) {
  const { index, step } = placeOf(level);
  const [shown, setShown] = useState(index + 8), [look, setLook] = useState<Place | null>(null);
  const box = useRef<HTMLDivElement>(null), here = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (box.current && here.current) box.current.scrollTop = Math.max(0, here.current.offsetTop - 120); }, []);
  return (
    <div className="hx-page wd" ref={box} onScroll={(e) => { const b = e.currentTarget; if (b.scrollHeight - b.scrollTop - b.clientHeight < 900) setShown((n) => n + 8); }}>
      <h1>Мои пекарни</h1>
      <div className="wd-list">
        {Array.from({ length: shown }, (_, i) => {
          const p = placeAt(i), done = i < index, now = i === index;
          return (
            <button key={i} ref={now ? here : undefined} className={`wd-i${now ? " now" : done ? "" : " off"}`} disabled={!done && !now} onClick={() => { fx.tap(); if (now) onHome(); else setLook(p); }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.thumb} alt="" loading="lazy" draggable={false} />
              <span><b>{p.name}{p.lap > 1 ? ` ★${p.lap}` : ""}</b>{now ? <i className="pips">{Array.from({ length: STEPS }, (_, s) => <u key={s} className={s < step ? "on" : ""} />)}</i> : done ? <em>открыта</em> : <em>уровень {i * STEPS + 1}</em>}</span>
              {!done && !now && <svg className="lock" width="34" height="34" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 11V8a5 5 0 0 1 10 0v3" fill="none" stroke="#fff" strokeWidth="3" /><rect x="4" y="10.500" width="16" height="11" rx="3.500" fill="#fff" /></svg>}
            </button>
          );
        })}
      </div>
      {look && <OnTop><Look place={look} onClose={() => { fx.tap(); setLook(null); }} /></OnTop>}
    </div>
  );
}
/** A finished bakery looked at again, as it is and as it was. */
function Look({ place, onClose }: { place: Place; onClose: () => void }) {
  useBack(onClose);
  const [was, setWas] = useState(false);
  return (
    <div className="wd-look">
      <div className="hx-room"><PlaceView place={place} step={was ? 0 : STEPS} /></div>
      <div className="wd-bar"><b>{place.name}</b><div className="hx-tabs">{["Было", "Стало"].map((x, i) => <button key={x} className={was === !i ? "on" : ""} onClick={() => setWas(!i)}>{x}</button>)}</div><button className="gd-btn" onClick={onClose}>Назад</button></div>
    </div>
  );
}
