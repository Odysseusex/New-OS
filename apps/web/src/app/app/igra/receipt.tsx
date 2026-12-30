"use client";

import { useEffect, useState } from "react";
import { streakBonusPercent } from "@bakery-os/shared";
import { fmt, ingredient, recipeOf, stageArt, weeksWord, type Bake, type DemoPurchase } from "@/components/game/demo-state";
import { useBack } from "./back";
import type { Fx } from "./fx";
import { Coin, Fire } from "./icons";
import { Photo } from "./panels";
import { Stand } from "./stand";

/** What one purchase brought, on ONE screen: first the ingredient — it is what the customer waits for — then the rest. */
export function Receipt({ p, fx, onPlay, onDone }: { p: DemoPurchase; fx: Fx; onPlay: () => void; onDone: () => void }) {
  useBack(onDone);
  const [shown, setShown] = useState(0);
  const rows = 3 + (p.opened ? 1 : 0);
  useEffect(() => {
    const timers = [window.setTimeout(() => fx.pop(), 150)];
    for (let i = 1; i <= rows + 1; i++) timers.push(window.setTimeout(() => { setShown(i); if (i === rows) fx.win(); else if (i < rows) fx.tick(); }, 900 + (i - 1) * 380));
    return () => timers.forEach(clearTimeout);
  }, [rows, fx]);
  const r = p.after ? recipeOf(p.after.id) : null, first = p.came[0];
  const now = streakBonusPercent(p.streakTo);
  const tile = (n: number) => `hx-tile${shown >= n ? " in" : ""}`;
  return (
    <div className="hx-receipt" onClick={() => setShown(rows + 1)}>
      <div className="gd-rays" />
      <div className="hx-receipt-body">
        {first ? (
          <div className="hx-came">
            <div>{p.came.map((s, i) => /* eslint-disable-next-line @next/next/no-img-element */ <img key={i} src={ingredient(s.icon)} alt="" style={{ animationDelay: `${0.1 + i * 0.14}s` }} />)}</div>
            <h2>{p.came.length > 1 ? "Продукты приехали!" : `${first.came}!`}</h2>
          </div>
        ) : <div className="hx-came"><Stand bake={p.after} /><h2>{r && p.after ? "Уже ближе!" : "Спасибо!"}</h2></div>}
        <div className={tile(1)}><span className="hx-tile-ic"><Coin size={42} /></span><div><b>+{p.gained} баллов</b><span>Покупка на {fmt(p.total)} ₸</span></div></div>
        <div className={tile(2)}><span className="hx-tile-ic"><Fire size={42} /></span><div><b>{p.streakTo} {weeksWord(p.streakTo)} подряд</b>{now > 0 && <span>+{now} % баллов с покупок</span>}</div></div>
        <div className={tile(3)}><span className="hx-tile-ic"><b className="hx-x2">×2</b></span><div><b>Печь горячая 24 ч</b><span>За победы — вдвое больше</span></div></div>
        {p.opened && <div className={tile(4)}><span className="hx-tile-pic"><Photo id={p.opened.photo} /></span><div><b>{p.opened.name}</b><span>Новый рецепт</span></div></div>}
      </div>
      <div className={`hx-receipt-go${shown > rows ? " in" : ""}`}>
        <button className="gd-btn" onClick={(e) => { e.stopPropagation(); onPlay(); }}>{first && r && p.after ? r.steps[p.after.done].add : "В пекарню"}</button>
        {first && <button className="m3-end-map" onClick={(e) => { e.stopPropagation(); onDone(); }}>Позже</button>}
      </div>
    </div>
  );
}

/** The dessert is ready: the oven's light, and the painted one turns into the real photograph. */
export function Ready({ bake, fx, onTake, onGive }: { bake: Bake; fx: Fx; onTake: () => void; onGive: () => void }) {
  const r = recipeOf(bake.id);
  const [real, setReal] = useState(false);
  useEffect(() => {
    fx.pop();
    const t = [window.setTimeout(() => { setReal(true); fx.big(); }, 1500)];
    return () => t.forEach(clearTimeout);
  }, [fx]);
  return (
    <div className={`hx-ready${real ? " real" : ""}`}>
      <div className="gd-rays" />
      <div className="hx-ready-body">
        <div className="hx-ready-pic">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="drawn" src={stageArt(r, r.steps.length)!} alt="" />
          <span className="photo"><Photo id={r.photo} big /></span>
        </div>
        <h2>Испеклось!</h2>
        <p>{r.name}<br />ждёт в пекарне</p>
      </div>
      <div className="hx-ready-go">
        <button className="gd-btn" onClick={() => { fx.tap(); onTake(); }}>Заберу</button>
        <button className="gd-btn white" onClick={() => { fx.tap(); onGive(); }}>Подарю близкому</button>
      </div>
    </div>
  );
}
