"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { almatyDayKey, gameStreak } from "@bakery-os/shared";
import { recipeOf, useDemo, type DemoPurchase } from "@/components/game/demo-state";
import { useFx } from "./fx";
import { IconDefs } from "./icons";
import { Bakery, type PanelId } from "./m3/game";
import { resetProgress } from "./m3/progress";
import { Flame, Gifts, Intro, Panel, Recipes } from "./panels";
import { Ready, Receipt } from "./receipt";
import "./hub.css";

// A tappable design demo of the game. The invented customer lives in components/game/demo-state.ts and is the same one
// the app demo shows: no login, no API. «Сделать покупку» only pretends a purchase happened.

export default function IgraDemoPage() {
  const { state, loaded, patch, buy, closer, openFor, addStep, collect, pick, reset } = useDemo();
  const hapticRef = useRef<HTMLLabelElement>(null);
  const fx = useFx(hapticRef, state.sound);
  const [panel, setPanel] = useState<PanelId | null>(null);
  const [bought, setBought] = useState<DemoPurchase | null>(null);
  const [ready, setReady] = useState(false);
  const [go, setGo] = useState(0);
  const [left, setLeft] = useState(0);
  useEffect(() => setLeft(gameStreak([], almatyDayKey(new Date())).daysLeft), []);
  // closed on the last step, before the dessert was taken: it is offered again
  const finished = !!state.bake && state.bake.done === recipeOf(state.bake.id).steps.length;
  const was = useRef<boolean | null>(null);
  useEffect(() => {
    if (!loaded) return;
    if (was.current === null && finished) setReady(true);
    was.current = finished;
  }, [loaded, finished]);

  const openPanel = (id: PanelId) => {
    setPanel(id);
    if (id === "gifts") patch((s) => ({ ...s, seenCoupons: s.coupons.length }));
  };
  const close = () => {
    fx.tap();
    if (panel === "recipes" && state.fresh) patch((s) => ({ ...s, fresh: null }));
    setPanel(null);
  };
  const purchase = () => { fx.tap(); setPanel(null); setBought(buy()); };
  const take = () => { collect(false); setReady(false); openPanel("gifts"); patch((s) => ({ ...s, seenCoupons: s.coupons.length })); };
  const give = async () => {
    const r = recipeOf(state.bake!.id);
    const text = `Это тебе: ${r.name} из пекарни Ar Amir. Забери в пекарне.`, url = "https://ar-amir.com/app/demo";
    try {
      // a browser without a share menu: straight to WhatsApp, or the gift would be marked as sent to nobody
      if (navigator.share) await navigator.share({ title: r.name, text, url });
      else if (!window.open(`https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`, "_blank")) return;
    } catch { return; /* closed without sending: the dessert stays */ }
    collect(true);
    setReady(false);
  };

  return (
    <div className="gd-app hx">
      <IconDefs />
      <label className="gd-haptic" ref={hapticRef} aria-hidden>
        <input type="checkbox" {...({ switch: "" } as Record<string, string>)} tabIndex={-1} />
      </label>

      {loaded && (
        <Bakery
          fx={fx}
          state={state}
          unseen={state.coupons.length - state.seenCoupons}
          go={go}
          onPanel={openPanel}
          onAdd={addStep}
          onBaked={() => setReady(true)}
          onBuy={purchase}
          onCloser={closer}
          onRoom={openFor}
          onDay={() => patch((s) => ({ ...s, hot: 0 }))}
          onReset={() => { fx.tap(); reset(); resetProgress(); }}
          onSound={() => patch((s) => ({ ...s, sound: !s.sound }))}
          back={(
            <Link className="hx-back" href="/app/demo" aria-label="Назад в приложение">
              <svg width="22" height="22" viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </Link>
          )}
        />
      )}

      {panel === "recipes" && <Panel title={state.bake ? "Рецепты" : "Что испечём?"} onClose={close}><Recipes state={state} fx={fx} onPick={(id) => { pick(id); setPanel(null); }} /></Panel>}
      {panel === "gifts" && <Panel title="Ждёт в пекарне" onClose={close}><Gifts state={state} fx={fx} /></Panel>}
      {panel === "flame" && <Panel title="Огонёк" onClose={close}><Flame state={state} left={left} /></Panel>}
      {bought && <Receipt p={bought} fx={fx} onPlay={() => { const play = bought.came.length > 0; setBought(null); if (play) setGo((n) => n + 1); else fx.tap(); }} onDone={() => { fx.tap(); setBought(null); }} />}
      {ready && state.bake && <Ready bake={state.bake} fx={fx} onTake={take} onGive={() => void give()} />}
      {loaded && !state.intro && <Intro onDone={() => { fx.pop(); patch((s) => ({ ...s, intro: true })); }} />}
    </div>
  );
}
