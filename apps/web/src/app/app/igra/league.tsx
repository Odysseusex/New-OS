"use client";

import { useEffect, useMemo, useRef } from "react";
import { daysWord, goodArt } from "@/components/game/demo-state";
import { LEAGUES, table, UP, weekLeft, type Progress } from "./m3/progress";
import { Pic } from "./m3/level";

/** The week's league: thirty bakers, the first five go up on Monday, nobody goes down. */
export function LeagueView({ week }: { week: Progress["week"] }) {
  const rows = useMemo(() => table(week), [week]), l = LEAGUES[Math.min(week.league, LEAGUES.length - 1)], over = week.league - LEAGUES.length + 2;
  const box = useRef<HTMLDivElement>(null), me = useRef<HTMLDivElement>(null);
  useEffect(() => { if (box.current && me.current) box.current.scrollTop = Math.max(0, me.current.offsetTop - box.current.clientHeight / 2); }, []);
  return (
    <div className="hx-page lg" ref={box}>
      <header>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={goodArt(l.art)} alt="" />
        <h1>{l.name}{over > 1 ? ` ${over}` : ""}</h1>
        <p>осталось {weekLeft()} {daysWord(weekLeft())}</p>
      </header>
      <div className="lg-list">
        {rows.map((x, i) => (
          <div key={x.name}>
            <div ref={x.me ? me : undefined} className={`lg-i${x.me ? " me" : ""}${i < UP ? " up" : ""}`}><i>{i + 1}</i><b>{x.name}</b><em>{x.stars}<Pic name="star" size={22} /></em></div>
            {i === UP - 1 && <p className="lg-line">↑ в следующую лигу ↑</p>}
          </div>
        ))}
      </div>
      <p className="hx-note">Демо: имена соперников придуманы</p>
    </div>
  );
}
