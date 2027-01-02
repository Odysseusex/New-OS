"use client";

import { useEffect, useMemo, useState } from "react";
import { CRATE, CRATES, YARDS } from "../../town/goods";
import { Road } from "../../town/road";
import type { Stop } from "../../town/rules";
import { isDairy } from "../../town/goods";
import type { Crate, Rule, Yard } from "../../town/types";

// Any ride: ?c=milk,butter,nuts &seats=5 &door=egg &cows=1 &trips=2 &rule=cat|dairy &grown=4 &light=morning|noon|gold &rides=0 &loop=0
export default function Proba() {
  const [q, setQ] = useState<URLSearchParams | null>(null), [n, setN] = useState(0), [over, setOver] = useState(false);
  useEffect(() => setQ(new URLSearchParams(location.search)), []);
  const p = useMemo(() => {
    if (!q) return null;
    const crates = (q.get("c") ?? "milk,butter,berries,nuts,choc").split(",").filter((c) => CRATES.includes(c as Crate)) as Crate[], rule = (q.get("rule") ?? undefined) as Rule | undefined, seats = Number(q.get("seats") ?? 5), grown = Number(q.get("grown") ?? 0) as 0;
    const own = seats - (rule === "cat" || rule === "dairy" ? 1 : 0), sorted = YARDS.flatMap((y) => crates.filter((c) => CRATE[c].yard === y)), dairy = rule === "dairy" ? sorted.filter(isDairy) : [], slots = [...(dairy.length ? [dairy] : []), ...sorted.filter((c) => !dairy.includes(c)).map((c) => [c])];
    const stops: Stop[] = YARDS.map((yard) => ({ yard, crates: [...(yard === "mill" ? [{ crate: "flour" as const, price: 1 }, { crate: "bran" as const, price: 0 }] : []), ...sorted.filter((c) => CRATE[c].yard === yard).map((crate) => ({ crate, price: grown >= 5 ? 0 : CRATE[crate].price }))] })).filter((s) => s.crates.length);
    return { stops, van: slots.slice(0, own), trailer: slots.slice(own), seats, rule, door: (q.get("door") as Crate | null) ?? null, cowsByHand: q.get("cows") === "1", yards: { mill: grown, farm: grown, garden: grown, station: grown } as Record<Yard, 0>, trips: (q.get("trips") === "2" || slots.length > own ? 2 : 1) as 1 | 2, light: (q.get("light") ?? "noon") as "noon", rides: Number(q.get("rides") ?? 9) };
  }, [q]);
  if (!p) return null;
  return (
    <div className="gd-app" style={{ maxWidth: "none" }}>
      <Road key={n} {...p} onDone={() => { (window as unknown as { __done: number }).__done = performance.now(); setOver(true); if (q?.get("loop") !== "0") setN(n + 1); }} />
      {over && <i id="done" hidden />}
    </div>
  );
}
