"use client";

import { useEffect, useRef } from "react";

// One gesture for the whole town: the finger goes along things and each answers as it is touched. Guests at the serving, crates on the road.

export interface Sweep {
  /** Put on the area in which the finger moves. */
  onPointerDown: (e: React.PointerEvent) => void;
}
/** `targets`: what is still to be touched, asked at every move (boxes on the screen, a little larger than drawn). `onHit` once for each; `onStroke` when
 * the finger leaves, with what this one stroke has touched. `idle`: after so many ms in which nothing was touched (a finger that misses does not count) the
 * things answer by themselves, one by one.
 * `early`: a finger that comes a little before the things are there still counts, lying or already lifted. */
export function useSweep({ on, targets, onHit, onStroke, idle, pad = 6, step = 420, early }: {
  on: boolean;
  targets: () => { id: number; el: Element }[];
  onHit: (id: number, byHand: boolean) => void;
  onStroke?: (ids: number[]) => void;
  idle?: number; pad?: number; step?: number; early?: boolean;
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
      if (!t.on) return;
      const next = t.targets()[0];
      if (!next) return;
      t.onHit(next.id, false);
      rest(t.step);
    }, ms ?? c.idle);
  };
  useEffect(() => { rest(); return () => clearTimeout(timer.current); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [on, idle]);
  // what the finger did just before: gone over again once the things are there
  const trail = useRef<[number, number, number, boolean][]>([]), touched = useRef<number[]>([]), here = useRef([0, 0]);
  const along = (x0: number, y0: number, x1: number, y1: number) => {
    const c = now.current, left = c.targets(), n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 14));
    for (let i = 1; i <= n; i++) {
      const px = x0 + ((x1 - x0) * i) / n, py = y0 + ((y1 - y0) * i) / n;
      for (const t of left) {
        if (touched.current.includes(t.id)) continue;
        const r = t.el.getBoundingClientRect();
        if (px < r.left - pad || px > r.right + pad || py < r.top - pad || py > r.bottom + pad) continue;
        touched.current.push(t.id);
        c.onHit(t.id, true); rest();
      }
    }
  };
  useEffect(() => {
    if (!on || !early) return;
    touched.current = [];
    const since = performance.now() - 650, t = trail.current.filter((p) => p[2] > since);
    trail.current = [];
    t.forEach((p, i) => { const q = i && !p[3] ? t[i - 1] : p; along(q[0], q[1], p[0], p[1]); });
    if (down.current) along(here.current[0], here.current[1], here.current[0], here.current[1]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on]);
  useEffect(() => () => ended.current?.(), []);
  return {
    onPointerDown: (e) => {
      if ((!now.current.on && !early) || down.current) return;
      down.current = true;
      touched.current = [];
      const id = e.pointerId;
      let x = e.clientX, y = e.clientY;
      const go = (nx: number, ny: number, begins = false) => {
        if (now.current.on) along(x, y, nx, ny); else if (early) { trail.current.push([nx, ny, performance.now(), begins]); if (trail.current.length > 90) trail.current.shift(); }
        x = nx; y = ny; here.current = [x, y];
      };
      const mv = (ev: PointerEvent) => { if (ev.pointerId === id) go(ev.clientX, ev.clientY); };
      const up = (ev?: PointerEvent) => {
        if (ev && ev.pointerId !== id) return;
        window.removeEventListener("pointermove", mv); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up);
        down.current = false; ended.current = null;
        if (ev) { now.current.onStroke?.(touched.current); if (touched.current.length) rest(Math.min(now.current.idle ?? 0, 2500)); }
      };
      ended.current = () => up();
      window.addEventListener("pointermove", mv); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up);
      go(x, y, true);
    },
  };
}
