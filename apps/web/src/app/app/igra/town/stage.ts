"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

// What moves on the day's screens: one layer above everything, in which copies of pictures fly and crumbs fall. Transform and opacity only,
// by the browser's own animations; nothing here makes React draw.

export interface Spot { x: number; y: number; size?: number }
export interface Flight {
  /** Copied from this picture… */
  pic?: Element | null;
  /** …or this address. */
  src?: string;
  from: Spot; to: Spot;
  ms?: number; delay?: number;
  /** How high it jumps, px. */
  arc?: number;
  /** Turns on the way, degrees. */
  spin?: number;
  /** Fades out at the end instead of vanishing. */
  fade?: boolean;
}
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2);
const SPRING = "cubic-bezier(0.2, 1.55, 0.4, 1)";
/** A soft landing: squash, stretch, rest. */
export const SQUASH: Keyframe[] = [{ transform: "scale(1.18, 0.78)" }, { transform: "scale(0.92, 1.12)", offset: 0.4 }, { transform: "scale(1.04, 0.97)", offset: 0.7 }, { transform: "none" }];
export const HOP: Keyframe[] = [{ transform: "none" }, { transform: "scale(1.06, 0.92)", offset: 0.14 }, { transform: "translateY(-13%) scale(0.96, 1.06)", offset: 0.42 }, { transform: "scale(1.06, 0.94)", offset: 0.72 }, { transform: "none" }];
/** A bust is cut off below: it stretches where it stands, its lower edge never leaves the counter. */
export const NOD: Keyframe[] = [{ transform: "none" }, { transform: "scale(1.07, 0.9)", offset: 0.18 }, { transform: "scale(0.95, 1.12)", offset: 0.46 }, { transform: "scale(1.03, 0.96)", offset: 0.74 }, { transform: "none" }];
export const move = (el: Element | null | undefined, frames: Keyframe[], ms: number, o: KeyframeAnimationOptions = {}) => (el && "animate" in el ? el.animate(frames, { duration: ms, easing: "ease-out", fill: "backwards", ...o }) : null);
export const pop = (el: Element | null | undefined, delay = 0) => move(el, [{ transform: "scale(0)" }, { transform: "none" }], 380, { easing: SPRING, delay });

