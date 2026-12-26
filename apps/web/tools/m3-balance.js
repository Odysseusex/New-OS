#!/usr/bin/env node
// Finds the number of moves and the star scores of every «Три в ряд» level by playing it: a player that takes the best
// swap it sees two times out of three and a random one otherwise. Writes BALANCE in src/app/app/igra/levels.ts.
//   node tools/m3-balance.js [games=240]
const fs = require("fs"), path = require("path"), os = require("os");
const { Worker, isMainThread, workerData, parentPort } = require("worker_threads");
const FILE = path.join(__dirname, "../src/app/app/igra/levels.ts");
const ts = require("typescript");
const mod = { exports: {} };
new Function("exports", "module", ts.transpileModule(fs.readFileSync(FILE, "utf8"), { compilerOptions: { module: "CommonJS", target: "ES2020" } }).outputText)(mod.exports, mod);
const { N, KINDS, DRAFTS, CREAM, TARGET } = mod.exports;
const rnd = (n) => Math.floor(Math.random() * n), key = (r, c) => r * N + c;
const SKILL = 0.72;

function play(lv, maxMoves) {
  // cell: {k, sp}
  let b;
  const at = (r, c) => (r < 0 || c < 0 || r >= N || c >= N ? null : b[key(r, c)]);
  const kind = (r, c) => { const t = at(r, c); return t && t.sp !== "bomb" ? t.k : -9; };
  const through = (r, c) => {
    const k = kind(r, c); if (k < 0) return false;
    let h = 1, v = 1;
    for (let x = c - 1; kind(r, x) === k; x--) h++; for (let x = c + 1; kind(r, x) === k; x++) h++;
    for (let y = r - 1; kind(y, c) === k; y--) v++; for (let y = r + 1; kind(y, c) === k; y++) v++;
    return h >= 3 || v >= 3;
  };
  const runs = () => {
    const out = [];
    for (let r = 0; r < N; r++) for (let c = 0; c < N;) { const k = kind(r, c); let e = c + 1; if (k >= 0) { while (e < N && kind(r, e) === k) e++; if (e - c >= 3) out.push({ d: "h", k, cells: Array.from({ length: e - c }, (_, i) => key(r, c + i)) }); } c = e; }
    for (let c = 0; c < N; c++) for (let r = 0; r < N;) { const k = kind(r, c); let e = r + 1; if (k >= 0) { while (e < N && kind(e, c) === k) e++; if (e - r >= 3) out.push({ d: "v", k, cells: Array.from({ length: e - r }, (_, i) => key(r + i, c)) }); } r = e; }
    return out;
  };
  const groups = (rs) => {
    const p = rs.map((_, i) => i), f = (i) => (p[i] === i ? i : (p[i] = f(p[i]))), own = new Map();
    rs.forEach((x, i) => x.cells.forEach((k) => (own.has(k) ? (p[f(i)] = f(own.get(k))) : own.set(k, i))));
    const m = new Map(); rs.forEach((x, i) => { const q = f(i); m.set(q, [...(m.get(q) ?? []), x]); }); return [...m.values()];
  };
  const make = (gr, moved) => {
    const L = gr.reduce((m, x) => (x.cells.length > m.cells.length ? x : m)), h = gr.some((x) => x.d === "h"), v = gr.some((x) => x.d === "v");
    const sp = L.cells.length >= 5 ? "bomb" : h && v ? "wrap" : L.cells.length === 4 ? L.d : null;
    if (!sp) return null;
    const cells = new Set(gr.flatMap((x) => x.cells));
    return { sp, at: moved.find((k) => cells.has(k)) ?? L.cells[1], k: L.k };
  };
  const swap = (a, z) => { const t = b[a]; b[a] = b[z]; b[z] = t; };
  do {
    b = Array.from({ length: N * N }, () => ({ k: rnd(KINDS.length), sp: null }));
    for (let i = 0; i < 500 && runs().length; i++) for (const r of runs()) b[r.cells[1]].k = rnd(KINDS.length);
  } while (runs().length);
  const cream = Array.from({ length: N * N }, (_, i) => lv.cream?.(Math.floor(i / N), i % N) ?? 0);
  const left = lv.goals.map((g) => (g.k === CREAM ? cream.reduce((a, x) => a + x, 0) : g.n));
  let score = 0, moves = maxMoves;
  const common = () => { const n = KINDS.map(() => 0); b.forEach((t) => t && t.sp !== "bomb" && n[t.k]++); return n.indexOf(Math.max(...n)); };
  const expand = (clear, target) => {
    const q = [...clear], fired = new Set();
    while (q.length) {
      const k = q.pop(), t = b[k]; if (!t || !t.sp || fired.has(k)) continue; fired.add(k);
      const r = Math.floor(k / N), c = k % N; let add = [];
      if (t.sp === "h") add = Array.from({ length: N }, (_, x) => key(r, x)); else if (t.sp === "v") add = Array.from({ length: N }, (_, y) => key(y, c));
      else if (t.sp === "wrap") { for (let a = -1; a <= 1; a++) for (let e = -1; e <= 1; e++) if (at(r + a, c + e)) add.push(key(r + a, c + e)); }
      else { const g = target ?? common(); b.forEach((o, i) => o && o.k === g && o.sp !== "bomb" && add.push(i)); }
      add.forEach((a) => { if (!clear.has(a)) { clear.add(a); q.push(a); } });
    }
  };
  const resolve = (init, moved, target) => {
    let chain = 0, first = init;
    for (;;) {
      const gs = groups(runs()), clear = new Set(first ?? []), made = [];
      gs.forEach((x) => { x.forEach((y) => y.cells.forEach((k) => clear.add(k))); const m = make(x, moved); if (m) made.push(m); });
      if (!clear.size) return;
      chain++; expand(clear, target);
      clear.forEach((k) => { const t = b[k]; if (!t) return; lv.goals.forEach((g, i) => { if (g.k === t.k && t.sp !== "bomb" && left[i] > 0) left[i]--; if (g.k === CREAM && cream[k] > 0 && left[i] > 0) left[i]--; }); if (cream[k] > 0) cream[k]--; });
      score += clear.size * 60 * chain + made.length * 200;
      clear.forEach((k) => (b[k] = null));
      made.forEach((m) => { if (!b[m.at]) b[m.at] = { k: m.sp === "bomb" ? -1 : m.k, sp: m.sp }; });
      for (let c = 0; c < N; c++) { let w = N - 1; for (let r = N - 1; r >= 0; r--) if (b[key(r, c)]) { const t = b[key(r, c)]; b[key(r, c)] = null; b[key(w--, c)] = t; } for (; w >= 0; w--) b[key(w, c)] = { k: rnd(KINDS.length), sp: null }; }
      first = null; moved = []; target = undefined;
    }
  };
  const need = (k) => { let v = 1; const t = b[k]; lv.goals.forEach((g, i) => { if (left[i] > 0) { if (t && g.k === t.k) v += 5; if (g.k === CREAM && cream[k]) v += left[i] < 9 ? 22 : 9; } }); return v; };
  while (moves > 0) {
    const opts = [];
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) for (const [dr, dc] of [[0, 1], [1, 0]]) {
      if (r + dr >= N || c + dc >= N) continue;
      const a = key(r, c), z = key(r + dr, c + dc), A = b[a], Z = b[z], special = A.sp === "bomb" || Z.sp === "bomb" || (A.sp && Z.sp);
      if (special) { opts.push([a, z, A.sp === "bomb" || Z.sp === "bomb" ? 70 : 55]); continue; }
      swap(a, z);
      if (through(r, c) || through(r + dr, c + dc)) { const gs = groups(runs()), cl = new Set(); let v = 0; gs.forEach((x) => { x.forEach((y) => y.cells.forEach((k) => cl.add(k))); const m = make(x, []); if (m) v += m.sp === "bomb" ? 40 : 18; }); expand(cl); cl.forEach((k) => (v += need(k))); opts.push([a, z, v]); }
      swap(a, z);
    }
    if (!opts.length) { do b.forEach((t) => (t.sp ? 0 : (t.k = rnd(KINDS.length)))); while (runs().length); continue; }
    const pick = Math.random() < SKILL ? opts.reduce((m, o) => (o[2] > m[2] ? o : m)) : opts[rnd(opts.length)];
    const [a, z] = pick, A = b[a], Z = b[z]; let init = null, target;
    swap(a, z); moves--;
    if (A.sp === "bomb" || Z.sp === "bomb" || (A.sp && Z.sp)) {
      init = new Set([a, z]);
      if (A.sp === "bomb" && Z.sp === "bomb") for (let k = 0; k < N * N; k++) init.add(k);
      else if (A.sp === "bomb" || Z.sp === "bomb") { const o = A.sp === "bomb" ? Z : A; target = o.k; if (o.sp) b.forEach((t) => { if (t.k === o.k && !t.sp) t.sp = o.sp === "wrap" ? "wrap" : Math.random() < 0.5 ? "h" : "v"; }); }
    }
    resolve(init, [a, z], target);
    if (left.every((x) => x <= 0)) {
      const used = maxMoves - moves;
      return { used, score: (spare) => score + Math.max(0, spare) * 620 };
    }
  }
  return null;
}

