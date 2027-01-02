/* eslint-disable @next/next/no-img-element */
"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { kind as kindOf, spriteOf } from "./catalog";
import { frameAt } from "./clips";
import { Pic } from "./porch";
import type { Did } from "./rules";
import { sfx } from "./sfx";
import { HOP, SQUASH, move, pop, type Spot, type Stage } from "./stage";
import { ROOT, art } from "./textures";
import type { Home, Id } from "./types";
import { ArtPic, Icon, Lunches } from "./ui";
import { W } from "./words";

// The builders in the evening: the basket comes to their table, they eat, they hammer, and the house grows before one's eyes.

/** A figure of the map that moves in its place. Its frames are changed without React. */
function Figure({ n, h, play = true, flip }: { n: string; h: number; play?: boolean; flip?: boolean }) {
  const img = useRef<HTMLImageElement>(null), s = art[`${n}:0`], on = useRef(play);
  on.current = play;
  const k = s ? h / s.h : 1;
  useEffect(() => {
    if (!s) return;
    const show = (f: string) => { const c = art[f]; if (c && img.current) img.current.style.transform = `scale(${k}) translate(${-(c.x ?? 0)}px, ${-(c.y ?? 0)}px)`; };
    const t0 = performance.now();
    show(`${n}:0`);
    const t = setInterval(() => show(on.current ? frameAt(n, performance.now() - t0) : `${n}:0`), 90);
    return () => clearInterval(t);
  }, [n, k, s]);
  return s ? <span className="fig" style={{ width: s.w * k, height: h, transform: flip ? "scaleX(-1)" : undefined }}><img ref={img} src={ROOT + s.file} alt="" draggable={false} /></span> : null;
}

type Show = { pic: string | null; icon?: boolean; name?: string; done?: boolean; fed: number; need: number; busy: boolean; basket: boolean };
/** The picture of the site at so much of its work (the same thirds as on the map). */
const siteArt = (size: number, q: number) => `s-site-${q < 0.34 ? 1 : q < 0.76 ? 2 : 3}-${size}`;
/** What the builders may begin with, offered on the meadow itself. */
export interface Offer { kind: "building" | "plot" | "storey"; ref: Id | number; i?: number; j?: number; /** Baskets. */ need: number }
/** An evening's (or a won level's) `Did[]` as the builders see it. */
function planOf(did: Did[], homes: Home[]) {
  const fed = did.find((x): x is Extract<Did, { t: "fed" }> => x.t === "fed"), built = did.find((x) => x.t === "built" || x.t === "land" || x.t === "storey");
  const home = fed?.site.kind === "storey" ? homes[fed.site.ref as number] : undefined, size = fed?.site.kind === "building" ? kindOf(fed.site.ref as Id).size : 2;
  const house = (more: number) => (home ? spriteOf({ kind: "home", home: 0 }, [{ ...home, storey: Math.min(2, home.storey + more) as 0 | 1 | 2 }]) : null);
  const at = (q: number) => (!fed ? null : fed.site.kind === "building" ? siteArt(size, q) : fed.site.kind === "storey" ? house(0) : null);
  const last = !fed ? null : fed.site.kind === "building" ? spriteOf({ kind: fed.site.ref as Id }) : house(1), name = !fed ? "" : fed.site.kind === "building" ? kindOf(fed.site.ref as Id).name : fed.site.kind === "plot" ? W.land : W.storey;
  const view: Show = { pic: at(fed ? fed.from / fed.need : 0), icon: fed?.site.kind === "plot", fed: fed?.from ?? 0, need: fed?.need ?? 0, busy: false, basket: false };
  return { fed, built, size, at, last, name, view };
}
/** Shows it: `play(at, baskets, from)` says how long it takes. No basket = they begin with what lies on the table. */
export function useWorks(stage: Stage, root: RefObject<HTMLElement>, first: Did[], homes: Home[]) {
  const [view, setView] = useState<Show>(() => planOf(first, homes).view);
  const warm = (did: Did[]) => { const { fed, built, at, last, size } = planOf(did, homes); [fed && at(fed.to / fed.need), built && last, built && `s-cloth-${size}`].forEach((n) => { const s = n && art[n]; if (s) new Image().src = ROOT + s.file; }); };
  // the next pictures are there before they are needed
  useEffect(() => warm(first), []); // eslint-disable-line react-hooks/exhaustive-deps
  const q = (s: string) => root.current?.querySelector(`.tn-works ${s}`);
  const play = (t0: number, baskets: number, from: Spot, did: Did[] = first): number => {
    const { fed, built, size, at, last, name, view: begin } = planOf(did, homes);
    let t = t0;
    if (!baskets) { warm(did); setView({ ...begin, basket: true }); stage.after(20, () => pop(q("[data-site]"))); sfx("put"); }
    const n = Math.min(3, baskets);
    for (let i = 0; i < n; i++) {
      stage.after(t, () => {
        sfx("leaf");
        void stage.fly({ src: `${ROOT}counter/basket.webp?v=1`, from: { ...from, x: from.x + (i - (n - 1) / 2) * 40 }, to: { ...stage.at(q("[data-table]")) }, ms: 620, arc: 60, spin: -8 }).then(() => {
          setView((v) => ({ ...v, basket: true, fed: fed ? Math.min(fed.to, fed.from + Math.ceil(((fed.to - fed.from) * (i + 1)) / n)) : 0 }));
          sfx("bow"); move(q("[data-table]"), SQUASH, 380);
          root.current?.querySelectorAll(".tn-works .who").forEach((el, k) => move(el, HOP, 460, { delay: k * 90 }));
        });
      });
      t += 300;
    }
    t += baskets ? 620 : 420;
    if (!fed) return t - t0;
    stage.after(t, () => setView((v) => ({ ...v, busy: true, fed: fed.to })));
    for (let k = 0; k < 3; k++) {
      stage.after(t + 160 + k * 300, () => { sfx("hammer", k); const el = q("[data-site]"), c = stage.at(el), b = c.size ?? 100; move(el, [{ transform: "none" }, { transform: "scale(1.025, 0.97)" }, { transform: "none" }], 200); stage.burst({ x: c.x + [-0.3, 0.3, 0][k] * b, y: c.y + b * 0.26 }, { n: 9, colors: ["#f4e2c0", "#e2c08a", "#fff6e0"], size: 11, spread: b * 0.22, up: b * 0.16, fall: 8, ms: 520 }); });
    }
    t += 1120;
    if (!built) {
      const next = at(fed.to / fed.need);
      if (next && next !== at(fed.from / fed.need)) stage.after(t, () => { setView((v) => ({ ...v, pic: next })); sfx("put"); move(q("[data-site]"), SQUASH, 480); });
      return t + 420 - t0;
    }
    if (fed.site.kind === "building") { stage.after(t, () => { setView((v) => ({ ...v, pic: `s-cloth-${size}` })); sfx("bow"); move(q("[data-site]"), [{ transform: "translateY(-60%) scale(0.8, 1.2)", opacity: 0 }, { transform: "scale(1.1, 0.88)", opacity: 1, offset: 0.55 }, { transform: "scale(0.97, 1.05)", offset: 0.8 }, { transform: "none" }], 460); }); t += 760; }
    stage.after(t, () => {
      const c = stage.at(q("[data-site]")), b = c.size ?? 120;
      setView((v) => ({ ...v, pic: last, done: true, name, busy: false }));
      sfx("chord", 2); pop(q("[data-site]"));
      stage.burst(c, { n: 16, colors: ["#fff3a0", "#ffd23f", "#fff"], size: 11, spread: b * 0.8, up: b * 0.7, fall: 16, ms: 800 });
      for (let k = 0; k < 2; k++) stage.burst({ x: c.x + (k ? 1 : -1) * b * 0.5, y: c.y - b * 0.3 }, { n: 11, colors: ["#ff6b57", "#ffd23f", "#3fb8a9", "#fff6e0", "#6fb1ff"], size: 9, spread: 70, up: 80, fall: 130, ms: 1150, round: false, delay: 120 + k * 130 });
      root.current?.querySelectorAll(".tn-works .who").forEach((el, k) => move(el, HOP, 480, { delay: 200 + k * 110, iterations: 2 }));
    });
    return t + 900 - t0;
  };
  return { play, view };
}