export class Stage {
  layer: HTMLElement | null = null;
  private timers = new Set<number>();
  /** Where a thing stands, in the layer's own px (its middle), and how large it is. */
  at(el: Element | null | undefined): Spot {
    const a = this.layer?.getBoundingClientRect(), b = el?.getBoundingClientRect();
    return a && b ? { x: b.left + b.width / 2 - a.left, y: b.top + b.height / 2 - a.top, size: Math.min(b.width, b.height) } : { x: 0, y: 0, size: 0 };
  }
  after(ms: number, f: () => void) {
    const t = window.setTimeout(() => { this.timers.delete(t); f(); }, ms);
    this.timers.add(t);
    return t;
  }
  wait = (ms: number) => new Promise<void>((done) => this.after(ms, done));
  clear() { this.timers.forEach((t) => clearTimeout(t)); this.timers.clear(); if (this.layer) this.layer.textContent = ""; }
  fly({ pic, src, from, to, ms = 420, delay = 0, arc = 60, spin = 0, fade }: Flight): Promise<void> {
    const layer = this.layer;
    if (!layer) return Promise.resolve();
    const s0 = from.size ?? 40, s1 = to.size ?? s0, size = Math.max(s0, s1), whole = pic && pic.tagName !== "IMG", el = whole ? document.createElement("span") : pic ? (pic.cloneNode() as HTMLImageElement) : new Image();
    if (whole) {
      // a picture made of several (a cell of a sheet): taken as it is and made larger
      const inner = pic.cloneNode(true) as HTMLElement;
      inner.style.transform = `scale(${size / ((pic as HTMLElement).offsetWidth || size)})`; inner.style.transformOrigin = "0 0"; inner.style.position = "absolute";
      el.appendChild(inner);
    } else { const img = el as HTMLImageElement; if (!pic && src) img.src = src; img.removeAttribute("class"); img.removeAttribute("style"); img.alt = ""; img.width = img.height = size; }
    el.className = "tn-flying"; el.style.width = el.style.height = `${size}px`;
    const top = Math.min(from.y, to.y) - arc, k = (2 * top - 0.5 * (from.y + to.y)) * 1, frames: Keyframe[] = [];
    for (let i = 0; i <= 12; i++) {
      const t = i / 12, e = ease(t), x = from.x + (to.x - from.x) * e, y = (1 - e) * (1 - e) * from.y + 2 * (1 - e) * e * (arc ? k : (from.y + to.y) / 2) + e * e * to.y, s = (s0 + (s1 - s0) * e + Math.sin(Math.PI * e) * size * 0.16) / size;
      frames.push({ transform: `translate3d(${x - size / 2}px, ${y - size / 2}px, 0) rotate(${spin * e}deg) scale(${s})`, opacity: fade && i === 12 ? 0 : 1 });
    }
    layer.appendChild(el);
    el.animate(frames, { duration: ms, delay, fill: "both" });
    if (delay) el.style.visibility = "hidden";
    if (delay) this.after(delay, () => { el.style.visibility = ""; });
    return new Promise((done) => this.after(delay + ms, () => { el.remove(); done(); }));
  }
  /** Small pieces thrown from a place: crumbs, sparks, paper. */
  burst(at: Spot, o: { n?: number; colors: string[]; size?: number; spread?: number; up?: number; fall?: number; ms?: number; round?: boolean; delay?: number }) {
    const layer = this.layer;
    if (!layer) return;
    const { n = 8, colors, size = 6, spread = 46, up = 40, fall = 60, ms = 620, round = true, delay = 0 } = o, box = document.createDocumentFragment(), all: HTMLElement[] = [];
    for (let i = 0; i < n; i++) {
      const p = document.createElement("i"), a = (i / n) * Math.PI * 2 + (i % 3) * 0.5, r = 0.55 + ((i * 7) % 10) / 20, x = at.x + Math.cos(a) * spread * r, y = at.y - Math.abs(Math.sin(a)) * up * r, s = size * (0.7 + ((i * 3) % 5) / 8);
      p.className = "tn-bit"; p.style.width = `${s}px`; p.style.height = `${round ? s : s * 0.6}px`; p.style.background = colors[i % colors.length]; if (round) p.style.borderRadius = "50%";
      box.appendChild(p); all.push(p);
      p.animate([
        { transform: `translate3d(${at.x}px, ${at.y}px, 0) scale(0.3)`, opacity: 1, easing: "cubic-bezier(0.15, 0.8, 0.4, 1)" },
        { transform: `translate3d(${x}px, ${y}px, 0) rotate(${120 + i * 40}deg)`, opacity: 1, offset: 0.4, easing: "cubic-bezier(0.5, 0, 0.9, 0.6)" },
        { transform: `translate3d(${x + Math.cos(a) * spread * 0.35}px, ${y + fall + (i % 4) * 9}px, 0) rotate(${300 + i * 70}deg) scale(0.7)`, opacity: 0 },
      ], { duration: ms + (i % 4) * 90, delay, fill: "both" });
    }
    layer.appendChild(box);
    this.after(delay + ms + 320, () => all.forEach((p) => p.remove()));
  }
}
/** One stage a screen: the root measures itself, `layer` goes last inside it. */
export function useStage() {
  const stage = useMemo(() => new Stage(), []), root = useRef<HTMLDivElement>(null), [box, setBox] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = root.current!;
    const read = () => setBox((b) => (b.w === el.clientWidth && b.h === el.clientHeight ? b : { w: el.clientWidth, h: el.clientHeight }));
    read();
    const o = new ResizeObserver(read);
    o.observe(el);
    return () => o.disconnect();
  }, []);
  useEffect(() => () => stage.clear(), [stage]);
  return { stage, root, ...box, layer: (el: HTMLElement | null) => { stage.layer = el; } };
}
