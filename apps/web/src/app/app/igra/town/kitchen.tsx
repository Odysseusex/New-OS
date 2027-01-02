"use client";

import { useEffect, useRef } from "react";
import { useBack } from "../back";
import { placeAt, placeOf, stage as roomPicture } from "../m3/places";
import { wordPic } from "../m3/word";
import { good, recipeOf, standOf } from "./goods";
import { given } from "./handover";
import { byHand } from "./rules";
import { sfx } from "./sfx";
import { crateSrc, goodSrc } from "./pics";
import { canMake, crateOf, needs, PLANS, Show, type Mate } from "./show";
import { back, bit, canvas, clamp, fetchPic, keepPics, leavePics, mix, out, pic, picSrc, softs, Theatre, type Pic } from "./theatre";
import type { Id, Town } from "./types";
import { W } from "./words";
import "./kitchen.css";

// The kitchen: one good is made before one's eyes, by the finger or by itself; the others bake beside it in the same seconds.

export interface KitchenResult { hand: Id; clean: boolean; /** The finger's way, at most 32 points: x, y, x, y … */ line?: number[] }
export interface KitchenProps {
  /** What was chosen at the counter. */
  trays: Id[];
  /** Which of them is made by hand; absent = the newest that has no lace yet, else a cake. */
  hand?: Id;
  onPick?(id: Id): void;
  onDone(r: KitchenResult): void;
  /** A short show. */
  fast?: boolean;
  /** The player's level: the room behind. */
  level: number;
  /** What was made before: the stand. */
  goods?: Town["goods"];
  /** How often each has been made before these very eyes: the first times are shown whole. */
  shows?: Record<Id, number>;
}
/** The good the hand takes when nobody has chosen. */
export function handOf(trays: Id[], goods: Town["goods"] = {}): Id {
  const able = trays.filter(canMake), list = (able.length ? able : trays).slice().sort((a, b) => good(b).lvl - good(a).lvl);
  return list.find((id) => standOf(goods[id]?.clean ?? 0) === 0) ?? list.find((id) => good(id).family === "cake") ?? list[0];
}
/** Everything a show begins with, unpacked; the rest goes on loading behind it. Kept until the kitchen has been left. */
export async function readyKitchen(t: Town): Promise<void> {
  const list = t.day?.chosen ?? [], hand = byHand(t) ?? handOf(list, t.goods), n = needs(hand, standOf(t.goods[hand]?.clean ?? 0)), place = placeOf(t.level ?? 1);
  keepPics();
  const table = new Image();
  table.src = picSrc("table");
  await Promise.all([table.decode().catch(() => undefined), fetchPic(roomPicture(placeAt(place.index), place.step)), ...n.first.map(fetchPic), ...list.flatMap((id) => [goodSrc(id), rawOf(id)]).map(fetchPic)]);
  void Promise.all(n.rest.map(fetchPic));
}
/** A good before it is baked: as it lies on its tray, or its tin. */
const rawOf = (id: Id) => { const p = PLANS[id]; return !p ? goodSrc(id) : p.from.startsWith("tin") ? p.from : p.from === "envelope" ? p.before : p.after; };
function small(p: Pic): Pic { const s = Math.min(1, 240 / Math.max(p.pw, p.ph)), c = canvas(p.pw * s, p.ph * s); c.getContext("2d")!.drawImage(p.img, 0, 0, c.width, c.height); return { ...p, img: c, pw: c.width, ph: c.height }; }

