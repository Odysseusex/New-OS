"use client";

// The sounds of both games and the menus: one player, one file of real recorded sounds (made by tools/bake-art/sounds.py,
// which also prints the table below). The file is fetched once the first screen stands and decoded once; until then
// the game is silent. Everything that has a note in it is in C major, so sounds that meet never quarrel.

const FILE = "/site/app/igra/sfx/all.mp3?v=3";
/** Where each sound lies in the file: start and length in seconds. */
const AT = {
  tap: [0.1000, 0.075], tick: [0.2450, 0.060], pop: [0.3750, 0.108], whoosh: [0.5532, 0.330],
  land1: [0.9532, 0.266], land2: [1.2892, 0.266], land3: [1.6252, 0.266], land4: [1.9612, 0.266],
  land5: [2.2972, 0.270], yum1: [2.6372, 0.375], yum2: [3.0822, 0.375], yum3: [3.5272, 0.375],
  yum4: [3.9722, 0.375], yum5: [4.4171, 0.375], yum6: [4.8621, 0.375], yum7: [5.3071, 0.375],
  yum8: [5.7521, 0.375], crumb: [6.1971, 0.360], flop: [6.6271, 0.513], yay: [7.2105, 1.085],
  star1: [8.3654, 0.290], star2: [8.7254, 0.290], star3: [9.0854, 0.290], win: [9.4454, 1.310],
  gain: [10.8254, 0.800], big: [11.6954, 2.010], lose: [13.7754, 0.980], build: [14.8254, 2.000],
  swap: [16.8954, 0.150], nope: [17.1154, 0.205], land: [17.3904, 0.070], pop1: [17.5304, 0.320],
  pop2: [17.9204, 0.320], pop3: [18.3104, 0.320], pop4: [18.7004, 0.320], pop5: [19.0904, 0.320],
  pop6: [19.4804, 0.320], pop7: [19.8704, 0.320], pop8: [20.2604, 0.320], goal: [20.6504, 0.186],
  made: [20.9064, 0.440], rocket: [21.4164, 0.352], bomb: [21.8386, 0.455], plane: [22.3632, 0.520],
  zap: [22.9532, 1.020], crate: [24.0432, 0.178], choco: [24.2912, 0.170], ice: [24.5312, 0.260],
  jam: [24.8612, 0.178],
} as const;
type Name = keyof typeof AT;
/** Sounds with a note in them keep their pitch; the others change a little every time, as they do in life. */
const TUNED = /^(yum|pop\d|star|win|gain|big|yay|lose|goal|made|zap|build)/;
/** Two of these never sound together: the new one puts the old one out. */
const MUSIC = /^(win|gain|big|yay|lose|build|star\d)$/;
/** The least time between two of a kind, s: a salvo is a roll of sounds, not one lump. */
const GAP: Partial<Record<Name, number>> = { made: 0.26, rocket: 0.09, bomb: 0.1, zap: 0.3, goal: 0.05 };
const NOTES = 8, LAYS = 5, VOICES = 18;

type Voice = { name: Name; src: AudioBufferSourceNode; gain: GainNode };

export class Sound {
  private loud = true;
  private ctx: AudioContext | null = null;
  private out: AudioNode | null = null;
  private buf: AudioBuffer | null = null;
  /** Players of mp3 put a little silence before the first sound, each its own: how much here. */
  private shift = 0;
  private loading = false;
  private users = 0;
  private last: Partial<Record<Name, number>> = {};
  private live = new Set<Voice>();
  private laid = 0;
  /** When the last match was heard, and how far a run of many power-ups has climbed. */
  private popped = 0;
  private run = 0;
  /** When the clock of the context was last looked at, and what it said. */
  private seen = [0, -1];

  get on() { return this.loud; }
  set on(v: boolean) {
    this.loud = v;
    if (!v) this.hush();
  }

  /** A screen with sound is open. Returns what to do when it closes. */
  use() {
    const touch = () => this.wake(), look = () => {
      if (document.hidden) void this.ctx?.suspend().catch(() => undefined);
      else if (this.ctx) this.resume();
    };
    // phones unlock sound at the END of a touch only
    const on = ["touchend", "click", "keydown"] as const;
    on.forEach((e) => window.addEventListener(e, touch, { capture: true, passive: true }));
    document.addEventListener("visibilitychange", look);
    const t = window.setTimeout(() => void this.load(), 1200);
    this.users++;
    return () => {
      clearTimeout(t);
      on.forEach((e) => window.removeEventListener(e, touch, { capture: true }));
      document.removeEventListener("visibilitychange", look);
      if (--this.users > 0) return;
      this.hush();
      void this.ctx?.suspend().catch(() => undefined);
    };
  }

  private async load() {
    if (this.buf || this.loading) return;
    this.loading = true;
    try {
      const data = await (await fetch(FILE)).arrayBuffer();
      const w = window as unknown as { OfflineAudioContext?: typeof OfflineAudioContext; webkitOfflineAudioContext: typeof OfflineAudioContext };
      const c = new (w.OfflineAudioContext ?? w.webkitOfflineAudioContext)(1, 1, 44100);
      const buf = await new Promise<AudioBuffer>((ok, no) => { c.decodeAudioData(data, ok, no)?.catch?.(no); });
      const x = buf.getChannelData(0);
      let i = 0;
      while (i < x.length && Math.abs(x[i]) < 0.02) i++;
      const shift = i / buf.sampleRate - AT.tap[0] - 0.004;
      this.shift = Math.abs(shift) < 0.12 ? shift : 0;
      this.buf = buf;
    } catch { /* silent; the next touch asks again */ }
    this.loading = false;
  }

