"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useBack } from "../back";
import { kind as kindOf, spriteOf } from "./catalog";
import { spotFor } from "./layout";
import { KIND_NAMES, YARD_NAMES } from "./names";
import { FacePic, GoodPic } from "./pics";
import { boxed } from "./place";
import { buildable, buy, buyHome, chooseSite, families, feast, griffinOn, growGarden, growYard, needOf, shop, unwrap, type Did, type Now } from "./rules";
import { sfx } from "./sfx";
import { ArtPic, CounterPic, Icon, KindPic, Lunches, Price } from "./ui";
import type { TownStore } from "./state";
import type { Id, Site, Thing } from "./types";
import { W } from "./words";

// «Строить»: one low shelf over the living town. Five drawers; whatever is taken from it goes straight into the hand on the map.

export type Drawer = "works" | "homes" | "decor" | "roads" | "box";
const DRAWERS: [Drawer, string, string][] = [["works", "mallet", W.works], ["homes", "house", W.homes], ["decor", "tulips", W.decor], ["roads", "road", W.roads], ["box", "crate", W.box]];
const ROADS = [["earth", 1], ["road", 2], ["tile", 3], ["grass", 0]] as const;
export const GRIFFIN = "/site/app/igra/sova/front.webp";

export interface BuildProps {
  store: TownStore; now: () => Now;
  drawer: Drawer; onDrawer: (d: Drawer) => void;
  road: 0 | 1 | 2 | 3; onRoad: (r: 0 | 1 | 2 | 3) => void;
  steps: number; onUndo: () => void;
  /** It lies in the box: put it in the hand. */
  onTake: (id: number) => void;
  /** The builders have a new place: show it, a building comes into the hand. */
  onSite: (s: Site | null, did: Did[]) => void;
  /** Something on the map has changed: look at it. */
  onLook: (id: number) => void;
  onFeast: () => void;
  onClose: () => void;
}
function Card({ pic, name, foot, no, hot, onTake, mark }: { pic: ReactNode; name: string; foot?: ReactNode; /** The purse does not reach. */ no?: boolean; hot?: boolean; mark?: ReactNode; onTake: () => void }) {
  const el = useRef<HTMLButtonElement>(null);
  return (
    <button ref={el} type="button" className={`tn-f-card${no ? " no" : ""}${hot ? " hot" : ""}`} onClick={() => {
      if (!no) return onTake();
      sfx("tick");
      el.current?.animate([{ transform: "none" }, { transform: "translateX(-5px)" }, { transform: "translateX(5px)" }, { transform: "none" }], { duration: 220 });
      document.querySelector(".tn-f-purse")?.animate([{ transform: "none" }, { transform: "scale(1.16)" }, { transform: "none" }], { duration: 320 });
    }}>
      <span className="pic">{pic}</span><b>{name}</b>{foot && <span className="foot">{foot}</span>}{mark}
    </button>
  );
}