export function Kitchen({ trays, hand, onPick, onDone, fast, level, goods = {}, shows = {} }: KitchenProps) {
  const host = useRef<HTMLDivElement>(null), room = useRef<HTMLCanvasElement>(null), table = useRef<HTMLDivElement>(null), stage = useRef<HTMLCanvasElement>(null);
  const live = useRef({ onPick, onDone }); live.current = { onPick, onDone };
  const theatre = useRef<Theatre | null>(null), ended = useRef(false);
  // «Back»: the rest of it in a wink
  useBack(() => { if (theatre.current) theatre.current.skip = true; });
  const key = trays.join();
  useEffect(() => {
    const box = host.current!, el = stage.current!, list = key.split(",").filter(Boolean);
    keepPics();
    const t = new Theatre(el); let hour = 0, dead = false, who: Id = hand ?? handOf(list, goods), face = "sans-serif";
    const strip = { k: 0 }, dock: { id: Id; x: number; y: number; size: number; raw: Pic | null; baked: Pic | null; slot: Mate["slot"] }[] = [];
    let line: { id: string; name: string; n: number; x: number; y: number; size: number; gone: number }[] = [], open = true, top = 0, low = 0, plank: HTMLCanvasElement | null = null, pill: HTMLCanvasElement | null = null;
    const place = placeOf(level), home = placeAt(place.index), scene = roomPicture(home, place.step);

    const lay = () => {
      const w = box.clientWidth, h = box.clientHeight, n = list.length;
      if (!w || !room.current || !table.current) return; // already leaving
      const short = h < 540, big = clamp(Math.min(w, h) / 540, 1, 1.5); low = n > 1 ? (short ? 76 : 98 * big) : 10; top = short ? 62 : 76 * big;
      t.resize(w, h, top, low);
      const gap = Math.min(short ? 70 : 96 * big, (w - 20) / n), size = Math.min(short ? 54 : 70 * big, gap - 8);
      list.forEach((id, i) => { dock[i] = { ...(dock[i] ?? { id, raw: null, baked: null, slot: { baked: false, away: false, pop: -1e9 } }), id, x: w / 2 + (i - (n - 1) / 2) * gap, y: h - low / 2 - 1, size }; });
      const r = line.length, step = Math.min(short ? 62 : 74 * big, (w - 24) / Math.max(1, r)), ps = Math.min(short ? 38 : 46 * big, step - 10);
      line.forEach((x, i) => { x.x = w / 2 + (i - (r - 1) / 2) * step; x.y = short ? 27 : 33 * big; x.size = ps; });
      // the plank the trays stand on, the plate behind the ingredients
      const d = t.dpr; plank = canvas(w * d, low * d); let g = plank.getContext("2d")!; g.scale(d, d);
      const f = g.createLinearGradient(0, 0, 0, low); f.addColorStop(0, "#a9622c"); f.addColorStop(0.1, "#8a4a20"); f.addColorStop(1, "#5c2c12"); g.fillStyle = f; g.fillRect(0, 0, w, low); g.fillStyle = "#e5a35c"; g.fillRect(0, 0, w, 3); g.fillStyle = "rgba(255,220,170,.16)"; for (let y = 16; y < low; y += 17) g.fillRect(0, y, w, 1.5);
      const pw = Math.min(w - 12, r * step + 20), ph = short ? 56 : 68 * big; pill = canvas((pw + 20) * d, (ph + 20) * d); g = pill.getContext("2d")!; g.scale(d, d); g.translate(10, 6); g.shadowColor = "rgba(90,40,10,.4)"; g.shadowBlur = 10 * d; g.shadowOffsetY = 4 * d; g.fillStyle = "#fff6e4"; round(g, 0, 0, pw, ph, 20); g.fill(); g.shadowColor = "transparent"; g.lineWidth = 3; g.strokeStyle = "#f2c88c"; round(g, 1.5, 1.5, pw - 3, ph - 3, 18.5); g.stroke();
      // the room: painted small, so that it lies softly out of focus
      const img = pic(scene), rc = room.current, tb = table.current; tb.style.top = `${Math.round(t.cy - 126 * t.S)}px`;
      const rw = w * 1.34, rh = rw * 1.506, soft = 0.72; rc.width = Math.round(rw * soft); rc.height = Math.round(rh * soft); rc.style.height = `${rh}px`; rc.style.top = `${-Math.max(0, Math.round(rh * 0.24 - (t.cy - 126 * t.S) / 2))}px`;
      if (img) { const q = rc.getContext("2d")!; q.imageSmoothingQuality = "high"; q.drawImage(img.img, 0, 0, rc.width, rc.height); q.fillStyle = "rgba(255,214,150,.10)"; q.fillRect(0, 0, rc.width, rc.height); }
    };
    const text = (g: CanvasRenderingContext2D, s: string, x: number, y: number, px: number, c: string, rim?: string) => { g.font = `900 ${px}px ${face}`; g.textAlign = "center"; g.textBaseline = "middle"; g.lineJoin = "round"; if (rim) { g.strokeStyle = rim; g.lineWidth = px * 0.3; g.strokeText(s, x, y); } g.fillStyle = c; g.fillText(s, x, y); };

    const furnish = () => {
      // the line of what was bought, and the trays
      t.add({ room: "px", z: 80, draw: (g) => {
        if (strip.k <= 0 || !pill) return; const d = t.dpr, y = -84 * (1 - strip.k); g.drawImage(pill, (t.W - pill.width / d) / 2, y + 2, pill.width / d, pill.height / d);
        line.forEach((x) => { const p = pic(crateSrc(crateOf(x.id))), a = g.globalAlpha; if (x.gone) g.globalAlpha = a * 0.28; if (x.id === "sesame") bit(g, "heaps", "sesame", x.x, x.y + y, x.size * 0.86); else if (p) g.drawImage(p.img, x.x - x.size / 2, x.y + y - x.size / 2, x.size, x.size); g.globalAlpha = a * (x.gone ? 0.5 : 1); if (x.n) text(g, String(x.n), x.x + x.size * 0.4, x.y + y + x.size * 0.3, x.size * 0.31, "#fff", "#8a3d12"); text(g, x.name, x.x, x.y + y + x.size * 0.7, t.W < 350 ? 9 : Math.max(10.5, x.size * 0.23), "#8a4a20"); g.globalAlpha = a; });
      } });
      if (list.length > 1) t.add({ room: "px", z: 70, draw: (g, time) => {
        if (plank) g.drawImage(plank, 0, t.H - low, t.W, low); const metal = pic("tray");
        dock.forEach((m) => {
          const mine = m.id === who, p = m.slot.baked ? m.baked : m.raw, w = m.size * 1.32;
          if (mine) { const r = m.size * (1 + 0.05 * Math.sin(time / 260)); g.drawImage(softs().light, m.x - r * 1.2, m.y - r * 0.95, r * 2.4, r * 1.9); }
          if (metal) g.drawImage(metal.img, m.x - w / 2, m.y + m.size * 0.5 - w * 0.36, w, w * 0.5);
          if (m.slot.away || !p || (mine && !m.slot.baked)) return; const s = m.size / Math.max(p.pw, p.ph), k = clamp((time - m.slot.pop) / 320), z = k < 1 ? mix(0.72, 1, back(k)) : 1; g.save(); g.translate(m.x, m.y + m.size * 0.34); g.scale(z, z); g.drawImage(p.img, (-p.pw * s) / 2, -p.ph * s * 0.86, p.pw * s, p.ph * s); g.restore();
        });
      } });
    };
    const play = async () => {
      const mine = ++hour; t.clear(); open = true; strip.k = 0;
      const was = goods[who], stand = standOf(was?.clean ?? 0);
      line = recipeOf(who).map((r) => ({ ...r, x: 0, y: 0, size: 40, gone: 0 })); dock.forEach((m) => { m.slot = { baked: false, away: false, pop: -1e9 }; });
      lay(); furnish();
      const need = needs(who, stand); await Promise.all(need.first.map(fetchPic)); const ready = Promise.all(need.rest.map(fetchPic));
      if (dead || mine !== hour) return;
      void t.tween(160, (v) => { strip.k = v; }, out);
      const full = new Show(t, who, {
        stand, ready, face, first: !(shows[who] ?? 0), pace: fast ? 2.3 : [1.18, 1.3, 1.5][shows[who] ?? 0] ?? 1.75, line: line.filter((x) => x.id !== "sesame"),
        mates: dock.filter((m) => m.id !== who && m.raw && m.baked).map((m) => ({ id: m.id, x: m.x, y: m.y, size: m.size, raw: m.raw!, baked: m.baked!, slot: m.slot })),
        onPhase: (p) => { if (p === "shape") void t.tween(260, (v) => { strip.k = 1 - v; }); if (p === "oven") open = false; },
      });
      const r = await full.run();
      if (dead || mine !== hour) return;
      const clean = r.clean, m = dock.find((x) => x.id === who); if (m) { m.slot.baked = true; m.slot.pop = t.time; }
      if (clean) {
        const px = Math.min(44, t.W / 9) * t.dpr, w = wordPic([W.flawless], px, face), d = t.dpr, word = t.add({ room: "px", z: 95, x: t.W / 2, y: t.cy - 168 * t.S, draw: (g) => g.drawImage(w, -w.width / d / 2, -w.height / d / 2, w.width / d, w.height / d) });
        sfx("clap"); await t.tween(340, (v) => { word.sx = word.sy = mix(0.3, 1, v); word.a = clamp(v * 3); }, back); await t.wait(620);
      }
      if (dead || mine !== hour || ended.current) return; ended.current = true;
      const r0 = el.getBoundingClientRect(); given.good = { id: who, x: r0.left + t.cx, y: r0.top + t.cy, size: 292 * t.S };
      live.current.onDone({ hand: who, clean, line: r.line });
    };
    theatre.current = t; ended.current = false;
    t.onCam = (x, z) => { if (!room.current || !table.current) return; room.current.style.transform = `translate3d(${-x * t.W * 0.27}px,0,0) scale(${1 + (z - 1) * 0.5})`; table.current.style.transform = `translate3d(${-x * t.W * 1.06}px,0,0)`; };
    t.onTap = (x, y) => {
      if (!open || list.length < 2 || y < t.H - low) return false;
      const m = dock.reduce((a, b) => (Math.abs(b.x - x) < Math.abs(a.x - x) ? b : a)); if (m.id === who || !canMake(m.id)) return true;
      who = m.id; sfx("tick", 2); live.current.onPick?.(who); void play(); return true;
    };
    void (async () => {
      face = getComputedStyle(box).fontFamily || face;
      const shots = Promise.all(list.map(async (id, i) => { const p = await fetchPic(goodSrc(id)); if (p && !dead) { const s = small(p), r = await fetchPic(rawOf(id)); if (!dead) dock[i] = { ...dock[i], baked: s, raw: r ? small(r) : s }; } }));
      lay(); t.start(); await Promise.all([shots, fetchPic(scene)]); if (!dead) { await play(); }
    })();
    const ro = new ResizeObserver(() => { if (!dead && (box.clientWidth !== t.W || box.clientHeight !== t.H)) lay(); }); ro.observe(box);
    const at = (e: PointerEvent): [number, number] => { const r = el.getBoundingClientRect(); return [((e.clientX - r.left) * t.W) / r.width, ((e.clientY - r.top) * t.H) / r.height]; };
    let id = -1;
    const down = (e: PointerEvent) => { if (id !== -1) return; id = e.pointerId; try { el.setPointerCapture(id); } catch { /* a made-up finger of a test */ } t.pointer("down", ...at(e)); }, move = (e: PointerEvent) => { if (e.pointerId === id) t.pointer("move", ...at(e)); }, up = (e: PointerEvent) => { if (e.pointerId === id) { id = -1; t.pointer("up", ...at(e)); } };
    el.addEventListener("pointerdown", down); el.addEventListener("pointermove", move); el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
    return () => { dead = true; hour++; ro.disconnect(); t.stop(); leavePics(); theatre.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, level, fast]);
  return (
    <div ref={host} className="tn-kitchen">
      <canvas ref={room} className="tn-k-room" />
      <div ref={table} className="tn-k-table" />
      <canvas ref={stage} className="tn-k-stage" />
    </div>
  );
}
function round(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
