"use client";
/* eslint-disable @next/next/no-img-element */

import { useEffect, useRef, useState } from "react";
import META from "../../town/kitchen.json";
import { GOODS } from "../../town/goods";
import { GoodPic } from "../../town/pics";

// Every good at every size, and its stages one over another: ?g=vatrushka &all=1 (the whole shelf). A tap on the big one = the next stage.
const STAGES: Record<string, string[]> = {
  baguette: ["baguette-raw", "baguette-cut"], village: ["village-raw", "village-cut"], borodinsky: ["borodinsky-raw"], "bun-crumb": ["bun-crumb-raw", "bun-crumb-strewn"], vatrushka: ["vatrushka-raw", "vatrushka-pressed", "vatrushka-filled"],
  norwegian: ["norwegian-whole"], cloud: ["cloud-base"], tiramisu: ["tiramisu-cream", "tiramisu-cocoa"], "meringue-roll": ["meringue-roll-plain", "meringue-roll-cream"], "san-sebastian": ["san-sebastian-bare"], "three-choc": ["three-choc-milk", "three-choc-white"],
  banana: ["banana-cream", "banana-choc"], "pistachio-dessert": ["pistachio-dessert-bare", "pistachio-dessert-cream"], patyr: ["patyr-disc", "patyr-pressed", "patyr-cut", "patyr-seeds"], "cr-nutella": ["croissant-raw", "croissant", "croissant-choc"], "cr-pistachio": ["croissant-raw", "croissant"],
  "cr-banoffee": ["croissant-raw", "croissant"], frambini: ["frambini-white", "frambini-smooth", "frambini"],
};
const LAST: Record<string, string> = { "cr-nutella": "croissant-nuts", "cr-pistachio": "croissant-pist", "cr-banoffee": "croissant-banoffee", frambini: "frambini-done" };
const unit = (k: string) => (META as unknown as Record<string, { unit: number[] }>)[k]?.unit ?? [280, 280];

export default function Proba() {
  const [id, setId] = useState("patyr"), [step, setStep] = useState(0), [all, setAll] = useState(false), q = useRef(false);
  useEffect(() => { if (q.current) return; q.current = true; const p = new URLSearchParams(location.search); setId(p.get("g") ?? "patyr"); setStep(Number(p.get("s") ?? 0)); setAll(!!p.get("all")); }, []);
  const keys = [...(STAGES[id] ?? []), LAST[id] ?? id], n = step % keys.length;
  return (
    <main style={{ minHeight: "100dvh", background: "linear-gradient(#ffe9c8, #f6c98e)", padding: 16, fontFamily: "inherit", color: "#5c2c12" }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, justifyContent: "center" }}>
        {GOODS.map((g) => <button key={g.id} onClick={() => { setId(g.id); setStep(0); }} style={{ width: all ? 86 : 58, height: all ? 90 : 62, borderRadius: 18, border: 0, background: g.id === id ? "#ffb648" : "#fffaf0", display: "grid", placeItems: "center" }}><GoodPic id={g.id} size={all ? 76 : 48} /></button>)}
      </div>
      <div onClick={() => setStep(n + 1)} style={{ position: "relative", width: 320, height: 320, margin: "20px auto" }}>
        {keys.map((k, i) => <img key={k} src={`/site/app/igra/town/kitchen/${k}.webp?v=1`} alt="" style={{ position: "absolute", left: 160 - unit(k)[0] / 2, top: 160 - unit(k)[1] / 2, width: unit(k)[0], height: unit(k)[1], opacity: i <= n && i >= n - 1 ? 1 : 0, clipPath: i === n ? "circle(100% at 50% 50%)" : undefined, transition: i === n ? "opacity .35s" : undefined }} />)}
      </div>
      <div style={{ display: "flex", gap: 14, alignItems: "center", justifyContent: "center", background: "#fff", borderRadius: 24, padding: 12, maxWidth: 380, margin: "0 auto" }}>
        {[24, 32, 48, 64, 84].map((s) => <GoodPic key={s} id={id} size={s} />)}
      </div>
      <div style={{ textAlign: "center", marginTop: 12 }}><GoodPic id={id} size={280} /></div>
    </main>
  );
}
