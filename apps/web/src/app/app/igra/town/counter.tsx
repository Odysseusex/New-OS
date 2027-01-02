/* eslint-disable @next/next/no-img-element */
"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { good, isDairy, recipeOf } from "./goods";
import { RULE_NAMES } from "./names";
import { CratePic, GoodPic } from "./pics";
import { ART, Pic, Porch, faceSrc, type Light, type PorchGuest } from "./porch";
import { sunNow } from "./rules";
import { sfx } from "./sfx";
import { SQUASH, move, pop, useStage, type Stage } from "./stage";
import { planOf, seats, stickers, takes, wave as waveOf } from "./waves";
import VAN from "./van.json";
import { trailerBox, trailerLeft, vanBox, vanPictures } from "./van";
import type { Crate, Day, Guest, Id, Wave } from "./types";
import { W } from "./words";

// The brain of the game: six dreams, at most ten goods, a van with a few places. Everything that answers the question «can everybody be made happy
// with one trip?» is on this one screen: bubbles, stickers with their crates, the van filling, the small sun behind it.

const ROAD = "/site/app/igra/town/road";
export const lightOf = (wave: number): Light => (["morning", "noon", "gold"] as const)[wave] ?? "noon";

/* ── shared by the day's screens ── */
/** Three suns of the day; `now` = the wave being played. */
export function Suns({ suns, now, size = 34, fresh, bare }: { suns: (0 | 1 | 2)[]; now?: number; size?: number; fresh?: number; /** No outline where there is no sun. */ bare?: boolean }) {
  return (
    <span className="tn-suns" aria-hidden style={{ "--s": `${size}px` } as CSSProperties}>
      {suns.map((s, i) => (
        <i key={i} className={`${s ? "on" : ""}${i === now ? " now" : ""}${i === fresh ? " fresh" : ""}`} data-sun={i}>
          {(s > 0 || !bare) && <Pic n={s ? "sun" : "sun-place"} />}
          {s === 2 && <Pic n="cloud" className="cloud" />}
        </i>
      ))}
    </span>
  );
}
/** The wooden box with the town's tiles. */
export const CashBox = ({ tokens, big }: { tokens: number; big?: boolean }) => (
  <span className={`tn-box${big ? " big" : ""}`} data-box>
    <Pic n="box" />
    <b data-tokens>{tokens}</b>
  </span>
);
export const BackButton = ({ onBack }: { onBack: () => void }) => (
  <button className="tn-back" onClick={onBack} aria-label={W.back}>
    <svg width="22" height="22" viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
  </button>
);
/** What a guest shows while the goods are being chosen. */
export const guestView = (g: Guest, chosen: Id[], holds?: (id: Id) => ReactNode): PorchGuest => {
  if (g.got) return { who: g.who, mood: "joy", hand: g.got, bites: 2 };
  const t = takes(g, chosen);
  return { who: g.who, mood: t ? "glad" : "wish", dream: g.dream, or: g.or, lit: t ? (t === g.dream ? "dream" : "or") : undefined, candle: !!g.candle, holds: g.holds ? (g.holds === "tiles" ? <Pic n="tile" /> : holds?.(g.holds)) : undefined };
};

/* ── the sheet's sizes ── */
export function sheetPlan(w: number, h: number, goods: number) {
  const W0 = Math.min(w, 620), v = Math.min(1.5, (W0 / 390) * 1.1, Math.max(0.82, h / 680)), rows = goods > 5 ? 2 : 1, cols = rows === 2 ? Math.ceil(goods / 2) : Math.max(3, goods), gap = W0 < 350 ? 5 : 7, side = W0 < 350 ? 7 : 9;
  const tile = Math.floor(Math.min((W0 - side * 2 - gap * (cols - 1)) / cols, (rows === 1 ? 104 : 100) * v)), high = Math.round(Math.min((rows === 1 ? 98 : 80) * v, tile * 1.24)), band = Math.round(Math.min(150, 112 * v)), strip = Math.round(Math.min(64, 47 * v)), bar = Math.round(Math.min(70, 54 * Math.max(0.94, v)));
  return { W0, gap, side, tile, high, band, strip, bar, rows, h: 13 + band + strip + bar + rows * high + (rows - 1) * gap + 7 * 3 + 9 };
}
type Sheet = ReturnType<typeof sheetPlan>;

