"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useBack } from "../back";
import { kind as kindOf, spriteOf } from "./catalog";
import { planLand, spotFor } from "./layout";
import { KIND_NAMES, YARD_NAMES } from "./names";
import { FacePic, GoodPic } from "./pics";
import { boxed } from "./place";
import { buildable, buy, buyHome, chooseSite, families, feast, griffinOn, growGarden, growYard, needOf, shop, unwrap, type Now } from "./rules";
import { sfx } from "./sfx";
import { ArtPic, CounterPic, Icon, KindPic, Lunches, Price, boxPic, lunchText } from "./ui";
import type { TownStore } from "./state";
import type { Id, Site, Thing } from "./types";
import { W } from "./words";

// «Строить»: one low shelf over the living town. Five drawers; whatever is taken from it goes straight into the hand on the map.

export type Drawer = "works" | "homes" | "decor" | "roads" | "box";
const DRAWERS: [Drawer, string, string][] = [["works", "mallet", W.works], ["homes", "house", W.homes], ["decor", "tulips", W.decor], ["roads", "road", W.roads], ["box", "crate", W.box]];
const ROADS = [["earth", 1], ["road", 2], ["tile", 3], ["grass", 0]] as const;
export const GRIFFIN = "/site/app/igra/town/frame/griffin.webp?v=1";
/** One card for a kind of work; which house gets it is chosen after that. */
type Choice = "family" | "storey" | "garden" | null;

export interface BuildProps {
  store: TownStore; now: () => Now;
  drawer: Drawer; onDrawer: (d: Drawer) => void;
  road: 0 | 1 | 2 | 3; onRoad: (r: 0 | 1 | 2 | 3) => void;
  steps: number; onUndo: () => void;
  /** It lies in the box: put it in the hand. */
  onTake: (id: number) => void;
  /** The builders have a new place: a building comes into the hand, the lunch is eaten once it stands. */
  onSite: (s: Site | null) => void;
  /** Something on the map has changed: look at it. */
  onLook: (id: number) => void;
  onFeast: () => void;
  onClose: () => void;
}
const shake = (el: Element | null | undefined) => el?.animate([{ transform: "none" }, { transform: "translateX(-5px)" }, { transform: "translateX(5px)" }, { transform: "none" }], { duration: 220 });
function Card({ pic, name, foot, no, full, hot, onTake, mark, id }: { id?: string; pic: ReactNode; name: string; foot?: ReactNode; /** The purse does not reach. */ no?: boolean; /** There is no room for it. */ full?: boolean; hot?: boolean; mark?: ReactNode; onTake: () => void }) {
  const el = useRef<HTMLButtonElement>(null);
  return (
    <button ref={el} type="button" data-card={id} className={`tn-f-card${no ? " no" : ""}${hot ? " hot" : ""}`} onClick={() => {
      if (!no && !full) return onTake();
      sfx(full ? "undo" : "tick");
      shake(el.current);
      // no room: the land is what it waits for
      if (full) { const land = document.querySelector('[data-card="land"]'); land?.parentElement?.scrollTo({ left: 0, behavior: "smooth" }); land?.animate([{ transform: "none" }, { transform: "translateY(-16px) scale(1.07)" }, { transform: "none" }, { transform: "translateY(-7px)" }, { transform: "none" }], { duration: 620, delay: 120 }); return; }
      document.querySelector(".tn-f-purse")?.animate([{ transform: "none" }, { transform: "scale(1.16)" }, { transform: "none" }], { duration: 320 });
    }}>
      <span className="pic">{pic}</span><b>{name}</b>{foot && <span className="foot">{foot}</span>}{mark}
    </button>
  );
}

