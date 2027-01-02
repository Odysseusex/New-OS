"use client";

// The game's sounds, made in code once and kept as ready buffers: a sound starts at once and costs nothing while the
// board is moving (building oscillators for every pop was one of the stutters of the first version).

import { render, TONE_RATE, TONES } from "../town/tones";

type Make = (t: number, i: number) => number;
const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
const note = (n: number) => 523.25 * Math.pow(2, n / 12);
const sin = (f: number, t: number) => Math.sin(2 * Math.PI * f * t);
let seed = 7;
const noise = () => {
  seed = (seed * 16807) % 2147483647;
  return (seed / 2147483647) * 2 - 1;
};
/** A wooden bar struck softly: the voice of every match. */
const bar = (f: number, t: number, d = 0.16) => (sin(f, t) + 0.32 * sin(f * 3.93, t) * Math.exp(-t * 34) + 0.18 * sin(f * 2, t)) * Math.exp(-t / d) * Math.min(1, t * 400);

function recipes(): Record<string, [number, Make]> {
  let low = 0;
  const dull = (x: number, k: number) => (low += (x - low) * k);
  const out: Record<string, [number, Make]> = {
    swap: [0.12, (t) => dull(noise(), 0.12 + t * 2) * Math.sin(Math.PI * (t / 0.12)) * 0.5],
    nope: [0.2, (t) => (sin(190, t) * Math.exp(-t * 26) + (t > 0.08 ? sin(150, t - 0.08) * Math.exp(-(t - 0.08) * 26) : 0)) * 0.5],
    land: [0.06, (t) => sin(150 - t * 500, t) * Math.exp(-t * 70) * 0.35],
    goal: [0.18, (t) => bar(1568, t, 0.05) * 0.35 + bar(2093, Math.max(0, t - 0.03), 0.06) * 0.25],
    made: [0.42, (t) => [0, 4, 7, 12].reduce((a, n, i) => a + (t > i * 0.055 ? bar(note(n), t - i * 0.055, 0.12) : 0), 0) * 0.34],
    rocket: [0.42, (t) => dull(noise(), 0.08 + t * 1.6) * Math.exp(-t * 4.5) * Math.min(1, t * 60) * 0.9 + sin(320 + t * 1500, t) * 0.09 * Math.exp(-t * 6)],
    bomb: [0.6, (t) => Math.tanh((sin(110 * Math.exp(-t * 5) + 34, t) * 1.5 + dull(noise(), 0.25) * Math.exp(-t * 9) * 1.7) * Math.exp(-t * 5.5)) * 0.95],
    plane: [0.5, (t) => sin(620 + 260 * Math.sin(t * 9) + t * 300, t) * 0.12 * Math.sin(Math.PI * Math.min(1, t / 0.5)) + dull(noise(), 0.4) * 0.05],
    zap: [0.6, (t) => sin(700 + 500 * t + 90 * sin(38, t), t) * 0.2 * Math.exp(-t * 2.4) + sin(1400 + 600 * t, t) * 0.08 * Math.exp(-t * 3)],
    crate: [0.22, (t) => (dull(noise(), 0.35) * 1.1 + sin(230, t) * 0.6) * Math.exp(-t * 24) * (t > 0.05 && t < 0.07 ? 1.4 : 1) * 0.8],
    choco: [0.16, (t) => (dull(noise(), 0.5) * 0.9 + sin(420 - t * 900, t) * 0.4) * Math.exp(-t * 30) * 0.8],
    ice: [0.36, (t) => (sin(2350, t) + 0.7 * sin(3170, t) + 0.5 * sin(4420, t)) * Math.exp(-t * 15) * 0.16 + noise() * Math.exp(-t * 60) * 0.3],
    jam: [0.2, (t) => sin(260 + 240 * Math.sin(t * 24), t) * Math.exp(-t * 17) * 0.4],
    star: [0.7, (t) => [0, 7, 12, 19].reduce((a, n, i) => a + (t > i * 0.04 ? bar(note(n) * 1.5, t - i * 0.04, 0.2) : 0), 0) * 0.26],
    win: [1.5, (t) => [0, 4, 7, 12, 7, 12, 16].reduce((a, n, i) => a + (t > i * 0.11 ? bar(note(n), t - i * 0.11, 0.26) + 0.4 * bar(note(n - 12), t - i * 0.11, 0.3) : 0), 0) * 0.27],
    lose: [0.9, (t) => [4, 2, 0, -5].reduce((a, n, i) => a + (t > i * 0.16 ? bar(note(n - 12), t - i * 0.16, 0.22) : 0), 0) * 0.42],
    build: [1.1, (t) => (t < 0.55 ? (t % 0.18 < 0.05 ? (sin(240, t) + dull(noise(), 0.4)) * Math.exp(-(t % 0.18) * 50) * 0.8 : 0) : [0, 4, 7, 12, 16].reduce((a, n, i) => a + (t > 0.55 + i * 0.05 ? bar(note(n), t - 0.55 - i * 0.05, 0.22) : 0), 0) * 0.3)],
    tap: [0.05, (t) => bar(880, t, 0.02) * 0.35],
  };
  PENTA.forEach((n, i) => (out[`pop${i}`] = [0.3, (t) => bar(note(n), t) * 0.5 + (t < 0.012 ? noise() * 0.18 : 0)]));
  return out;
}

