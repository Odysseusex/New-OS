/* eslint-disable @next/next/no-img-element */
"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { GoodPic } from "./pics";
import { BackButton, CashBox, Suns, lightOf } from "./counter";
import { Pic, Porch, pieceSrc, type PorchGuest } from "./porch";
import type { Closed, Served } from "./rules";
import { sfx } from "./sfx";
import { SQUASH, move, useStage } from "./stage";
import { useSweep } from "./sweep";
import { TILES, wave as waveOf } from "./waves";
import type { Day, Id } from "./types";
import { W } from "./words";

// Selling, seen: one sweep of the finger along the people. What they dreamt of leaves the glass, they bite, glow, and honey tiles jump into the box.

export interface ServeProps {
  /** As it stands BEFORE `serve()`: nobody has got anything from this tray yet. */
  day: Day;
  tokens: number;
  /** What `serve(town)[1]` says. */
  served: Served[];
  /** What `closeWave()` after it says; null = somebody is still waiting. */
  closed: Closed | null;
  onBack: () => void;
  /** All have eaten, the sun is in its place. */
  onDone: () => void;
  /** The pale hand shows the sweep; the game then waits longer before it helps. */
  teach?: boolean;
  /** A picture of a decoration a guest has brought. */
  holdPic?: (id: Id) => ReactNode;
}
type Bite = 0 | 1 | 2 | 3; // on its way · in the hand · one bite · two bites
const GOLD = ["#ffe27a", "#fff6cf", "#ffb627", "#ff8f5a"], CRUMBS = ["#e9b265", "#c9823a", "#fff0cf"], PAPER = ["#ff6b57", "#ffd23f", "#3fb8a9", "#fff6e0", "#6fb1ff", "#ff9fc0"];

