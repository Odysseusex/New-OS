"use client";

import { useEffect, useState } from "react";
import { streakBonusPercent } from "@bakery-os/shared";
import { earsOf, earsTo, earsWord, fmt, giftAt, goodArt, goodPhoto, weeksWord, type DemoPurchase, type Good } from "@/components/game/demo-state";
import { Badge, Bar, Ear } from "./bits";
import { useBack } from "./back";
import type { Fx } from "./fx";
import { Coin, Fire } from "./icons";
import { Pic } from "./m3/level";
import { GIFT_STARS, helperOf, titleAt, titleNo } from "./m3/progress";
import { isle, placeAt, placeOf } from "./m3/places";
import { GoodPic } from "./panels";

/** What one purchase brought, on ONE screen: first how far it went along the road of gifts, then the rest. */
export function Receipt({ p, fx, onDone }: { p: DemoPurchase; fx: Fx; onDone: () => void }) {
  useBack(onDone);
  const [shown, setShown] = useState(0);
  const rows = 4;
  useEffect(() => {
    const timers = [window.setTimeout(() => fx.pop(), 150)];
    for (let i = 1; i <= rows + 1; i++) timers.push(window.setTimeout(() => { setShown(i); if (i === rows) fx.win(); else if (i < rows) fx.tick(); }, 900 + (i - 1) * 330));
    return () => timers.forEach(clearTimeout);
  }, [rows, fx]);
  const now = streakBonusPercent(p.streakTo), good = p.won[0] ?? giftAt(p.after.i, p.after.swap), need = earsTo(p.before.i, p.before.swap);
  const tile = (n: number) => `hx-tile${shown >= n ? " in" : ""}`;
  return (
    <div className="hx-receipt" onClick={() => setShown(rows + 1)}>
      <div className="gd-rays" />
      <div className="hx-receipt-body">
        <div className="hx-came"><div className="ears"><b>+{fmt(p.ears)}</b><Ear size={74} /></div><h2>{earsWord(p.ears)}</h2></div>
        <div className="hx-grown">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={goodArt(good.id)} alt="" />
          <div><b>{p.won.length ? "Подарок твой!" : good.name}</b><Bar gold from={earsOf(p.before)} to={p.won.length ? need : earsOf(p.after)} need={need} /></div>
          <em>{p.won.length ? (p.won.length > 1 ? `×${p.won.length}` : "✓") : `${earsOf(p.after)}/${need}`}</em>
        </div>
        <div className={tile(1)}><span className="hx-tile-ic"><Coin size={42} /></span><div><b>+{p.gained} баллов</b><span>Покупка на {fmt(p.total)} ₸</span></div></div>
        <div className={tile(2)}><span className="hx-tile-ic"><Pic name="star" size={46} /></span><div><b>+{p.stars} к уровню</b></div></div>
        <div className={tile(3)}><span className="hx-tile-ic"><Fire size={42} /></span><div><b>{p.streakTo} {weeksWord(p.streakTo)} подряд</b>{now > 0 && <span>+{now} % баллов с покупок</span>}</div></div>
        <div className={tile(4)}><span className="hx-tile-ic"><b className="hx-x2">×2</b></span><div><b>Печь горячая 24 ч</b><span>За победы — вдвое больше</span></div></div>
      </div>
      <div className={`hx-receipt-go${shown > rows ? " in" : ""}`}>
        <button className="gd-btn" onClick={(e) => { e.stopPropagation(); onDone(); }}>{p.won.length ? "Открыть подарок" : "Играть"}</button>
      </div>
    </div>
  );
}

/** A gift is reached: its photograph comes up softly into the light (owner, 02.01.2027: no card turning over, no back of any kind). */
export function GiftReady({ good, days, fx, onTake, onGive }: { good: Good; days: number; fx: Fx; onTake: () => void; onGive: () => Promise<boolean> }) {
  useBack(onTake);
  // it comes once its photograph is here, so nothing is seen filling up
  const [come, setCome] = useState(false);
  const src = goodPhoto(good) ?? goodArt(good.id);
  useEffect(() => {
    const img = new Image(), go = () => setCome(true), t = window.setTimeout(go, 1500);
    img.src = src;
    img.decode().then(go, go);
    return () => clearTimeout(t);
  }, [src]);
  useEffect(() => {
    if (!come) return;
    const t = window.setTimeout(() => fx.big(), 200);
    return () => clearTimeout(t);
  }, [come, fx]);
  return (
    <div className={`hx-ready${come ? " come" : ""}`}>
      <div className="gd-rays" />
      <div className="hx-ready-body">
        <div className="hx-ready-pic">
          <i className="hx-ready-light" />
          <div className="hx-ready-card"><GoodPic good={good} big /><i /></div>
        </div>
        <h2>Подарок твой!</h2>
        <p>{good.name}<br />ждёт в пекарне {days} дней</p>
        <span className="hx-ready-plus"><Pic name="star" size={26} />+{GIFT_STARS} к уровню</span>
      </div>
      <div className="hx-ready-go">
        <button className="gd-btn" onClick={() => { fx.tap(); onTake(); }}>Заберу</button>
        <button className="gd-btn white" onClick={() => { fx.tap(); void onGive(); }}>Подарю близкому</button>
      </div>
    </div>
  );
}

const HELPER = { pin: ["pin", "Скалка"], rocket: ["rocketH", "Ракета"], bomb: ["bomb", "Бомба"] } as const;
/** A new level: the star, the title if it is a new one, and the place that has opened. */
export function LevelUp({ level, ears, fx, onDone }: { level: number; /** What the level adds to the road of gifts. */ ears: number; fx: Fx; onDone: () => void }) {
  useBack(onDone);
  useEffect(() => { fx.big(); }, [fx]);
  const no = titleNo(level), fresh = titleNo(level - 1) < no ? titleAt(no) : null, { index, step } = placeOf(level), place = step === 0 ? placeAt(index) : null, h = HELPER[helperOf(level)];
  return (
    <div className="hx-prize">
      <div className="gd-rays" />
      <div className="hx-prize-body">
        <span className="box"><Badge level={level} size={place ? 104 : 190} /></span>
        <h2>{fresh ? fresh.name : place ? "Новая пекарня!" : `Уровень ${level}`}</h2>
        {fresh && <p>{fresh.gives}</p>}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {place && <div className="new-isle"><img src={isle(place)} alt="" /><span className="wd-plate now"><b>{place.name.split(" · ")[0]}</b></span></div>}
        <div className="hx-gots"><span><Pic name={h[0]} size={46} /><b>+1</b></span>{ears > 0 && <span><Ear size={42} /><b>+{ears}</b></span>}</div>
      </div>
      <button className="gd-btn" onClick={onDone}>{place ? "Открыть пекарню" : "Дальше"}</button>
    </div>
  );
}