export class Sound {
  on = true;
  private ctx: AudioContext | null = null;
  private bank: Record<string, AudioBuffer> = {};
  private last: Record<string, number> = {};
  private out: GainNode | null = null;
  /** Must be called from a touch: phones keep the sound locked until then. */
  wake() {
    try {
      if (!this.ctx) {
        const A = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        this.ctx = new A();
        this.out = this.ctx.createGain();
        this.out.gain.value = 0.8;
        this.out.connect(this.ctx.destination);
        const rate = this.ctx.sampleRate;
        const all = Object.entries(recipes());
        // a few at a time, so that the first touch is not felt
        const bake = () => {
          for (let k = 0; k < 3 && all.length && this.ctx; k++) {
            const [name, [sec, make]] = all.shift()!;
            const buf = this.ctx.createBuffer(1, Math.ceil(sec * rate), rate);
            const data = buf.getChannelData(0);
            for (let i = 0; i < data.length; i++) data[i] = make(i / rate, i) * Math.min(1, (data.length - i) / 200);
            this.bank[name] = buf;
          }
          if (all.length) setTimeout(bake, 8);
          else this.more(Object.keys(TONES));
        };
        bake();
      }
      // «interrupted» is what an iPhone says after a call or another app
      if (this.ctx.state !== "running") void this.ctx.resume().catch(() => undefined);
    } catch { /* no sound here: the game goes on silently */ }
  }
  /** The town's sounds, one after another while nothing else is to be done; whichever is asked for earlier is made at once. */
  private more(list: string[]) {
    const name = list.shift();
    if (!name || !this.ctx) return;
    this.tone(name);
    setTimeout(() => this.more(list), 40);
  }
  private tone(name: string) {
    const key = `town:${name}`;
    if (!this.bank[key] && this.ctx && TONES[name]) {
      const d = render(name), buf = this.ctx.createBuffer(1, d.length, TONE_RATE);
      buf.getChannelData(0).set(d);
      this.bank[key] = buf;
    }
    return this.bank[key];
  }
  /** A sound of the town (town/tones.ts). */
  town(name: string, volume = 1, pitch = 1) {
    if (!this.on || this.ctx?.state !== "running") return;
    this.tone(name);
    this.play(`town:${name}`, volume, pitch);
  }
  play(name: string, volume = 1, pitch = 1) {
    const buf = this.bank[name];
    if (!this.on || !buf || !this.ctx || !this.out || this.ctx.state !== "running") return;
    const now = this.ctx.currentTime;
    if (now - (this.last[name] ?? -1) < 0.035) return;
    this.last[name] = now;
    const src = this.ctx.createBufferSource();
    const gain = this.ctx.createGain();
    src.buffer = buf;
    src.playbackRate.value = pitch;
    gain.gain.value = volume;
    src.connect(gain).connect(this.out);
    src.start();
  }
  pop(chain: number) {
    this.play(`pop${Math.min(PENTA.length - 1, Math.max(0, chain - 1))}`);
  }
  close() {
    void this.ctx?.close().catch(() => undefined);
    this.ctx = null;
    this.bank = {};
  }
}
