// The sounds of the live game (apps/web/src/app/app/igra/m3/sound.ts) in plain JS: one file of real recorded sounds, same table, same rules.
const SND = (() => {
  const FILE = "/site/app/igra/sfx/all.mp3?v=3";
  const AT = {
    tap: [.1, .075], tick: [.245, .06], pop: [.375, .108], whoosh: [.5532, .33],
    land1: [.9532, .266], land2: [1.2892, .266], land3: [1.6252, .266], land4: [1.9612, .266], land5: [2.2972, .27],
    yum1: [2.6372, .375], yum2: [3.0822, .375], yum3: [3.5272, .375], yum4: [3.9722, .375], yum5: [4.4171, .375], yum6: [4.8621, .375], yum7: [5.3071, .375], yum8: [5.7521, .375],
    crumb: [6.1971, .36], flop: [6.6271, .513], star1: [8.3654, .29], star2: [8.7254, .29], star3: [9.0854, .29], win: [9.4454, 1.31], big: [11.6954, 2.01],
    swap: [16.8954, .15], nope: [17.1154, .205], land: [17.3904, .07],
    pop1: [17.5304, .32], pop2: [17.9204, .32], pop3: [18.3104, .32], pop4: [18.7004, .32], pop5: [19.0904, .32], pop6: [19.4804, .32], pop7: [19.8704, .32], pop8: [20.2604, .32],
    goal: [20.6504, .186], made: [20.9064, .44], rocket: [21.4164, .352], bomb: [21.8386, .455], zap: [22.9532, 1.02], crate: [24.0432, .178],
  };
  const TUNED = /^(yum|pop\d|star|win|big|goal|made|zap)/, MUSIC = /^(win|big|star\d)$/, GAP = { made: .26, rocket: .09, bomb: .1, zap: .3, goal: .05 }, NOTES = 8, LAYS = 5, VOICES = 18;
  let loud = true, ctx = null, out = null, buf = null, shift = 0, loading = false, last = {}, laid = 0, popped = 0, run = 0, seen = [0, -1]; const live = new Set();

  async function load() {
    if (buf || loading) return; loading = true;
    try {
      const r = await fetch(FILE); if (!r.ok) throw 0; const data = await r.arrayBuffer(), O = window.OfflineAudioContext || window.webkitOfflineAudioContext, c = new O(1, 1, 44100);
      const b = await new Promise((ok, no) => { c.decodeAudioData(data, ok, no)?.catch?.(no); }), x = b.getChannelData(0); let i = 0; while (i < x.length && Math.abs(x[i]) < .02) i++;
      // players of mp3 put a little silence before the first sound, each its own
      const s = i / b.sampleRate - AT.tap[0] - .004; shift = Math.abs(s) < .12 ? s : 0; buf = b;
    } catch { /* silent; the next touch asks again */ }
    loading = false;
  }
  const drop = () => { const c = ctx; ctx = out = null; live.clear(); c?.close().catch(() => 0); };
  function resume() { const c = ctx; if (!c) return; c.resume().catch(() => 0); setTimeout(() => { if (ctx === c && c.state !== "running" && !document.hidden) drop(); }, 900); }
  function wake() {
    load();
    try {
      const now = performance.now(); if (ctx?.state === "running" && now - seen[0] > 1500 && seen[1] === ctx.currentTime) drop();
      if (!ctx) { const c = new (window.AudioContext || window.webkitAudioContext)(), o = c.createDynamicsCompressor(); o.threshold.value = -9; o.knee.value = 8; o.ratio.value = 6; o.attack.value = .002; o.release.value = .12; o.connect(c.destination); ctx = c; out = o; last = {}; }
      seen = [now, ctx.currentTime]; if (ctx.state !== "running") resume();
    } catch { /* no sound here */ }
  }
  function hush(which, sec = .05) { const c = ctx; if (!c) return; live.forEach(v => { if (which && !which.test(v.name)) return; v.gain.gain.cancelScheduledValues(c.currentTime); v.gain.gain.setTargetAtTime(0, c.currentTime, sec / 3); v.src.stop(c.currentTime + sec * 2); live.delete(v); delete last[v.name]; }); }
  function play(name, volume = 1, pitch = 1, delay = 0) {
    (window.__snd ||= []).push([Math.round(performance.now()), name]); if (window.__snd.length > 400) window.__snd.shift();
    const c = ctx; if (!loud || !buf || !c) return; if (c.state === "running") return fire(name, volume, pitch, delay);
    const since = performance.now(); c.resume().then(() => { if (ctx === c && loud && performance.now() - since < 250) fire(name, volume, pitch, delay); }).catch(() => 0);
  }
  function fire(name, volume, pitch, delay) {
    const at = ctx.currentTime + delay, since = Math.abs(at - (last[name] ?? -9));
    if (name === "made") { if (since < GAP.made) return fire("pop" + (run = Math.min(NOTES, run + 1)), .75, 1, delay); if (since > .6) run = 0; }
    if (since < (GAP[name] ?? .035) || live.size >= VOICES) return; last[name] = at;
    const [start, sec] = AT[name], src = ctx.createBufferSource(), gain = ctx.createGain(); src.buffer = buf; src.playbackRate.value = TUNED.test(name) ? 1 : pitch * (.97 + Math.random() * .06); gain.gain.value = volume;
    src.connect(gain); gain.connect(out); src.start(at, Math.max(0, start + shift), sec + .03); const v = { name, src, gain }; live.add(v); src.onended = () => { live.delete(v); gain.disconnect(); };
  }
  // phones unlock sound at the END of a touch only
  ["touchend", "click", "keydown"].forEach(e => addEventListener(e, wake, { capture: true, passive: true }));
  document.addEventListener("visibilitychange", () => { if (document.hidden) ctx?.suspend().catch(() => 0); else if (ctx) resume(); });
  addEventListener("pagehide", () => ctx?.suspend().catch(() => 0));
  setTimeout(load, 1200);
  return {
    get on() { return loud; }, set on(v) { loud = v; if (!v) hush(); }, play, get ready() { return !!buf && ctx?.state === "running"; },
    /** a match: one note higher with every next one of a chain */
    pop(chain) { const now = performance.now(); if (now - popped < 45) return; popped = now; play("pop" + Math.min(NOTES, Math.max(1, chain))); },
    /** a cake is laid, never twice with the same take; row = how many times in a row exactly */
    lay(row) { laid = (laid + 1 + Math.floor(Math.random() * (LAYS - 1))) % LAYS; play("land" + (laid + 1), 1, 1 + Math.min(row, NOTES) * .012); if (row > 0) play("yum" + Math.min(NOTES, row), 1, 1, .03); },
    /** music of its own: what still rings of the earlier one is put out */
    tune(name, delay = 0) { hush(MUSIC, .12); play(name, 1, 1, delay); },
    /** the end of a level: a pluck for every star as it lands, the last one opens the flourish */
    end(stars, d = .09) { hush(MUSIC, .12); for (let i = 0; i < stars; i++) play("star" + (i + 1), 1, 1, d + i * .22); play("win", 1, 1, d + stars * .22); },
    whoosh() { hush(MUSIC, .25); play("whoosh"); },
  };
})();
