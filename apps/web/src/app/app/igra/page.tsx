/* eslint-disable @next/next/no-img-element */
"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { almatyDayKey, gameStreak } from "@bakery-os/shared";
import { useDemo, type DemoPurchase } from "@/components/game/demo-state";
import { useFx } from "./fx";
import { IconDefs } from "./icons";
import { Bakery, type PanelId } from "./m3/game";
import { townOn } from "./m3/switch";
import { keepDays, readProgress, resetProgress } from "./m3/progress";
import { Flame, Gifts, Intro, Panel } from "./panels";
import { Receipt } from "./receipt";
import "./hub.css";
import "./path.css";

// A tappable design demo of the game. The invented customer lives in components/game/demo-state.ts and is the same one
// the app demo shows: no login, no API. «Сделать покупку» only pretends a purchase happened.

export default function IgraDemoPage() {
  const { state, loaded, patch, buy, play, shown, swap, reset } = useDemo();
  const hapticRef = useRef<HTMLLabelElement>(null);
  const fx = useFx(hapticRef, state.sound);
  const [panel, setPanel] = useState<PanelId | null>(null);
  const [bought, setBought] = useState<DemoPurchase | null>(null);
  const [left, setLeft] = useState(0);
  useEffect(() => setLeft(gameStreak([], almatyDayKey(new Date())).daysLeft), []);
  const close = () => { fx.tap(); setPanel(null); };
  const purchase = () => { fx.tap(); setPanel(null); const b = buy(); setBought(b); return b; };
  const give = async (id: string) => {
    const good = state.coupons.find((c) => c.id === id)!.good;
    const text = `Это тебе: ${good.name} из пекарни Ar Amir. Забери в пекарне.`, url = "https://ar-amir.com/app/demo";
    try {
      // a browser without a share menu: straight to WhatsApp, or the gift would be marked as sent to nobody
      if (navigator.share) await navigator.share({ title: good.name, text, url });
      else if (!window.open(`https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`, "_blank")) return false;
    } catch { return false; /* closed without sending: the gift stays */ }
    shown(id, true);
    return true;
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
          busy={!!panel || !!bought}
          onPanel={setPanel}
          onBuy={purchase}
          onPlay={play}
          onShown={(id) => shown(id, false)}
          onGive={give}
          onSwap={swap}
          onReset={(from, road) => { fx.tap(); reset(road); resetProgress(from); }}
          onSound={() => patch((s) => ({ ...s, sound: !s.sound }))}
          back={(
            <Link className="hx-back" href="/app/demo" aria-label="Назад в приложение">
              <svg width="22" height="22" viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </Link>
          )}
        />
      )}

      {/* a phone on its side: every game here stands upright */}
      <div className="hx-turn" aria-hidden="true"><span><i /><img src="/site/app/igra/town/frame/griffin-hi.webp?v=1" alt="" draggable={false} /></span></div>
      {panel === "gifts" && <Panel title="Ждёт в пекарне" onClose={close}><Gifts state={state} days={keepDays(readProgress().level)} fx={fx} /></Panel>}
      {panel === "flame" && <Panel title="Огонёк" onClose={close}><Flame state={state} left={left} /></Panel>}
      {bought && <Receipt p={bought} fx={fx} onDone={() => { fx.tap(); setBought(null); }} />}
      {loaded && !state.intro && !townOn() && <Intro onDone={() => { fx.pop(); patch((s) => ({ ...s, intro: true })); }} />}
    </div>
  );
}
