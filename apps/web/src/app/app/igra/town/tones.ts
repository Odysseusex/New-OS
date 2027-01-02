// The town's sounds, made in code. Everything that has a pitch is tuned to one scale (A major pentatonic), so whatever happens at the
// same moment fits together: a crate, a tile, a cow and the plucked string are one band. Nothing here knows the browser.

/** Writes a sound into `d` at `rate` samples a second. */
export type Fill = (d: Float32Array, rate: number) => void;
export const TONE_RATE = 24000;

/* ── the scale and our tune ── */
const SCALE = [0, 2, 4, 7, 9];
/** Semitones of the `n`-th step of the scale above its A. */
export const semi = (n: number) => SCALE[((n % 5) + 5) % 5] + 12 * Math.floor(n / 5);
export const stepUp = (n: number) => Math.pow(2, semi(n) / 12);
/** The tune of a day, in steps of the scale. Every phrase may stop after its third, fourth, fifth or sixth note and still sounds finished:
 * there are three to six guests. Morning asks, noon climbs, the evening comes home. */
export const PHRASES = [
  [0, 2, 3, 5, 4, 3, 5, 7, 8, 7, 5, 3],
  [3, 4, 5, 7, 5, 3, 4, 5, 7, 8, 7, 5],
  [8, 6, 5, 7, 3, 5, 4, 3, 2, 3, 1, 0],
  [0, 3, 2, 3, 5, 7, 5, 7, 8, 7, 8, 10],
] as const;
/** The whole of it, for the light that runs over the waking town. */
export const TUNE: number[] = [...PHRASES[0].slice(0, 6), ...PHRASES[1].slice(0, 6), ...PHRASES[0].slice(0, 4), ...PHRASES[2].slice(0, 6)];

/* ── tools ── */
const A = 440, TAU = Math.PI * 2;
let seed = 11;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const noise = () => rnd() * 2 - 1;
const exp = (t: number, d: number) => Math.exp(-t / d);
const rise = (t: number, a: number) => (t < a ? t / a : 1);
/** Adds f(t) from `at` for `len` seconds. */
function add(d: Float32Array, rate: number, at: number, len: number, f: (t: number) => number) {
  const from = Math.max(0, Math.floor(at * rate)), to = Math.min(d.length, Math.floor((at + len) * rate));
  for (let i = from; i < to; i++) d[i] += f((i - from) / rate);
}
/** A band of noise around `hz(t)`: wind, flour, steam, milk. */
function hiss(d: Float32Array, rate: number, at: number, len: number, hz: (t: number) => number, q: number, env: (t: number) => number) {
  let low = 0, band = 0, soft = 0;
  add(d, rate, at, len, (t) => {
    const f = Math.min(0.9, 2 * Math.sin((Math.PI * Math.min(hz(t), rate / 7)) / rate));
    low += f * band;
    band += f * (noise() - low - q * band);
    // the hard top of the noise is taken off: on a phone it is all one hears
    soft += (band - soft) * Math.min(1, f * 1.5);
    return soft * env(t);
  });
}
/** A plucked string: a round one of gut, struck near its middle, with a little wooden body. */
function pluck(d: Float32Array, rate: number, at: number, f: number, vol: number, ring = 1) {
  const n = rate / f, size = Math.floor(n), part = n - size, s = new Float32Array(size + 2), from = Math.floor(at * rate), to = Math.min(d.length, from + Math.floor(rate * (0.5 + ring)));
  let last = 0;
  for (let i = 0; i < size + 1; i++) { last += (noise() - last) * 0.42; s[i] = last; }
  for (let i = size; i > size * 0.4; i--) s[i] -= 0.72 * s[Math.floor(i - size * 0.4)];
  const keep = Math.pow(0.001, 1 / (f * (0.55 + ring * 0.9)));
  let k = 0, old = 0, out = 0;
  for (let i = from; i < to; i++) {
    const a = s[k], b = s[(k + 1) % (size + 1)], y = a + (b - a) * (1 - part), t = (i - from) / rate;
    s[k] = (y * 0.56 + old * 0.44) * keep;
    old = y;
    k = (k + 1) % (size + 1);
    out += (y - out) * 0.72;
    d[i] += vol * (out * 1.5 + 0.34 * Math.sin(TAU * f * t) * exp(t, 0.16 + ring * 0.12)) * rise(t, 0.0015) * Math.min(1, (to - i) / (rate * 0.05));
  }
}
/** A wooden bar struck softly: the voice of the board game next door. */
const bar = (d: Float32Array, rate: number, at: number, f: number, vol: number, long = 0.16) => add(d, rate, at, long * 7, (t) => vol * (Math.sin(TAU * f * t) + 0.28 * Math.sin(TAU * f * 3.93 * t) * exp(t, 0.03) + 0.16 * Math.sin(TAU * f * 2 * t) * exp(t, long * 0.6)) * exp(t, long) * rise(t, 0.002));
/** Glazed clay or glass touched by a fingernail. */
const clink = (d: Float32Array, rate: number, at: number, f: number, vol: number, long = 0.09) => add(d, rate, at, long * 6, (t) => vol * (Math.sin(TAU * f * t) * exp(t, long) + 0.5 * Math.sin(TAU * f * 2.76 * t) * exp(t, long * 0.45) + 0.24 * Math.sin(TAU * f * 5.4 * t) * exp(t, long * 0.2)) * rise(t, 0.0008));
/** Wood on wood. */
const knock = (d: Float32Array, rate: number, at: number, f: number, vol: number, long = 0.035) => {
  add(d, rate, at, long * 7, (t) => vol * (Math.sin(TAU * f * t * (1 + 0.25 * exp(t, 0.012))) * exp(t, long) + 0.45 * Math.sin(TAU * f * 2.41 * t) * exp(t, long * 0.5)) * rise(t, 0.0008));
  hiss(d, rate, at, 0.02, () => f * 4, 0.7, (t) => vol * 0.5 * exp(t, 0.005));
};
/** Something soft comes down. */
const thud = (d: Float32Array, rate: number, at: number, f: number, vol: number, long = 0.07) => add(d, rate, at, long * 6, (t) => vol * Math.sin(TAU * (f * t + f * 0.9 * 0.03 * (1 - exp(t, 0.03)))) * exp(t, long) * rise(t, 0.003));
/** A pitch that slides, round like a bubble. */
const slide = (d: Float32Array, rate: number, at: number, len: number, f: (q: number) => number, vol: number, colour = 0.15) => {
  let p = 0;
  add(d, rate, at, len, (t) => { const q = t / len; p += (TAU * f(q)) / rate; return vol * (Math.sin(p) + colour * Math.sin(2 * p) + colour * 0.5 * Math.sin(3 * p)) * Math.sin(Math.PI * Math.pow(q, 0.6)); });
};