export function Works({ w, h, pic, icon, name, done, fed, need, busy, basket, offers, onPick, calls }: Show & { w: number; h: number; offers?: Offer[]; onPick?: (o: Offer) => void; /** A hand points at the first of them. */ calls?: boolean }) {
  const big = h * 0.9, man = h * 0.37, gap = Math.min(w * 0.3, big * 0.62);
  return (
    <div className="tn-works" style={{ width: w, height: h }}>
      <span className="land"><img src={`${ROOT}counter/meadow-dusk.webp?v=1`} alt="" draggable={false} /></span>
      {(pic || icon) && <span className="site" data-site style={{ width: big, height: big, marginLeft: -big / 2 }}>{icon ? <Icon n="land" size={Math.round(big * 0.86)} /> : <ArtPic key={pic} n={pic!} size={Math.round(big)} />}</span>}
      {!pic && !icon && !!offers?.length && (
        <span className="offers">
          {offers.map((o, i) => (
            <button key={`${o.kind}${o.ref}`} type="button" aria-label={o.kind === "building" ? kindOf(o.ref as Id).name : o.kind === "plot" ? W.land : W.storey} onClick={() => onPick?.(o)} style={{ animationDelay: `${i * 90}ms` }}>
              {o.kind === "building" ? <ArtPic n={spriteOf({ kind: o.ref as Id })} size={Math.round(Math.min(h * 0.62, (w * 0.64) / offers.length))} /> : <Icon n={o.kind === "plot" ? "land" : "house"} size={Math.round(Math.min(h * 0.5, (w * 0.5) / offers.length))} />}
              <em><Pic n="basket" size={22} />{o.need}</em>
              {calls && i === 0 && <Pic n="glove" className="tn-glove tap" />}
            </button>
          ))}
        </span>
      )}
      {!pic && !icon && !offers?.length && <span className="site" data-site style={{ width: h * 0.34, height: h * 0.34, marginLeft: -h * 0.17, bottom: "26%" }}><ArtPic n="s-peg" size={Math.round(h * 0.34)} /></span>}
      <span className="who" style={{ left: `calc(50% - ${gap + man * 0.62}px)` }}><Figure n="c-hammer" h={man} play={busy} /></span>
      <span className="who" style={{ left: `calc(50% + ${gap}px)` }}><Figure n="c-eat" h={man * 0.86} play={basket && !busy} flip /></span>
      <span className="table" data-table style={{ width: man * 0.62, height: man * 0.62, left: `calc(50% + ${gap - man * 0.42}px)` }}>{basket && <Pic n="basket" />}</span>
      {done && name ? <b className="name">{name}</b> : need > 0 && <span className="fed"><Lunches fed={fed} need={need} size={Math.round(Math.min(30, h * 0.15, (w * 0.5) / Math.max(6, need / 4)))} /></span>}
    </div>
  );
}
