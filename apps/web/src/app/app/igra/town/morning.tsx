/* eslint-disable @next/next/no-img-element */
"use client";

import { useRef, useState, type CSSProperties } from "react";
import { BackButton, Suns } from "./counter";
import { yardOf } from "./goods";
import { CratePic, GoodPic } from "./pics";
import { ART, Pic, Porch } from "./porch";
import { dayGoods, needs } from "./rules";
import { sfx } from "./sfx";
import { HOP, SQUASH, move, pop, useStage } from "./stage";
import type { Crate, Day, Yard } from "./types";
import { W } from "./words";

// Three suppliers at the door, each with one crate; over them everything wished today. Touch a cart: the goods that need its crate hop.

/** Width of the picture for a height of 1, and where the crate stands on the cart. */
const WHO: Record<Exclude<Yard, "mill">, { pic: string; w: number; x: number; y: number }> = {
  farm: { pic: "farmer", w: 307 / 620, x: 0.52, y: 0.735 }, garden: { pic: "gardener", w: 268 / 620, x: 0.53, y: 0.725 }, station: { pic: "driver", w: 284 / 620, x: 0.55, y: 0.755 },
};
export interface MorningProps {
  day: Day;
  onBack: () => void;
  /** «Печём»: this crate stands at the door all day (null = take the one most goods need). */
  onDoor: (crate: Crate | null) => void;
  /** A pale hand shows that a cart can be touched. */
  teach?: boolean;
}
export function Morning({ day, onBack, onDoor, teach }: MorningProps) {
  const { stage, root, layer, w, h } = useStage(), goods = dayGoods(day), [door, setDoor] = useState<Crate | null>(null), out = useRef(false);
  const v = Math.min(1.5, (Math.min(w, 620) / 390) * 1.12, Math.max(0.8, h / 680)), deskH = Math.round(112 * v), W0 = Math.min(w, 620), cols = goods.length <= 6 ? goods.length : Math.ceil(goods.length / 2), cell = Math.min(62 * v, (W0 - 58) / cols), rows = goods.length > cols ? 2 : 1, boardH = rows * cell + 22 * v, top = w > 700 ? 84 : 54;
  const room = h - deskH - top - boardH, tall = Math.min(room * 0.99, (W0 / 3) * 2.24, 400), colW = Math.min(W0 / 3, tall * 0.56), wants = door ? needs(day, door) : [];
  const take = (c: Crate) => {
    if (out.current || c === door) return;
    sfx("lift");
    const cart = root.current?.querySelector(`[data-cart="${c}"]`), mat = root.current?.querySelector("[data-mat]"), old = door && root.current?.querySelector(`[data-cart="${door}"]`);
    if (old) void stage.fly({ src: `/site/app/igra/town/crates/${door}.webp?v=1`, from: stage.at(mat?.querySelector("span")), to: stage.at(old.querySelector(".crate")), ms: 340, arc: 50 });
    void stage.fly({ src: `/site/app/igra/town/crates/${c}.webp?v=1`, from: stage.at(cart?.querySelector(".crate")), to: { ...stage.at(mat), size: 62 * v }, ms: 430, arc: 90, spin: 360 }).then(() => { sfx("crate"); move(mat, SQUASH, 340); });
    move(cart?.querySelector(".who"), HOP, 480);
    setDoor(c);
    needs(day, c).forEach((id, i) => stage.after(120 + i * 70, () => { sfx("string", i); move(root.current?.querySelector(`[data-wish="${id}"] i`), [{ transform: "none" }, { transform: "translateY(-34%) scale(1.1)" }, { transform: "scale(1.1, 0.88)", offset: 0.8 }, { transform: "none" }], 430); }));
  };
  const go = () => {
    if (out.current) return;
    out.current = true;
    sfx("oven");
    if (!door) { const best = day.offer.map((c) => ({ c, n: needs(day, c).length })).sort((a, b) => b.n - a.n)[0]?.c; pop(root.current?.querySelector(`[data-cart="${best}"] .crate`)); }
    stage.after(door ? 120 : 260, () => onDoor(door));
  };
  return (
    <div ref={root} className="tn-day tn-morning">
      {w > 0 && (
        <>
          <Porch w={w} h={h - deskH + 10} top={top} light="morning" guests={[]} />
          <div className={`tn-hud${w > 700 ? " wide" : ""}`}><BackButton onBack={onBack} /><Suns suns={day.suns} size={Math.min(w > 700 ? 62 : 44, 38 * v)} /><i style={{ width: 44 }} /></div>
          <div className="wishes" style={{ top: `calc(${top}px + env(safe-area-inset-top))`, width: cols * cell + 26, height: boardH }}>
            {goods.map((id, i) => <span key={id} data-wish={id} className={wants.includes(id) ? "on" : door ? "off" : ""} style={{ width: cell, height: cell, "--i": i } as CSSProperties}><i><GoodPic id={id} size={Math.round(cell * 0.82)} /></i></span>)}
          </div>
          <div className="carts" style={{ bottom: deskH - 2, height: tall, width: W0 }}>
            {day.offer.map((c, i) => {
              const s = WHO[yardOf(c) as "farm"], size = tall * 0.27;
              return (
                <button key={c} data-cart={c} className={c === door ? "on" : ""} style={{ width: colW, "--i": i } as CSSProperties} onClick={() => take(c)}>
                  <span className="who" style={{ width: tall * s.w, height: tall, marginLeft: (colW - tall * s.w) / 2 }}>
                    <b />
                    <img src={`${ART}/${s.pic}.webp?v=1`} alt="" draggable={false} width={Math.round(tall * s.w)} height={Math.round(tall)} />
                    <span className={`crate${c === door ? " away" : ""}`} style={{ left: `${s.x * 100}%`, top: `${s.y * 100}%`, width: size, height: size, marginLeft: -size / 2, marginTop: -size }}><CratePic crate={c} size={Math.round(size)} /></span>
                    {teach && !door && i === 1 && <Pic n="glove" className="tn-glove tap" />}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="tn-desk" style={{ height: deskH, "--p": `${deskH * 1.5}px` } as CSSProperties}>
            <div className="row" style={{ width: W0, height: "100%" }}>
              <span className="mat" data-mat style={{ width: 104 * v }}><Pic n="mat" />{door && <span><CratePic key={door} crate={door} size={Math.round(62 * v)} /></span>}</span>
              <button className={`tn-puff go${door ? " ready" : ""}`} style={{ height: 58 * Math.max(0.9, v) }} onClick={go}>{W.bake}</button>
            </div>
          </div>
        </>
      )}
      <div className="tn-layer" ref={layer} />
    </div>
  );
}
