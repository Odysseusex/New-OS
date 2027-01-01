"use client";

import { useEffect, useState } from "react";
import { streakBonusPercent } from "@bakery-os/shared";
import { CELLS, cellsOf, fmt, ingredient, nextStep, recipeOf, stageArt, weeksWord, type Bake, type DemoPurchase } from "@/components/game/demo-state";
import { useBack } from "./back";
import type { Fx } from "./fx";
import { Coin, Fire } from "./icons";
import { Cells } from "./m3/level";
import { Photo } from "./panels";
import { Stand } from "./stand";

/** What one purchase brought, on ONE screen: first the ingredient — it is what the customer waits for — then the rest. */
export function Receipt({ p, fx, onDone }: { p: DemoPurchase; fx: Fx; onDone: () => void }) {
  useBack(onDone);
  const [shown, setShown] = useState(0);
  const rows = 3;
  useEffect(() => {
    const timers = [window.setTimeout(() => fx.pop(), 150)];
    for (let i = 1; i <= rows + 1; i++) timers.push(window.setTimeout(() => { setShown(i); if (i === rows) fx.win(); else if (i < rows) fx.tick(); }, 900 + (i - 1) * 380));
    return () => timers.forEach(clearTimeout);
  }, [rows, fx]);
  const first = p.came[0], next = nextStep(p.after), from = p.before && !first ? cellsOf(p.before) : 0, to = p.after ? cellsOf(p.after) : 0;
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
        ) : <div className="hx-came"><Stand bake={p.after} /><h2>Спасибо!</h2></div>}
        {next && p.after && <div className="hx-tile in"><div><b>{next.name}: {to} из {CELLS}</b><Cells icon={next.icon} from={from} to={to} /></div></div>}
        {p.gift && <div className={`${tile(1)} gift`}><span className="hx-tile-pic"><Photo id={p.gift.photo} /></span><div><b>{p.gift.name}</b><span>Подарок к этой покупке</span></div></div>}
        <div className={tile(p.gift ? 2 : 1)}><span className="hx-tile-ic"><Coin size={42} /></span><div><b>+{p.gained} баллов</b><span>Покупка на {fmt(p.total)} ₸</span></div></div>
        {!p.gift && <div className={tile(2)}><span className="hx-tile-ic"><Fire size={42} /></span><div><b>{p.streakTo} {weeksWord(p.streakTo)} подряд</b>{now > 0 && <span>+{now} % баллов с покупок</span>}</div></div>}
        <div className={tile(3)}><span className="hx-tile-ic"><b className="hx-x2">×2</b></span><div><b>Печь горячая 24 ч</b><span>За победы — вдвое больше</span></div></div>
      </div>
      <div className={`hx-receipt-go${shown > rows ? " in" : ""}`}>
        <button className="gd-btn" onClick={(e) => { e.stopPropagation(); onDone(); }}>Играть</button>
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
