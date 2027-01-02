/* eslint-disable @next/next/no-img-element */
"use client";

import { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { goodPhoto, type DemoState } from "@/components/game/demo-state";
import { Badge, Bar } from "../bits";
import { Crown, Globe, House, Path } from "../icons";
import { useBack } from "../back";
import { OnTop, Pic } from "../m3/level";
import { Panel } from "../panels";
import { Book } from "./book";
import { Build, SitePic, siteName, type Drawer } from "./build";
import { kind as kindOf, plotAt } from "./catalog";
import { SITE_ID } from "./item";
import { LazyTownMap } from "./map-lazy";
import { useEdits, type MapEvent, type TownMapHandle } from "./map";
import { openGoods } from "./goods";
import { FacePic, GoodPic } from "./pics";
import { spotFor } from "./layout";
import { boxed, cellAt } from "./place";
import { brass, giftBar, nextGift } from "./plinth";
import { buildCalls, buildable, chooseSite, deedOf, griffin, griffinOn, needOf, newDay, openPresent, settle, takeBox, unwrap, type Did, type Now } from "./rules";
import { DayRun } from "./run";
import { sfx } from "./sfx";
import { CAMERA, bakeryToPlace } from "./start";
import { CounterPic, Icon, Lunches, Pinned } from "./ui";
import { Window } from "./window";
import type { TownStore } from "./state";
import type { Game, Id, Pay, Site, Thing } from "./types";
import { W } from "./words";
import "./frame.css";

// The first screen: the whole town from edge to edge, and over it only what is used every day. It owns everything that happens ON the map:
// things in hand, «Строить», the day, and the little shows of what has just happened. The level, the two other games and the real gifts
// belong to m3/game.tsx; both sides speak through the props below.

export type TownTab = "home" | "road" | "world" | "league";
const TABS: [TownTab, string, typeof House][] = [["home", W.town, House], ["road", W.gifts, Path], ["world", W.world, Globe], ["league", W.league, Crown]];
export interface TownHomeHandle {
  /** What another game (or a gift, a purchase) has done to the town: shown when the town is looked at next. `griffin`: he may add one thing. */
  tell: (did: Did[], griffin?: boolean) => void;
  /** The player has grown: the town hears its news, the new house comes into the hand. */
  grown: () => void;
  reset: () => void;
}
export interface TownHomeProps {
  store: TownStore; now: () => Now; state: DemoState; hot: boolean;
  level: number; title: string; bar: { have: number; need: number };
  /** Nothing of the frame lies over the town (a game, a receipt, a gift, a new level). */ free: boolean;
  /** …and nothing waits to be shown either. */ rest: boolean;
  tab: TownTab; onTab: (t: TownTab) => void;
  /** The town is busy: gifts and levels wait. */ onBusy: (busy: boolean) => void;
  onPay: (pay: Pay) => void; onGame: (tower: boolean) => void;
  onStar: () => void; onGifts: () => void; onHot: () => void; onSound: () => void; onTouch: () => void;
  back: ReactNode; demo: ReactNode; /** The open tab. */ children: ReactNode;
}
type Sheet = { site: Pick<Site, "kind" | "ref"> & Partial<Site> } | "book" | null;
type Note = { id: number; thing: Thing } | null;
const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));
/** The opening view, a little higher than the plan's middle: the round window needs air over the bakery's roof. */
const LOOK = { i: CAMERA.i - 1.7, j: CAMERA.j - 1.7 };
const GAMES: Game[] = ["town", "m3", "tower"];

