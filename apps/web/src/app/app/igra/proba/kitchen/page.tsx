"use client";

import { useEffect, useState } from "react";
import { Kitchen, type KitchenResult } from "../../town/kitchen";
import { GOODS } from "../../town/goods";
import type { Id, Town } from "../../town/types";
import "../../hub.css";

// The kitchen alone: ?g=patyr (made by hand) &with=baguette,frambini &clean=0|3|10|25 &made=0 &fast=1 &l=12 &auto=1 (the same again and again)
export default function Proba() {
  const [q, setQ] = useState<URLSearchParams | null>(null), [n, setN] = useState(0), [res, setRes] = useState<KitchenResult | null>(null), [g, setG] = useState<Id>("patyr");
  useEffect(() => { const s = new URLSearchParams(location.search); setQ(s); setG(s.get("g") ?? "patyr"); }, []);
  if (!q) return null;
  const trays = [g, ...(q.get("with")?.split(",").filter(Boolean) ?? [])], goods: Town["goods"] = { [g]: { made: Number(q.get("made") ?? 0), clean: Number(q.get("clean") ?? 0) } };
  return (
    <div className="gd-app hx" style={{ maxWidth: "none", width: "100%" }}>
      {!res ? <Kitchen key={`${g}${n}`} trays={trays} hand={g} goods={goods} level={Number(q.get("l") ?? 12)} fast={q.get("fast") === "1"} onDone={(r) => { (window as unknown as { __done: KitchenResult }).__done = r; if (q.get("auto")) setN(n + 1); else setRes(r); }} /> : (
        <div style={{ padding: 16, display: "flex", flexWrap: "wrap", gap: 8 }}>
          <p style={{ width: "100%" }}>{JSON.stringify(res)}</p>
          {GOODS.map((x) => <button key={x.id} className="gd-btn" style={{ padding: "8px 12px", borderRadius: 12, background: "#fff", color: "#7a3b12" }} onClick={() => { setG(x.id); setRes(null); setN(n + 1); }}>{x.name}</button>)}
        </div>
      )}
    </div>
  );
}