export function Build({ store, now, drawer, onDrawer, road, onRoad, steps, onUndo, onTake, onSite, onLook, onFeast, onClose }: BuildProps) {
  useBack(() => (choice ? setChoice(null) : onClose()));
  const town = store.town!, level = now().level, s = shop(town, level), b = buildable(town, level), row = useRef<HTMLDivElement>(null), [choice, setChoice] = useState<Choice>(null), last = useRef(0);
  useEffect(() => { row.current?.scrollTo({ left: 0 }); setChoice(null); }, [drawer]);
  /** A double tap buys one thing. */
  const once = () => { const n = Date.now(); if (n - last.current < 1000) return false; last.current = n; return true; };
  /** Buildings there is no room for, and the land that would give it. */
  const room = useMemo(() => new Set(b.buildings.filter((k) => spotFor(town, k.id)).map((k) => k.id)), [town.things, town.plots, town.site, level]); // eslint-disable-line react-hooks/exhaustive-deps
  const tight = b.buildings.length > 0 && !room.size, plot = planLand(town, b.plots, level) ?? b.plots[0];
  /** Bought or unwrapped: it lies in the box now and comes into the hand. */
  const hand = (buyIt: () => [unknown, Thing] | null, sound: "purse" | "bow") => { if (!once()) return; const r = buyIt(); if (r) { sfx(sound); onTake(r[1].id); } };
  const sure = useRef({ at: 0, what: "" });
  const work = (kind: Site["kind"], ref: Id | number) => {
    const now2 = Date.now(), what = `${kind}${ref}`;
    // a place half built is not left by a slip of the finger: it speaks up first, a second tap carries its lunches over
    if (town.site && town.site.fed > 0 && (sure.current.what !== what || now2 - sure.current.at > 4000)) {
      sure.current = { at: now2, what };
      const el = document.querySelector('[data-card="site"]');
      sfx("tick", 3); setChoice(null);
      el?.parentElement?.scrollTo({ left: 0, behavior: "smooth" });
      el?.animate([{ transform: "none" }, { transform: "translateY(-14px) scale(1.07)" }, { transform: "none" }, { transform: "translateY(-6px)" }, { transform: "none" }], { duration: 620 });
      return;
    }
    if (!once()) return;
    const at = kind === "building" ? spotFor(store.get(), ref as Id) : null;
    if (kind === "building" && !at) return;
    const r = store.act((x) => chooseSite(x, { kind, ref, ...at }, level, true));
    if (r) { sfx("hammer"); onSite(r[0].site); }
  };
  /** Baskets: those that lie on the table are lit; all of them, and the whole row is green. */
  const cost = (s: Pick<Site, "kind" | "ref">) => { const need = needOf(town, s), have = Math.min(need, town.lunches); return <span className={`tn-f-cost${have >= need ? " can" : ""}`}><Lunches fed={have} need={need} size={need > 16 ? 15 : 19} /></span>; };
  const floor = (h: number) => <ArtPic n={spriteOf({ kind: "home", home: 0 }, [{ ...town.homes[h], storey: (town.homes[h].storey + 1) as 1 | 2 }])} size={70} />;
  const bed = (h: number) => <><KindPic kind="home" home={h} homes={town.homes} size={70} /><i className="bed"><ArtPic n={`y-${town.homes[h].look + 1}-${town.homes[h].garden + 1}`} size={62} /></i></>;
  const who = (h: number) => <i className="who"><FacePic who={town.homes[h].who} size={50} /></i>;
  const garden = (g: { home: number }) => { if (!once()) return; if (store.act((t) => growGarden(t, g.home))) { sfx("purse"); setChoice(null); onLook(town.things.find((y) => y.home === g.home)!.id); } };
  const floors = b.storeys.slice().sort((x, y) => needOf(town, { kind: "storey", ref: x }) - needOf(town, { kind: "storey", ref: y })), beds = s.gardens.slice().sort((x, y) => x.price - y.price), kin = s.home ? families(town, level) : [];
  const land = b.plots.length > 0 && <Card key="land" id="land" hot={tight} pic={<Icon n="land" size={66} />} name={W.land} foot={cost({ kind: "plot", ref: plot })} mark={tight ? <CounterPic n="glove" size={54} className="tn-f-glove" /> : undefined} onTake={() => work("plot", plot)} />;
  const site = town.site, boxes = town.box.slice().sort((a, x) => kindOf(x.kind).size - kindOf(a.kind).size);
  const [kind, setKind] = useState(0);
  const cards: Record<Drawer, ReactNode> = {
    works: (
      <>
        {s.waiting.map((id, i) => <Card key={`w${id}${i}`} hot pic={<ArtPic n={spriteOf({ kind: id })} size={70} />} name={KIND_NAMES[id as keyof typeof KIND_NAMES]} mark={<Icon n="parcel" size={34} className="mark" />} onTake={() => hand(() => store.act((t) => unwrap(t, id)), "bow")} />)}
        {site && <Card id="site" hot pic={<SitePic site={site} town={town} size={70} />} name={siteName(site)} foot={<Lunches fed={site.fed} need={site.need} size={site.need > 24 ? 13 : 18} />} onTake={() => onSite(site)} />}
        {tight && land}
        {b.buildings.slice().sort((x, y) => Number(room.has(y.id)) - Number(room.has(x.id))).map((k) => <Card key={k.id} full={!room.has(k.id)} pic={<ArtPic n={spriteOf({ kind: k.id })} size={70} />} name={k.name} foot={cost({ kind: "building", ref: k.id })} onTake={() => work("building", k.id)} />)}
        {!tight && land}
        {floors.length > 0 && <Card key="floors" pic={floor(floors[0])} name={W.storey} foot={cost({ kind: "storey", ref: floors[0] })} onTake={() => { if (floors.length === 1) work("storey", floors[0]); else { sfx("leaf"); setChoice("storey"); } }} />}
        <button type="button" className={`tn-f-card griffin${griffinOn(town) ? " on" : ""}`} aria-pressed={griffinOn(town)} onClick={() => { sfx("tick", 2); store.act((t) => ({ ...t, griffin: griffinOn(t) ? "off" : "on" })); }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <span className="pic"><img src={GRIFFIN} alt="" width={58} draggable={false} /></span><b>{W.griffin}</b><span className="foot"><i className="switch" /></span>
        </button>
      </>
    ),
    homes: choice === "family"
      ? kin.map((f, i) => (
        <Card key={i} pic={<><ArtPic n={spriteOf({ kind: "home", home: 0 }, [f])} size={66} /><i className="who"><FacePic who={f.who} size={54} /></i></>} name="" foot={<span className="likes">{f.likes.map((g) => <GoodPic key={g} id={g} size={25} />)}</span>} onTake={() => hand(() => { setChoice(null); return store.act((t) => buyHome(t, level, i as 0 | 1 | 2)); }, "purse")} />
      ))
      : (
        <>
          {s.home && <Card hot={s.home.can} no={!s.home.can} pic={<><ArtPic n={spriteOf({ kind: "home", home: 0 }, [kin[0]])} size={70} /><i className="who"><FacePic who={kin[0].who} glad size={50} /></i></>} name={W.family} foot={<Price n={s.home.price} can={s.home.can} />} mark={s.home.can && town.homes.length <= 2 ? <CounterPic n="glove" size={54} className="tn-f-glove" /> : undefined} onTake={() => { sfx("leaf"); setChoice("family"); }} />}
          {([0, 1, 2] as const).map((k) => { const g = beds.find((x) => town.homes[x.home].garden === k); return g && <Card key={k} no={!g.can} pic={bed(g.home)} name={W.gardens[k]} foot={<Price n={g.price} can={g.can} />} onTake={() => { const same = beds.filter((x) => town.homes[x.home].garden === k); if (same.length === 1) garden(g); else { sfx("leaf"); setKind(k); setChoice("garden"); } }} />; })}
        </>
      ),
    decor: (
      <>
        {s.feast && <Card hot={s.feast.can} no={!s.feast.can} pic={<Icon n="feast" size={66} />} name={W.feast} foot={<Price n={s.feast.price} can={s.feast.can} />} onTake={() => { if (once() && store.act((t) => feast(t, level))) { sfx("purse"); onFeast(); } }} />}
        {s.decor.map((d) => <Card key={d.kind.id} no={!d.can} pic={<ArtPic n={spriteOf({ kind: d.kind.id })} size={68} />} name={d.kind.name} foot={<Price n={d.price} can={d.can} />} onTake={() => hand(() => store.act((t) => buy(t, d.kind.id, level)), "purse")} />)}
        {s.yards.map((y) => <Card key={y.yard} no={!y.can} pic={<ArtPic n={`b-${y.yard}`} size={70} />} name={YARD_NAMES[y.yard]} mark={<span className="pips">{[1, 2, 3, 4, 5].map((n) => <i key={n} className={n < y.step ? "on" : n === y.step ? "next" : ""} />)}</span>} foot={<Price n={y.price} can={y.can} />} onTake={() => { if (once() && store.act((t) => growYard(t, y.yard, level))) { sfx("purse"); const x = town.things.find((z) => z.kind === y.yard); if (x) onLook(x.id); } }} />)}
      </>
    ),
    roads: ROADS.map(([n, r]) => <button key={n} type="button" className={`tn-f-card road${road === r ? " on" : ""}`} aria-pressed={road === r} onClick={() => { sfx("road", r); onRoad(r); }}><span className="pic"><Icon n={n} size={72} /></span><b>{W.roadKinds[r]}</b></button>),
    box: boxes.length ? boxes.map((x) => <Card key={x.id} pic={<KindPic kind={x.kind} home={x.home} homes={town.homes} size={70} />} name={kindOf(x.kind).name} mark={x.good ? <i className="good"><GoodPic id={x.good} size={38} /></i> : undefined} onTake={() => { if (boxed(store.get(), x.id)) onTake(x.id); }} />) : <span className="tn-f-empty"><Icon n="crate" size={92} /></span>,
  };
  return (
    <section className="tn-f-build" aria-label={W.build}>
      <header>
        <button type="button" className="tn-f-round" aria-label={W.undo} disabled={!steps} onClick={onUndo}><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 5L4 10l5 5" /><path d="M4.500 10H14a5.500 5.500 0 0 1 0 11h-3" /></svg></button>
        {drawer === "works" ? <span className="tn-f-purse" key="l"><CounterPic n="basket" size={42} /><b>{lunchText(town.lunches)}</b></span> : <span className="tn-f-purse" key="t"><CounterPic n={boxPic(town.tokens)} size={42} /><b>{town.tokens}</b><CounterPic n="tile" size={24} /></span>}
        <button type="button" className="tn-f-round ok" aria-label={W.done} onClick={() => { sfx("tick", 2); onClose(); }}><svg width="26" height="26" viewBox="0 0 24 24"><path d="M5 12.800L9.800 17.500 19 7" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" /></svg></button>
      </header>
      <div className={`tn-f-row${drawer === "homes" && choice === "family" ? " three" : ""}`} ref={row} key={`${drawer}${choice}`}>{choice === "storey" ? floors.map((h) => <Card key={h} pic={<>{floor(h)}{who(h)}</>} name="" foot={cost({ kind: "storey", ref: h })} onTake={() => work("storey", h)} />)
        : choice === "garden" ? beds.filter((g) => town.homes[g.home].garden === kind).map((g) => <Card key={g.home} no={!g.can} pic={<>{bed(g.home)}{who(g.home)}</>} name="" foot={<Price n={g.price} can={g.can} />} onTake={() => garden(g)} />)
          : cards[drawer]}</div>
      <nav>
        {DRAWERS.map(([id, pic, name]) => <button key={id} type="button" className={drawer === id ? "on" : ""} aria-current={drawer === id || undefined} onClick={() => { sfx("tick"); setChoice(null); onDrawer(id); }}><Icon n={pic} size={34} />{name}{id === "works" && s.waiting.length > 0 && <em>{s.waiting.length}</em>}{id === "box" && town.box.length > 0 && <em className="quiet">{town.box.length}</em>}</button>)}
      </nav>
    </section>
  );
}

export const siteName = (s: Site) => (s.kind === "building" ? kindOf(s.ref as Id).name : s.kind === "plot" ? W.land : W.storey);
/** What will stand there. */
export function SitePic({ site, town, size }: { site: Pick<Site, "kind" | "ref">; town: { homes: Parameters<typeof spriteOf>[1] }; size: number }) {
  if (site.kind === "plot") return <Icon n="land" size={size} />;
  if (site.kind === "building") return <ArtPic n={spriteOf({ kind: site.ref as Id })} size={size} />;
  const h = town.homes![site.ref as number];
  return <ArtPic n={spriteOf({ kind: "home", home: 0 }, [{ ...h, storey: Math.min(2, h.storey + 1) as 1 | 2 }])} size={size} />;
}
