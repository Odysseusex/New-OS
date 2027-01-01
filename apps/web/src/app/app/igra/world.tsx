"use client";

import { useEffect, useRef, useState } from "react";
import { useBack } from "./back";
import type { Fx } from "./fx";
import { OnTop } from "./m3/level";
import { isle, placeAt, placeOf, skyOf, STEPS, type Place } from "./m3/places";
import { Mascot } from "@/components/game/parts";
import { PlaceView } from "./place";

/** Places shown at a time. The road itself has no end: with the last of them built the clouds above it part and the next ones come. */
const PART = 10;
const Lock = () => <svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 11V8a5 5 0 0 1 10 0v3" fill="none" stroke="currentColor" strokeWidth="3" /><rect x="4" y="10.500" width="16" height="11" rx="3.500" fill="currentColor" /></svg>;

/** The world: islands in the sky, one's first bakery at the bottom, each next one higher; a stone of the path is a level. */
export function WorldView({ level, fx, onHome }: { level: number; fx: Fx; onHome: () => void }) {
  const { index, step } = placeOf(level), total = (Math.floor(index / PART) + 1) * PART;
  const [look, setLook] = useState<Place | null>(null), [shake, setShake] = useState<number | null>(null);
  const box = useRef<HTMLDivElement>(null), here = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const b = box.current, h = here.current;
    if (b && h) b.scrollTop = h.offsetTop - (b.clientHeight - h.offsetHeight) / 2 + 20;
  }, []);
  const press = (i: number) => {
    fx.tap();
    if (i < index) setLook(placeAt(i));
    else if (i === index) onHome();
    else { setShake(i); window.setTimeout(() => setShake(null), 450); }
  };
  return (
    <div className="hx-page wd" ref={box}>
      <div className="wd-gate" style={{ ["--a" as string]: skyOf(placeAt(total)), ["--b" as string]: skyOf(placeAt(total - 1)) }}>
        {[0, 1, 2, 3, 4].map((k) => <i key={k} className={`cloud c${k}`} />)}
        <span className="wd-plate off"><b>Новые земли</b><em><Lock />уровень {total * STEPS + 1}</em></span>
      </div>
      {Array.from({ length: total }, (_, k) => {
        const i = total - 1 - k, p = placeAt(i), done = i < index, now = i === index, side = i % 2 ? 1 : -1;
        return (
          <div key={i} ref={now ? here : undefined} className={`wd-i${now ? " now" : done ? " done" : " off"}${shake === i ? " shake" : ""}`} style={{ ["--side" as string]: side, ["--a" as string]: skyOf(p), ["--b" as string]: skyOf(placeAt(Math.max(0, i - 1))) }}>
            <i className={`cloud c${i % 3}`} />
            {/* the path up to the next island: a stone a level */}
            <span className="path">{Array.from({ length: STEPS - 1 }, (_, s) => <u key={s} className={done || (now && s < step) ? "on" : ""} style={{ ["--t" as string]: (s + 1) / STEPS }} />)}</span>
            <button onClick={() => press(i)} aria-label={p.name}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={isle(p)} alt="" loading={Math.abs(i - index) < 3 ? "eager" : "lazy"} decoding="async" draggable={false} width={600} height={600} />
              {now && <span className="bird"><Mascot size={76} mood="hi" /></span>}
              <span className={`wd-plate${now ? " now" : done ? "" : " off"}`}>
                <b>{p.name.split(" · ")[0]}{p.lap > 1 ? ` ★${p.lap}` : ""}</b>
                {now ? <i className="pips">{Array.from({ length: STEPS }, (_, s) => <u key={s} className={s < step ? "on" : ""} />)}</i> : done ? <i className="tick"><svg width="17" height="17" viewBox="0 0 24 24"><path d="M5 12.500l5 5L19.500 7" fill="none" stroke="#fff" strokeWidth="4.500" strokeLinecap="round" strokeLinejoin="round" /></svg></i> : <em><Lock />уровень {i * STEPS + 1}</em>}
              </span>
            </button>
          </div>
        );
      })}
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
