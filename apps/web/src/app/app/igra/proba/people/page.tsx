"use client";

import { useEffect, useRef } from "react";
import ART from "../../town/art.json";
import CLIPS from "../../town/clips.json";
import { toX, toY } from "../../town/iso";
import { TH, TW, type Art } from "../../town/types";

// Everybody who moves on the map, drawn by the rules of art/PEOPLE.md: ?z=1 zoom &x= &y= the cell in the middle &all=1 every clip in rows &hold=1 the clock is moved by window.__seek(seconds).
const art = ART as unknown as Art;
interface Clip { d: number[]; u?: number[]; ms: number | number[]; stride?: number; gap?: number; hang?: 1; flies?: 1 }
const clips = CLIPS as unknown as Record<string, Clip>;
const ROOT = "/site/app/igra/town/";

export default function Proba() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const q = new URLSearchParams(location.search), c = ref.current!, g = c.getContext("2d")!, dpr = Math.min(3, devicePixelRatio || 1), Z = Number(q.get("z") ?? 1), I = Number(q.get("x") ?? 9), J = Number(q.get("y") ?? 9), all = q.get("all");
    const files = new Map<string, HTMLImageElement>();
    const file = (f: string) => { let m = files.get(f); if (!m) { m = new Image(); m.src = ROOT + f; files.set(f, m); } return m; };
    const ready = (m: HTMLImageElement) => m.complete && m.naturalWidth > 0;
    const put = (name: string, i: number, j: number, mirror = false, turn = 0, up = 0) => {
      const s = art[name]; if (!s) return; const m = file(s.file); if (!ready(m)) return;
      const k = 1 / s.density, foot = s.ay - (s.size * TH * s.density) / 2;
      g.save(); g.translate(toX(i, j), toY(i, j) - up); g.rotate(turn); g.scale(mirror ? -k : k, k); g.drawImage(m, s.x ?? 0, s.y ?? 0, s.w, s.h, -s.ax, -foot, s.w, s.h); g.restore();
    };
    const shade = (i: number, j: number, w: number) => { const x = toX(i, j), y = toY(i, j), r = g.createRadialGradient(0, 0, 0, 0, 0, w / 2); r.addColorStop(0, "rgba(22,40,12,.42)"); r.addColorStop(1, "rgba(22,40,12,0)"); g.save(); g.translate(x + 1, y + 1); g.scale(1, 0.5); g.fillStyle = r; g.fillRect(-w / 2, -w / 2, w, w); g.restore(); };
    const byTime = (name: string, t: number) => { const p = clips[name], ms = p.d.map((_, n) => (typeof p.ms === "number" ? p.ms : p.ms[n])), sum = ms.reduce((a, b) => a + b, 0); let r = (t * 1000) % sum, n = 0; while (r >= ms[n]) r -= ms[n++]; return `${name}:${p.d[n]}`; };
    const byWay = (name: string, walked: number, up: boolean) => { const p = clips[name], a = (up && p.u) || p.d; return `${name}:${a[Math.floor((walked / p.stride!) * a.length) % a.length]}`; };

    type Draw = [number, () => void];
    const at = (i: number, j: number, f: () => void, w = 24, lift = 0): Draw => { shade(i, j, w); return [i + j + lift, f]; };
    /** Round and round a square of road: four directions. */
    const round = (name: string, t: number, speed: number, phase: number, i0: number, j0: number, n: number, lane: number, w = 24): Draw => {
      const L = 4 * n, d = (((t * speed + phase) % L) + L) % L, side = Math.floor(d / n), r = d % n, p = clips[name];
      const [i, j, up, m] = side === 0 ? [i0 + r, j0 - lane, false, false] : side === 1 ? [i0 + n - lane, j0 + r, false, true] : side === 2 ? [i0 + n - r, j0 + n + lane, true, true] : [i0 + lane, j0 + n - r, true, false];
      return at(i, j, () => put(p.stride ? byWay(name, d, up) : `${name}:${up ? 1 : 0}`, i, j, m), w);
    };
    const still = (name: string, t: number, i: number, j: number, m = false, w = 24): Draw => at(i, j, () => put(byTime(name, t), i, j, m), w);

    const scene = (t: number) => {
      const l: Draw[] = [];
      const thing = (name: string, i: number, j: number) => { const s = art[name]; if (s) l.push([i + j + s.size, () => put(name, i + s.size / 2, j + s.size / 2)]); };
      thing("b-bakery", 7, 7); thing("h-1-0", 4, 4); thing("h-2-0", 4, 10); thing("d-birch", 12, 4); thing("b-farm", 15, 7); thing("bench", 11, 12);
      for (const [n, v, f, lane] of [["p-walk-1", 0.85, 0, 0.2], ["p-walk-2", 0.7, 2.6, 0.25], ["p-walk-3", 0.72, 5.1, 0.2], ["p-walk-4", 0.95, 8, 0.25], ["p-walk-5", 0.95, 10.4, 0.2], ["p-walk-6", 0.66, 13.3, 0.25], ["p-walk-7", 0.85, 16.5, 0.2], ["p-walk-8", 0.95, 18.8, 0.25], ["c-carry", 0.8, 21.7, 0.2], ["g-walk", 0.75, 24.4, 0.2], ["a-dog-walk", 0.85, 27.2, 0.1]] as [string, number, number, number][]) l.push(round(n, t, v, f, 5.5, 5.5, 7.5, lane));
      l.push(round("v-map-1", t, 1.6, 3, 2.5, 2.5, 13.5, 0.1, 50), round("v-map-2-full", t, 1.8, 16, 2.5, 2.5, 13.5, 0.1, 56), round("v-map-3-full", t, 1.9, 29, 2.5, 2.5, 13.5, 0.1, 64), round("v-map-4", t, 1.9, 43, 2.5, 2.5, 13.5, 0.1, 86));
      l.push(still("g-stand", t, 11.4, 9.3), still("p-water", t, 13.4, 6.4), still("p-ball", t, 14.2, 9.2), still("p-wave", t, 13.7, 11), still("p-table", t, 14.3, 13.4, false, 74), still("c-hammer", t, 9, 14.3), still("c-eat", t + 1, 7.6, 14.5), still("a-dog", t, 12.9, 12.5), still("a-hen", t, 10.6, 14.2), still("a-hen", t + 0.9, 11.3, 14.6, true), still("a-cat-sit", t, 12, 7.4), still("a-cat-sleep", t, 6.3, 12.4));
      ["a-cow-0", "a-cow-1", "a-cow-2"].forEach((n, k) => l.push(still(n, t + k * 1.9, 17 + k * 0.2, 12.6 + k * 1.3, k === 1, 44)));
      l.push(still("a-calf", t, 18.4, 13.4, false, 34), still("a-cow-lie", t, 15.9, 15.4, false, 50), still("p-read", t, 9.4, 3.6), still("p-dombra", t, 9.4, 4.5), still("p-eat", t, 8.3, 3.6), still("p-sit", t, 8.3, 4.5));
      { const a = Math.sin(t * 1.9), i = 15.4, j = 3.9; shade(i, j, 30); l.push([i + j, () => put(`s-swing-child:${a > 0 ? 0 : 1}`, i, j, false, a * 0.16, 62)]); }
      { const x = ((t * 1.5) % 26) - 4; ["v-train-engine", "v-train-car", "v-train-goods", "v-train-goods"].forEach((n, k) => { const i = x - k * clips[n].gap!; l.push(at(i, 0.2, () => put(`${n}:0`, i, 0.2, false, 0, Math.abs(Math.sin(t * 9 + k)) * 0.5), 96)); }); }
      for (let k = 0; k < 3; k++) { const i = ((t * 2.2 + k * 0.8) % 24) - 2, j = 8 + k * 0.7; l.push([99, () => put(byTime("a-bird-fly", t + k * 0.13), i, j, false, 0, 120 + Math.sin(t * 2 + k) * 8)]); }
      return l;
    };
    const rows = (t: number) => {
      const l: Draw[] = []; let x = 0, y = 0;
      for (const n of Object.keys(clips)) for (const key of ["d", "u"] as const) {
        const a = clips[n][key]; if (!a) continue; const X = x * 84 - 190, Y = y * 104 - 330; if (++x > 5) { x = 0; y++; }
        const i = X / TW + Y / TH, j = Y / TH - X / TW, f = clips[n].stride ? byWay(n, t * 0.8, key === "u") : byTime(n, t), e = clips[n].stride || key === "d" ? f : `${n}:${a[0]}`; l.push(at(I + i, J + j, () => put(e, I + i, J + j)));
      }
      return l;
    };
    let T0 = performance.now(), T = 0, raf = 0;
    const draw = (t: number) => {
      const w = c.clientWidth, h = c.clientHeight; if (c.width !== Math.round(w * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
      g.setTransform(dpr * Z, 0, 0, dpr * Z, (c.width / 2) - toX(I, J) * dpr * Z, (c.height / 2) - toY(I, J) * dpr * Z); g.imageSmoothingQuality = "high";
      const X = toX(I, J) - w / Z / 2, Y = toY(I, J) - h / Z / 2; g.fillStyle = "#7cbc42"; g.fillRect(X, Y, w / Z, h / Z);
      const tile = (name: string) => { const s = art[name]; if (!s) return null; const m = file(s.file); if (!ready(m)) return null; const p = g.createPattern(m, "repeat")!; p.setTransform(new DOMMatrix().scale(0.5)); return p; };
      const gr = tile("g-grass"); if (gr) { g.fillStyle = gr; g.fillRect(X, Y, w / Z, h / Z); }
      const road = (i: number, j: number, a: number, b: number) => { g.beginPath(); for (const [u, v] of [[i, j], [i + a, j], [i + a, j + b], [i, j + b]]) g.lineTo(toX(u, v), toY(u, v)); g.fill(); };
      if (!all) { g.fillStyle = tile("g-earth") ?? "#d9b98a"; for (const [o, n] of [[5, 7.5], [2, 13.5]]) { road(o, o, n + 1, 1); road(o, o + n, n + 1, 1); road(o, o, 1, n + 1); road(o + n, o, 1, n + 1); } }
      (all ? rows(t) : scene(t)).sort((a, b) => a[0] - b[0]).forEach((d) => d[1]());
    };
    const hold = q.get("hold"); (window as unknown as { __seek: (t: number) => number }).__seek = (t) => { draw(t); return Array.from(files.values()).filter((m) => !ready(m)).length; };
    const loop = (now: number) => { T = (now - T0) / 1000; draw(T); raf = requestAnimationFrame(loop); };
    if (!hold) raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); T0 = 0; };
  }, []);
  return <canvas ref={ref} style={{ position: "fixed", inset: 0, width: "100%", height: "100%" }} />;
}
