#!/usr/bin/env node
// Finds the number of moves and the star scores of every «Три в ряд» level by playing it with the game's OWN engine
// (src/app/app/igra/m3/engine.ts, no screen): a player that takes the best move it sees two times out of three and any
// move otherwise. Writes BALANCE in levels.ts.   node tools/m3-balance.js [games=150] [--dry] [--bank=360]
// --bank: weighs the self-made levels after the hand-made ones and writes m3/bank.ts (moves, the three star scores / 500, the
// layout); one that needs more than LONG moves or is lost too often is laid out again. --keep: only the rows that are bad now.
const fs = require("fs"), path = require("path"), os = require("os");
const { Worker, isMainThread, workerData, parentPort } = require("worker_threads");
const DIR = path.join(__dirname, "../src/app/app/igra/m3"), FILE = path.join(DIR, "levels.ts");
const ts = require("typescript");
const cache = {};
const load = (name) => {
  if (cache[name]) return cache[name];
  const exports = (cache[name] = {});
  const js = ts.transpileModule(fs.readFileSync(path.join(DIR, name + ".ts"), "utf8"), { compilerOptions: { module: "CommonJS", target: "ES2020" } }).outputText;
  new Function("exports", "require", js)(exports, (x) => load(x.replace("./", "")));
  return exports;
};
const L = load("levels"), { Board } = load("engine");
const bank = Number((isMainThread ? process.argv.find((x) => x.startsWith("--bank")) : workerData.bank ? `--bank=${workerData.bank}` : "")?.split("=")[1] ?? 0);
const LEVELS = bank ? Array.from({ length: bank }, (_, i) => ({ ...L.made(i), goods: [], moves: 30, stars: [1, 2, 3] })) : L.LEVELS, NAME = "BALANCE";
const TARGET = bank ? (i) => L.TARGET(i + 40) : L.TARGET;
const SKILL = 0.68, LIMIT = 80, LONG = 42;

function play(lv) {
  let made = 0, shuffles = 0;
  const b = new Board({ ...lv, moves: LIMIT }, 0, (e) => { if (e.t === "made") made++; if (e.t === "shuffle") shuffles++; });
  let guard = 0;
  const rest = () => { for (let i = 0; i < 60 * 40; i++) { b.step(); if (b.quiet) return; } throw new Error("the board never came to rest"); };
  rest();
  while (!b.done && b.moves > 0 && guard++ < LIMIT * 2) {
    const o = b.options();
    if (!o.length) { rest(); continue; }
    const m = Math.random() < SKILL ? o.reduce((a, x) => (x.value > a.value ? x : a)) : o[Math.floor(Math.random() * o.length)];
    if (m.tap) b.tap(...m.a); else b.swap(...m.a, ...m.b);
    rest();
  }
  return b.done ? { used: LIMIT - b.moves, score: b.score, made, shuffles } : null;
}
if (!isMainThread) {
  const { i, games } = workerData;
  try {
    for (let other = 0; ; other++) {
    const lv = bank && other ? { ...LEVELS[i], jam: undefined, grows: undefined, ...L.made(i, other) } : LEVELS[i], n = bank ? 12 : 0;
    // a quick look first: most bad layouts show themselves in a dozen games
    if (bank && other < 40 && Array.from({ length: n }, () => play(lv)).filter((x) => x && x.used <= LONG).length < n * (TARGET(i) - 0.1)) continue;
    const all = Array.from({ length: games }, () => play(lv));
    const used = all.map((x) => x?.used ?? 999).sort((a, b) => a - b);
    const moves = Math.min(LIMIT, Math.max(8, used[Math.min(games - 1, Math.ceil(TARGET(i) * games) - 1)]));
    const won = all.filter((x) => x && x.used <= moves), s = won.map((x) => x.score + (moves - x.used) * 900).sort((a, b) => a - b);
    const q = (p) => Math.round(s[Math.floor(p * (s.length - 1))] / 500) * 500;
    if (bank && other < 40 && (moves > LONG || won.length / games < TARGET(i) - 0.05)) continue;
    parentPort.postMessage({ i, other, moves, win: won.length / games, made: won.reduce((a, x) => a + x.made, 0) / won.length, sh: won.reduce((a, x) => a + x.shuffles, 0) / won.length, stars: [Math.max(500, Math.round((q(0) * 0.5) / 500) * 500), q(0.35), q(0.75)] });
    break;
    }
  } catch (e) { parentPort.postMessage({ i, error: String(e.stack || e) }); }
} else {
  const games = Number(process.argv[2]) || 150, out = [];
  let next = 0;
  const old = bank && process.argv.includes("--keep") ? load("bank").BANK : [];
  const run = () => { while (old[next] && old[next][0] <= LONG) { const [moves, a, b, c, other] = old[next]; out[next] = { i: next, other, moves, win: 0, made: 0, sh: 0, stars: [a * 500, b * 500, c * 500] }; next++; } if (next >= LEVELS.length) return Promise.resolve(); const i = next++; return new Promise((ok, no) => { const w = new Worker(__filename, { workerData: { i, games, bank } }); w.on("message", (m) => (out[i] = m)); w.on("error", no); w.on("exit", ok); }).then(run); };
  Promise.all(Array.from({ length: Math.max(2, os.cpus().length) }, run)).then(() => {
    out.forEach((m) => console.log(m.error ? `${m.i + 1} ${m.error}` : `${String(m.i + 1).padStart(2)} ходов ${m.moves} побед ${Math.round(m.win * 100)}% усилителей ${m.made.toFixed(1)} перемешиваний ${m.sh.toFixed(2)} звёзды ${m.stars.join(" / ")}`));
    if (out.some((m) => m.error) || process.argv.includes("--dry")) return;
    if (bank) {
      const rows = out.map((m) => `[${m.moves},${m.stars.map((x) => x / 500).join(",")},${m.other}]`), lines = [];
      for (let i = 0; i < rows.length; i += 12) lines.push("  " + rows.slice(i, i + 12).join(", ") + ",");
      fs.writeFileSync(path.join(DIR, "bank.ts"), `// Written by tools/m3-balance.js --bank: the self-made levels weighed — moves, then the three star scores / 500.\nexport const BANK: number[][] = [\n${lines.join("\n")}\n];\n`);
      return;
    }
    const body = out.map((m) => `  [${m.moves}, [${m.stars.join(", ")}]],`).join("\n");
    fs.writeFileSync(FILE, fs.readFileSync(FILE, "utf8").replace(new RegExp(`const ${NAME}: [^=]*= \\[\\n[\\s\\S]*?\\];\\n(?=\\S)`), `const ${NAME}: [number, [number, number, number]][] = [\n${body}\n];\n`));
  });
}