export function Serve({ day, tokens, served, closed, onBack, onDone, teach, holdPic }: ServeProps) {
  const { stage, root, layer, w, h } = useStage(), wave = waveOf(day), area = useRef<HTMLDivElement>(null);
  const [bites, setBites] = useState<Record<number, Bite>>({}), [glow, setGlow] = useState<number | null>(null), [suns, setSuns] = useState(day.suns.map((s, i) => (i === day.wave ? 0 : s)) as Day["suns"]), [fresh, setFresh] = useState<number>();
  const [praise, setPraise] = useState(false), done = useRef(new Set<number>()), count = useRef(tokens), box = useRef<HTMLSpanElement>(null), strokes = useRef(0), over = useRef(false), full = useRef(false);
  const goods = useMemo(() => Array.from(new Set(served.map((s) => s.good).concat(day.chosen))), [served, day.chosen]), [left, setLeft] = useState<Id[]>(goods), [given, setGiven] = useState<number[]>([]);
  const plate = () => root.current?.querySelector<HTMLElement>("[data-tokens]");
  const pay = (n: number, from: { x: number; y: number }, delay = 0) => {
    const show = Math.min(4, Math.max(1, Math.round(n / 3)));
    for (let i = 0; i < show; i++) {
      const part = Math.floor((n * (i + 1)) / show) - Math.floor((n * i) / show);
      void stage.fly({ src: "/site/app/igra/town/counter/tile.webp?v=1", from: { x: from.x + (i - show / 2) * 9, y: from.y, size: 24 }, to: { ...stage.at(box.current?.querySelector("img")), size: 20 }, ms: 520, delay: delay + i * 75, arc: 76, spin: 360 }).then(() => {
        count.current += part;
        const p = plate();
        if (p) p.textContent = String(count.current);
        move(box.current, SQUASH, 260);
        sfx("tile", i);
      });
    }
  };
  const finish = (oneStroke: boolean) => {
    if (over.current) return;
    over.current = true;
    if (oneStroke && served.length > 1) {
      sfx("chord"); stage.after(160, () => sfx("clap"));
      for (let k = 0; k < 3; k++) stage.burst({ x: w * (0.2 + k * 0.3), y: h * 0.3 }, { n: 12, colors: PAPER, size: 9, spread: 92, up: 90, fall: 190, ms: 1150, round: false, delay: k * 110 });
    }
    if (closed?.dreams && closed.gold) stage.after(260, () => setPraise(true));
    if (!closed) { stage.after(900, onDone); return; }
    // what is left on the glass goes to passers-by, a tile each
    const at = oneStroke ? 620 : 300;
    for (let i = 0; i < closed.tiles; i++) stage.after(at + i * 110, () => {
      const stands = root.current?.querySelectorAll("[data-stand]");
      const s = stands?.[i % Math.max(1, stands.length)];
      if (!s) return;
      move(s.querySelector("img:last-child"), [{ transform: "none" }, { transform: "translateY(-16px) scale(1.05)" }, { transform: "none" }], 260);
      pay(1, stage.at(s));
    });
    stage.after(at + closed.tiles * 110 + 120, () => setLeft([]));
    // the sun of this time of the day rises into its place
    stage.after(at + closed.tiles * 110 + 260, () => {
      const slot = root.current?.querySelector(`[data-sun="${day.wave}"]`), to = stage.at(slot);
      sfx("sun");
      void stage.fly({ src: "/site/app/igra/town/counter/sun.webp?v=1", from: { x: w / 2, y: h * 0.74, size: 118 }, to, ms: 820, arc: 30, spin: 220 }).then(() => {
        setSuns(day.suns.map((s, i) => (i === day.wave ? (closed.gold ? 1 : 2) : s)) as Day["suns"]); setFresh(day.wave);
        if (closed.gold) stage.burst(to, { n: 12, colors: GOLD, spread: 58, up: 50, fall: 26 });
      });
      stage.after(1750, onDone);
    });
  };
  const hit = (i: number) => {
    const s = served.find((x) => x.guest === i);
    if (!s || done.current.has(i)) return;
    done.current.add(i);
    const n = done.current.size - 1, el = root.current?.querySelector(`[data-guest="${i}"] .tn-bust`), face = stage.at(el), b = face.size ?? 80, from = stage.at(root.current?.querySelector(`[data-stand="${s.good}"] img:last-child`)), mouth = { x: face.x + b * 0.06, y: face.y + b * 0.2 };
    sfx("string", n);
    void stage.fly({ src: root.current?.querySelector(`[data-stand="${s.good}"] .piece`)?.getAttribute("src") ?? undefined, from: { ...from, size: from.size ?? 60 }, to: { ...mouth, size: b * 0.46 }, ms: 330, arc: 48, spin: -10 }).then(() => {
      setBites((x) => ({ ...x, [i]: 2 })); setGlow(i);
      sfx("bite", n);
      stage.burst({ x: mouth.x - b * 0.1, y: mouth.y - b * 0.06 }, { n: 7, colors: CRUMBS, size: 5, spread: 26, up: 16, fall: 44, ms: 480 });
      const tag = document.createElement("b");
      tag.className = `tn-plus${s.dream ? " dream" : ""}`; tag.textContent = `+${s.tiles}`; tag.style.left = `${Math.min(w - 34, face.x + b * 0.32)}px`; tag.style.top = `${face.y - b * 0.2}px`;
      stage.layer?.appendChild(tag);
      stage.after(1000, () => tag.remove());
      const gift = s.gave && root.current?.querySelector(`[data-guest="${i}"] .tn-holds > *`);
      if (gift && s.gave !== TILES) {
        const mid = { x: w / 2, y: h * 0.42, size: Math.min(170, w * 0.36) };
        setGiven((x) => [...x, i]); sfx("bow");
        void stage.fly({ pic: gift, from: stage.at(gift), to: mid, ms: 520, arc: 70 }).then(() => { stage.burst(mid, { n: 14, colors: GOLD, size: 9, spread: 110, up: 90, fall: 40, ms: 800 }); void stage.fly({ pic: gift, from: mid, to: { x: 44, y: h + 30, size: 60 }, ms: 620, delay: 420, arc: 10 }); });
      }
      pay(s.tiles, { x: mouth.x + b * 0.1, y: mouth.y }, 120);
      if (s.dream) stage.burst({ x: face.x, y: face.y - b * 0.1 }, { n: 9, colors: GOLD, size: 7, spread: b * 0.72, up: b * 0.6, fall: 14, ms: 620 });
      stage.after(230, () => { setBites((x) => ({ ...x, [i]: 3 })); sfx("bite", n + 1); });
      stage.after(420, () => { if (done.current.size === served.length) finish(full.current); });
    });
    setBites((x) => ({ ...x, [i]: 0 }));
  };
  const sweep = useSweep({
    on: w > 0 && served.length > 0 && !over.current, idle: teach ? 6000 : 2600, pad: 2,
    targets: () => served.filter((s) => !done.current.has(s.guest)).map((s) => ({ id: s.guest, el: root.current!.querySelector(`[data-guest="${s.guest}"]`)! })).filter((x) => x.el),
    onHit: (i, byHand) => { if (!byHand) strokes.current = 9; if (done.current.size === served.length - 1 && strokes.current === 0) full.current = true; hit(i); },
    onStroke: (ids) => { if (ids.length) strokes.current++; },
  });
  // nobody can be served (a chosen good was taken away elsewhere): never a dead end
  useEffect(() => { if (w > 0 && !served.length) { const t = setTimeout(onDone, 500); return () => clearTimeout(t); } }, [w > 0]); // eslint-disable-line react-hooks/exhaustive-deps
  // whatever happens to the show (a phone put to sleep in the middle of it), the day goes on
  const ended = useRef(onDone), eaten = served.length > 0 && served.every((s) => bites[s.guest] === 3);
  ended.current = onDone;
  useEffect(() => { if (!eaten) return; const t = setTimeout(() => ended.current(), 6500); return () => clearTimeout(t); }, [eaten]);
  const v = Math.min(1.5, Math.max(0.82, h / 720)), S = Math.round(172 * v), porchH = h - S, size = Math.max(30, Math.min(52, porchH * 0.1)), W0 = Math.min(w, 620), boxW = 84 * v, each = Math.min(S * 0.5, (W0 - boxW - 40) / Math.max(1, goods.length));
  const views: PorchGuest[] = wave.guests.map((g, i) => {
    const b = bites[i];
    if (g.got) return { who: g.who, mood: "joy", hand: g.got, bites: 2 };
    const s = served.find((x) => x.guest === i);
    const holds = g.holds && !given.includes(i) ? (g.holds === TILES ? <Pic n="tile" /> : holdPic?.(g.holds)) : undefined;
    if (!s) return { holds, who: g.who, mood: "wish", dream: g.dream, or: g.or, candle: !!g.candle };
    if (b === undefined || b === 0) return { who: g.who, mood: "glad", dream: b === undefined ? s.good : undefined, lit: b === undefined ? "dream" : undefined, candle: !!g.candle, holds };
    return { holds, who: g.who, mood: "joy", hand: s.good, bites: b === 3 ? 2 : 1, fed: glow === i || b === 3 };
  });
  return (
    <div ref={root} className="tn-day tn-serve" {...sweep}>
      {w > 0 && (
        <>
          <Porch areaRef={area} w={w} h={porchH + 10} top={Math.max(size + 14, 52)} light={lightOf(day.wave)} guests={views} born={-1} />
          <div className="tn-hud"><BackButton onBack={onBack} /><Suns suns={suns} now={fresh === undefined ? day.wave : undefined} size={size} fresh={fresh} /><i style={{ width: 44 }} /></div>
          <div className="tn-desk" style={{ height: S, "--p": `${S * 1.02}px` } as CSSProperties}>
            <div style={{ width: W0 }}>
              <span className="stands">
                {goods.map((id, i) => <span key={id} data-stand={id} className={left.includes(id) ? "" : "empty"} style={{ width: each, "--i": i } as CSSProperties}><Pic n="stand" />{/* what the guest carries away: loaded before it is needed */}<img className="piece" src={pieceSrc(id)} alt="" /><GoodPic id={id} size={Math.round(each * 0.78)} /></span>)}
              </span>
              <span ref={box} className="till" style={{ width: boxW }}><CashBox tokens={tokens} big /></span>
            </div>
          </div>
          {praise && <b className="tn-praise">{W.dreams}</b>}
          {teach && !Object.keys(bites).length && <Pic n="glove" className="tn-glove sweep" />}
        </>
      )}
      <div className="tn-layer" ref={layer} />
    </div>
  );
}
