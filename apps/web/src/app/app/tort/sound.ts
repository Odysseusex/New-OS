"use client";
// Every sound is made here, no files: a soft marimba that climbs with each perfect layer, a thud of cake, pouring, a knife.
let ctx: AudioContext | null = null, out: GainNode | null = null, wet: ConvolverNode | null = null, muted = false;
const KEY = "ar.tort.mute";
export function wake() {
  try {
    if (!ctx) {
      const A = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      ctx = new A();
      out = ctx.createGain(); out.gain.value = 0.9;
      const comp = ctx.createDynamicsCompressor(); out.connect(comp); comp.connect(ctx.destination);
      const n = ctx.sampleRate * 1.6, b = ctx.createBuffer(2, n, ctx.sampleRate);
      for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3.2); }
      wet = ctx.createConvolver(); wet.buffer = b;
      const g = ctx.createGain(); g.gain.value = 0.22; wet.connect(g); g.connect(out);
      try { muted = localStorage.getItem(KEY) === "1"; } catch { /* storage refused */ }
    }
    if (ctx.state !== "running") void ctx.resume();
  } catch { /* no sound on this phone */ }
}
export const isMuted = () => muted;
export function mute(v: boolean) { muted = v; try { localStorage.setItem(KEY, v ? "1" : "0"); } catch { /* storage refused */ } }
function tone(f: number, at: number, dur: number, vol: number, type: OscillatorType = "sine", to?: number, room = true) {
  if (muted || !ctx || !out) return;
  const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at;
  o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(out); if (room && wet) g.connect(wet); o.start(t); o.stop(t + dur + 0.05);
}
function noise(at: number, dur: number, vol: number, from: number, to: number, q = 1, type: BiquadFilterType = "bandpass") {
  if (muted || !ctx || !out) return;
  const n = Math.max(1, Math.floor(ctx.sampleRate * dur)), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), t = ctx.currentTime + at;
  s.buffer = b; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(out); s.start(t);
}
const SCALE = [0, 2, 4, 7, 9];
const step = (i: number) => 392 * Math.pow(2, (SCALE[i % 5] + 12 * Math.floor(i / 5)) / 12);
const mallet = (f: number, at = 0, v = 0.34) => { tone(f, at, 0.7, v); tone(f * 4, at, 0.12, v * 0.22); };
let pour: { s: AudioBufferSourceNode; g: GainNode; l: OscillatorNode } | null = null;
export const snd = {
  thud() { tone(130, 0, 0.16, 0.5, "sine", 62, false); noise(0, 0.12, 0.18, 900, 240); },
  perfect(streak: number) { this.thud(); const i = Math.min(streak, 14); mallet(step(i)); if (streak > 2) mallet(step(i + 2), 0.07, 0.2); },
  slice() { this.thud(); noise(0, 0.09, 0.2, 3800, 1200, 2); },
  lose() { tone(300, 0, 0.5, 0.2, "triangle", 90); noise(0.1, 0.35, 0.12, 500, 120); },
  tap() { tone(620, 0, 0.06, 0.14, "sine", 760, false); },
  plop(i = 0) { tone(300 + i * 34, 0, 0.11, 0.26, "sine", 640 + i * 60, false); },
  knife() { noise(0, 0.26, 0.2, 7000, 2200, 5); noise(0.2, 0.3, 0.22, 700, 180); tone(110, 0.32, 0.16, 0.3, "sine", 60, false); },
  win() { [0, 2, 4, 5, 7].forEach((n, i) => mallet(step(n), i * 0.09, 0.28)); [5, 7, 9].forEach((n) => mallet(step(n), 0.56, 0.2)); },
  blow() { noise(0, 0.5, 0.3, 900, 400, 0.6); },
  coin() { mallet(step(6)); mallet(step(8), 0.08); },
  pour(on: boolean) {
    if (!ctx || !out) return;
    if (on && !pour && !muted) {
      const n = ctx.sampleRate, b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0); let v = 0;
      for (let i = 0; i < n; i++) { v += (Math.random() * 2 - 1 - v) * 0.12; d[i] = v; }
      const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), l = ctx.createOscillator(), lg = ctx.createGain();
      s.buffer = b; s.loop = true; f.type = "bandpass"; f.frequency.value = 420; f.Q.value = 2.4; l.frequency.value = 7; lg.gain.value = 150; l.connect(lg); lg.connect(f.frequency);
      g.gain.value = 0.0001; g.gain.exponentialRampToValueAtTime(0.9, ctx.currentTime + 0.15);
      s.connect(f); f.connect(g); g.connect(out); s.start(); l.start(); pour = { s, g, l };
    } else if (!on && pour) {
      const p = pour; pour = null; p.g.gain.cancelScheduledValues(ctx.currentTime); p.g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.06); p.s.stop(ctx.currentTime + 0.4); p.l.stop(ctx.currentTime + 0.4);
    }
  },
};
export function buzz(p: number | number[], el?: HTMLElement | null) {
  try { if (typeof navigator.vibrate === "function" && navigator.vibrate(p)) return; } catch { /* not allowed */ }
  el?.click();
}
