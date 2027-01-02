/* eslint-disable @next/next/no-img-element */
"use client";

import { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { goodArt, type DemoState } from "@/components/game/demo-state";
import { Badge, Bar } from "../bits";
import { Crown, GiftBox, Globe, House, Path } from "../icons";
import { useBack } from "../back";
import { hush } from "../hush";
import { OnTop } from "../m3/level";
import { ATLAS, SPRITE } from "../m3/view";
import { Panel } from "../panels";
import { Book } from "./book";
import { Build, SitePic, siteName, type Drawer } from "./build";
import { kind as kindOf, plotAt, spriteOf } from "./catalog";
import { SITE_ID } from "./item";
import { LazyTownMap } from "./map-lazy";
import dynamic from "next/dynamic";
import { useEdits, type MapEvent, type TownMapHandle } from "./map";
import { openGoods } from "./goods";
import { FacePic, GoodPic, goodSrc } from "./pics";
import { seenSpot } from "./eye";
import { toI, toJ, toX, toY } from "./iso";
import { spotFor } from "./layout";
import { boxed, cellAt, middle } from "./place";
import { brass, giftBar, nextGift } from "./plinth";
import { buildCalls, buildable, chooseSite, deedOf, feedSite, griffin, griffinOn, needOf, newDay, nextHomePrice, openPresent, settle, takeBox, unwrap, type Did, type Now } from "./rules";
import { Safe } from "./safe";
import { sky, skyBar } from "./early";
import { sfx } from "./sfx";
import { CAMERA, bakeryToPlace } from "./start";
import { CounterPic, Icon, Lunches, Pinned, boxPic } from "./ui";
import { Window } from "./window";
import type { TownStore } from "./state";
import type { Game, Id, Pay, Site, Thing } from "./types";
import { W } from "./words";
import "./frame.css";

// The first screen: the whole town from edge to edge, and over it only what is used every day. It owns everything that happens ON the map:
// things in hand, «Строить», the day, and the little shows of what has just happened. The level, the two other games and the real gifts
// belong to m3/game.tsx; both sides speak through the props below.

/** The day's screens are half of the game's code: they come once the town is seen. */
const loadRun = () => import("./run"), DayRun = dynamic(() => loadRun().then((m) => m.DayRun), { ssr: false });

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
  /** The town has something to show: a level waits. `held`: it shows it this moment, or something is open: a gift waits too. */ onBusy: (busy: boolean, held: boolean) => void;
  onPay: (pay: Pay) => void; onGame: (tower: boolean) => void;
  onStar: () => void; onGifts: () => void; onHot: () => void; onSound: () => void; onTouch: () => void;
  back: ReactNode; demo: ReactNode; /** The open tab. */ children: ReactNode;
}
type Sheet = { site: Pick<Site, "kind" | "ref"> & Partial<Site> } | "book" | null;
type Note = { id: number; thing: Thing } | null;
const clampBy = (v: number, by: number) => Math.max(-by, Math.min(by, v));
const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));
/** The opening view, a little higher than the plan's middle: the round window needs air over the bakery's roof. */
const LOOK = { i: CAMERA.i - 1.7, j: CAMERA.j - 1.7 }, /** A tablet has that air anyway. */ LOOK_WIDE = { i: CAMERA.i - 0.3, j: CAMERA.j - 0.3 };
const GAMES: Game[] = ["town", "m3", "tower"];
const BASKET = '<img src="/site/app/igra/town/counter/basket.webp?v=1" alt="">';

