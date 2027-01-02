"use client";

import { useEffect, useRef } from "react";

// One gesture for the whole town: the finger goes along things and each answers as it is touched. Guests at the serving, crates on the road.

export interface Sweep {
  /** Put on the area in which the finger moves. */
  onPointerDown: (e: React.PointerEvent) => void;
}
/** `targets`: what is still to be touched, asked at every move (boxes on the screen, a little larger than drawn). `onHit` once for each; `onStroke` when
 * the finger leaves, with what this one stroke has touched. `idle`: after so many ms without a finger the things answer by themselves, one by one. */
export function useSweep({ on, targets, onHit, onStroke, idle, pad = 6, step = 420 }: {
  on: boolean;
  targets: () => { id: number; el: Element }[];
  onHit: (id: number, byHand: boolean) => void;
  onStroke?: (ids: number[]) => void;
  idle?: number; pad?: number; step?: number;
}): Sweep {
  const now = useRef({ on, targets, onHit, onStroke, idle, step });
  now.current = { on, targets, onHit, onStroke, idle, step };
  const timer = useRef(0), down = useRef(false), ended = useRef<(() => void) | null>(null);
  const rest = (ms?: number) => {
    clearTimeout(timer.current);
    const c = now.current;
    if (!c.on || c.idle === undefined) return;
    timer.current = window.setTimeout(() => {
      const t = now.current;
      if (!t.on || down.current) return;
      const next = t.targets()[0];
      if (!next) return;
      t.onHit(next.id, false);
      rest(t.step);
    }, ms ?? c.idle);
  };
  useEffect(() => { rest(); return () => clearTimeout(timer.current); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [on, idle]);
  useEffect(() => () => ended.current?.(), []);
  return {
    onPointerDown: (e) => {
      if (!now.current.on || down.current) return;
      down.current = true;
      clearTimeout(timer.current);
      const id = e.pointerId, touched: number[] = [];
      let x = e.clientX, y = e.clientY;
      const go = (nx: number, ny: number) => {
        const c = now.current, left = c.targets(), n = Math.max(1, Math.ceil(Math.hypot(nx - x, ny - y) / 14));
        for (let i = 1; i <= n; i++) {
          const px = x + ((nx - x) * i) / n, py = y + ((ny - y) * i) / n;
          for (const t of left) {
            if (touched.includes(t.id)) continue;
            const r = t.el.getBoundingClientRect();
            if (px < r.left - pad || px > r.right + pad || py < r.top - pad || py > r.bottom + pad) continue;
            touched.push(t.id);
            c.onHit(t.id, true);
          }
        }
        x = nx; y = ny;
      };
      const mv = (ev: PointerEvent) => { if (ev.pointerId === id) go(ev.clientX, ev.clientY); };
      const up = (ev?: PointerEvent) => {
        if (ev && ev.pointerId !== id) return;
        window.removeEventListener("pointermove", mv); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up);
        down.current = false; ended.current = null;
        if (ev) { now.current.onStroke?.(touched); rest(Math.min(now.current.idle ?? 0, 2500)); }
      };
      ended.current = () => up();
      window.addEventListener("pointermove", mv); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up);
      go(x, y);
    },
  };
}
