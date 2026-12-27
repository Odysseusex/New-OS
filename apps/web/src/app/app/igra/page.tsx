"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { almatyDayKey, gameSeason, gameStreak } from "@bakery-os/shared";
import { useDemo, type DemoPurchase } from "@/components/game/demo-state";
import { useFx } from "./fx";
import { IconDefs } from "./icons";
import { Bakery, type PanelId } from "./m3/game";
import { resetProgress } from "./m3/progress";
import { Album, CupPanel, Energy, Flame, Gifts, Help, Panel } from "./panels";
import { Receipt } from "./receipt";
import { Tower } from "./tower";
import "./hub.css";

// A tappable design demo of the game. The invented customer lives in components/game/demo-state.ts and is the same one
// the app demo shows: no login, no API. «Сделать покупку» only pretends a purchase happened.

export default function IgraDemoPage() {
  const { state, patch, buy, spendEnergy, cupResult, reset } = useDemo();
  const hapticRef = useRef<HTMLLabelElement>(null);
  const fx = useFx(hapticRef, state.sound);
  const [panel, setPanel] = useState<PanelId | "help" | null>(null);
  const [bought, setBought] = useState<DemoPurchase | null>(null);
  const [cup, setCup] = useState(0);
  const [left, setLeft] = useState({ season: 0, week: 0 });

  useEffect(() => {
    const day = almatyDayKey(new Date());
    setLeft({ season: gameSeason(day).daysLeft, week: gameStreak([], day).daysLeft });
  }, []);

  const onScore = useCallback((score: number) => patch((s) => (score > s.best ? { ...s, best: score } : s)), [patch]);
  const openPanel = (id: PanelId) => {
    setPanel(id);
    if (id === "gifts") patch((s) => ({ ...s, seenCoupons: s.coupons.length }));
  };
  const close = () => { fx.tap(); setPanel(null); };
  const purchase = () => {
    fx.tap();
    setPanel(null);
    setBought(buy());
  };
  const playCup = () => { setPanel(null); setBought(null); setCup((n) => n + 1); };

  return (
    <div className="gd-app hx">
      <IconDefs />
      <label className="gd-haptic" ref={hapticRef} aria-hidden>
        <input type="checkbox" {...({ switch: "" } as Record<string, string>)} tabIndex={-1} />
      </label>

      <Bakery
        fx={fx}
        state={state}
        unseen={state.coupons.length - state.seenCoupons}
        weekLeft={left.week}
        cup={cup}
        onPanel={openPanel}
        onStartCup={spendEnergy}
        onCupDone={cupResult}
        onBuy={purchase}
        onReset={() => { fx.tap(); reset(); resetProgress(); }}
        onSound={() => patch((s) => ({ ...s, sound: !s.sound }))}
        back={(
          <Link className="hx-back" href="/app/demo" aria-label="Назад в приложение">
            <svg width="22" height="22" viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </Link>
        )}
      />

      {panel === "album" && <Panel title="Коллекция" onClose={close} tall><Album state={state} left={left.season} fx={fx} /></Panel>}
      {panel === "gifts" && <Panel title="Подарки" onClose={close}><Gifts state={state} fx={fx} onAlbum={() => { fx.tap(); setPanel("album"); }} /></Panel>}
      {panel === "flame" && <Panel title="Огонёк" onClose={close}><Flame state={state} left={left.week} onHelp={() => { fx.tap(); setPanel("help"); }} /></Panel>}
      {panel === "energy" && <Panel title="Энергия" onClose={close}><Energy state={state} onCup={() => { fx.tap(); setPanel("cup"); }} onBuy={purchase} /></Panel>}
      {panel === "cup" && <Panel title="Кубок недели" onClose={close}><CupPanel state={state} left={left.week} onPlay={playCup} onEnergy={() => { fx.tap(); setPanel("energy"); }} /></Panel>}
      {panel === "help" && <Panel title="Как это работает" onClose={close}><Help onClose={close} /></Panel>}
      {panel === "tower" && <Panel title="Башня торта" onClose={close} tall><Tower free fx={fx} tries={1} best={state.best} onStart={() => undefined} onScore={onScore} onBuy={purchase} /></Panel>}

      {bought && <Receipt p={bought} fx={fx} onCup={playCup} onDone={() => { fx.tap(); setBought(null); }} />}
    </div>
  );
}