  /** Call from a touch: phones keep sound locked until then, and put it to sleep after a call or a pause. */
  wake() {
    void this.load();
    try {
      const c = this.ctx, now = performance.now();
      // «running», yet its clock stands still: a phone that slept. Only a new one helps.
      if (c?.state === "running" && now - this.seen[0] > 1500 && this.seen[1] === c.currentTime) this.drop();
      if (!this.ctx) {
        const A = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const ctx = new A(), out = ctx.createDynamicsCompressor();
        // touched only when many sounds meet
        out.threshold.value = -9; out.knee.value = 8; out.ratio.value = 6; out.attack.value = 0.002; out.release.value = 0.12;
        out.connect(ctx.destination);
        this.ctx = ctx; this.out = out; this.last = {};
      }
      this.seen = [now, this.ctx.currentTime];
      if (this.ctx.state !== "running") this.resume();
    } catch { /* no sound here: the game goes on silently */ }
  }

  private resume() {
    const c = this.ctx;
    if (!c) return;
    void c.resume().catch(() => undefined);
    // it never woke: thrown away, the next touch makes a new one
    window.setTimeout(() => { if (this.ctx === c && c.state !== "running" && !document.hidden) this.drop(); }, 900);
  }

  private drop() {
    const c = this.ctx;
    this.ctx = null; this.out = null; this.live.clear();
    void c?.close().catch(() => undefined);
  }

  private hush(which?: RegExp, sec = 0.05) {
    const c = this.ctx;
    if (!c) return;
    this.live.forEach((v) => {
      if (which && !which.test(v.name)) return;
      v.gain.gain.cancelScheduledValues(c.currentTime);
      v.gain.gain.setTargetAtTime(0, c.currentTime, sec / 3);
      v.src.stop(c.currentTime + sec * 2);
      this.live.delete(v);
      delete this.last[v.name];
    });
  }

  play(name: Name, volume = 1, pitch = 1, delay = 0) {
    const c = this.ctx;
    if (!this.loud || !this.buf || !c) return;
    if (c.state === "running") return this.fire(name, volume, pitch, delay);
    // the touch that wakes the sound is heard too, unless waking took long
    const since = performance.now();
    void c.resume().then(() => { if (this.ctx === c && this.loud && performance.now() - since < 250) this.fire(name, volume, pitch, delay); }).catch(() => undefined);
  }

  private fire(name: Name, volume: number, pitch: number, delay: number): void {
    const c = this.ctx!, at = c.currentTime + delay;
    const since = Math.abs(at - (this.last[name] ?? -9));
    if (name === "made") {
      // many power-ups at once: the harp once, then a climbing run of small pops
      if (since < GAP.made!) return this.fire(`pop${(this.run = Math.min(NOTES, this.run + 1))}` as Name, 0.75, 1, delay);
      if (since > 0.6) this.run = 0;
    }
    if (since < (GAP[name] ?? 0.035) || this.live.size >= VOICES) return;
    this.last[name] = at;
    const [start, sec] = AT[name], src = c.createBufferSource(), gain = c.createGain();
    src.buffer = this.buf;
    src.playbackRate.value = TUNED.test(name) ? 1 : pitch * (0.97 + Math.random() * 0.06);
    gain.gain.value = volume;
    src.connect(gain).connect(this.out!);
    src.start(at, Math.max(0, start + this.shift), sec + 0.03);
    const v: Voice = { name, src, gain };
    this.live.add(v);
    src.onended = () => { this.live.delete(v); gain.disconnect(); };
  }

  /* ── what happened in the game ── */

  /** A match: one note higher with every next one of a chain. */
  pop(chain: number) {
    const now = performance.now();
    // two matches in one moment are one sound: neighbouring notes together would rub
    if (now - this.popped < 45) return;
    this.popped = now;
    this.play(`pop${Math.min(NOTES, Math.max(1, chain))}` as Name);
  }
  /** A cake is laid, never twice with the same take; `row` = how many times in a row exactly. */
  lay(row: number) {
    this.laid = (this.laid + 1 + Math.floor(Math.random() * (LAYS - 1))) % LAYS;
    this.play(`land${this.laid + 1}` as Name, 1, 1 + Math.min(row, NOTES) * 0.012);
    if (row > 0) this.play(`yum${Math.min(NOTES, row)}` as Name, 1, 1, 0.03);
  }
  /** Music of its own: whatever still rings of the earlier one is put out. */
  tune(name: "win" | "gain" | "big" | "yay" | "lose" | "build", delay = 0) {
    this.hush(MUSIC, 0.12);
    this.play(name, 1, 1, delay);
  }
  /** The end of a level: a pluck for every star as it lands, and the last one opens the flourish. */
  end(stars: number) {
    this.hush(MUSIC, 0.12);
    for (let i = 0; i < stars; i++) this.play(`star${i + 1}` as Name, 1, 1, 0.09 + i * 0.22);
    this.play("win", 1, 1, 0.09 + stars * 0.22);
  }
  /** From screen to screen: the music of the one that is left goes with it. */
  whoosh() {
    this.hush(MUSIC, 0.25);
    this.play("whoosh");
  }
}

/** The one player of the page. */
export const sound = new Sound();
