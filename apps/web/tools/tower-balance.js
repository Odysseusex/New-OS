#!/usr/bin/env node
// Plays the levels of «Башня» with the game's own rules (src/app/app/igra/tower-levels.ts, no screen) and prints how often each is won and
// with how many stars.   node tools/tower-balance.js [levels=200] [games=800] [timing error, ms=55]
// --write: first finds the pace at which each level is won as often as TARGET says and writes PACE in tower-levels.ts.
const fs = require("fs"), path = require("path"), ts = require("typescript");
const DIR = path.join(__dirname, "../src/app/app/igra"), cache = {};
const load = (name) => {
  if (cache[name]) return cache[name];
  const exports = (cache[name] = {});
  new Function("exports", "require", ts.transpileModule(fs.readFileSync(path.join(DIR, name + ".ts"), "utf8"), { compilerOptions: { module: "CommonJS", target: "ES2020" } }).outputText)(exports, (x) => load(path.join(path.dirname(name), x)));
  return exports;
};
const T = load("tower-levels"), [COUNT = T.COUNT, GAMES = 800, ERR = 55] = process.argv.slice(2).filter((x) => x[0] !== "-").map(Number);
const W = 390, FULL = 195, DT = 1 / 120, gauss = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());

/** A person waits for the cake to come over the tower and is late or early by some milliseconds; what cannot be foreseen makes it worse. */
function play(s, pace = 1) {
  const first = T.wide(s, 0) * FULL;
  let top = { x: (W - first) / 2, w: first }, n = 1, combo = 0, exact = 0, time = Math.random() * 9, sum = 0;
  const err = (ERR / 1000) * (s.twists.includes("rush") ? 1.25 : 1) * (s.twists.includes("sway") ? 1.2 : 1) * (s.twists.includes("dark") ? 1.25 : 1);
  for (let guard = 0; guard < 60; guard++) {
    if (T.isBurnt(s, n) && Math.random() < 0.06) { top = { x: top.x, w: top.w - T.SPOIL * FULL }; combo = 0; if (top.w < 12) return 0; }
    const full = T.wide(s, n) * FULL, gold = T.isGold(s, n), w = (top.w / (T.wide(s, n - 1) * FULL)) * full, c = T.enter(s, n, w, W);
    // the moment it stands right over the tower, then the error of the hand
    let prev = null, tap = 0;
    for (let i = 0; i < 120 * 12 && !tap; i++) {
      T.move(s, c, n, DT, W, pace, time); time += DT;
      const d = c.x + w / 2 - (top.x + top.w / 2 + T.lean(s, n - 1, time, W));
      if (prev !== null && prev * d <= 0 && c.t > 0.35) tap = 1;
      prev = d;
    }
    // one time in twelve the eye is elsewhere
    const e = gauss() * err * (Math.random() < 0.08 ? 3.2 : 1), back = { ...c }, step = Math.sign(e) * DT;
    for (let k = 0; k < Math.abs(e) / DT; k++) { T.move(s, back, n, step, W, pace, time); time += step; }
    const r = T.land(top, { x: back.x - T.lean(s, n - 1, time, W), w }, full, (T.NEAR * W) / 360, combo, gold, FULL, true);
    if (!r) return 0;
    combo = r.combo; if (r.exact) exact++;
    top = { x: r.x, w: r.w }; n++; sum++;
    if (s.exact ? exact >= s.need : n - 1 >= s.need) return { left: top.w / full, n: sum };
    if (top.w < 8) return 0;
  }
  return 0;
}
const paces = [];
if (process.argv.includes("--write")) {
  for (let i = 0; i < T.COUNT; i++) {
    const s = { ...T.towerLevel(i), pace: 1 };
    let lo = 0.6, hi = 1.45;
    for (let k = 0; k < 7; k++) { const m = (lo + hi) / 2; let w = 0; for (let g = 0; g < GAMES / 2; g++) if (play(s, m)) w++; if (w / (GAMES / 2) > T.TARGET(i)) lo = m; else hi = m; }
    paces.push(Math.round(Math.min(T.TOP(i), (lo + hi) / 2) * 100));
  }
  const file = path.join(DIR, "tower-levels.ts");
  fs.writeFileSync(file, fs.readFileSync(file, "utf8").replace(/const PACE: number\[\] = \[.*\];/, `const PACE: number[] = [${paces.join(", ")}];`));
}
const rates = [];
for (let i = 0; i < COUNT; i++) {
  const s = T.towerLevel(i); if (paces[i]) s.pace = paces[i] / 100;
  const got = Array.from({ length: GAMES }, () => play(s)), won = got.filter(Boolean), st = [1, 2, 3].map((k) => Math.round((won.filter((x) => T.starsFor(x.left) === k).length / GAMES) * 100));
  rates.push([i, won.length / GAMES, s]);
  console.log(String(i + 1).padStart(3), s.hard ? "!" : s.tiers ? "W" : " ", String(Math.round((won.length / GAMES) * 100)).padStart(4) + "%", "stars", st.join("/").padEnd(9), "cakes", (won.reduce((a, x) => a + x.n, 0) / (won.length || 1)).toFixed(1).padStart(5), " pace", s.pace.toFixed(2), s.exact ? `exact ${s.need}` : s.tiers ? s.tiers.join("+") : s.need, s.twists.join(" "));
}
const avg = (f) => { const a = rates.filter(f).map((x) => x[1]); return Math.round((a.reduce((x, y) => x + y, 0) / a.length) * 100); };
console.log("usual", avg((x) => !x[2].hard && !x[2].tiers), "hard", avg((x) => x[2].hard), "wedding", avg((x) => x[2].tiers), "exact", avg((x) => x[2].exact), "worst", rates.sort((a, b) => a[1] - b[1]).slice(0, 5).map((x) => `${x[0] + 1}:${Math.round(x[1] * 100)}`).join(" "));
