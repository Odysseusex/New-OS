/* eslint-disable @next/next/no-img-element */
"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { GoodPic, goodSrc } from "./pics";
import { BackButton, CashBox, Suns, boxPic, lightOf, plateOf } from "./counter";
import { given } from "./handover";
import { ART, Pic, Porch, pieceSrc, type PorchGuest } from "./porch";
import type { Closed, Served } from "./rules";
import { sfx } from "./sfx";
import { SQUASH, move, useStage } from "./stage";
import { useSweep } from "./sweep";
import { TILES, wave as waveOf } from "./waves";
import type { Day, Id, Town } from "./types";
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
  goods?: Town["goods"];
  /** A picture of a decoration a guest has brought. */
  holdPic?: (id: Id) => ReactNode;
}
type Bite = 0 | 1 | 2 | 3 | 4 | 5; // on its way · on the plate · at the lips · one bite · two bites · laid down
const GOLD = ["#ffe27a", "#fff6cf", "#ffb627", "#ff8f5a"], CRUMBS = ["#e9b265", "#c9823a", "#fff0cf"], PAPER = ["#ff6b57", "#ffd23f", "#3fb8a9", "#fff6e0", "#6fb1ff", "#ff9fc0"];

export function Serve({ day, tokens, served, closed, onBack, onDone, teach, holdPic, goods: made }: ServeProps) {
  const { stage, root, layer, w, h } = useStage(), wave = waveOf(day), [coming, setComing] = useState<Id | null>(() => given.good?.id ?? null);
  const [bites, setBites] = useState<Record<number, Bite>>({}), [suns, setSuns] = useState(day.suns.map((s, i) => (i === day.wave ? 0 : s)) as Day["suns"]), [fresh, setFresh] = useState<number>();
  const [praise, setPraise] = useState(false), done = useRef(new Set<number>()), count = useRef(tokens), box = useRef<HTMLSpanElement>(null), strokes = useRef(0), over = useRef(false), full = useRef(false);
  const goods = useMemo(() => Array.from(new Set(served.map((s) => s.good).concat(day.chosen))), [served, day.chosen]), [left, setLeft] = useState<Id[]>(goods), [given2, setGiven] = useState<number[]>([]);
  const plate = () => root.current?.querySelector<HTMLElement>("[data-tokens]");
  const pay = (n: number, from: { x: number; y: number }, delay = 0) => {
    const show = Math.min(4, Math.max(1, Math.round(n / 3)));
    for (let i = 0; i < show; i++) {
      const part = Math.floor((n * (i + 1)) / show) - Math.floor((n * i) / show);
      void stage.fly({ src: "/site/app/igra/town/counter/tile.webp?v=1", from: { x: from.x + (i - show / 2) * 9, y: from.y, size: 24 }, to: { ...stage.at(box.current?.querySelector("img")), size: 20 }, ms: 520, delay: delay + i * 75, arc: 76, spin: 360 }).then(() => {
        count.current += part;
        const p = plate();
        if (p) p.textContent = String(count.current);
        const img = box.current?.querySelector("img"), full = `${ART}/${boxPic(count.current)}.webp?v=1`;
        if (img && img.getAttribute("src") !== full) img.src = full;
        move(img, SQUASH, 260);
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
      // the last of it is sold
      if (i >= closed.tiles - goods.length) stage.after(130, () => setLeft((x) => x.filter((id) => id !== s.getAttribute("data-stand"))));
    });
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
    const n = done.current.size - 1, el = root.current?.querySelector(`[data-guest="${i}"]`), [x, y, size, mouth] = (el?.getAttribute("data-land") ?? "0,0,40,0").split(",").map(Number), b = stage.at(el).size ?? 80, from = stage.at(root.current?.querySelector(`[data-stand="${s.good}"] img:last-child`)), set = (k: Bite) => setBites((v) => ({ ...v, [i]: k }));
    sfx("string", n);
    set(0);
    void stage.fly({ src: pieceSrc(s.good), from: { ...from, size: from.size ?? 60 }, to: { x, y, size }, ms: 330, arc: 6, spin: -10 }).then(() => {
      set(1);
      stage.after(90, () => set(2));
      stage.after(270, () => {
        set(3); sfx("bite", n);
        stage.burst({ x, y: mouth + size * 0.12 }, { n: 7, colors: CRUMBS, size: 5, spread: 26, up: 14, fall: 44, ms: 480 });
        const tag = document.createElement("b");
        tag.className = `tn-plus${s.dream ? " dream" : ""}`; tag.textContent = `+${s.tiles}`; tag.style.left = `${Math.min(w - 34, x + b * 0.42)}px`; tag.style.top = `${mouth - b * 0.3}px`;
        stage.layer?.appendChild(tag);
        stage.after(1000, () => tag.remove());
        const gift = s.gave && root.current?.querySelector(`[data-guest="${i}"] .tn-holds > i > *`);
        if (gift && s.gave !== TILES) {
          const mid = { x: w / 2, y: h * 0.42, size: Math.min(170, w * 0.36) };
          setGiven((v) => [...v, i]); sfx("bow");
          void stage.fly({ pic: gift, from: stage.at(gift), to: mid, ms: 520, arc: 70 }).then(() => { stage.burst(mid, { n: 14, colors: GOLD, size: 9, spread: 110, up: 90, fall: 40, ms: 800 }); void stage.fly({ pic: gift, from: mid, to: { x: 44, y: h + 30, size: 60 }, ms: 620, delay: 420, arc: 10 }); });
        }
        // the tiles somebody has brought go into the box with the rest
        else if (gift) { setGiven((v) => [...v, i]); void stage.fly({ pic: gift, from: stage.at(gift), to: { ...stage.at(box.current?.querySelector("img")), size: 26 }, ms: 560, arc: 70, spin: 360 }); }
        pay(s.tiles, { x: x + b * 0.2, y: y }, 100);
      });
      stage.after(480, () => { set(4); sfx("bite", n + 1); });
      stage.after(720, () => { set(5); if (done.current.size === served.length) finish(full.current); });
    });
  };
  /** A touched good goes to everybody who waits for it. */
  const hand = (id: Id) => { if (over.current) return; strokes.current++; served.filter((s) => s.good === id && !done.current.has(s.guest)).forEach((s, k) => stage.after(k * 170, () => hit(s.guest))); };
  const sweep = useSweep({
    on: w > 0 && served.length > 0 && !over.current, idle: teach ? 7000 : 2800, pad: Math.min(18, w * 0.03),
    targets: () => served.filter((s) => !done.current.has(s.guest)).map((s) => ({ id: s.guest, el: root.current!.querySelector(`[data-guest="${s.guest}"]`)! })).filter((x) => x.el),
    onHit: (i, byHand) => { if (!byHand) strokes.current = 9; if (done.current.size === served.length - 1 && strokes.current === 0) full.current = true; hit(i); },
    onStroke: (ids) => { if (ids.length) strokes.current++; },
  });
  // nobody can be served (a chosen good was taken away elsewhere): never a dead end
  useEffect(() => { if (w > 0 && !served.length) { const t = setTimeout(onDone, 500); return () => clearTimeout(t); } }, [w > 0]); // eslint-disable-line react-hooks/exhaustive-deps
  // whatever happens to the show (a phone put to sleep in the middle of it), the day goes on
  const ended = useRef(onDone), eaten = served.length > 0 && served.every((s) => bites[s.guest] === 5);
  ended.current = onDone;
  useEffect(() => { if (!eaten) return; const t = setTimeout(() => ended.current(), 6500); return () => clearTimeout(t); }, [eaten]);
  const v = Math.min(1.5, Math.max(0.82, h / 720)), W0 = Math.min(w, h > 1000 ? 730 : 620), boxW = 84 * v, wide = (W0 - boxW - 40) / Math.max(1, goods.length);
  // the glass is only as high as what stands in it
  const S = Math.round(Math.max(138 * v, Math.min(176 * v, (wide * 1.3 + 24) / 0.71))), porchH = h - S, size = Math.max(30, Math.min(w > 700 ? 66 : 52, porchH * 0.1)), each = Math.min(S * 0.5, wide);
  const views: PorchGuest[] = wave.guests.map((g, i) => {
    const b = bites[i];
    if (g.got) return { who: g.who, mood: "glad", plate: plateOf(g.got, made), hand: g.got, bites: 4 };
    const s = served.find((x) => x.guest === i);
    const holds = g.holds && !given2.includes(i) ? (g.holds === TILES ? <Pic n="tile" size={44} /> : holdPic?.(g.holds)) : undefined;
    if (!s) return { holds, who: g.who, mood: "wish", dream: g.dream, or: g.or, candle: !!g.candle };
    if (b === undefined) return { who: g.who, mood: "glad", dream: s.good, lit: "dream", candle: !!g.candle, holds };
    return { holds, who: g.who, mood: b === 3 || b === 4 ? "joy" : "glad", plate: plateOf(s.good, made), hand: b ? s.good : undefined, bites: b ? b - 1 : 0, fed: b > 2 };
  });
  // the finished good comes over from the kitchen and is set on its glass
  useLayoutEffect(() => {
    const g = given.good;
    if (!w || !g) return;
    given.good = undefined;
    const box = root.current!.getBoundingClientRect(), to = root.current?.querySelector(`[data-stand="${g.id}"] img:last-child`);
    if (!to) { setComing(null); return; }
    // the glass case slides up under it: measured where it will stand
    const r = to as HTMLElement, st = r.parentElement!, desk = root.current!.querySelector<HTMLElement>(".tn-desk")!, sx = st.offsetLeft + (st.offsetParent as HTMLElement).offsetLeft + ((st.offsetParent as HTMLElement).offsetParent as HTMLElement).offsetLeft + r.offsetLeft + r.offsetWidth / 2, sy = h - desk.offsetHeight + (st.offsetParent as HTMLElement).offsetTop + st.offsetTop + r.offsetTop + r.offsetHeight / 2;
    void stage.fly({ src: goodSrc(g.id, 840), from: { x: g.x - box.left, y: g.y - box.top, size: g.size }, to: { x: sx, y: sy, size: r.offsetWidth }, ms: 560, arc: 10 }).then(() => { setComing(null); sfx("put", 2); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [w > 0]);
  const left2 = served.filter((s) => bites[s.guest] === undefined).map((s) => s.guest);
  return (
    <div ref={root} className="tn-day tn-serve" {...sweep}>
      {w > 0 && (
        <>
          <Porch w={w} h={porchH} low={porchH + S * 0.24} top={Math.max(size + 14, w > 700 ? 74 : 52)} light={lightOf(day.wave)} guests={views} born={-1} />
          <div className={`tn-hud${w > 700 ? " wide" : ""}`}><BackButton onBack={onBack} /><Suns suns={suns} now={fresh === undefined ? day.wave : undefined} size={size} fresh={fresh} /><i style={{ width: 44 }} /></div>
          <div className="tn-desk" style={{ height: S, "--p": `${S * 1.02}px` } as CSSProperties}>
            <div style={{ width: W0 }}>
              <span className="stands">
                {goods.map((id, i) => <span key={id} data-stand={id} className={`${left.includes(id) ? "" : "empty"}${coming === id ? " coming" : ""}`} onPointerDown={() => hand(id)} style={{ width: each, "--i": i } as CSSProperties}><Pic n="stand" /><GoodPic id={id} size={Math.round(each * 0.78)} /></span>)}
              </span>
              <span ref={box} className="till" style={{ width: boxW }}><CashBox tokens={tokens} big /></span>
            </div>
          </div>
          {praise && <b className="tn-praise" style={{ top: size + 12, fontSize: Math.min(54, w * 0.088) }}>{W.dreams}</b>}
          <Lead key={left2.join()} ids={left2} delay={teach && !Object.keys(bites).length ? 500 : 3600} root={root} w={w} />
        </>
      )}
      <div className="tn-layer" ref={layer} />
    </div>
  );
}
/** The hand goes along the lips of those who still wait, row after row: where the finger should go. */
function Lead({ ids, delay, root, w }: { ids: number[]; delay: number; root: React.RefObject<HTMLDivElement>; w: number }) {
  const el = useRef<HTMLImageElement>(null);
  useEffect(() => {
    if (!ids.length) return;
    let a: Animation | undefined;
    const t = setTimeout(() => {
      const box = root.current!.getBoundingClientRect(), g = el.current!, S = g.offsetWidth, rows = new Map<number, { x: number; y: number; b: number }[]>();
      for (const i of ids) { const r = root.current!.querySelector(`[data-guest="${i}"]`)?.getBoundingClientRect(); if (r) { const k = Math.round(r.top); rows.set(k, [...(rows.get(k) ?? []), { x: r.left + r.width / 2 - box.left, y: r.top + r.height * 0.62 - box.top, b: r.width }]); } }
      const way: [number, number][] = [];
      Array.from(rows.entries()).sort((p, q) => p[0] - q[0]).forEach(([, r], k) => { r.sort((p, q) => p.x - q.x); const pts: [number, number][] = [[r[0].x - r[0].b * 0.3, r[0].y], [r[r.length - 1].x + r[0].b * 0.3, r[0].y]]; way.push(...(k % 2 ? pts.reverse() : pts)); });
      const len = [0]; way.forEach((p, i) => { if (i) len.push(len[i - 1] + Math.hypot(p[0] - way[i - 1][0], p[1] - way[i - 1][1])); });
      // the finger's tip is at 0.3, 0.03 of the picture
      const all = len[len.length - 1], at = ([x, y]: [number, number], s = 1) => `translate3d(${Math.min(w - S * 0.5, x) - S * 0.3}px, ${y - S * 0.03}px, 0) scale(${s})`, ms = 700 + all * 2.1, f: Keyframe[] = [{ transform: at(way[0], 1.2), opacity: 0, offset: 0 }, { transform: at(way[0]), opacity: 1, offset: 0.12 }];
      way.slice(1).forEach((p, i) => f.push({ transform: at(p), opacity: 1, offset: 0.12 + 0.7 * (len[i + 1] / all) }));
      f.push({ transform: at(way[way.length - 1], 1.15), opacity: 0, offset: 0.92 }, { transform: at(way[way.length - 1], 1.15), opacity: 0, offset: 1 });
      a = g.animate(f, { duration: ms, iterations: Infinity, easing: "linear" });
    }, delay);
    return () => { clearTimeout(t); a?.cancel(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <img ref={el} className="tn-glove lead" src={`${ART}/glove.webp?v=1`} alt="" draggable={false} />;
}
/** Every picture of the serving. */
export const servePictures = (d: Day): string[] => [`${ART}/stand.webp?v=1`, ...[1, 2, 3, 4].map((n) => `${ART}/plate-${n}.webp?v=1`), ...Array.from(new Set([...d.chosen, ...waveOf(d).guests.map((g) => g.dream)])).flatMap((id) => [pieceSrc(id), goodSrc(id, 256)])];
