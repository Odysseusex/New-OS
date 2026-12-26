"use client";

import { useMemo, useRef } from "react";

// Sounds (WebAudio, no files) and the phone's touch feedback for the game demo.
export type Fx = { hit: (combo: number) => void; fail: () => void; tap: () => void; pop: () => void; win: () => void; big: () => void; tick: () => void; buzz: (p: number | number[]) => void };
export function useFx(hapticRef: React.RefObject<HTMLLabelElement>, sound = true): Fx {
  const on = useRef(sound);
  on.current = sound;
  const ctxRef = useRef<AudioContext | null>(null);
  return useMemo(() => {
    const ctx = () => {
      try {
        if (!ctxRef.current) {
          const A = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
          ctxRef.current = new A();
        }
        if (ctxRef.current.state === "suspended") void ctxRef.current.resume();
        return ctxRef.current;
      } catch {
        return null;
      }
    };
    const note = (freq: number, at: number, dur: number, type: OscillatorType = "triangle", vol = 0.16, to?: number) => {
      if (!on.current) return;
      const c = ctx();
      if (!c) return;
      const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + at;
      o.type = type;
      o.frequency.setValueAtTime(freq, t);
      if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(c.destination);
      o.start(t);
      o.stop(t + dur + 0.03);
    };
    const buzz = (p: number | number[]) => {
      try {
        if (typeof navigator.vibrate === "function" && navigator.vibrate(p)) return;
      } catch { /* not allowed here */ }
      // iPhone: a switch control gives one light system tap when toggled from a touch.
      hapticRef.current?.click();
    };
    return {
      buzz,
      hit: (combo: number) => { note(440 * Math.pow(2, Math.min(combo, 14) / 12), 0, 0.13, "triangle", 0.17); if (combo > 1) note(880 * Math.pow(2, Math.min(combo, 14) / 12), 0.05, 0.12, "sine", 0.08); buzz(combo > 0 ? [12, 24, 14] : 10); },
      fail: () => { note(320, 0, 0.4, "sawtooth", 0.11, 80); buzz([60, 40, 90]); },
      tap: () => { note(520, 0, 0.07, "sine", 0.1); buzz(8); },
      tick: () => note(880, 0, 0.05, "square", 0.04),
      pop: () => { note(420, 0, 0.16, "sine", 0.18, 980); buzz(18); },
      win: () => { [523, 659, 784, 1047].forEach((f, i) => note(f, i * 0.09, 0.22)); buzz([20, 40, 30]); },
      big: () => {
        [523, 659, 784, 1047, 1319].forEach((f, i) => note(f, i * 0.085, 0.28));
        [1047, 1319, 1568].forEach((f) => note(f, 0.5, 0.6, "triangle", 0.1));
        buzz([30, 50, 30, 50, 60]);
      },
    };
  }, [hapticRef]);
}