/* ── the sounds: length in seconds, loudness of the highest peak, and how it is made ── */
export const TONES: Record<string, [sec: number, peak: number, fill: Fill]> = {
  // the string, low and high: a step is played by the nearer one
  string: [1.5, 0.5, (d, r) => { pluck(d, r, 0, A, 1, 1); pluck(d, r, 0.004, A / 2, 0.3, 0.7); }],
  string2: [1.1, 0.33, (d, r) => { pluck(d, r, 0, A * 2, 1, 0.7); pluck(d, r, 0.004, A, 0.32, 0.6); }],
  // all strings at once, from low to high
  chord: [2.3, 0.62, (d, r) => { [-12, -5, 0, 4, 7, 12, 16].forEach((n, i) => pluck(d, r, i * 0.021, A * Math.pow(2, n / 12), i < 2 ? 0.8 : 0.7, 1.6 - i * 0.1)); add(d, r, 0, 2.2, (t) => 0.1 * (Math.sin(TAU * A * t) + Math.sin(TAU * A * 1.2599 * t)) * exp(t, 0.7) * rise(t, 0.05)); }],

  // carrying and laying
  lift: [0.3, 0.3, (d, r) => { slide(d, r, 0, 0.13, (q) => A * (1 + 0.5 * q), 0.5); bar(d, r, 0.055, A * 1.5, 0.7, 0.07); }],
  tick: [0.1, 0.4, (d, r) => knock(d, r, 0, A * 2, 1, 0.014)],
  put: [0.5, 0.66, (d, r) => { thud(d, r, 0, 82, 1, 0.075); hiss(d, r, 0, 0.16, () => 900, 0.9, (t) => 0.34 * exp(t, 0.03)); knock(d, r, 0.008, A / 2, 0.5, 0.05); bar(d, r, 0.03, A, 0.34, 0.13); }],
  undo: [0.34, 0.26, (d, r) => { bar(d, r, 0, A * 1.5, 0.8, 0.06); bar(d, r, 0.085, A, 0.9, 0.09); hiss(d, r, 0, 0.16, (t) => 2400 - t * 9000, 0.6, (t) => 0.16 * Math.sin((Math.PI * t) / 0.16)); }],
  box: [0.46, 0.62, (d, r) => { knock(d, r, 0, 165, 0.9, 0.06); knock(d, r, 0.13, 110, 1, 0.08); hiss(d, r, 0.13, 0.14, () => 700, 0.8, (t) => 0.3 * exp(t, 0.03)); }],
  road: [0.16, 0.38, (d, r) => { knock(d, r, 0, A, 0.8, 0.022); hiss(d, r, 0, 0.1, () => 2600, 0.7, (t) => 0.5 * exp(t, 0.018)); knock(d, r, 0.035, A * 1.5, 0.4, 0.016); }],

  // the kitchen
  oven: [0.95, 0.42, (d, r) => { knock(d, r, 0, 196, 0.5, 0.05); hiss(d, r, 0.03, 0.85, (t) => 260 + 700 * Math.sin(Math.PI * Math.min(1, t / 0.85)), 0.55, (t) => 0.85 * Math.sin(Math.PI * Math.min(1, t / 0.85))); thud(d, r, 0.05, 62, 0.7, 0.2); }],
  bell: [1.3, 0.24, (d, r) => { clink(d, r, 0, A * 3, 0.9, 0.34); clink(d, r, 0.11, A * 4, 0.7, 0.36); add(d, r, 0, 1.2, (t) => 0.3 * Math.sin(TAU * A * 2 * t) * exp(t, 0.3)); }],
  flour: [0.42, 0.3, (d, r) => hiss(d, r, 0, 0.42, (t) => 1900 - t * 2600, 0.8, (t) => rise(t, 0.05) * exp(t, 0.11))],
  pour: [0.55, 0.34, (d, r) => { let w = 0; slide(d, r, 0, 0.5, (q) => { w = Math.sin(q * 21) * 16; return 210 + 70 * q + w; }, 0.8, 0.3); slide(d, r, 0.12, 0.2, (q) => 300 + 260 * q, 0.34); slide(d, r, 0.31, 0.16, (q) => 360 + 300 * q, 0.28); hiss(d, r, 0, 0.5, () => 520, 0.5, (t) => 0.14 * Math.sin((Math.PI * t) / 0.5)); }],
  dough: [0.36, 0.5, (d, r) => { slide(d, r, 0, 0.26, (q) => 150 - 48 * Math.sin(Math.PI * q), 1, 0.3); hiss(d, r, 0, 0.2, (t) => 420 + t * 900, 0.6, (t) => 0.34 * Math.sin((Math.PI * t) / 0.2)); }],
  press: [0.4, 0.44, (d, r) => { thud(d, r, 0, 96, 1, 0.06); hiss(d, r, 0.02, 0.26, (t) => 1300 - t * 2800, 0.8, (t) => 0.4 * exp(t, 0.05)); bar(d, r, 0.02, A, 0.24, 0.1); }],
  cut: [0.34, 0.34, (d, r) => { for (let k = 0; k < 9; k++) hiss(d, r, k * 0.011 + rnd() * 0.005, 0.02, () => 2300 + k * 260, 0.5, (t) => (0.5 + rnd() * 0.5) * 0.8 * exp(t, 0.004)); pluck(d, r, 0.05, A * 2, 0.5, 0.2); }],
  pull: [0.4, 0.34, (d, r) => { slide(d, r, 0, 0.3, (q) => A * 0.5 * (1 + 0.5 * q * q), 0.9, 0.4); hiss(d, r, 0, 0.28, (t) => 700 + t * 3600, 0.5, (t) => 0.22 * Math.sin((Math.PI * t) / 0.28)); bar(d, r, 0.24, A * 1.5, 0.3, 0.08); }],
  strew: [0.5, 0.2, (d, r) => { for (let k = 0; k < 26; k++) { const at = Math.pow(rnd(), 1.3) * 0.4; clink(d, r, at, A * 4 * stepUp(Math.floor(rnd() * 6)), (0.35 + rnd() * 0.6) * (1 - at), 0.012); } hiss(d, r, 0, 0.4, () => 3000, 0.8, (t) => 0.12 * Math.sin((Math.PI * t) / 0.4)); }],

  // the road
  crate: [0.4, 0.66, (d, r) => { knock(d, r, 0, 220, 1, 0.045); knock(d, r, 0.055, 277, 0.42, 0.03); thud(d, r, 0, 98, 0.6, 0.05); pluck(d, r, 0.012, A, 0.34, 0.25); }],
  engine: [1.5, 0.42, (d, r) => {
    bar(d, r, 0, A * 1.5, 0.34, 0.055); bar(d, r, 0.11, A * 2, 0.36, 0.085);
    for (let k = 0, at = 0.2; at < 1.38; k++, at += Math.max(0.052, 0.12 - k * 0.0052)) { const v = (0.55 + 0.3 * Math.sin(k * 1.9)) * (at > 1 ? (1.5 - at) * 2 : 1); thud(d, r, at, 74 + k * 1.3, v, 0.026); hiss(d, r, at, 0.05, () => 620, 0.6, (t) => 0.4 * v * exp(t, 0.012)); }
  }],
  sails: [1.3, 0.3, (d, r) => { for (let k = 0; k < 3; k++) hiss(d, r, k * 0.4, 0.46, (t) => 420 + 700 * Math.sin((Math.PI * t) / 0.46), 0.5, (t) => (0.9 - k * 0.2) * Math.pow(Math.sin((Math.PI * t) / 0.46), 2)); for (const at of [0.16, 0.57]) slide(d, r, at, 0.17, (q) => 236 + 30 * Math.sin(q * 15), 0.16, 0.6); }],
  moo: [1.25, 0.56, (d, r) => {
    // a voice: a low buzz through a mouth that opens from «m» to «oo» and closes again
    const len = 1.2;
    let p = 0, l1 = 0, b1 = 0, l2 = 0, b2 = 0;
    add(d, r, 0, len, (t) => {
      const q = t / len, f = 110 * (0.94 + 0.2 * Math.sin(Math.PI * Math.min(1, q * 1.5)) - 0.1 * q + 0.008 * Math.sin(TAU * 5.4 * t)), open = Math.sin(Math.PI * Math.min(1, Math.max(0, (q - 0.08) / 0.8)));
      p = (p + f / r) % 1;
      const buzz = (p * 2 - 1) * 0.8 + noise() * 0.03, k1 = 2 * Math.sin((Math.PI * (230 + 260 * open)) / r), k2 = 2 * Math.sin((Math.PI * (640 + 330 * open)) / r);
      l1 += k1 * b1; b1 += k1 * (buzz - l1 - 0.2 * b1);
      l2 += k2 * b2; b2 += k2 * (buzz - l2 - 0.22 * b2);
      return (l1 * 0.9 + b2 * 0.55 * open) * rise(t, 0.09) * Math.min(1, (len - t) / 0.24) * (0.5 + 0.5 * open);
    });
  }],
  milk: [0.62, 0.26, (d, r) => { hiss(d, r, 0, 0.58, (t) => 700 + 2100 * t, 0.22, (t) => rise(t, 0.04) * Math.min(1, (0.58 - t) / 0.16) * (0.75 + 0.25 * Math.sin(t * 62))); for (let k = 0; k < 4; k++) slide(d, r, 0.1 + k * 0.11, 0.07, (q) => 420 + k * 90 + 300 * q, 0.1); }],
  train: [1.35, 0.34, (d, r) => {
    const toot = (at: number, len: number) => { [0, 4, 7, 9].forEach((n, i) => add(d, r, at, len, (t) => { const f = A * Math.pow(2, n / 12); return 0.3 * (Math.sin(TAU * f * t + 0.5 * Math.sin(TAU * 5 * t)) + 0.3 * Math.sin(TAU * f * 2 * t)) * rise(t, 0.05) * Math.min(1, (len - t) / 0.1) * (i ? 0.85 : 1); })); hiss(d, r, at, len, () => 2300, 0.6, (t) => 0.2 * rise(t, 0.04) * Math.min(1, (len - t) / 0.12)); };
    toot(0, 0.26); toot(0.36, 0.72);
  }],

  // the guests and the box
  bite: [0.3, 0.42, (d, r) => { for (const [at, v] of [[0, 1], [0.075, 0.75], [0.14, 0.4]] as const) for (let k = 0; k < 5; k++) hiss(d, r, at + k * 0.008 + rnd() * 0.005, 0.03, () => 1100 + rnd() * 1600, 0.45, (t) => v * (0.5 + rnd() * 0.5) * exp(t, 0.006)); thud(d, r, 0, 150, 0.3, 0.03); }],
  tile: [0.5, 0.3, (d, r) => { clink(d, r, 0, A * 2, 0.9, 0.08); clink(d, r, 0.045, A * 3, 0.5, 0.09); }],
  purse: [0.8, 0.36, (d, r) => { [0, 3, 2, 5, 3, 7, 5].forEach((n, i) => clink(d, r, i * 0.058, A * 2 * stepUp(n), 0.9 - i * 0.07, 0.08)); knock(d, r, 0, 180, 0.4, 0.05); }],
  leaf: [0.6, 0.24, (d, r) => { for (let k = 0; k < 4; k++) hiss(d, r, k * 0.035, 0.09, () => 2600 + k * 300, 0.6, (t) => 0.5 * Math.sin((Math.PI * t) / 0.09)); [3, 5, 7].forEach((n, i) => bar(d, r, 0.03 + i * 0.05, A * stepUp(n), 0.42, 0.09)); }],
  sun: [1.7, 0.4, (d, r) => { [0, 7, 12, 16].forEach((n, i) => { const f = A * 0.5 * Math.pow(2, n / 12); add(d, r, i * 0.1, 1.6 - i * 0.1, (t) => 0.34 * (Math.sin(TAU * f * t) + Math.sin(TAU * f * 1.004 * t) + 0.3 * Math.sin(TAU * f * 2 * t)) * rise(t, 0.3) * exp(Math.max(0, t - 0.3), 0.4)); }); [5, 7, 8, 10].forEach((n, i) => clink(d, r, 0.36 + i * 0.08, A * 2 * stepUp(n - 5), 0.22, 0.2)); }],

  // joy and work
  clap: [2, 0.4, (d, r) => { for (let k = 0; k < 130; k++) { const at = rnd() * 1.7, far = 0.25 + rnd() * 0.75, hz = 900 + rnd() * 1300; hiss(d, r, at, 0.05, () => hz, 0.42, (t) => far * exp(t, 0.009) * Math.min(1, at * 4 + 0.35) * Math.min(1, (1.9 - at) * 1.3)); } }],
  bow: [1.1, 0.36, (d, r) => { hiss(d, r, 0, 0.24, (t) => 900 + t * 9000, 0.6, (t) => 0.5 * Math.sin((Math.PI * t) / 0.24)); [0, 2, 3, 5, 7].forEach((n, i) => bar(d, r, 0.17 + i * 0.062, A * stepUp(n), 0.6, 0.16)); clink(d, r, 0.5, A * 4, 0.3, 0.26); }],
  hammer: [0.6, 0.44, (d, r) => { [0, 0.16, 0.3].forEach((at, i) => { knock(d, r, at, 330 + i * 24, 0.9 - i * 0.08, 0.034); clink(d, r, at, 2350, 0.16, 0.02); }); }],
  lamp: [0.9, 0.28, (d, r) => { knock(d, r, 0, 700, 0.24, 0.01); clink(d, r, 0.02, A * 3, 0.6, 0.2); add(d, r, 0.02, 0.85, (t) => 0.34 * (Math.sin(TAU * A * t) + 0.5 * Math.sin(TAU * A * 2 * t)) * rise(t, 0.07) * exp(t, 0.24)); }],
};
/** Ready samples: the sound at its loudness, its end faded so that nothing clicks. */
export function render(name: string, rate = TONE_RATE): Float32Array {
  const [sec, peak, fill] = TONES[name], d = new Float32Array(Math.ceil(sec * rate)), tail = Math.min(d.length, Math.floor(rate * 0.03));
  fill(d, rate);
  let top = 0, mean = 0;
  for (let i = 0; i < d.length; i++) { mean += (d[i] - mean) * 0.004; d[i] -= mean; top = Math.max(top, Math.abs(d[i])); }
  for (let i = 0; i < d.length; i++) d[i] *= (peak / (top || 1)) * Math.min(1, (d.length - i) / tail);
  return d;
}
