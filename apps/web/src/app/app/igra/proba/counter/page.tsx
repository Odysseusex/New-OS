/* eslint-disable @next/next/no-img-element */
"use client";

import { useEffect, useState } from "react";
import { DayScreens } from "../../town/day";
import { arrived, baked, newDay, takeDoor } from "../../town/rules";
import type { Day, Site, Town } from "../../town/types";
import "../../hub.css";
import "../../town/frame.css";

const siteOf = (q: URLSearchParams): Site | null => {
  const k = q.get("site"), fed = Number(q.get("fed") ?? 0), need = Number(q.get("need") ?? 12);
  return !k ? null : k === "home" ? { kind: "storey", ref: 0, fed, need } : k === "plot" ? { kind: "plot", ref: 20, fed, need } : { kind: "building", ref: k, i: 10, j: 10, fed, need };
};
// Whole days at the door, road and oven skipped: ?l=12 (level) &day=3 &seed=a &phase=morning|counter|serve|evening &wave=1 &goods=a,b &wide=1 &site=school&fed=8 (quarters) | site=home | site=plot
export default function Proba() {
  const [t, setT] = useState<Town | null>(null), [level, setLevel] = useState(12), [wide, setWide] = useState(true);
  useEffect(() => {
    const q = new URLSearchParams(location.search), lvl = Number(q.get("l") ?? 12), wave = Number(q.get("wave") ?? 0) as 0 | 1 | 2, n = Number(q.get("day") ?? 3), phase = (q.get("phase") ?? "morning") as Day["phase"];
    const homes = Array.from({ length: 10 }, (_, i) => ({ look: 0, roof: 0, who: i, likes: [], storey: 0, garden: 0, pleased: 0 }));
    const town = { v: 1, seed: q.get("seed") ?? "a", born: "", things: [], box: [], nextId: 1, roads: {}, plots: [], homes: q.get("homes") ? homes : [], season: { from: n, homes: [] }, site: siteOf(q), lunches: 0, waiting: [], tokens: 180, yards: { mill: 0, farm: 0, garden: 0, station: 0 }, day: null, days: n, goods: {}, runs: {}, today: { key: "", work: 0, taken: 0, won: {}, held: false, feast: false, big: false }, lamps: [], helps: [], next: null, gift: { monuments: [], flowers: 0 }, griffin: "auto", placed: 0, seen: 0, taught: q.get("teach") ? {} : { pick: 9, sweep: 9 } } as unknown as Town;
    let d = newDay(town, { now: 0, level: lvl });
    if (phase !== "morning") {
      d = d.day!.phase === "morning" ? takeDoor(d, null) : d;
      const day = d.day!, goods = q.get("goods")?.split(",") ?? [];
      d = { ...d, day: { ...day, wave, phase, suns: [wave > 0 || phase === "evening" ? 1 : 0, wave > 1 || phase === "evening" ? (q.get("cloud") ? 2 : 1) : 0, phase === "evening" ? 1 : 0], chosen: goods.length ? goods : phase === "serve" ? Array.from(new Set(day.waves[wave].guests.map((g) => g.dream))) : [], waves: phase === "evening" ? day.waves.map((w) => ({ ...w, guests: w.guests.map((g) => ({ ...g, got: g.dream })) })) : day.waves } };
    }
    setLevel(lvl); setWide(q.get("wide") !== "0"); setT(d);
  }, []);
  useEffect(() => {
    if (t?.day?.phase === "road") setT(arrived(t));
    if (t?.day?.phase === "bake") setT(baked(t, null));
  }, [t]);
  return (
    <div className="gd-app hx" style={wide ? { maxWidth: "none", width: "100%" } : undefined}>
      {t?.day && <DayScreens town={t} now={{ now: 0, level }} onTown={setT} onEvening={(n, _p, _d, again) => setT(again ? newDay(n, { now: 0, level }) : n)} onBack={() => history.back()} level={{ n: level, have: 9, need: 20 }} holdPic={() => <img src="/site/app/igra/town/counter/heart.webp?v=1" alt="" />} />}
    </div>
  );
}
