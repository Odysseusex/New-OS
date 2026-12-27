"use client";

import { useEffect, useState } from "react";
import { streakBonusPercent } from "@bakery-os/shared";
import { ENERGY_STEP, fmt, weeksWord, type DemoPurchase } from "@/components/game/demo-state";
import { CakeMascot, LiveMascot } from "@/components/game/parts";
import type { Fx } from "./fx";
import { Bolt, Coin, Fire } from "./icons";
import { Photo } from "./panels";

// Everything one purchase brought, on ONE screen: the points count up, then the flame, the energy and the new card come
// in one after another. A finished set is the only thing that gets a screen of its own.
const FIRST = 1150, GAP = 520;

export function Receipt({ p, fx, onCup, onDone }: { p: DemoPurchase; fx: Fx; onCup: () => void; onDone: () => void }) {
  const gained = p.pointsTo - p.pointsFrom;
  const [pts, setPts] = useState(0);
  const [shown, setShown] = useState(0);
  const [gift, setGift] = useState(false);
  const rows = 2 + (p.card ? 1 : 0);

  useEffect(() => {
    const timers: number[] = [];
    fx.pop();
    for (let i = 1; i <= 10; i++) timers.push(window.setTimeout(() => { setPts(Math.round((gained * i) / 10)); fx.tick(); }, 350 + i * 60));
    for (let i = 1; i <= rows; i++) timers.push(window.setTimeout(() => { setShown(i); if (i === rows) fx.win(); else fx.pop(); }, FIRST + (i - 1) * GAP));
    timers.push(window.setTimeout(() => setShown(rows + 1), FIRST + rows * GAP));
    return () => timers.forEach(clearTimeout);
  }, [gained, rows, fx]);

  if (gift && p.gift && p.set) return (
    <div className="hx-receipt gift">
      <div className="gd-rays" />
      <div className="hx-receipt-body">
        <LiveMascot kind="gift" size={window.innerHeight < 700 ? 200 : 280} />
        <h2>Подарок твой!</h2>
        <div className="hx-tile in"><span className="hx-tile-pic"><Photo id={p.gift.picture} /></span><div><b>{p.gift.title}</b><span>Набор «{p.set.name}» собран</span></div></div>
      </div>
      <button className="gd-btn white" onClick={onDone}>Забрать</button>
    </div>
  );

  const now = streakBonusPercent(p.streakTo);
  const tile = (n: number) => `hx-tile${shown >= n ? " in" : ""}`;
  return (
    <div className="hx-receipt" onClick={() => setShown(rows + 1)}>
      <div className="gd-rays" />
      <div className="hx-receipt-body">
        <CakeMascot size={window.innerHeight < 700 ? 116 : 210} />
        <div className="hx-plus"><Coin size={50} />+{fmt(pts)}</div>
        <div className={tile(1)}><span className="hx-tile-ic"><Fire size={44} /></span><div><b>{p.streakTo} {weeksWord(p.streakTo)} подряд</b><span>{now > 0 ? `+${now} % баллов с покупок` : "Огонёк горит"}</span></div></div>
        <div className={tile(2)}>
          <span className="hx-tile-ic"><Bolt size={44} /></span>
          <div><b>{p.energy > 0 ? `Энергия +${p.energy}` : "Энергия"}</b><span className="hx-mini"><i style={{ transform: `scaleX(${shown >= 2 ? p.rest / ENERGY_STEP : 0})` }} /></span></div>
          <em>{p.energyNow}</em>
        </div>
        {p.card && p.set && (
          <div className={`${tile(3)} card`}>
            <span className="hx-tile-pic"><Photo id={p.card.picture} /></span>
            <div><b>{p.card.name}</b><span>{p.left === 0 ? `Набор «${p.set.name}» собран!` : `Новая карточка · до подарка ${p.left}`}</span></div>
          </div>
        )}
      </div>
      <div className={`hx-receipt-go${shown > rows ? " in" : ""}`}>
        {p.gift
          ? <button className="gd-btn gold" onClick={(e) => { e.stopPropagation(); fx.big(); setGift(true); }}>Открыть подарок</button>
          : <button className="gd-btn gold" onClick={(e) => { e.stopPropagation(); onCup(); }}>Играть за призы <Bolt size={24} /></button>}
        <button className="m3-end-map" onClick={(e) => { e.stopPropagation(); onDone(); }}>В пекарню</button>
      </div>
    </div>
  );
}
