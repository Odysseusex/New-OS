/* eslint-disable @next/next/no-img-element */
"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Badge, Ear } from "../bits";
import { GiftBox } from "../icons";
import { Suns, plateOf } from "./counter";
import { Pic, Porch, faceSrc, type PorchGuest } from "./porch";
import { Works, useWorks, type Offer } from "./works";
import { sfx } from "./sfx";
import { NOD, SQUASH, move, useStage } from "./stage";
import type { Did } from "./rules";
import type { Day, Home, Pay, Town } from "./types";
import { W } from "./words";

// The day is over: the lamps are lit, everybody is still at the door, the suns come down as stars, lunch goes to the builders.

export interface EveningProps {
  day: Day;
  /** What `evening(town, now)[1]` says: it is applied when one of the buttons is pressed, so a closed page loses nothing. */
  pay: Pay;
  /** What this evening did in the town: the lunch, the builders' work, what they have finished. */
  did?: Did[];
  homes?: Home[];
  /** The blue star before this evening: number, stars had and needed for the next. */
  level: { n: number; have: number; need: number };
  goods?: Town["goods"];
  /** The next real gift: its photograph, ears had before this evening and needed. */
  gift?: NextGift;
  /** Nothing is being built: what could be. */
  offers?: Offer[];
  /** One of them was touched: what came of it. */
  onPick?: (o: Offer) => Did[];
  onNew: () => void;
  onTown: () => void;
}
export interface NextGift { pic: string; name: string; have: number; need: number }
const STAR = "/site/app/igra/level-star.webp";
export function Evening({ day, pay, did = [], homes = [], level, goods = {}, gift, offers = [], onPick, onNew, onTown }: EveningProps) {
  const { stage, root, layer, w, h } = useStage(), [suns, setSuns] = useState(day.suns), [got, setGot] = useState({ stars: 0, ears: 0, tokens: 0 }), [end, setEnd] = useState(false), [free, setFree] = useState(false), ran = useRef(false), [asks, setAsks] = useState(false), [left, setLeft] = useState(false), chose = useRef(false);
  const v = Math.min(1.6, Math.max(0.8, h / 720, w > 700 ? 1.3 : 0)), works = useWorks(stage, root, did, homes), card = Math.round(176 * v + 34 + (gift ? 22 : 0)), siteH = Math.round(Math.min(h * 0.3, 250 * v)), deskH = card + siteH + 20, porchH = h - deskH, W0 = Math.min(w, h > 1000 ? 730 : 620);
  const gold = day.suns.filter((s) => s === 1).length, size = Math.max(38, Math.min(84, porchH * 0.18));
  const people = new Map<number, PorchGuest>();
  // those who came last stand nearest
  [...day.waves].reverse().forEach((x) => x.guests.forEach((g) => people.size < 3 && !people.has(g.who) && people.set(g.who, { who: g.who, mood: "glad", plate: g.got ? plateOf(g.got, goods) : undefined, hand: g.got, bites: 4 })));
  useEffect(() => {
    if (!w || ran.current) return;
    ran.current = true;
    let t = 700;
    const badge = () => root.current?.querySelector(".lvl .hx-badge"), slot = (n: string) => root.current?.querySelector(`[data-got="${n}"]`);
    let left = pay.stars;
    const star = (n: number) => { left -= n; setGot((x) => ({ ...x, stars: x.stars + n })); move(badge(), SQUASH, 380); };
    const shine = Math.max(1, gold), each = Math.min(pay.stars, shine);
    day.suns.forEach((s, i) => {
      stage.after(t, () => {
        const el = root.current?.querySelector(`[data-sun="${i}"]`), from = stage.at(el);
        setSuns((x) => x.map((y, k) => (k === i ? 0 : y)) as Day["suns"]);
        sfx("leaf", i);
        // a sun behind its cloud only says good night, unless it is the day's only star
        const pays = s === 1 || (gold === 0 && i === 2);
        if (!pays) { void stage.fly({ src: "/site/app/igra/town/counter/cloud.webp?v=1", from, to: { x: from.x + 60, y: from.y + 26, size: from.size! * 0.8 }, ms: 700, arc: 0, fade: true }); return; }
        void stage.fly({ src: "/site/app/igra/town/counter/sun.webp?v=1", from, to: { x: w / 2 + (i - 1) * 70, y: porchH * 0.72, size: 84 }, ms: 460, arc: 20, spin: 120 }).then(() => {
          stage.burst({ x: w / 2 + (i - 1) * 70, y: porchH * 0.72 }, { n: 10, colors: ["#8fd2ff", "#fff", "#3f9bf5", "#ffe27a"], size: 8, spread: 62, up: 60, fall: 20 });
          sfx("string", i * 2);
          void stage.fly({ src: STAR, from: { x: w / 2 + (i - 1) * 70, y: porchH * 0.72, size: 88 }, to: stage.at(badge()), ms: 520, arc: 30, spin: 360 }).then(() => star(1));
        });
      });
      t += s === 1 || (gold === 0 && i === 2) ? 560 : 300;
    });
    // «Дело дня», the first win of the day, the lamps: what came on top
    if (pay.stars > each) { t += 620; stage.after(t, () => { for (let k = 0; k < Math.min(4, left); k++) void stage.fly({ src: STAR, from: { x: w * (0.3 + k * 0.13), y: porchH * 0.5, size: 50 }, to: stage.at(badge()), ms: 520, delay: k * 80, arc: 46, spin: 360 }); const n = left; stage.after(540, () => { star(n); sfx("chord"); }); }); }
    t += 760;
    const gain = (k: "ears" | "tokens", n: number, src: string, snd: "leaf" | "tile") => {
      if (n <= 0) return;
      stage.after(t, () => void stage.fly({ src, from: { x: w / 2, y: porchH * 0.8, size: 84 }, to: { ...stage.at(slot(k)), size: 44 }, ms: 480, arc: 50 }).then(() => { setGot((x) => ({ ...x, [k]: n })); move(slot(k), SQUASH, 360); sfx(snd); }));
      t += 360;
    };
    gain("ears", pay.ears, "/site/app/igra/goods/ear.webp?v=1", "leaf");
    gain("tokens", pay.tokens, "/site/app/igra/town/counter/tile.webp?v=1", "tile");
    stage.after(t, () => setFree(true));
    // the day's basket goes to the builders, and one sees what comes of it
    t += works.play(t, Math.max(1, Math.round(pay.quarters / 4)), { x: w / 2, y: porchH * 0.84, size: 70 });
    stage.after(t + 200, () => {
      setEnd(true); if (!works.view.pic && !works.view.icon && offers.length) { setAsks(true); sfx("lift", 2); }
      if (gold === 3) { sfx("clap"); for (let k = 0; k < 3; k++) stage.burst({ x: w * (0.2 + k * 0.3), y: h * 0.26 }, { n: 12, colors: ["#ff6b57", "#ffd23f", "#3fb8a9", "#fff6e0", "#6fb1ff"], size: 9, spread: 92, up: 90, fall: 200, ms: 1200, round: false, delay: k * 120 }); }
      root.current?.querySelectorAll(".tn-bust").forEach((el, i) => move(el, NOD, 520, { delay: i * 70 }));
    });
  }, [w > 0]); // eslint-disable-line react-hooks/exhaustive-deps
  // whatever becomes of the show, one can always go on
  useEffect(() => { const t = setTimeout(() => setFree(true), 5000); return () => clearTimeout(t); }, []);
  const pick = (o: Offer) => {
    if (!asks || chose.current || left) return;
    chose.current = true; setAsks(false); sfx("lift");
    const more = onPick?.(o) ?? [];
    works.play(0, 0, { x: 0, y: 0 }, more);
  };
  // the scene closes before the town opens: the second tap of a double one finds nothing under it
  const leave = (then: () => void) => { if (left) return; setLeft(true); setTimeout(then, 420); };
  const ears = gift ? gift.have + got.ears : 0, full = !!gift && got.ears > 0 && ears >= gift.need;
  useEffect(() => { if (!full) return; sfx("chord", 2); stage.burst(stage.at(root.current?.querySelector("[data-gift]")), { n: 18, colors: ["#ffe27a", "#fff6cf", "#ffb627", "#ff6b57"], size: 9, spread: 110, up: 90, fall: 40, ms: 900 }); }, [full]); // eslint-disable-line react-hooks/exhaustive-deps
  const have = Math.min(level.need, level.have + got.stars), rows: [keyof typeof got, React.ReactNode, number][] = [...(gift ? [] : [["ears", <Ear key="e" size={Math.round(40 * v)} />, pay.ears] as [keyof typeof got, React.ReactNode, number]]), ["tokens", <Pic key="t" n="tile" size={Math.round(38 * v)} />, pay.tokens]];
  return (
    <div ref={root} className={`tn-day tn-evening${left ? " leaves" : ""}`}>
      {w > 0 && (
        <>
          <Porch w={w} h={porchH} low={porchH + 22} top={size + 24} light="dusk" guests={Array.from(people.values())} born={-1} />
          <div className="tn-hud center"><Suns suns={suns} size={size} bare /></div>
          {end && gold === 3 && <b className="tn-praise" style={{ top: porchH * 0.3 }}>{W.once}</b>}
          <div className="tn-desk" style={{ height: deskH, "--p": `${card * 0.9}px` } as CSSProperties}>
            <Works w={W0 - 20} h={siteH} {...works.view} offers={asks ? offers : undefined} onPick={pick} calls={asks} />
            <div className="card" style={{ width: W0 - 20 }}>
              <div className="lvl"><Badge level={level.n} size={Math.round(68 * v)} /><span className="track"><i style={{ transform: `scaleX(${have / level.need})` }} /></span><em>{got.stars > 0 ? `+${got.stars}` : ""}</em></div>
              <div className="got">
                {gift && <span className={`gift${full ? " full" : ""}`} data-gift><img src={gift.pic} alt={gift.name} draggable={false} /><span className="bar"><i style={{ transform: `scaleX(${Math.min(1, ears / gift.need)})` }} /><b data-got="ears"><Ear size={Math.round(24 * v)} />{Math.min(gift.need, Math.floor(ears))}<small>/{gift.need}</small></b></span></span>}
                {rows.filter((r) => r[2] > 0).map(([k, pic, n]) => <span key={k} data-got={k} className={got[k] ? "on" : ""}>{pic}<b>{got[k] ? `+${n % 1 ? n.toFixed(2).replace(".", ",") : n}` : ""}</b></span>)}
              </div>
              <div className={`btns${free ? " on" : ""}`}>{full
                ? <button className="tn-puff go ready" onClick={() => { sfx("bow"); leave(onTown); }}><GiftBox size={30} />{W.openGift}</button>
                : <><button className={`tn-puff go${asks ? " idle" : ""}`} onClick={() => { sfx("lift"); leave(onNew); }}>{W.newDay}</button><button className="tn-puff hat plain" onClick={() => { sfx("tick"); leave(onTown); }}>{W.town}</button></>}</div>
            </div>
          </div>
        </>
      )}
      <div className="tn-layer" ref={layer} />
    </div>
  );
}
/** Every picture of the evening. */
export const eveningPictures = (d: Day): string[] => [...["dusk", "meadow-dusk", "basket", "plate-1", "plate-2", "plate-3", "plate-4"].map((n) => `/site/app/igra/town/counter/${n}.webp?v=1`), STAR, "/site/app/igra/goods/ear.webp?v=1", ...d.waves[2].guests.map((g) => g.who).slice(0, 3).map((who) => faceSrc(who, "glad"))];