/* ── the van ── */
interface Parked { key: string; crates: Crate[] }
/** Who stands where: what was there stays, newcomers stand behind, the can stands first. */
function park(was: string[], now: Parked[]): Parked[] {
  const by = new Map(now.map((p) => [p.key, p])), kept = was.filter((k) => by.has(k)), all = [...kept, ...now.map((p) => p.key).filter((k) => !kept.includes(k))];
  return (by.has("can") ? ["can", ...all.filter((k) => k !== "can")] : all).map((k) => by.get(k)!);
}
type Side = ReturnType<typeof vanBox>;
function VanBand({ day, sheet, parked, door, lit, total, trip2, gone, cloud, stage }: { day: Day; sheet: Sheet; parked: Parked[]; door: Crate | null; lit: number; total: number; trip2: boolean; gone: boolean; cloud: boolean; stage: Stage }) {
  const w = waveOf(day), n = seats(w), cat = w.rule === "cat", dairy = w.rule === "dairy", van = vanBox(n), inner = sheet.W0 - sheet.side * 2, B = sheet.band;
  const over = parked.slice(w.places), count = Math.min(4, Math.max(2, over.length)), trailer = trailerBox(count), hang = trailerLeft(count), k = Math.min((B + 4) / 378, (inner - 6) / (van.w + 249));
  const size = van.crate * k, free = inner - van.w * k, doorW = door ? size * 1.25 : 0, x = gone ? inner + 40 : trip2 ? Math.min(free - 2, Math.max(free / 2, hang * k + 2)) : Math.max(doorW, (free + doorW) / 2), base = B - van.h * k - 5;
  const spot = (i: number): { x: number; y: number; s: number } => {
    const own = i < w.places, shift = dairy && own ? 1 : 0, p = own ? van.slots[i + shift] : trailer.slots[i - w.places] ?? trailer.slots[trailer.slots.length - 1];
    return { x: (own ? p[0] : p[0] - hang) * k, y: p[1] * k, s: size };
  };
  const canIn = parked[0]?.key === "can", a = van.slots[0], canAt = { x: (canIn ? (a[0] + van.slots[1][0]) / 2 : a[0]) * k, y: a[1] * k, s: size * (canIn ? 1.42 : 1.12) };
  const rise = total ? lit / total : 0, sun = B * 0.5, sx = gone ? inner * 0.5 : x + (van.slots[0][0] + van.slots[van.slots.length - 1][0]) * 0.5 * k;
  const box = (c: { x: number; y: number; s: number }): CSSProperties => ({ width: c.s, height: c.s, transform: `translate3d(${c.x - c.s / 2}px, ${c.y - (c.s * 187) / 192}px, 0)` });
  const wheels = (s: Side, dx: number) => s.wheels.map(([wx, wy], i) => <img key={i} className={`wheel${gone ? " go" : ""}`} src={`${ROAD}/wheel.webp?v=1`} alt="" style={{ width: VAN.wheel * k, left: dx + wx * k - (VAN.wheel * k) / 2, top: wy * k - (VAN.wheel * k) / 2 }} />);
  return (
    <div className="tn-band" style={{ height: B + 14 }}><div style={{ height: B }}>
      <span className="tn-land sky">
      <span className={`tn-rise${rise === 1 ? " full" : ""}${cloud ? " hid" : ""}`} data-rise style={{ width: sun, height: sun, left: -sun / 2, transform: `translate3d(${sx}px, ${B * (0.62 - 0.56 * rise)}px, 0)` }}>
        <i className="rays" /><Pic n="sun" /><Pic n="cloud" className="cloud" />
      </span>
      <i className="hill a" /><i className="hill b" /><i className="road" /></span>
      {door && <span className={`tn-door${trip2 && hang * k > x - doorW ? " away" : ""}`} data-door={door} style={{ width: size * 1.22, left: 1 }}><Pic n="mat" /><CratePic crate={door} size={Math.round(size)} /></span>}
      <span className="tn-cv" data-van style={{ width: van.w * k, height: van.h * k, top: base, transform: `translate3d(${x}px, 0, 0)` }}>
        <span className={`tn-ct${trip2 ? " on" : ""}`} style={{ width: trailer.w * k, height: trailer.h * k, left: -hang * k }}><img src={`${ROAD}/trailer-${count}.webp?v=1`} alt="" draggable={false} /></span>
        <i className="body"><img src={`${ROAD}/van-${n}.webp?v=1`} alt="" draggable={false} />
          {van.sacks?.slice(0, 2).map(([sx0, sy0], i) => <span key={i} className="sack" style={{ width: van.sack! * k, left: sx0 * k - (van.sack! * k) / 2, top: sy0 * k - van.sack! * k * 0.97 }}><CratePic crate={i ? "bran" : "flour"} size={Math.round(van.sack! * k)} /></span>)}
        </i>
        {cat && <span className="tn-cat" style={box({ ...spot(0), x: van.slots[n - 1][0] * k, s: size * 1.06 })}><Pic n="cat" /></span>}
        {dairy && <span className={`tn-can${canIn ? " full" : ""}`} data-seat="can" style={box(canAt)}><Pic n="can" />{canIn && <em>{parked[0].crates.map((c) => <CratePic key={c} crate={c} size={Math.round(size * 0.52)} />)}</em>}</span>}
        {parked.map((p, i) => (p.key === "can" ? null : <Crated key={p.key} id={p.crates[0]} style={box(spot(i))} size={Math.round(size)} stage={stage} />))}
        <img className="front" src={`${ROAD}/van-${n}-front.webp?v=1`} alt="" draggable={false} />
        <span className={`tn-ct front${trip2 ? " on" : ""}`} style={{ width: trailer.w * k, height: trailer.h * k, left: -hang * k }}><img src={`${ROAD}/trailer-${count}-front.webp?v=1`} alt="" draggable={false} />{wheels(trailer, 0)}</span>
        {wheels(van, 0)}
      </span>
    </div></div>
  );
}
/** A crate flies in from the sticker that needs it and lands with a squash; taken back it flies home. */
const FLY = 380;
function Crated({ id, style, size, stage }: { id: Crate; style: CSSProperties; size: number; stage: Stage }) {
  const ref = useRef<HTMLSpanElement>(null), from = useRef<Element | null>(null);
  useLayoutEffect(() => {
    const el = ref.current!, root = el.closest(".tn-day"), card = root?.querySelector(`.tn-good.just [data-cr="${id}"]`);
    from.current = card ?? null;
    const wait = Number(card?.getAttribute("data-n") ?? 0) * 85;
    const inner = el.firstElementChild;
    if (!card) { pop(inner, 200); return; }
    // the seat is read after the crate has been placed, without the move of the van
    const at = stage.at(el);
    void stage.fly({ pic: inner?.querySelector("img"), from: { ...stage.at(card) }, to: { ...at, size }, ms: FLY, delay: wait, arc: 34, spin: -8 });
    move(inner, [{ transform: "scale(0)", opacity: 0 }, { transform: "scale(0)", opacity: 0 }], FLY + wait - 20);
    move(inner, SQUASH, 360, { delay: FLY + wait - 20, fill: "none" });
    stage.after(FLY + wait - 20, () => sfx("crate", Number(card.getAttribute("data-n") ?? 0)));
    return () => { const home = root?.querySelector(`[data-good="${card.closest("[data-good]")?.getAttribute("data-good")}"] [data-cr="${id}"]`); if (home && stage.layer) void stage.fly({ pic: inner?.querySelector("img"), from: { ...at, size }, to: stage.at(home), ms: 260, arc: 18 }); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <span ref={ref} className="tn-crate" data-seat={id} style={style}><i><CratePic crate={id} size={size} /></i></span>;
}

/* ── the recipe, read at once ── */
export function RecipeStrip({ id, height, idle }: { id: Id | null; height: number; idle?: ReactNode }) {
  const s = Math.round(height * 0.66);
  return (
    <div className="tn-strip" style={{ height }}>
      {!id ? idle ?? <i className="ornament" /> : (
        <div key={id} className="in">
          <b>{good(id).name}</b>
          {recipeOf(id).map((r, i) => (
            <span key={r.id} style={{ "--i": i } as CSSProperties}>
              <i>{r.id === "sesame" || r.id === "starter" ? <Pic n={r.id} size={s} /> : <CratePic crate={r.id as Crate} size={s} />}{r.n > 0 && <em>{r.n}</em>}</i>
              <small>{r.name.split(" ")[0]}</small>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/** Every picture of the day at the door, to be loaded while the town is looked at. */
export const dayPictures = (d: Day): string[] => [
  ...["noon", "gold", "dusk", "rail", "counter", "sun", "sun-place", "cloud", "tile", "box", "hat", "stand", "mat"].map((n) => `${ART}/${n}.webp?v=1`),
  ...Array.from(new Set(d.waves.flatMap((x) => x.guests.map((g) => g.who)))).flatMap((who) => (["wish", "glad", "joy"] as const).map((m) => faceSrc(who, m))),
  ...vanPictures(seats(d.waves[0]), 2),
];

/* ── the screen ── */
export interface CounterProps {
  day: Day;
  tokens: number;
  onChoose: (id: Id) => void;
  onHint: () => void;
  onGo: () => void;
  onBack: () => void;
  /** A picture of a decoration a guest has brought. */
  holdPic?: (id: Id) => ReactNode;
  /** A pale hand shows the first tap. */
  teach?: boolean;
  /** People walk up (after a serving, in the morning); false = they stand there already. */
  arrive?: boolean;
}
export function Counter({ day, tokens, onChoose, onHint, onGo, onBack, holdPic, teach, arrive = true }: CounterProps) {
  const { stage, root, layer, w, h } = useStage(), wave: Wave = waveOf(day), plan = planOf(day), goods = stickers(day), key = `${day.n}.${day.wave}`, sheet = sheetPlan(w, h, goods.length);
  const [just, setJust] = useState<Id | null>(null), [look, setLook] = useState<Id | null>(null), [gone, setGone] = useState(false), hold = useRef(0), held = useRef(false), start = useRef({ x: 0, y: 0 });
  const parked = useRef<{ key: string; list: Parked[] }>({ key: "", list: [] }), wasLit = useRef<number[]>([]), wasTrip = useRef<number>(plan.trips), wasAll = useRef(false);
  const units: Parked[] = [...plan.van, ...plan.trailer].map((c) => (wave.rule === "dairy" && isDairy(c[0]) ? { key: "can", crates: c } : { key: c[0], crates: c }));
  const list = park(parked.current.key === key ? parked.current.list.map((p) => p.key) : [], units);
  const steps = useMemo(() => plan.lit.filter((i) => !wasLit.current.includes(i)), [plan.lit.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  const trip2 = plan.trailer.length > 0, cloud = sunNow(day) === "cloud", left = wave.guests.filter((g) => !g.got).length;
  useLayoutEffect(() => { parked.current = { key, list }; });
  useEffect(() => { setJust(null); setLook(null); setGone(false); wasLit.current = []; }, [key]);
  useEffect(() => {
    steps.forEach((i, n) => stage.after(90 + n * 110, () => sfx("string", wasLit.current.length - steps.length + n)));
    wasLit.current = plan.lit;
    if (plan.trips === 2 && wasTrip.current === 1 && plan.trailer.length) stage.after(160, () => sfx("put"));
    wasTrip.current = plan.trips;
    if (plan.all && !wasAll.current) stage.after(260 + steps.length * 110, () => {
      if (cloud) return;
      sfx("sun");
      stage.burst(stage.at(root.current?.querySelector("[data-rise]")), { n: 12, colors: ["#ffe27a", "#fff6cf", "#ffb627"], spread: 70, up: 46, fall: 20, size: 7 });
    });
    wasAll.current = plan.all;
    // the can is filled from the sticker too
    const can = root.current?.querySelector('[data-seat="can"]');
    if (can && just) root.current?.querySelectorAll(".tn-good.just [data-cr]").forEach((el) => {
      const c = el.getAttribute("data-cr") as Crate;
      if (!isDairy(c)) return;
      void stage.fly({ pic: el.querySelector("img"), from: stage.at(el), to: { ...stage.at(can), size: 18 }, ms: FLY, arc: 30 }).then(() => { move(can.querySelector("img"), SQUASH, 340); sfx("milk"); });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [day.chosen.join()]);

  const choose = (id: Id) => {
    if (gone) return;
    const on = day.chosen.includes(id);
    sfx(on ? "undo" : "lift");
    setJust(on ? null : id);
    setLook(on ? day.chosen.filter((x) => x !== id).at(-1) ?? null : id);
    onChoose(id);
  };
  const press = (e: React.PointerEvent, id: Id) => {
    held.current = false; start.current = { x: e.clientX, y: e.clientY };
    clearTimeout(hold.current);
    hold.current = window.setTimeout(() => { held.current = true; setLook(id); sfx("tick"); }, 260);
  };
  const release = () => clearTimeout(hold.current);
  const go = () => {
    if (!day.chosen.length) { root.current?.querySelectorAll(".tn-good").forEach((el, i) => move(el, [{ transform: "none" }, { transform: "translateY(-9px) scale(1.04)" }, { transform: "none" }], 340, { delay: i * 45 })); sfx("tick"); return; }
    if (gone) return;
    setGone(true); sfx("engine");
    stage.after(620, onGo);
  };
  const porchH = h - sheet.h, size = Math.max(28, Math.min(46, porchH * 0.115)), top = Math.round(Math.max(size + 14, w < 350 ? 46 : 52));
  const views = wave.guests.map((g) => guestView(g, day.chosen, holdPic)), firstGood = goods.find((g) => !g.on)?.id;
  return (
    <div ref={root} className={`tn-day tn-counter${gone ? " gone" : ""}`}>
      {w > 0 && (
        <>
          <Porch key={key} w={w} h={porchH + 8} top={top} light={lightOf(day.wave)} guests={views} born={arrive ? 60 : -1} steps={steps} />
          <div className="tn-hud">
            <BackButton onBack={onBack} />
            <Suns suns={day.suns.map((x, i) => (i === day.wave ? 0 : x))} now={day.wave} size={size} />
            <CashBox tokens={tokens} />
          </div>
          {wave.rule && <RuleSign key={`r${key}`} rule={wave.rule} />}
          <div className="tn-sheet" style={{ height: sheet.h }}>
            <div className="in" style={{ width: sheet.W0, padding: `0 ${sheet.side}px` }}>
              <VanBand day={day} sheet={sheet} parked={list} door={day.door} lit={plan.lit.length} total={left} trip2={trip2} cloud={cloud} gone={gone} stage={stage} />
              <RecipeStrip id={look} height={sheet.strip} />
              <div className="tn-goods" style={{ gap: sheet.gap }}>
                {goods.map((g, i) => (
                  <button key={`${key}${g.id}`} data-good={g.id} aria-label={good(g.id).name} aria-pressed={g.on} className={`tn-good${g.on ? " on" : ""}${g.id === just ? " just" : ""}${!g.on && g.crates.length > 0 && g.more === 0 ? " free" : ""}`} style={{ width: sheet.tile, height: sheet.high, "--i": i } as CSSProperties}
                    onPointerDown={(e) => press(e, g.id)} onPointerMove={(e) => { if (Math.hypot(e.clientX - start.current.x, e.clientY - start.current.y) > 8) release(); }} onPointerUp={release} onPointerCancel={release} onPointerLeave={release}
                    onClick={() => { release(); if (!held.current) choose(g.id); held.current = false; }} onContextMenu={(e) => e.preventDefault()}>
                    <GoodPic id={g.id} size={Math.round(Math.min(sheet.tile - 8, sheet.high * 0.72))} />
                    <span className="crates">{g.crates.map((c, n) => <i key={c.crate} data-cr={c.crate} data-n={n} className={c.paid ? "paid" : ""}><CratePic crate={c.crate} size={Math.round(Math.min(sheet.high * 0.25, (sheet.tile - 1) / Math.max(3.4, g.crates.length)))} /></i>)}</span>
                    {teach && !day.chosen.length && g.id === firstGood && <Pic n="glove" className="tn-glove tap" />}
                  </button>
                ))}
              </div>
              <div className="tn-bar" style={{ height: sheet.bar }}>
                <button className="tn-puff hat" onClick={() => { sfx("tick"); setJust(null); onHint(); }}><Pic n="hat" /><small>{W.hint}</small></button>
                <button className={`tn-puff go${day.chosen.length ? "" : " idle"}${plan.all && !cloud ? " ready" : ""}`} onClick={go}>{W.go}</button>
              </div>
            </div>
          </div>
        </>
      )}
      <div className="tn-layer" ref={layer} />
    </div>
  );
}
/** The evening's own rule: a picture over the door, its name once. */
const SIGN = { birthday: "candle", dairy: "can", cat: "cat", new: "sun" } as const;
function RuleSign({ rule }: { rule: keyof typeof RULE_NAMES }) {
  return <div className="tn-rule"><Pic n="plaque" /><span><Pic n={SIGN[rule]} /><b>{RULE_NAMES[rule]}</b></span></div>;
}
export { ART };
