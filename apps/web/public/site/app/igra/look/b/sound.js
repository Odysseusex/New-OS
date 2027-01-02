// The produced sounds of the live game, one file; the same table and the same rules as m3/sound.ts. Nothing here is synthesised.
"use strict";
const sound = (() => {
  const FILE = "/site/app/igra/sfx/all.mp3?v=3";
  const AT = {
    tap: [0.1, 0.075], tick: [0.245, 0.06], pop: [0.375, 0.108], whoosh: [0.5532, 0.33],
    land1: [0.9532, 0.266], land2: [1.2892, 0.266], land3: [1.6252, 0.266], land4: [1.9612, 0.266], land5: [2.2972, 0.27],
    yum1: [2.6372, 0.375], yum2: [3.0822, 0.375], yum3: [3.5272, 0.375], yum4: [3.9722, 0.375], yum5: [4.4171, 0.375], yum6: [4.8621, 0.375], yum7: [5.3071, 0.375], yum8: [5.7521, 0.375],
    crumb: [6.1971, 0.36], flop: [6.6271, 0.513], yay: [7.2105, 1.085],
    star1: [8.3654, 0.29], star2: [8.7254, 0.29], star3: [9.0854, 0.29], win: [9.4454, 1.31], gain: [10.8254, 0.8], big: [11.6954, 2.01], lose: [13.7754, 0.98], build: [14.8254, 2],
    swap: [16.8954, 0.15], nope: [17.1154, 0.205], land: [17.3904, 0.07],
    pop1: [17.5304, 0.32], pop2: [17.9204, 0.32], pop3: [18.3104, 0.32], pop4: [18.7004, 0.32], pop5: [19.0904, 0.32], pop6: [19.4804, 0.32], pop7: [19.8704, 0.32], pop8: [20.2604, 0.32],
    goal: [20.6504, 0.186], made: [20.9064, 0.44], rocket: [21.4164, 0.352], bomb: [21.8386, 0.455], plane: [22.3632, 0.52], zap: [22.9532, 1.02],
    crate: [24.0432, 0.178], choco: [24.2912, 0.17], ice: [24.5312, 0.26], jam: [24.8612, 0.178],
  };
  const TUNED = /^(yum|pop\d|star|win|gain|big|yay|lose|goal|made|zap|build)/, MUSIC = /^(win|gain|big|yay|lose|build|star\d)$/;
  const GAP = { made: 0.26, rocket: 0.09, bomb: 0.1, zap: 0.3, goal: 0.05 };
  let loud = true, ctx = null, out = null, buf = null, shift = 0, loading = false, last = {}, laid = 0, popped = 0, run = 0, seen = [0, -1];
  const live = new Set(), log = [];

  async function load() {
    if (buf || loading) return;
    loading = true;
    try {
      const data = await (await fetch(FILE)).arrayBuffer(), O = window.OfflineAudioContext || window.webkitOfflineAudioContext, c = new O(1, 1, 44100);
      const b = await new Promise((ok, no) => { const p = c.decodeAudioData(data, ok, no); if (p && p.catch) p.catch(no); });
      const x = b.getChannelData(0);
      let i = 0;
      while (i < x.length && Math.abs(x[i]) < 0.02) i++;
      const s = i / b.sampleRate - AT.tap[0] - 0.004; // players of mp3 put a little silence first, each its own
      shift = Math.abs(s) < 0.12 ? s : 0; buf = b;
    } catch (e) { /* silent; the next touch asks again */ }
    loading = false;
  }
  function drop() { const c = ctx; ctx = out = null; live.clear(); if (c) c.close().catch(() => {}); }
  function resume() {
    const c = ctx; if (!c) return;
    c.resume().catch(() => {});
    setTimeout(() => { if (ctx === c && c.state !== "running" && !document.hidden) drop(); }, 900);
  }
  function wake() {
    load();
    try {
      const now = performance.now();
      if (ctx && ctx.state === "running" && now - seen[0] > 1500 && seen[1] === ctx.currentTime) drop(); // «running», yet its clock stands
      if (!ctx) {
        const c = new (window.AudioContext || window.webkitAudioContext)(), o = c.createDynamicsCompressor();
        o.threshold.value = -9; o.knee.value = 8; o.ratio.value = 6; o.attack.value = 0.002; o.release.value = 0.12;
        o.connect(c.destination); ctx = c; out = o; last = {};
      }
      seen = [now, ctx.currentTime];
      if (ctx.state !== "running") resume();
    } catch (e) { /* no sound here */ }
  }
  function hush(which, sec = 0.05) {
    if (!ctx) return;
    live.forEach((v) => {
      if (which && !which.test(v.name)) return;
      v.gain.gain.cancelScheduledValues(ctx.currentTime); v.gain.gain.setTargetAtTime(0, ctx.currentTime, sec / 3);
      v.src.stop(ctx.currentTime + sec * 2); live.delete(v); delete last[v.name];
    });
  }
  function fire(name, volume, pitch, delay) {
    const at = ctx.currentTime + delay, since = Math.abs(at - (last[name] === undefined ? -9 : last[name]));
    if (name === "made") {
      if (since < GAP.made) return fire("pop" + (run = Math.min(8, run + 1)), 0.75, 1, delay);
      if (since > 0.6) run = 0;
    }
    if (since < (GAP[name] || 0.035) || live.size >= 18) return;
    last[name] = at; log.push(name);
    const [start, sec] = AT[name], src = ctx.createBufferSource(), gain = ctx.createGain();
    src.buffer = buf; src.playbackRate.value = TUNED.test(name) ? 1 : pitch * (0.97 + Math.random() * 0.06); gain.gain.value = volume;
    src.connect(gain); gain.connect(out); src.start(at, Math.max(0, start + shift), sec + 0.03);
    const v = { name, src, gain }; live.add(v);
    src.onended = () => { live.delete(v); gain.disconnect(); };
  }
  function play(name, volume = 1, pitch = 1, delay = 0) {
    const c = ctx; if (!loud || !buf || !c) return;
    if (c.state === "running") return fire(name, volume, pitch, delay);
    const since = performance.now();
    c.resume().then(() => { if (ctx === c && loud && performance.now() - since < 250) fire(name, volume, pitch, delay); }).catch(() => {});
  }
  // phones unlock sound at the END of a touch only
  ["touchend", "click", "keydown"].forEach((e) => addEventListener(e, wake, { capture: true, passive: true }));
  document.addEventListener("visibilitychange", () => { if (document.hidden) { if (ctx) ctx.suspend().catch(() => {}); } else if (ctx) resume(); });
  setTimeout(load, 1200);
  return {
    log, play, get on() { return loud; }, set on(v) { loud = v; if (!v) hush(); },
    /** a match: one note higher with every next one of a chain */
    pop(chain) { const now = performance.now(); if (now - popped < 45) return; popped = now; play("pop" + Math.min(8, Math.max(1, chain))); },
    /** a cake is laid, never twice with the same take; row = how many times in a row exactly */
    lay(row) { laid = (laid + 1 + Math.floor(Math.random() * 4)) % 5; play("land" + (laid + 1), 1, 1 + Math.min(row, 8) * 0.012); if (row > 0) play("yum" + Math.min(8, row), 1, 1, 0.03); },
    /** music puts out whatever still rings of the earlier one */
    tune(name, delay = 0) { hush(MUSIC, 0.12); play(name, 1, 1, delay); },
    /** the stars land one by one, the last opens the flourish */
    end(stars, from = 0.09) { hush(MUSIC, 0.12); for (let i = 0; i < stars; i++) play("star" + (i + 1), 1, 1, from + i * 0.22); play("win", 1, 1, from + stars * 0.22); },
    whoosh() { hush(MUSIC, 0.25); play("whoosh"); },
  };
})();