export const TownHome = forwardRef<TownHomeHandle, TownHomeProps>(function TownHome(p, ref) {
  const { store, now, state, level, free, rest, tab } = p, town = store.town;
  const map = useRef<TownMapHandle>(null), root = useRef<HTMLDivElement>(null), low = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false), [run, setRun] = useState(false), [hand, setHand] = useState(false), [build, setBuild] = useState(false), [drawer, setDrawer] = useState<Drawer>("works"), [road, setRoad] = useState<0 | 1 | 2 | 3>(2);
  const [sheet, setSheet] = useState<Sheet>(null), [note, setNote] = useState<Note>(null), [news, setNews] = useState<Did[]>([]), [show, setShow] = useState<"" | "bar" | "map">(""), [lamps, setLamps] = useState<Game[] | null>(null), [away, setAway] = useState(false), [size, setSize] = useState({ low: 200, wide: false });
  /** The first look: clouds, then nothing. */ const [clouds, setClouds] = useState<"on" | "off" | "gone">("on");
  const again = useRef(false), helper = useRef(false), playing = useRef(false), touched = useRef(false);
  const edits = useEdits(town!, useCallback((f: Parameters<Parameters<typeof useEdits>[1]>[0]) => { store.act(f); }, [store]));

  const busy = run || hand || build || !!show || news.length > 0 || !!sheet || clouds === "on" || away;
  const { onBusy } = p;
  useLayoutEffect(() => onBusy(busy), [busy, onBusy]);
  useLayoutEffect(() => {
    const el = root.current!, read = () => setSize({ low: low.current?.offsetHeight ?? 200, wide: el.clientWidth > 700 });
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    if (low.current) ro.observe(low.current);
    return () => ro.disconnect();
  }, []);

  useImperativeHandle(ref, () => ({
    tell: (did, g) => { if (g) helper.current = true; if (did.length || g) setNews((n) => [...n, ...did]); if (g && !did.length) setNews((n) => [...n]); },
    grown: () => {
      const r = store.act((t) => settle(t, now()));
      setNews((n) => [...n, ...r[1]]);
    },
    reset: () => { playing.current = false; again.current = false; helper.current = false; setNews([]); setShow(""); setRun(false); setHand(false); setBuild(false); setSheet(null); setNote(null); setLamps(null); edits.undo; setClouds("on"); setReady((r) => r); void wait(60).then(() => setClouds("off")); },
  }), [store, now, edits.undo]);

  /** Into the hand: the map may hear of a new thing a frame or two later than the store. */
  const take = useCallback(async (id: number) => {
    // out of the box it comes where it would stand well, not where the eye happens to be
    const t = store.get(), b = boxed(t, id), s = b && !bakeryToPlace(t) ? spotFor(t, b.kind) : null, n = b ? kindOf(b.kind).size / 2 : 0;
    if (s) { setAway(true); await map.current?.flyTo({ i: s.i + n, j: s.j + n }, undefined, 420); setAway(false); }
    return new Promise<boolean>((done) => {
      let k = 0;
      const go = () => { if (map.current?.take(id)) done(true); else if (++k < 40) requestAnimationFrame(go); else done(false); };
      go();
    });
  }, [store]);
  /* ── the first look: clouds go apart, the light runs out from the bakery, milk is driven home ── */
  useEffect(() => {
    if (!ready) return;
    const t1 = setTimeout(() => setClouds("off"), 120);
    return () => clearTimeout(t1);
  }, [ready]);
  useEffect(() => {
    if (clouds !== "off") return;
    let dead = false;
    const m = map.current;
    void m?.morning(2400);
    void (async () => {
      await wait(1500);
      const t = store.get(), farm = t.things.find((x) => x.kind === "farm"), bakery = t.things.find((x) => x.kind === "bakery");
      if (!dead && !touched.current && farm && bakery) void map.current?.show({ do: "van", from: farm.id, to: bakery.id });
      await wait(700);
      if (!dead) setClouds("gone");
    })();
    return () => { dead = true; };
  }, [clouds, store]);
  // a fresh founder begins with the bakery in the hand
  useEffect(() => {
    if (clouds !== "gone" || !free || !town) return;
    const b = bakeryToPlace(town);
    if (b && !hand) void take(b.id);
  }, [clouds, free, town, hand, take]);

  /* ── news, one after another ── */
  const spot = (id: number) => map.current?.spot(id, 30) ?? null;
  /** A picture flies over the frame. */
  const fly = useCallback(async (html: string, from: Element | { x: number; y: number } | null, to: Element | null, ms = 620, px = 46) => {
    const host = root.current;
    if (!host || !from || !to) return;
    const h = host.getBoundingClientRect(), at = (e: Element | { x: number; y: number }) => { if (!(e instanceof Element)) return e; const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2 - h.left, y: r.top + r.height / 2 - h.top }; }, a = at(from), b = at(to), el = document.createElement("i");
    el.className = "tn-f-fly";
    el.innerHTML = html;
    el.style.width = el.style.height = `${px}px`;
    host.appendChild(el);
    const mid = { x: (a.x + b.x) / 2, y: Math.min(a.y, b.y) - 46 }, pos = (q: { x: number; y: number }, s: number, r: number) => `translate3d(${q.x - px / 2}px, ${q.y - px / 2}px, 0) scale(${s}) rotate(${r}deg)`;
    try { await el.animate([{ transform: pos(a, 0.3, -40), opacity: 0 }, { transform: pos(a, 1.15, 0), opacity: 1, offset: 0.22 }, { transform: pos(mid, 1.1, 120), offset: 0.6 }, { transform: pos(b, 0.55, 360), opacity: 1 }], { duration: ms, easing: "cubic-bezier(0.4, 0, 0.5, 1)" }).finished; } catch { /* the page went away */ }
    el.remove();
    if (to instanceof HTMLElement) to.animate([{ transform: "none" }, { transform: "scale(1.16)" }, { transform: "none" }], { duration: 260 });
  }, []);
  const q = (s: string) => root.current?.querySelector(s) ?? null;
  const one = async (d: Did) => {
    const m = map.current, t = store.get();
    if (!m) return;
    switch (d.t) {
      case "lamp": setShow("bar"); setLamps(d.lit); sfx("lamp"); q(`[data-lamp="${d.game}"]`)?.animate([{ transform: "scale(0.6)" }, { transform: "scale(1.7)" }, { transform: "none" }], { duration: 460, easing: "cubic-bezier(0.2, 1.4, 0.4, 1)" }); await wait(420); return;
      case "lampsOut": await wait(260); sfx("chord"); GAMES.forEach((g, i) => void fly('<img src="/site/app/igra/town/frame/lamp-on.webp?v=1" alt="">', q(`[data-lamp="${g}"]`), q(".hx-level .hx-badge"), 600 + i * 70, 34)); await wait(640); setLamps([]); return;
      case "stars": {
        if (d.why === "suns" || d.why === "first") return;
        setShow("bar");
        const from = d.why === "deed" ? q(`[data-deed="${d.n}"]`) : q(".tn-f-games");
        sfx("leaf");
        for (let k = 0; k < d.n; k++) void fly('<img src="/site/app/igra/level-star.webp" alt="">', from, q(".hx-level .hx-badge"), 560 + k * 90, 40);
        await wait(520 + d.n * 80);
        return;
      }
      case "fed": {
        if (d.to >= d.need) return;
        const id = d.site.kind === "building" ? SITE_ID : d.site.kind === "storey" ? t.things.find((x) => x.home === d.site.ref)?.id : undefined;
        if (id === undefined) return;
        setShow("map");
        const at = spot(id), box = root.current!;
        if (!at || at.x < 60 || at.x > box.clientWidth - 60 || at.y < 90 || at.y > box.clientHeight - size.low - 30) await m.flyTo(id, undefined, 480);
        const to = spot(id);
        if (to) { const mark = document.createElement("i"); mark.className = "tn-f-mark"; mark.style.transform = `translate(${to.x}px, ${to.y}px)`; root.current!.appendChild(mark); await fly('<img src="/site/app/igra/town/counter/basket.webp?v=1" alt="">', { x: box.clientWidth / 2, y: box.clientHeight - size.low - 20 }, mark, 620, 54); mark.remove(); }
        sfx("hammer");
        await m.show({ do: "hop", id });
        return;
      }
      case "built": setShow("map"); await m.flyTo(d.id, undefined, 560); sfx("hammer"); await m.show({ do: "rise", id: d.id }); return;
      case "land": { setShow("map"); const i = Math.floor(d.plot / 10) * 4 + 2, j = (d.plot % 10) * 4 + 2; await m.flyTo({ i, j }, undefined, 560); await m.show({ do: "plot", plot: d.plot }); return; }
      case "storey": { const x = t.things.find((y) => y.home === d.home); if (!x) return; setShow("map"); await m.flyTo(x.id, undefined, 560); sfx("hammer"); await m.show({ do: "rise", id: x.id }); return; }
      case "arrived": {
        const x = d.what === 2 ? t.things.find((y) => y.home === d.home) : t.things.find((y) => y.kind === (d.what === 0 ? "station" : "bakery"));
        if (!x) return;
        setShow("map");
        await m.flyTo(x.id, undefined, 560);
        await m.show({ do: "cheer", id: x.id });
        if (d.kind) { const at = spot(x.id); setShow("bar"); sfx("bow"); await fly('<img src="/site/app/igra/town/frame/parcel.webp?v=1" alt="">', at, q(".tn-f-go"), 760, 56); }
        return;
      }
      case "big": {
        setShow("map");
        sfx("clap");
        const all = t.things.filter((x) => x.home != null).slice(0, 4);
        all.forEach((x, i) => setTimeout(() => void map.current?.show({ do: "cheer", id: x.id }), i * 260));
        await wait(1500);
        const x = d.begun === 2 ? t.things.find((y) => y.home === d.home) : t.things.find((y) => y.kind === (d.begun === 0 ? "station" : "bakery"));
        if (x) { await m.flyTo(x.id, undefined, 700); await m.show({ do: "hop", id: x.id }); await wait(500); }
        return;
      }
      case "bow": {
        // what comes finished goes into the hand at once; a small thing waits under its bow in «Строить»
        if (kindOf(d.kind).group === "decor" || griffinOn(t)) return;
        const r = store.act((n) => unwrap(n, d.kind));
        if (r) { sfx("bow"); setShow(""); await take(r[1].id); await wait(60); }
        return;
      }
      default:
    }
  };
  const step = useRef(one);
  step.current = one;
  const calm = free && tab === "home" && !run && !hand && !build && !sheet && clouds === "gone";
  useEffect(() => {
    if (!calm || playing.current) return;
    if (!news.length && !helper.current) return;
    playing.current = true;
    void (async () => {
      const [d] = news;
      if (d) { await step.current(d); setNews((n) => n.slice(1)); } else {
        // whoever plays only the other games: one thing grows by itself
        helper.current = false;
        const r = store.act((t) => griffin(t, now()));
        if (r) {
          const a = r[1];
          setShow("map");
          await map.current?.flyTo({ i: a.i + 1, j: a.j + 1 }, undefined, 560);
          if (a.id !== undefined) await map.current?.show({ do: "rise", id: a.id }); else { sfx("hammer"); await map.current?.show({ do: "hop", id: a.t === "site" ? SITE_ID : store.get().things.find((x) => (a.home !== undefined ? x.home === a.home : x.kind === a.kind))?.id ?? SITE_ID }); }
          setNews((n) => [...n, ...a.did]);
        }
      }
      playing.current = false;
      setShow((x) => (x === "" ? " " : "") as "");
      setShow("");
      setNews((n) => [...n]);
    })();
  }, [calm, news, store, now]);
  useEffect(() => { if (!news.length && !show && !helper.current) setLamps(null); }, [news, show]);
  // «Новый день» was pressed in the evening: it begins once everything has been seen
  useEffect(() => {
    if (!again.current || !rest || busy || !calm) return;
    again.current = false;
    void map.current?.morning(1500);
    const t = setTimeout(() => begin.current(), 1250);
    return () => clearTimeout(t);
  }, [rest, busy, calm]);

  /* ── the day ── */
  const begin = useRef(() => {});
  begin.current = () => {
    if (!town || run || !ready) return;
    touched.current = true;
    const b = bakeryToPlace(town);
    if (b) { void take(b.id); return; }
    setNote(null);
    setAway(true);
    store.act((t) => newDay(t, now()));
    const bakery = town.things.find((x) => x.kind === "bakery");
    const z = map.current?.view?.cam.zoom ?? 0.5;
    sfx("lift");
    if (bakery) void map.current?.flyTo(bakery.id, Math.min(1, z * 1.45), 380);
    setTimeout(() => { setAway(false); setRun(true); }, 330);
  };
  const close = useCallback(() => { setRun(false); const z = size.wide ? CAMERA.tablet : CAMERA.zoom; void map.current?.flyTo(LOOK, z, 520); }, [size.wide]);

  /* ── a touch on the map ── */
  const edit = edits.onEvent;
  const onEvent = (e: MapEvent) => {
    edit(e);
    if (e.type === "ready") setReady(true);
    else if (e.type === "hand") { setHand(true); setNote(null); touched.current = true; } else if (e.type === "empty") { setHand(false); if (e.back && town && bakeryToPlace(town)) return; } else if (e.type === "tap") touch(e);
  };
  const touch = (e: Extract<MapEvent, { type: "tap" }>) => {
    touched.current = true;
    setNote(null);
    if (!town || build || show) return;
    const x = e.thing;
    if (!x) {
      if (e.cell < 0) return;
      const plot = plotAt(...cellAt(e.cell));
      if (buildable(town, level).plots.includes(plot)) { sfx("leaf"); setSheet({ site: { kind: "plot", ref: plot } }); } else if (town.site?.kind === "plot" && town.site.ref === plot) setSheet({ site: town.site });
      return;
    }
    if (x.id === SITE_ID) { if (town.site) setSheet({ site: town.site }); return; }
    if (x.kind === "bakery") { begin.current(); return; }
    if (x.kind === "plinth") { p.onTab("road"); return; }
    if (x.kind === "present") {
      setAway(true);
      void map.current?.show({ do: "unwrap", id: x.id }).then(() => { const r = store.act(openPresent); setAway(false); if (r) void take(r[1].id); });
      return;
    }
    setNote({ id: Date.now(), thing: x });
  };
  useEffect(() => { if (!note) return; const t = setTimeout(() => setNote(null), 4200); return () => clearTimeout(t); }, [note]);
  useEffect(() => { if (run || build) setNote(null); }, [run, build]);

  const openSite = (s: Pick<Site, "kind" | "ref">) => {
    const r = store.act((t) => chooseSite(t, s, level));
    setSheet(null);
    if (r) { sfx("hammer"); setNews((n) => [...n, ...r[1]]); }
  };
  if (!town) return <div ref={root} className="hx-scene tn-scene" />;

  const plain = tab === "home", quiet = hand || build || show === "map" || away, bakery = town.things.find((x) => x.kind === "bakery"), lit = lamps ?? town.lamps, deed = deedOf(town), gift = nextGift(state.road), g = giftBar(state.road), d = town.day;
  const light = d ? [0.42, 0.55, 0.78][d.wave] : town.days ? 0.9 : 0.42, station = town.things.find((x) => x.kind === "station"), guest = d && d.phase !== "evening" ? d.waves[d.wave].guests.find((x) => !x.got) : !d && !town.days ? { dream: openGoods(level)[0].id, who: town.homes[0]?.who ?? 0 } : null;
  const founder = bakeryToPlace(town);
  const nextAt = town.next == null ? null : town.next === 2 ? town.things.find((x) => x.home != null && x.home === (town.party ?? -1)) ?? null : town.next === 0 ? station : bakery;
  const games: [Game, string, ReactNode, () => void][] = [
    ["town", W.bake, <img key="p" src="/site/app/igra/sova/tray.webp" alt="" draggable={false} />, () => begin.current()],
    ["m3", W.match, <img key="p" src="/site/app/igra/m3/btn-match.webp?v=1" alt="" draggable={false} />, () => p.onGame(false)],
    ["tower", W.tower, <img key="p" src="/site/app/igra/m3/btn-tower.webp?v=1" alt="" draggable={false} />, () => p.onGame(true)],
  ];
  return (
    <div ref={root} className={`hx-scene tn-scene${quiet ? " quiet" : ""}${plain ? "" : " page"}`} onPointerDownCapture={() => { touched.current = true; p.onTouch(); }}>
      <LazyTownMap
        ref={map} town={town} light={light} mode={build ? (drawer === "roads" ? "roads" : "build") : "look"} road={road} paused={!free || !plain || run || sheet === "book"}
        top={58} bottom={build && !hand ? 268 : size.low} lift={build ? 26 : 26} camera={{ ...LOOK, zoom: size.wide || (typeof window !== "undefined" && window.innerWidth > 700) ? CAMERA.tablet : CAMERA.zoom }} onEvent={onEvent}
      />
      {/* what hangs over the map */}
      {plain && ready && !hand && !build && (
        <div className="tn-f-pins">
          {bakery && guest && !show && clouds === "gone" && !founder && <Pinned map={map} id={bakery.id} up={88}><Window good={guest.dream} who={guest.who} onGo={() => begin.current()} /></Pinned>}
          {bakery && (town.doorBox ?? 0) > 0 && <Pinned map={map} i={bakery.i + (bakery.flip ? 1 : 5)} j={bakery.j + (bakery.flip ? 5 : 1)}><button type="button" className="tn-f-door" aria-label={W.box} onClick={(e) => { const el = e.currentTarget; sfx("purse"); for (let k = 0; k < 6; k++) setTimeout(() => void fly('<img src="/site/app/igra/town/counter/tile.webp?v=1" alt="">', el, q(".tn-f-go"), 560, 30), k * 60); setTimeout(() => store.act((t) => takeBox(t)), 240); }}><CounterPic n="box" size={40} /></button></Pinned>}
          {nextAt && town.next != null && <Pinned map={map} id={nextAt.id} up={64}><span className="tn-f-soon">{town.next === 2 ? <GoodPic id="frambini" size={34} /> : <Icon n={town.next === 0 ? "cases" : "parcel"} size={34} />}</span></Pinned>}
          {note && <Pinned map={map} key={note.id} id={note.thing.id} up={kindOf(note.thing.kind).size * 22 + 24}><Talk thing={note.thing} town={town} /></Pinned>}
        </div>
      )}

      <header className="hx-hud tn-f-hud">
        {p.back}
        <button className="hx-level" onClick={p.onStar} aria-label={`${W.level} ${level}`}>
          <Badge level={level} size={58} />
          <span><b className={p.title.length > 9 ? "long" : undefined}>{p.title}</b><Bar from={p.bar.have} need={p.bar.need} /></span>
        </button>
        <span className="end">
          {p.hot && <button className="tn-f-hot" onClick={p.onHot} aria-label={W.hot}>×2</button>}
          <button className="tn-f-square" onClick={() => { sfx("leaf"); setSheet("book"); }} aria-label={W.book}><Icon n="book" size={34} /></button>
          <button className="tn-f-square" onClick={p.onSound} aria-label={state.sound ? W.soundOff : W.soundOn}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#6b3d1c" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500z" fill="#6b3d1c" />{state.sound ? <path d="M15.500 9a4.200 4.200 0 0 1 0 6M18 6.500a7.800 7.800 0 0 1 0 11" /> : <path d="M16 9.500l5 5M21 9.500l-5 5" />}</svg>
          </button>
        </span>
      </header>
      {founder && hand && <h1 className="tn-f-where">{W.whereBakery}</h1>}

      {p.children}

      <div className="tn-f-low" ref={low}>
        {plain && (
          <div className="tn-f-deck">
            <div className="tn-f-over">
              {state.coupons.length > 0 && <button type="button" className="tn-f-take" onClick={p.onGifts}><i>{state.coupons.slice(0, 1).map((c) => <img key={c.id} src={goodPhoto(c.good, "-s") ?? `/site/app/igra/goods/${c.good.id}.webp?v=1`} alt="" />)}</i>{W.takeIn}{state.coupons.length > 1 && <em>{state.coupons.length}</em>}</button>}
              <button type="button" className="tn-f-gift" onClick={() => p.onTab("road")} aria-label={gift.name}>
                <img src={goodPhoto(gift, "-s") ?? `/site/app/igra/goods/${gift.id}.webp?v=1`} alt="" draggable={false} />
                <span><b>{g.have}<small>/{g.need}</small><img className="ear" src="/site/app/igra/goods/ear.webp?v=1" alt="" /></b><GiftLine g={g} /></span>
              </button>
              <button type="button" className="tn-f-go" onClick={() => { sfx("lift"); setNote(null); setDrawer(town.waiting.length || !town.site ? "works" : drawer); setBuild(true); }}><Icon n="mallet" size={46} />{W.build}{buildCalls(town, level) && <em />}</button>
            </div>
            <div className="tn-f-games">
              {games.map(([id, name, pic, go]) => (
                <button key={id} type="button" className={`tn-f-game ${id}`} onClick={go}>
                  <i className="pic">{pic}</i><b>{name}</b>
                  <i className={`lamp${lit.includes(id) ? " on" : ""}`} data-lamp={id}><Icon n="lamp-off" size={30} /><Icon n="lamp-on" size={30} className="on" /></i>
                </button>
              ))}
            </div>
            <div className="tn-f-deed" role="img" aria-label={`${W.deed}: ${deed.done}`}>
              <i className="fill" style={{ transform: `scaleX(${Math.min(1, deed.done / deed.all)})` }} />
              {deed.steps.map((s) => <span key={s.n} data-deed={s.stars} className={s.taken ? "on" : ""} style={{ left: `${(s.n / deed.all) * 100}%` }}><Pic name="star" size={22} /></span>)}
            </div>
          </div>
        )}
        <footer className="hx-foot tn-f-foot">
          <nav>{TABS.map(([id, name, Ic]) => <button key={id} className={tab === id ? "on" : ""} aria-current={tab === id ? "page" : undefined} onClick={() => p.onTab(id)}><Ic size={28} />{name}</button>)}</nav>
          {p.demo}
        </footer>
      </div>

      {build && !hand && <Build store={store} now={now} drawer={drawer} onDrawer={setDrawer} road={road} onRoad={setRoad} steps={edits.steps} onUndo={() => edits.undo()} onClose={() => setBuild(false)} onFeast={() => { void map.current?.show({ do: "cheer", id: bakery?.id ?? 0 }); }}
        onTake={(id) => void take(id)}
        onLook={(id) => void map.current?.flyTo(id, undefined, 420).then(() => map.current?.show({ do: "cheer", id }))}
        onSite={(s, did) => {
          if (did.some((x) => x.t === "built" || x.t === "land" || x.t === "storey")) { setBuild(false); setNews((n) => [...n, ...did]); return; }
          if (!s) return;
          if (s.kind === "building") void take(SITE_ID); else if (s.kind === "plot") void map.current?.flyTo({ i: Math.floor(Number(s.ref) / 10) * 4 + 2, j: (Number(s.ref) % 10) * 4 + 2 }, undefined, 480);
          else { const x = store.get().things.find((y) => y.home === s.ref); if (x) void map.current?.flyTo(x.id, undefined, 480).then(() => map.current?.show({ do: "hop", id: x.id })); }
        }} />}
      {hand && <HandBack onBack={() => map.current?.cancel()} />}
      {clouds !== "gone" && <div className={`tn-f-clouds${clouds === "off" ? " off" : ""}`} aria-hidden>{Array.from({ length: 9 }, (_, i) => <img key={i} src={`/site/app/igra/isle/cloud${(i % 2) + 1}.webp?v=1`} alt="" />)}</div>}

      {run && d && <OnTop><DayRun store={store} now={now} level={{ n: level, ...p.bar }} onClose={close} onEvening={(pay, did, more) => {
        again.current = more;
        p.onPay(pay);
        setNews((n) => [...n, ...did.filter((x) => !["sun", "stars", "ears", "lunch", "tiles", "lamp", "lampsOut"].includes(x.t))]);
        close();
      }} /></OnTop>}
      {sheet === "book" && <OnTop><Book town={town} level={level} onClose={() => { sfx("tick"); setSheet(null); }} /></OnTop>}
      {sheet && sheet !== "book" && (
        <OnTop><Panel title={siteName(sheet.site as Site)} onClose={() => { sfx("tick"); setSheet(null); }}>
          <div className="tn-f-site"><SitePic site={sheet.site} town={town} size={180} /><Lunches fed={sheet.site.fed ?? 0} need={sheet.site.need ?? needOf(town, sheet.site)} size={(sheet.site.need ?? needOf(town, sheet.site)) > 20 ? 34 : 44} />
            {sheet.site.fed === undefined && <button type="button" className="gd-btn" onClick={() => openSite(sheet.site)}>{sheet.site.kind === "plot" ? W.openLand : W.buildHere}</button>}</div>
        </Panel></OnTop>
      )}
    </div>
  );
});
const HandBack = ({ onBack }: { onBack: () => void }) => { useBack(onBack); return null; };
/** Two parts: what playing fills, and the shop's own, with our door on it. */
const GiftLine = ({ g }: { g: ReturnType<typeof giftBar> }) => (
  <span className="tn-f-line" style={{ ["--part" as string]: `${g.part * 100}%` }}>
    <i className="play" style={{ width: `${g.play * 100}%` }} /><i className="shop" style={{ left: `${g.play * 100}%`, width: `${g.over * 100}%` }} /><i className="shop" style={{ left: `${g.part * 100}%`, width: `${g.shop * 100}%` }} /><u />
  </span>
);
/** A touched thing answers: a family with what it loves, a monument with its day, a house with its name. */
function Talk({ thing, town }: { thing: Thing; town: NonNullable<TownStore["town"]> }) {
  const h = thing.home == null ? null : town.homes[thing.home];
  if (h) return <div className="tn-f-talk family"><FacePic who={h.who} glad size={62} /><span>{h.likes.map((id: Id) => <GoodPic key={id} id={id} size={32} />)}</span></div>;
  if (thing.kind === "monument") return <div className="tn-f-talk"><b>{brass(thing.date)}</b></div>;
  return <div className="tn-f-talk"><b>{kindOf(thing.kind).name}</b></div>;
}