if (!isMainThread) {
  const { i, games } = workerData, lv = DRAFTS[i], runsOf = Array.from({ length: games }, () => play(lv, 90));
  const used = runsOf.map((x) => x?.used ?? 99).sort((a, b) => a - b);
  const moves = Math.max(12, used[Math.min(games - 1, Math.ceil(TARGET(i) * games) - 1)]);
  const wins = runsOf.filter((x) => x && x.used <= moves).map((x) => x.score(moves - x.used)).sort((a, b) => a - b);
  const q = (p) => Math.round(wins[Math.floor(p * (wins.length - 1))] / 500) * 500;
  parentPort.postMessage({ i, moves, win: wins.length / games, stars: [Math.max(500, Math.round(q(0) / 1000) * 500), q(0.38), q(0.78)] });
} else {
  const games = Number(process.argv[2]) || 240, out = [];
  let next = 0;
  const run = () => { if (next >= DRAFTS.length) return Promise.resolve(); const i = next++; return new Promise((ok, no) => { const w = new Worker(__filename, { workerData: { i, games } }); w.on("message", (m) => (out[i] = m)); w.on("error", no); w.on("exit", ok); }).then(run); };
  Promise.all(Array.from({ length: Math.max(2, os.cpus().length - 1) }, run)).then(() => {
    out.forEach((m) => console.log(String(m.i + 1).padStart(2), "ходов", m.moves, "побед", Math.round(m.win * 100) + "%", m.stars.join(" / ")));
    const body = out.map((m) => `  [${m.moves}, [${m.stars.join(", ")}]],`).join("\n");
    const src = fs.readFileSync(FILE, "utf8").replace(/const BALANCE[^=]*= \[[\s\S]*?\];\nexport const LEVELS/, `const BALANCE: [number, [number, number, number]][] = [\n${body}\n];\nexport const LEVELS`);
    fs.writeFileSync(FILE, src);
  });
}