export const TownHome = forwardRef<TownHomeHandle, TownHomeProps>(function TownHome(p, ref) {
  const { store, now, state, level, free, rest, tab } = p, town = store.town;
  const map = useRef<TownMapHandle>(null), root = useRef<HTMLDivElement>(null), low = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false), [run, setRun] = useState(false), [hand, setHand] = useState(false), /** The name of what has come into the hand for the first time. */ [inHand, setInHand] = useState(""), [build, setBuild] = useState(false), [drawer, setDrawer] = useState<Drawer>("works"), [road, setRoad] = useState<0 | 1 | 2 | 3>(2);
  const [sheet, setSheet] = useState<Sheet>(null), [note, setNote] = useState<Note>(null), [news, setNews] = useState<Did[]>([]), [show, setShow] = useState<"" | "bar" | "map">(""), [lamps, setLamps] = useState<Game[] | null>(null), [away, setAway] = useState(false), [size, setSize] = useState({ low: 200, wide: false });
  /** The first look: clouds, then nothing. */ const [clouds, setClouds] = useState<"on" | "off" | "gone">("on");
  const again = useRef(false), helper = useRef(false), playing = useRef(false), touched = useRef(false), /** A place for the builders is in the hand: they eat when it stands. */ placing = useRef(false), /** The game whose win is being shown. */ from = useRef<Game>("m3"), /** The news has led the eye away from the first view. */ moved = useRef(false);
  /** The steps back belong to a town that is no more. */ const forget = useRef(false);
  const edits = useEdits(town!, useCallback((f: Parameters<Parameters<typeof useEdits>[1]>[0]) => { if (!forget.current) store.act(f); }, [store]));

  const held = run || hand || build || !!show || !!sheet || clouds === "on" || away, busy = held || news.length > 0;
  const { onBusy } = p;
  useLayoutEffect(() => onBusy(busy, held), [busy, held, onBusy]);
  useLayoutEffect(() => {
    const el = root.current!, read = () => { const h = low.current?.offsetHeight ?? 0; setSize({ low: h < 150 ? 264 : h, wide: el.clientWidth > 700 }); };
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
    reset: () => { playing.current = false; again.current = false; helper.current = false; setNews([]); setShow(""); setRun(false); setHand(false); setBuild(false); setSheet(null); setNote(null); setLamps(null); forget.current = true; for (let k = 0; k < 24; k++) edits.undo(); forget.current = false; setClouds("on"); setReady((r) => r); void wait(60).then(() => setClouds("off")); },
  }), [store, now, edits.undo]);

  /** Into the hand: the map may hear of a new thing a frame or two later than the store. */
  const take = useCallback(async (id: number) => {
    // out of the box it comes where it would stand well, not where the eye happens to be
    const t = store.get(), b = boxed(t, id), n = b ? kindOf(b.kind).size / 2 : 0, cam = map.current?.view?.cam;
    const s = !b || bakeryToPlace(t) ? null : (kindOf(b.kind).group === "decor" && cam && seenSpot(t, b.kind, { i: toI(cam.x, cam.y), j: toJ(cam.x, cam.y) })) || spotFor(t, b.kind);
    const warm = b ? Promise.race([map.current?.view?.warm(spriteOf(b, t.homes)), wait(1500)]) : null;
    if (s) {
      moved.current = true; setAway(true); const m = middle(t), toTown = (a: number, b: number) => a + clampBy((b - a) * 0.3, 3); await map.current?.flyTo({ i: toTown(s.i + n, m.i), j: toTown(s.j + n, m.j) }, undefined, 420); setAway(false); }
    await warm;
    return new Promise<boolean>((done) => {
      let k = 0;
      const go = () => { if (map.current?.take(id, s ?? undefined)) done(true); else if (++k < 40) requestAnimationFrame(go); else done(false); };
      go();
    });
  }, [store]);
  useLayoutEffect(() => { sky(clouds); if (clouds === "gone") void loadRun(); }, [clouds]);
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
    void m?.morning(1300);
    void (async () => {
      await wait(1500);
      const t = store.get(), farm = t.things.find((x) => x.kind === "farm"), bakery = t.things.find((x) => x.kind === "bakery");
      if (!dead && !touched.current && farm && bakery) void map.current?.show({ do: "bring", from: farm.id, to: bakery.id });
      await wait(700);
      if (!dead) setClouds("gone");
      // what lies under the present's cloth is there the moment the cloth flies
      if (t.things.some((x) => x.kind === "present")) void map.current?.view?.warm("s-swing");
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
  const toPoint = async (html: string, a: Element | { x: number; y: number } | null, to: { x: number; y: number }, ms: number, px: number) => { const mark = document.createElement("i"); mark.className = "tn-f-mark"; mark.style.transform = `translate(${to.x}px, ${to.y}px)`; root.current?.appendChild(mark); await fly(html, a, mark, ms, px); mark.remove(); };
  /** How much it was, over the place it went to. */
  const plus = (to: Element | null, text: string) => { const r = to?.getBoundingClientRect(), h = root.current?.getBoundingClientRect(); if (!r || !h) return; const el = document.createElement("b"); el.className = "tn-f-plus"; el.textContent = text; el.style.left = `${r.left + r.width / 2 - h.left}px`; el.style.top = `${r.top - h.top}px`; root.current!.appendChild(el); void wait(1100).then(() => el.remove()); };
  /** The lunch is carried to the place just chosen, and the builders begin: for a lunch lying on the table one sees at once what it does. */
  const serveLunch = async () => {
    const t = store.get(), s = t.site, m = map.current, box = root.current;
    placing.current = false;
    setBuild(false);
    if (!s || !m?.view || !box || playing.current) return;
    playing.current = true; moved.current = true;
    setShow("map");
    const n = s.kind === "plot" ? 2 : 0, cell = s.kind === "plot" ? { i: Math.floor(Number(s.ref) / 10) * 4 + n, j: (Number(s.ref) % 10) * 4 + n } : null, id = s.kind === "building" ? SITE_ID : t.things.find((x) => x.home === s.ref)?.id ?? SITE_ID;
    await m.flyTo(cell ?? id, undefined, 420);
    const cam = m.view.cam, to = cell ? { x: cam.toScreenX(toX(cell.i, cell.j)), y: cam.toScreenY(toY(cell.i, cell.j)) } : spot(id), eat = Math.min(t.lunches, s.need - s.fed), k = Math.min(4, Math.ceil(eat / 4));
    if (to && k) await Promise.all(Array.from({ length: k }, (_, i) => wait(i * 190).then(() => { sfx("leaf", i); return toPoint(BASKET, { x: box.clientWidth / 2 + (i - (k - 1) / 2) * 44, y: box.clientHeight - 60 }, to, 640, 54); })));
    const r = store.act((x) => feedSite(x, level)), more = r[1].filter((x) => x.t !== "fed");
    sfx("hammer");
    if (!cell && !more.length) await m.show({ do: "hop", id });
    playing.current = false;
    setNews((x) => [...x, ...more]);
    if (!more.length) { await wait(900); setShow(""); }
  };
  const one = async (d: Did) => {
    const m = map.current, t = store.get();
    if (!m) return;
    if (!["lamp", "lampsOut", "stars"].includes(d.t)) moved.current = true;
    switch (d.t) {
      case "lamp": from.current = d.game; setShow("bar"); setLamps(d.lit); sfx("lamp"); q(`[data-lamp="${d.game}"]`)?.animate([{ transform: "scale(0.6)" }, { transform: "scale(1.7)" }, { transform: "none" }], { duration: 460, easing: "cubic-bezier(0.2, 1.4, 0.4, 1)" }); await wait(420); return;
      case "lampsOut": await wait(260); sfx("chord"); GAMES.forEach((g, i) => void fly('<img src="/site/app/igra/town/frame/lamp-on.webp?v=1" alt="">', q(`[data-lamp="${g}"]`), q(".hx-level .hx-badge"), 600 + i * 70, 34)); await wait(640); setLamps([]); return;
      // three suns: a helper flies over to «Три в ряд»
      case "helper": {
        const i = SPRITE[d.what === "rocket" ? "rocketH" : d.what], box = root.current!;
        setShow("bar"); sfx("leaf");
        await fly(`<i style="display:block;width:64px;height:64px;background:url(${ATLAS}) ${-(i % 6) * 64}px ${-Math.floor(i / 6) * 64}px / 384px auto"></i>`, { x: box.clientWidth / 2, y: box.clientHeight * 0.44 }, q(".tn-f-game.m3"), 1000, 64);
        return;
      }
      // the played part of the real gift is full: a flower more at its plinth
      case "flower": {
        const x = t.things.find((y) => y.kind === "plinth");
        if (!x) return;
        setShow("map"); await m.flyTo(x.id, undefined, 560); sfx("bow"); await m.show({ do: "cheer", id: x.id });
        return;
      }
      // what another game has sent is seen arriving: tiles into the town's purse, a lunch to the builders, a tray to the bakery's door
      case "tiles": {
        if (d.why !== "work") return;
        setShow("bar");
        const to = q(".tn-f-go");
        for (let k = 0; k < 7; k++) { void wait(k * 70).then(() => { sfx("tile", k); void fly('<img src="/site/app/igra/town/counter/tile.webp?v=1" alt="">', q(`[data-game="${from.current}"]`), to, 560, 32); }); }
        await wait(620);
        plus(to, `+${d.n}`);
        await wait(620);
        return;
      }
      case "lunch": {
        if (news.some((x) => x.t === "fed" || x.t === "built" || x.t === "land" || x.t === "storey") || d.quarters < 1) return;
        setShow("bar"); sfx("leaf");
        await fly(BASKET, q(`[data-game="${from.current}"]`), q(".tn-f-go"), 760, 52);
        sfx("bow");
        return;
      }
      case "help": {
        const b = t.things.find((x) => x.kind === "bakery");
        if (!b || d.from === "shop") return;
        setShow("bar");
        const at = spot(b.id);
        if (!at || at.y < 60) return;
        sfx("leaf");
        await toPoint(`<img src="${d.good === "any" ? "/site/app/igra/m3/btn-tower.webp?v=1" : goodSrc(d.good, 120)}" alt="">`, q(`[data-game="${from.current}"]`), at, 900, 64);
        sfx("put");
        await m.show({ do: "cheer", id: b.id });
        return;
      }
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
        // (whoever plays the town puts it down; for whoever plays only the other games the griffin does)
        if (kindOf(d.kind).group === "decor" || t.griffin === "on" || (griffinOn(t) && !t.days)) return;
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
          moved.current = true;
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
  // everything has been seen: the eye comes home, unless the player has taken the map already
  const goHome = useCallback((ms: number) => { moved.current = false; void map.current?.flyTo(size.wide ? LOOK_WIDE : LOOK, size.wide ? CAMERA.tablet : CAMERA.zoom, ms); }, [size.wide]);
  useEffect(() => {
    if (!calm || news.length || show || !moved.current) return;
    const t = setTimeout(() => { if (moved.current && !playing.current) goHome(950); }, 1200);
    return () => clearTimeout(t);
  }, [calm, news, show, goHome]);
  // «Новый день» was pressed in the evening: it begins once everything has been seen
  useEffect(() => {
    if (!again.current || !rest || busy || !calm) return;
    again.current = false;
    // a newcomer builds the first home before the second day
    if (lesson.current) return;
    void warm.current();
    void map.current?.morning(1100);
    const t = setTimeout(() => begin.current(), 1250);
    return () => clearTimeout(t);
  }, [rest, busy, calm]);

  /* ── the day ── */
  const begin = useRef(() => {}), /** The pictures of the day's next screen: ready before anybody asks. */ warm = useRef(async () => {}), lesson = useRef(false);
  begin.current = () => {
    if (!town || run || !ready) return;
    touched.current = true; moved.current = false;
    const b = bakeryToPlace(town);
    if (b) { void take(b.id); return; }
    setNote(null);
    setAway(true);
    store.act((t) => newDay(t, now()));
    const bakery = town.things.find((x) => x.kind === "bakery");
    const z = map.current?.view?.cam.zoom ?? 0.5;
    sfx("lift");
    const near = (k: number, ms: number) => void (bakery && map.current?.flyTo(bakery.id, Math.min(1, z * k), ms));
    near(1.45, 380);
    // on a slow net the eye goes on slowly towards the door: the day is never opened half drawn
    let open = false;
    const slow = setTimeout(() => { if (!open) near(2, 4200); }, 400);
    void Promise.race([Promise.all([wait(330), warm.current()]), wait(7000)]).then(() => { open = true; clearTimeout(slow); setAway(false); setRun(true); });
  };
  warm.current = async () => { const t = store.get(); if (!bakeryToPlace(t)) await loadRun().then((m) => m.warmDay(newDay(t, now()))).catch(() => undefined); };
  const close = useCallback(() => { hush(600); setRun(false); goHome(520); }, [goHome]);
  useEffect(() => { if (clouds !== "gone" || run || hand) return; const t = setTimeout(() => void warm.current(), 350); return () => clearTimeout(t); }, [clouds, run, hand]);
  /** Something else is opened: the wish for a new day is over. */
  const other = () => { again.current = false; };

  /* ── a touch on the map ── */
  const edit = edits.onEvent;
  const onEvent = (e: MapEvent) => {
    edit(e);
    if (e.type === "ready") setReady(true); else if (e.type === "load") skyBar(e.q);
    else if (e.type === "hand") { setHand(true); setNote(null); touched.current = true; if ((e.fresh || placing.current) && town && !bakeryToPlace(town)) setInHand(kindOf(e.kind).name); } else if (e.type === "empty") { setHand(false); setInHand(""); if (e.back && town && bakeryToPlace(town)) return; if (placing.current) void serveLunch(); } else if (e.type === "tap") touch(e);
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
      void map.current?.show({ do: "unwrap", id: x.id }).then(() => { const r = store.act(openPresent); setAway(false); if (r) { moved.current = true; void take(r[1].id); } });
      return;
    }
    // the suppliers answer by working (view.ts `treat`)
    if (["mill", "farm", "garden", "station"].includes(x.kind)) return;
    setNote({ id: Date.now(), thing: x });
  };
  useEffect(() => { if (!note) return; const t = setTimeout(() => setNote(null), 4200); return () => clearTimeout(t); }, [note]);
  useEffect(() => { if (run || build) setNote(null); }, [run, build]);

  const openSite = (s: Pick<Site, "kind" | "ref">) => {
    const r = store.act((t) => chooseSite(t, s, level, true));
    setSheet(null);
    if (r) { sfx("hammer"); void serveLunch(); }
  };
  /** A newcomer's first evening is over: a pale hand shows where one builds. */
  const firstHome = !!town && town.homes.length <= 2 && (nextHomePrice(town, level) ?? Infinity) <= town.tokens;
  const learn = !!town && town.days > 0 && town.days < 8 && (town.taught.build ? firstHome : buildCalls(town, level));
  lesson.current = learn && !town.taught.build;
  if (!town) return <div ref={root} className="hx-scene tn-scene" />;

  const plain = tab === "home", quiet = clouds === "on" || hand || build || show === "map" || away, bakery = town.things.find((x) => x.kind === "bakery"), lit = lamps ?? town.lamps, deed = deedOf(town), gift = nextGift(state.road), g = giftBar(state.road), d = town.day;
  const light = d ? [0.42, 0.55, 0.78][d.wave] : town.days ? 0.9 : 0.42, station = town.things.find((x) => x.kind === "station"), /** A newcomer's first morning: one thing to do. */ dawn = !town.days && !d, guest = d && d.phase !== "evening" ? d.waves[d.wave].guests.find((x) => !x.got) : !d && !town.days ? { dream: openGoods(level)[0].id, who: town.homes[0]?.who ?? 0 } : null;
  const founder = bakeryToPlace(town), works = buildable(town, level), /** Lunches lie on the table and the builders have no place to work at. */ idle = town.days > 0 && !town.site && town.lunches >= 4 && works.buildings.length + works.plots.length > 0;
  const nextAt = town.next == null ? null : town.next === 2 ? town.things.find((x) => x.home != null && x.home === (town.party ?? -1)) ?? null : town.next === 0 ? station : bakery;
  const games: [Game, string, ReactNode, () => void][] = [
    ["town", W.bake, <img key="p" src="/site/app/igra/town/frame/griffin-basket.webp?v=1" alt="" draggable={false} />, () => begin.current()],
    ["m3", W.match, <img key="p" src="/site/app/igra/m3/btn-match.webp?v=1" alt="" draggable={false} />, () => { other(); p.onGame(false); }],
    ["tower", W.tower, <img key="p" src="/site/app/igra/m3/btn-tower.webp?v=1" alt="" draggable={false} />, () => { other(); p.onGame(true); }],
  ], /** «Дело дня» and the lamps come with the first work of the day. */ awake = !!lamps || lit.length > 0 || deed.done > 0;
  /** The frame's own pictures do not stand in the town's way on a slow net. */
  const dressed = clouds !== "on";
  return (
    <div ref={root} className={`hx-scene tn-scene${quiet ? " quiet" : ""}${plain ? "" : " page"}`} onPointerDownCapture={(e) => { touched.current = true; if (!hand && e.target instanceof HTMLCanvasElement) moved.current = false; p.onTouch(); }} /* an iPhone lets sound begin only when the finger leaves */ onPointerUpCapture={p.onTouch} onClickCapture={(e) => {
      p.onTouch();
      // the very first thing one does here cannot go wrong: «✓» on a red place carries the bakery to a good one
      if (founder && hand && (e.target as Element).closest?.(".tn-hb-ok[data-no]")) { e.stopPropagation(); map.current?.cancel(); }
    }}>
      <LazyTownMap
        ref={map} town={town} light={light} mode={build ? (drawer === "roads" ? "roads" : "build") : "look"} road={road} paused={!free || !plain || run || sheet === "book"}
        top={58} bottom={hand || away ? 118 : build ? (size.wide ? 332 : 268) : size.low} lift={build ? 26 : 26} camera={size.wide || (typeof window !== "undefined" && window.innerWidth > 700) ? { ...LOOK_WIDE, zoom: CAMERA.tablet } : { ...LOOK, zoom: CAMERA.zoom }} onEvent={onEvent} onUndo={town.days ? edits.undo : undefined}
      />
      {/* what hangs over the map */}
      {plain && ready && !hand && !build && (
        <div className="tn-f-pins">
          {bakery && guest && !show && clouds === "gone" && !founder && <Pinned map={map} id={bakery.id} up={88}><Window good={guest.dream} who={guest.who} onGo={() => begin.current()} /></Pinned>}
          {bakery && !dawn && (town.doorBox ?? 0) > 0 && <Pinned map={map} i={bakery.i + (bakery.flip ? 1 : 5)} j={bakery.j + (bakery.flip ? 5 : 1)}><button type="button" className="tn-f-door" aria-label={W.box} onClick={(e) => { const el = e.currentTarget; sfx("purse"); for (let k = 0; k < 6; k++) setTimeout(() => void fly('<img src="/site/app/igra/town/counter/tile.webp?v=1" alt="">', el, q(".tn-f-go"), 560, 30), k * 60); setTimeout(() => store.act((t) => takeBox(t)), 240); }}><CounterPic n={boxPic(town.doorBox ?? 0)} size={44} /></button></Pinned>}
          {town.site && town.site.kind !== "building" && !show && <Pinned map={map} {...(town.site.kind === "plot" ? { i: Math.floor(Number(town.site.ref) / 10) * 4 + 2, j: (Number(town.site.ref) % 10) * 4 + 2 } : { id: town.things.find((x) => x.home === town.site!.ref)?.id, up: 62 })}><button type="button" className="tn-f-at" aria-label={siteName(town.site)} onClick={() => setSheet({ site: town.site! })}><Lunches fed={town.site.fed} need={town.site.need} size={20} /></button></Pinned>}
          {nextAt && town.next != null && <Pinned map={map} id={nextAt.id} up={64}><span className="tn-f-soon">{town.next === 2 ? <GoodPic id="frambini" size={34} /> : <Icon n={town.next === 0 ? "cases" : "parcel"} size={34} />}</span></Pinned>}
          {note && <Pinned map={map} key={note.id} id={note.thing.id} up={kindOf(note.thing.kind).size * 22 + 24}><Talk thing={note.thing} town={town} /></Pinned>}
        </div>
      )}

      <header className="hx-hud tn-f-hud">
        {plain ? p.back : <button type="button" className="hx-back" aria-label={W.town} onClick={() => p.onTab("home")}><svg width="22" height="22" viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" /></svg></button>}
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
      {hand && (founder || inHand) && <h1 className={`tn-f-where${founder ? "" : " name"}`}>{founder ? W.whereBakery : inHand}</h1>}

      {p.children}

      <div className="tn-f-low" ref={low}>
        {plain && dressed && (
          <div className={`tn-f-deck${dawn ? " dawn" : ""}`}>
            <div className="tn-f-over">
              {state.coupons.length > 0 && <button type="button" className="tn-f-take" onClick={p.onGifts}><i>{state.coupons.slice(0, 1).map((c) => <img key={c.id} src={goodArt(c.good.id)} alt="" />)}</i>{W.takeIn}{state.coupons.length > 1 && <em>{state.coupons.length}</em>}</button>}
              <button type="button" className={`tn-f-gift${g.have >= g.need * 0.9 ? " near" : ""}`} onClick={() => { other(); p.onTab("road"); }} aria-label={gift.name}>
                <img src={goodArt(gift.id)} alt="" draggable={false} />
                <span><b>{g.have}<small>/{g.need}</small><img className="ear" src="/site/app/igra/goods/ear.webp?v=1" alt="" /></b><GiftLine g={g} /></span>
              </button>
              {!dawn && <button type="button" className="tn-f-go" onClick={() => { other(); sfx("lift"); setNote(null); setDrawer(town.waiting.length || (idle && !(firstHome && town.taught.build)) ? "works" : firstHome ? "homes" : town.site ? drawer : "works"); setBuild(true); if (learn) store.act((t) => ({ ...t, taught: { ...t.taught, build: 1 } })); }}><Icon n="mallet" size={46} />{W.build}{buildCalls(town, level) && <em>!</em>}{(learn || idle) && calm && !news.length && <CounterPic n="glove" size={54} className="tn-f-glove" />}</button>}
            </div>
            <div className="tn-f-games">
              {games.map(([id, name, pic, go]) => (
                <button key={id} type="button" data-game={id} className={`tn-f-game ${id}`} onClick={go}>
                  <i className="pic">{pic}</i><b>{name}</b>
                  {id === "town" && dawn && !founder && calm && <CounterPic n="glove" size={58} className="tn-f-glove" />}
                  {awake && <i className={`lamp${lit.includes(id) ? " on" : ""}`} data-lamp={id}><Icon n="lamp-off" size={30} /><Icon n="lamp-on" size={30} className="on" /></i>}
                </button>
              ))}
            </div>
            {awake && <div className="tn-f-deed" role="img" aria-label={`${W.deed}: ${deed.done}`}>
              <i className="fill" style={{ transform: `scaleX(${Math.min(1, deed.done / deed.all)})` }} />
              {deed.steps.map((s) => <span key={s.n} data-deed={s.stars} className={s.taken ? "on" : ""} style={{ left: `${(s.n / deed.all) * 100}%` }}><Icon n="star" size={22} /></span>)}
            </div>}
          </div>
        )}
        <footer className="hx-foot tn-f-foot">
          <nav>{TABS.map(([id, name, Ic]) => <button key={id} className={tab === id ? "on" : ""} aria-current={tab === id ? "page" : undefined} onClick={() => { other(); p.onTab(id); }}><Ic size={28} />{name}</button>)}</nav>
          {p.demo}
        </footer>
      </div>

      {build && !hand && <Build store={store} now={now} drawer={drawer} onDrawer={setDrawer} road={road} onRoad={setRoad} steps={edits.steps} onUndo={() => edits.undo()} onClose={() => setBuild(false)} onFeast={() => { void map.current?.show({ do: "cheer", id: bakery?.id ?? 0 }); }}
        onTake={(id) => void take(id)}
        onLook={(id) => void map.current?.flyTo(id, undefined, 420).then(() => map.current?.show({ do: "cheer", id }))}
        onSite={(s) => {
          if (!s) return;
          // a building is placed by its player first, its lunch comes when it stands
          if (s.kind === "building") { placing.current = true; void take(SITE_ID).then((ok) => { if (!ok) void serveLunch(); }); } else void serveLunch();
        }} />}
      {hand && <HandBack onBack={() => map.current?.cancel()} />}
      
      {run && d && <OnTop><Safe onFail={close}><DayRun store={store} now={now} level={{ n: level, ...p.bar }} gift={{ pic: goodArt(gift.id), name: gift.name, have: g.have, need: g.need }} onClose={close} onEvening={(pay, did, more) => {
        again.current = more;
        p.onPay(pay);
        setNews((n) => [...n, ...did.filter((x) => !["sun", "stars", "ears", "lunch", "tiles", "lamp", "lampsOut"].includes(x.t))]);
        close();
      }} /></Safe></OnTop>}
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
/** One golden bar with the gift waiting at its end. */
const GiftLine = ({ g }: { g: ReturnType<typeof giftBar> }) => (
  <span className="tn-f-line"><i><u style={{ width: `${Math.min(1, g.have / g.need) * 100}%` }} /></i><GiftBox size={25} /></span>
);
/** A touched thing answers: a family with what it loves, a monument with its day, a house with its name. */
function Talk({ thing, town }: { thing: Thing; town: NonNullable<TownStore["town"]> }) {
  const el = useRef<HTMLDivElement>(null), h = thing.home == null ? null : town.homes[thing.home];
  // near the edge of the screen it leans inwards, its tail stays over the thing
  useEffect(() => {
    let dx = 0;
    const look = () => { const r = el.current?.getBoundingClientRect(); if (!r) return; const a = r.left - dx, b = r.right - dx, to = a < 8 ? 8 - a : b > window.innerWidth - 8 ? window.innerWidth - 8 - b : 0; if (Math.abs(to - dx) > 0.5) el.current!.style.setProperty("--dx", `${(dx = to)}px`); }, t = setInterval(look, 60);
    look();
    return () => clearInterval(t);
  }, []);
  if (h) return <div ref={el} className="tn-f-talk family"><FacePic who={h.who} glad size={62} /><span>{h.likes.map((id: Id) => <GoodPic key={id} id={id} size={32} />)}</span></div>;
  if (thing.kind === "monument") return <div ref={el} className="tn-f-talk">{thing.good && <GoodPic id={thing.good} size={40} />}<b>{W.gift}<small>{brass(thing.date)}</small></b></div>;
  return <div ref={el} className="tn-f-talk"><b>{kindOf(thing.kind).name}</b></div>;
}