export function Build({ store, now, drawer, onDrawer, road, onRoad, steps, onUndo, onTake, onSite, onLook, onFeast, onClose }: BuildProps) {
  useBack(onClose);
  const town = store.town!, level = now().level, s = shop(town, level), b = buildable(town, level), row = useRef<HTMLDivElement>(null), [invite, setInvite] = useState(false);
  useEffect(() => { row.current?.scrollTo({ left: 0 }); setInvite(false); }, [drawer]);
  /** Bought or unwrapped: it lies in the box now and comes into the hand. */
  const hand = (r: [unknown, Thing] | null, sound: "purse" | "bow") => { if (r) { sfx(sound); onTake(r[1].id); } };
  const work = (kind: Site["kind"], ref: Id | number) => {
    const t = store.get(), at = kind === "building" ? spotFor(t, ref as Id) : null;
    if (kind === "building" && !at) return;
    const r = store.act((x) => chooseSite(x, { kind, ref, ...at }, level));
    if (r) { sfx("hammer"); onSite(r[0].site, r[1]); }
  };
  const site = town.site, boxes = town.box.slice().sort((a, x) => kindOf(x.kind).size - kindOf(a.kind).size);
  const cards: Record<Drawer, ReactNode> = {
    works: (
      <>
        {s.waiting.map((id, i) => <Card key={`w${id}${i}`} hot pic={<ArtPic n={spriteOf({ kind: id })} size={70} />} name={KIND_NAMES[id as keyof typeof KIND_NAMES]} mark={<Icon n="parcel" size={34} className="mark" />} onTake={() => hand(store.act((t) => unwrap(t, id)), "bow")} />)}
        {site && <Card hot pic={<SitePic site={site} town={town} size={70} />} name={siteName(site)} foot={<Lunches fed={site.fed} need={site.need} size={site.need > 24 ? 13 : 18} />} onTake={() => onSite(site, [])} />}
        {b.buildings.map((k) => <Card key={k.id} pic={<ArtPic n={spriteOf({ kind: k.id })} size={70} />} name={k.name} foot={<Lunches fed={0} need={needOf(town, { kind: "building", ref: k.id })} size={18} />} onTake={() => work("building", k.id)} />)}
        {b.plots.length > 0 && <Card pic={<Icon n="land" size={66} />} name={W.land} foot={<Lunches fed={0} need={needOf(town, { kind: "plot", ref: b.plots[0] })} size={18} />} onTake={() => work("plot", b.plots[0])} />}
        {b.storeys.slice(0, 6).map((h) => { const x = town.homes[h]; return <Card key={`s${h}`} pic={<ArtPic n={spriteOf({ kind: "home", home: 0 }, [{ ...x, storey: (x.storey + 1) as 1 | 2 }])} size={70} />} name={W.storey} mark={<i className="face"><FacePic who={x.who} size={34} /></i>} foot={<Lunches fed={0} need={needOf(town, { kind: "storey", ref: h })} size={18} />} onTake={() => work("storey", h)} />; })}
        <button type="button" className={`tn-f-card griffin${griffinOn(town) ? " on" : ""}`} aria-pressed={griffinOn(town)} onClick={() => { sfx("tick", 2); store.act((t) => ({ ...t, griffin: griffinOn(t) ? "off" : "on" })); }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <span className="pic"><img src={GRIFFIN} alt="" width={58} draggable={false} /></span><b>{W.griffin}</b><span className="foot"><i className="switch" /></span>
        </button>
      </>
    ),
    homes: invite
      ? families(town, level).map((f, i) => (
        <Card key={i} pic={<><ArtPic n={spriteOf({ kind: "home", home: 0 }, [f])} size={66} /><i className="who"><FacePic who={f.who} size={54} /></i></>} name="" foot={<span className="likes">{f.likes.map((g) => <GoodPic key={g} id={g} size={25} />)}</span>} onTake={() => { setInvite(false); hand(store.act((t) => buyHome(t, level, i as 0 | 1 | 2)), "purse"); }} />
      ))
      : (
        <>
          {s.home && <Card hot={s.home.can} no={!s.home.can} pic={<Icon n="cases" size={64} />} name={KIND_NAMES.home} foot={<Price n={s.home.price} can={s.home.can} />} onTake={() => { sfx("leaf"); setInvite(true); }} />}
          {s.gardens.map((g) => { const x = town.things.find((y) => y.home === g.home)!; return <Card key={g.home} no={!g.can} pic={<><KindPic kind="home" home={g.home} homes={town.homes} size={70} /><i className="bed"><ArtPic n={`y-${town.homes[g.home].look + 1}-${town.homes[g.home].garden + 1}`} size={62} /></i></>} name={W.gardens[town.homes[g.home].garden as 0 | 1 | 2]} foot={<Price n={g.price} can={g.can} />} onTake={() => { if (store.act((t) => growGarden(t, g.home))) { sfx("purse"); onLook(x.id); } }} />; })}
        </>
      ),
    decor: (
      <>
        {s.feast && <Card hot={s.feast.can} no={!s.feast.can} pic={<Icon n="feast" size={66} />} name={W.feast} foot={<Price n={s.feast.price} can={s.feast.can} />} onTake={() => { if (store.act((t) => feast(t, level))) { sfx("purse"); onFeast(); } }} />}
        {s.decor.map((d) => <Card key={d.kind.id} no={!d.can} pic={<ArtPic n={spriteOf({ kind: d.kind.id })} size={68} />} name={d.kind.name} foot={<Price n={d.price} can={d.can} />} onTake={() => hand(store.act((t) => buy(t, d.kind.id, level)), "purse")} />)}
        {s.yards.map((y) => <Card key={y.yard} no={!y.can} pic={<ArtPic n={`b-${y.yard}`} size={70} />} name={YARD_NAMES[y.yard]} mark={<span className="pips">{[1, 2, 3, 4, 5].map((n) => <i key={n} className={n < y.step ? "on" : n === y.step ? "next" : ""} />)}</span>} foot={<Price n={y.price} can={y.can} />} onTake={() => { if (store.act((t) => growYard(t, y.yard, level))) { sfx("purse"); const x = town.things.find((z) => z.kind === y.yard); if (x) onLook(x.id); } }} />)}
      </>
    ),
    roads: ROADS.map(([n, r]) => <button key={n} type="button" className={`tn-f-card road${road === r ? " on" : ""}`} aria-pressed={road === r} onClick={() => { sfx("road", r); onRoad(r); }}><span className="pic"><Icon n={n} size={72} /></span><b>{W.roadKinds[r]}</b></button>),
    box: boxes.length ? boxes.map((x) => <Card key={x.id} pic={<KindPic kind={x.kind} home={x.home} homes={town.homes} size={70} />} name={kindOf(x.kind).name} mark={x.good ? <i className="good"><GoodPic id={x.good} size={38} /></i> : undefined} onTake={() => { if (boxed(store.get(), x.id)) onTake(x.id); }} />) : <span className="tn-f-empty"><Icon n="crate" size={92} /></span>,
  };
  return (
    <section className="tn-f-build" aria-label={W.build}>
      <header>
        <button type="button" className="tn-f-round" aria-label={W.undo} disabled={!steps} onClick={onUndo}><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 5L4 10l5 5" /><path d="M4.500 10H14a5.500 5.500 0 0 1 0 11h-3" /></svg></button>
        <span className="tn-f-purse"><CounterPic n="box" size={40} /><b>{town.tokens}</b><CounterPic n="tile" size={24} /></span>
        <button type="button" className="tn-f-round ok" aria-label={W.done} onClick={() => { sfx("tick", 2); onClose(); }}><svg width="26" height="26" viewBox="0 0 24 24"><path d="M5 12.800L9.800 17.500 19 7" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" /></svg></button>
      </header>
      <div className="tn-f-row" ref={row} key={`${drawer}${invite}`}>{cards[drawer]}</div>
      <nav>
        {DRAWERS.map(([id, pic, name]) => <button key={id} type="button" className={drawer === id ? "on" : ""} aria-current={drawer === id || undefined} onClick={() => { sfx("tick"); onDrawer(id); }}><Icon n={pic} size={34} />{name}{id === "works" && s.waiting.length > 0 && <em>{s.waiting.length}</em>}{id === "box" && town.box.length > 0 && <em className="quiet">{town.box.length}</em>}</button>)}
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
