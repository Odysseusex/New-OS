#!/usr/bin/env node
// Plays the town with its own rules (src/app/app/igra/town/*.ts, no screen).
//   node tools/town-sim.js            the checks of the design (GDD 15: 1, 2, 3, 4, 10, 11 and a few more); exit code 1 if one fails
//   node tools/town-sim.js --full     the same with 20 000 days
//   node tools/town-sim.js --tables   how much thinking gives, growth level by level, six kinds of players over 90 days
//   node tools/town-sim.js --net      measures what a day leaves in tiles and writes NET in town/catalog.ts
// T = assumed seconds of a human hand: to be measured on people.
const fs = require("fs"), path = require("path"), ts = require("typescript");
const DIR = path.join(__dirname, "../src/app/app/igra"), cache = {};
const load = (name) => {
  name = path.normalize(name);
  if (cache[name]) return cache[name];
  if (name.endsWith(".json")) return (cache[name] = { default: JSON.parse(fs.readFileSync(path.join(DIR, name), "utf8")) });
  const exports = (cache[name] = {});
  new Function("exports", "require", ts.transpileModule(fs.readFileSync(path.join(DIR, name + ".ts"), "utf8"), { compilerOptions: { module: "CommonJS", target: "ES2020", esModuleInterop: false } }).outputText)(exports, (x) => load(path.join(path.dirname(name), x)));
  return exports;
};
const { random } = load("m3/rand"), G = load("town/goods"), C = load("town/catalog"), W = load("town/waves"), P = load("town/place"), R = load("town/rules"), S = load("town/start"), { mend } = load("town/mend"), M = load("m3/progress");
const has = (f) => process.argv.includes("--" + f), rnd = random(20270102), int = (n) => Math.floor(rnd() * n), pick = (a) => a[int(a.length)], pct = (x) => Math.round(x * 100) + " %", mean = (a) => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
const line = (...a) => console.log("| " + a.join(" | ") + " |"), NOW = Date.UTC(2027, 0, 2, 9), DAY = 864e5;
const level = (stars) => M.levelOf(stars).level;
const release = (l, s) => { G.RELEASE.level = l; G.RELEASE.storeys = s; };

/** A town grown to a level: `homes` = all that the level allows, or the first two only. */
function grown(l, seed, all = true) {
  let t = { ...S.newcomer(NOW), seed: `sim${seed}`, tokens: 1e9, days: 10 + int(1000) };
  for (let k = 1; k <= l; k++) {
    t = R.levelUp(t, k)[0];
    while (all && R.nextHomePrice(t, k) !== null) t = R.buyHome(t, k, int(3))[0];
  }
  return { ...t, tokens: 300, goods: Object.fromEntries(G.openGoods(l).map((g) => [g.id, { made: 5, clean: 0 }])) };
}
/** The next day, with its season, as the game makes it. */
function dayOf(t, l, fresh = false) {
  const s = R.newDay({ ...t, day: null, days: t.days, goods: fresh ? { ...t.goods, [G.newestGood(l).id]: undefined } : t.goods }, { now: NOW, level: l });
  return [{ ...s, day: null, days: s.days + 1 }, s.day];
}
/** The seeds of one level: towns are costly to grow, days are not. */
function* days(l, n, all = true, fresh = false) { for (let k = 0; k < n;) { let t = grown(l, int(1e9), all); for (let j = 0; j < 20 && k < n; j++, k++) { const r = dayOf(t, l, fresh); t = r[0]; yield r[1]; } } }
const plain = (w) => w.guests.every((g) => !g.or && g.dream === w.guests[0].dream);
const onTrip = (w, door, how) => W.plan(W.lazy(w, door, how, rnd), w, door).trips === 1;
const seen = (d) => R.bestDoor(d);

/* ── checks ── */
let bad = 0;
const check = (name, ok, note = "") => { if (!ok) bad++; console.log(`${ok ? "ok  " : "FAIL"} ${name}${note ? "  · " + note : ""}`); };
function share(l, n = 150) {
  const r = { any: 0, faces: 0, crates: 0, swap: 0, best: 0 }, late = { faces: 0, swap: 0 };
  let N = 0, E = 0, dreams = 0, hard = 0, hn = 0;
  for (const d of days(l, n)) for (const [i, w] of d.waves.entries()) {
    N++; if (i === 2) E++; if (i) hn++;
    for (const how in r) { const ok = onTrip(w, seen(d), how); r[how] += ok; if (i === 2 && how in late) late[how] += ok; if (i && how === "faces") hard += ok; if (i && how === "swap") dreams += 0; }
    dreams += W.allDreams(w, seen(d));
  }
  for (const k in r) r[k] /= N;
  return { ...r, late: { faces: late.faces / E, swap: late.swap / E }, hard: hard / hn, dreams: dreams / N };
}
function checks() {
  const full = has("full") ? 20000 : 3000;
  const t0 = Date.now();
  for (const [name, top, st] of [["first showing", 18, 1], ["release to customers", 30, 2]]) {
    release(top, st);
    let n = 0, pl = 0, waves = 0, hopeless = 0, ugly = 0, held = 0, noon = 0, two = 0;
    for (let k = 0; n < full / 2; k++) for (const d of days(1 + (k % 60), 20, k % 4 !== 3)) {
      n++;
      for (const [i, w] of d.waves.entries()) {
        waves++; pl += plain(w);
        for (const door of d.offer.length ? d.offer : [null]) if (!W.oneTrip(w, door).length) hopeless++;
        const wish = W.wished(w);
        if (wish.length > 10 || wish.filter(G.isPuff).length > 1 || wish.filter(G.isDark).length > 1 || new Set(w.guests.map((g) => g.who)).size !== w.guests.length || w.guests.some((g) => g.or === g.dream)) ugly++;
        if (i === 1) { noon++; const h = w.guests.find((g) => g.holds); if (h) { held++; if (!(d.offer.length ? d.offer : [null]).every((x) => W.oneTrip(w, x).some((a) => a.includes(h.dream)))) two++; } }
      }
    }
    check(`1. ${name}: every crate of the morning has a full one-trip answer in every wave`, !hopeless, `${n} days, levels 1–60, towns full and nearly empty of homes`);
    check(`1. ${name}: fall-back waves under 1 %`, pl / waves < 0.01, (pl / waves * 100).toFixed(2) + " %");
    check(`1. ${name}: the eye can read every wave (≤ 10 goods, one croissant, one dark loaf, different faces)`, !ugly);
    check(`3. ${name}: whoever holds a thing dreams of something that fits`, !two && held / noon > 0.97, `somebody holds a thing on ${pct(held / noon)} of days`);
  }
  console.log(`     a day of the town is made in ${(() => { const l = 20, t = grown(l, 1), a = process.hrtime.bigint(); let s = t; for (let i = 0; i < 200; i++) s = dayOf(s, l)[0]; return Number(process.hrtime.bigint() - a) / 2e8; })().toFixed(1)} ms here`);
  const q = {};
  for (let l = 3; l <= 30; l++) q[l] = share(l, has("full") ? 300 : 120);
  const L = Object.keys(q).map(Number), worst = (f) => L.filter((l) => !f(q[l], l));
  let w = worst((x, l) => l < 8 || x.hard <= (l <= 20 ? 0.63 : 0.73));
  check("2. noon and evening from level 8: «what most want» ≤ 60 % to level 20, ≤ 70 % after (± 3 % noise)", !w.length, w.map((l) => `${l}: ${pct(q[l].hard)}`).join(", "));
  w = worst((x, l) => l < 8 || x.swap >= 0.8);
  check("2. …looking at the crates and one exchange ≥ 80 %", !w.length, w.map((l) => `${l}: ${pct(q[l].swap)}`).join(", "));
  w = worst((x) => x.any < x.faces + 0.02 && x.faces < x.crates && x.crates <= x.swap && x.best === 1);
  check("2. thinking pays at every level from 3: anything < most < crates ≤ exchange, the best = 100 %", !w.length, w.map((l) => `${l}: ${["any", "faces", "crates", "swap"].map((k) => pct(q[l][k])).join(" ")}`).join(", "));
  const ask = G.GOODS.filter((g) => g.lvl >= 3).map((g) => { let n = 0, a = 0, f = 0; for (const d of days(g.lvl, 160)) { n++; a += d.waves.some((x) => W.wished(x).includes(g.id)); } for (const d of days(g.lvl, 40, true, true)) f += d.waves.slice(0, 2).every((x) => (d.offer.length ? d.offer : [null]).every((o) => W.oneTrip(x, o).some((s) => s.includes(g.id)))); return [g.id, a / n, f / 40]; });
  check("3. a good that opens is asked for on ≥ 85 % of the days of its level", ask.every((x) => x[1] >= 0.85), ask.map((x) => `${x[0]} ${pct(x[1])}`).join(" · "));
  check("3. …and is part of a full answer in the first two waves after it opens", ask.every((x) => x[2] >= 0.97), ask.filter((x) => x[2] < 1).map((x) => `${x[0]} ${pct(x[2])}`).join(" · "));
  release(30, 2); days4(); corners(); looks(); carrying(); news(); misc(); pictures(); anyhow(); broken();
  console.log(`${bad ? bad + " FAILED" : "all green"}, ${Math.round((Date.now() - t0) / 1000)} s`);
}
/** A day played through the rules, step by step; `how` = how the goods are chosen, or "wild" = anything at all, hints and second trips. */
function play(t, now, how, log) {
  t = R.newDay(t, now);
  for (let guard = 0; t.day && guard < 400; guard++) {
    const d = t.day, before = JSON.stringify(t);
    if (d.phase === "morning") t = R.takeDoor(t, how === "wild" && rnd() < 0.5 ? null : how === "wild" ? pick(d.offer) : seen(d));
    else if (d.phase === "counter") {
      if (how === "wild") { if (rnd() < 0.1) t = R.askHint(t); for (let k = int(4); k >= 0; k--) t = R.choose(t, pick(W.wished(W.wave(d)))); if (!R.canGo(t.day)) continue; } else if (!d.chosen.length) for (const id of W.lazy(W.wave(d), d.door, how, rnd)) t = R.choose(t, id);
      t = R.go(t);
    } else if (d.phase === "road") { const r = R.roadOf(t); if (log) { log.stops.push(r.stops.length); log.out += r.price; } t = R.arrived(t); } else if (d.phase === "bake") t = R.baked(t, { good: R.byHand(t), clean: rnd() < 0.5, line: [1, 2] });
    else if (d.phase === "serve") {
      const [n, got] = R.serve(t); t = n; if (log) { log.in += got.reduce((a, x) => a + x.tiles - (x.gave === W.TILES ? 20 : 0), 0); log.dreams += got.filter((x) => x.dream).length; log.guests += got.length; log.trays += d.chosen.length; }
      const c = R.closeWave(t); if (c) { t = c[0]; if (log) { log.in += c[1].tiles; log.suns += c[1].gold; } }
    } else { if (log?.before) log.before(t.day); const r = R.evening(t, now); t = r[0]; if (log) { log.pay = r[1]; log.did = r[2]; } }
    if (t.day && JSON.stringify(t) === before) throw new Error(`stuck in ${d.phase}`);
  }
  if (t.day) throw new Error("the day never ends");
  return t;
}
const LOG = () => ({ stops: [], in: 0, out: 0, dreams: 0, guests: 0, suns: 0, trays: 0 });
function days4() {
  let unhappy = 0, n = 0, cloud = 0, minus = 0, lost = 0;
  for (let k = 0; k < 600; k++) {
    const l = 1 + (k % 30);
    let t = k % 6 ? grown(l, k, k % 2 > 0) : { ...S.newcomer(NOW), seed: "n" + k };
    if (k % 3 === 0) t = { ...t, tokens: 0, roads: {} };
    if (k % 5 === 0) for (const x of t.things.slice()) t = P.toBox(t, x.id)?.[0] ?? t;
    for (let j = 0; j < 4; j++) {
      const log = { ...LOG(), before: (d) => { n++; if (d.waves.some((w) => w.guests.some((g) => !g.got))) unhappy++; if (d.suns.includes(0)) lost++; } };
      // a reload at any moment continues the same day
      t = play(JSON.parse(JSON.stringify(t)), { now: NOW + j * DAY, level: l }, "wild", log);
      if (log.suns < 3) cloud++; if (t.tokens < 0) minus++; if (log.pay.stars < 1) lost++;
    }
  }
  check("4. no day closes with a guest unserved, no dead end (purse 0, no road, everything in the box, wild choices)", !unhappy && !minus && !lost, `${n} days, ${pct(cloud / n)} with a cloud`);
  const t = S.newcomer(NOW), d0 = R.newDay(t, { now: NOW, level: 1 }).day, d1 = W.makeDay({ ...t, days: 1 }, 1, 2), ok = [...d0.waves, ...d1.waves].every((w) => W.oneTrip(w, null).length), share = (how) => mean(Array.from({ length: 200 }, () => +onTrip(d1.waves[2], null, how)));
  check("4. a newcomer's six hand-written waves each have a one-trip answer, and the last one needs an exchange", ok && share("faces") < 0.5 && share("swap") === 1 && d0.phase === "serve", `«what most want» ${pct(share("faces"))}: ${W.lazy(d1.waves[2], null, "faces")} → ${W.hint(d1.waves[2], null)}`);
}
/** What the griffin builds for somebody who never touches the town: looked at as a town, not as a list. */
function griffinTown(wins, seed) {
  let t = { ...S.newcomer(NOW), seed, griffin: "on" }, stars = 0; const acts = [];
  for (let k = 0; k < wins; k++) {
    const r = R.onWin(t, "m3", { now: NOW + (k >> 3) * DAY, level: level(stars) }, ["vatrushka"]); stars += 2 + r[1].stars;
    t = R.levelUp(r[0], level(stars))[0];
    const a = R.griffin(t, { now: NOW, level: level(stars) }); if (a) { t = a[0]; acts.push(a[1]); } else acts.push(null);
  }
  return { t, acts, level: level(stars) };
}
function looks() {
  let shut = 0, far = 0, touch = 0, houses = 0, idle = 0, n = 0, early = 0, waits = 0;
  for (let k = 0; k < 6; k++) for (const wins of [6, 20, 60, 120]) {
    const { t, acts } = griffinTown(wins, "look" + k), m = P.taken(t), yard = new Set(); n += acts.length; idle += acts.filter((a) => !a).length;
    early += acts[0]?.kind !== "bakery" || t.things.find((x) => x.kind === "bakery").i !== 20; waits += t.waiting.filter((id) => C.kind(id).size > 1).length;
    for (const x of t.things) if (C.kind(x.kind).forecourt) for (const [i, j] of P.forecourt(x.i, x.j, 4, x.flip)) yard.add(P.cellOf(i, j));
    const h = t.things.filter((x) => ["work", "public", "home"].includes(C.kind(x.kind).group) && x.kind !== "station" && x.kind !== "bakery");
    for (const x of h) { houses++; const d = P.doorOf(x), on = m.get(d); if (on !== undefined && on !== P.ROAD && !yard.has(d)) shut++; else if (!t.roads[d] && !yard.has(d)) far++; }
    for (const [a, x] of h.entries()) for (const y of h.slice(a + 1)) if (x.kind !== "home" || y.kind !== "home") { const s = C.kind(x.kind).size, u = C.kind(y.kind).size; if (Math.max(x.i - y.i - u, y.i - x.i - s, x.j - y.j - u, y.j - x.j - s) < 0) touch++; }
  }
  check("7.4 the griffin's towns: bakery first and on its square, no door walled up, a street to ≥ 98 % of the doors", !early && !shut && far / houses < 0.02, `${houses} houses, ${far} without a street, ${pct(idle / n)} of wins without an act, ${waits} houses still waiting`);
}
function corners() {
  // the home with the cake in its window in the evening is the one whose birthday comes, however many have moved in since
  let wrong = 0, n = 0;
  for (let k = 0; k < 40; k++) {
    let t = { ...grown(9, k), begun: 2, today: { key: R.dayKey(NOW), work: 8, taken: 1, won: {}, held: false, feast: false, big: false }, day: null }; t = { ...t, homes: t.homes.slice(0, 7), things: t.things, tokens: 1e6 };
    const log = LOG(); t = play(t, { now: NOW, level: 9 }, "best", log); const big = log.did.find((x) => x.t === "big"); if (big?.begun !== 2) { wrong++; continue; }
    t = R.buyHome(t, 9, 1)[0]; const r = R.settle(t, { now: NOW + DAY, level: 9 }), a = r[1].find((x) => x.t === "arrived"), d = R.newDay(r[0], { now: NOW + DAY, level: 9 }).day;
    n++; if (a?.home !== big.home || d.waves[2].rule !== "birthday" || !d.waves[2].guests.some((g) => g.candle && g.home === big.home)) wrong++;
  }
  check("1.3 the birthday comes to the home that had the cake in its window", !wrong && n > 0, `${n} times`);
  let seen = 0, tries = 0; for (let k = 0; k < 300; k++) { let t = { ...grown(12, k), tokens: 1e6 }; t = R.newDay(t, { now: NOW, level: 12 }); t = { ...t, day: null, days: t.days + 1 }; const h = t.homes.length; const b = R.buyHome(t, 13, 0); t = b[0]; const d = R.newDay(t, { now: NOW, level: 13 }).day; tries++; seen += d.waves.some((w) => w.guests.some((g) => g.home === h)); }
  check("7.1 an invited family comes to the door the next day", seen / tries > 0.9, pct(seen / tries));
  let more = 0, bad1 = 0; for (let l = 5; l <= 18; l++) { const t = R.feast({ ...grown(l, l), tokens: 600 }, l), d = R.newDay(t, { now: NOW, level: l }).day; d.waves.forEach((w, i) => { if (w.guests.length !== Math.min(6, C.guestsAt(l, i) + 2)) more++; for (const o of d.offer.length ? d.offer : [null]) if (!W.oneTrip(w, o).length) bad1++; }); if (!t.box.some((x) => x.kind === "flags" && x.date)) more++; }
  check("7.2 «Праздник»: more guests at every wave, still one trip, dated flags remain", !more && !bad1);
  const late = R.newDay({ ...S.newcomer(NOW), level: 9 }, { now: NOW, level: 9 }).day; check("10.3 whoever grew in the other games first still begins with the sweep", late.phase === "serve" && late.waves[0].guests.every((g) => g.dream === "patyr") && late.waves[0].places === 5);
  const o = JSON.parse(JSON.stringify(S.shownTown(NOW))), m = (f) => { const x = JSON.parse(JSON.stringify(o)); f(x); return mend(x, NOW); };
  check("an old save opens: nothing changes in a sound one, the unknown is left out", sorted(mend(o, NOW)) === sorted(o) && mend(null, NOW) === null
    && m((x) => x.things.push({ id: 999, kind: "bush", i: 1, j: 1 })).things.length === o.things.length && m((x) => { x.day.waves[1].guests[0].dream = "mango"; }).day === null && m((x) => { delete x.helps; delete x.yards; delete x.today; }).helps.length === 0);
  { let t = S.capTown(NOW), e = R.evening(t, { now: NOW, level: 12 }), f = R.evening({ ...t, today: e[0].today }, { now: NOW, level: 12 }), c = R.evening({ ...t, day: { ...t.day, suns: [1, 2, 1] } }, { now: NOW, level: 12 }); check("8.3 three suns send «Три в ряд» a helper, once a day", !!e[1].helper && e[2].some((x) => x.t === "helper" && x.what === e[1].helper) && !f[1].helper && !c[1].helper, e[1].helper); }
  let s = S.shownTown(NOW); s = R.choose(s, "no-such-good"); check("a good nobody wished cannot be chosen", s.day.chosen.length === 0);
}
function carrying() {
  let t = { ...S.shownTown(NOW), tokens: 1e6 }, n = 0, wrong = 0, lost = 0, undo = [], broken = 0;
  const ids = (x) => [...x.things, ...x.box].map((y) => y.id).sort((a, b) => a - b).join(), whole = (x) => { const m = new Map(); for (const y of x.things) for (const [i, j] of P.footprint(y.kind, y.i, y.j, y.flip)) { const c = P.cellOf(i, j); if (m.has(c) || (y.kind !== "station" && !P.openLand(x, i, j)) || x.roads[c]) return false; m.set(c, y.id); } if (x.site?.kind === "building") for (const [i, j] of P.footprint(x.site.ref, x.site.i, x.site.j)) if (m.has(P.cellOf(i, j))) return false; return true; };
  check("10. the shown town stands: nothing overlaps, all on opened land", whole(t), `${t.things.length} things, ${t.plots.length} plots`);
  const look = (x) => JSON.stringify([x.things.slice().sort((a, b) => a.id - b.id), x.box.map((y) => y.id).sort(), x.roads]);
  for (let k = 0; k < (has("full") ? 50000 : 10000); k++) {
    const was = t, all = ids(t); let r = null, bought = false;
    const op = int(8), x = pick(t.things), b = t.box.length ? pick(t.box) : null;
    if (op < 3) r = P.put(t, x.id, 12 + int(24), 12 + int(20), rnd() < 0.5 ? 1 : undefined);
    else if (op === 3) r = P.toBox(t, x.id);
    else if (op === 4 && b) { const s = P.freeSpot(t, b.kind); r = s && P.put(t, b.id, s.i, s.j); }
    else if (op === 5) r = P.paint(t, Array.from({ length: 6 }, (_, m) => P.cellOf(12 + int(24), 12 + m)), int(4));
    else if (op === 6) { const s = P.moveSite(t, 12 + int(24), 12 + int(18)); if (s) { t = s; undo = []; } } else if (op === 7 && k % 50 === 7) { const y = R.buy(t, pick(C.DECOR).id, 18); if (y) { t = y[0]; bought = true; } }
    if (r) {
      const back = P.undo(r[0], r[1]);
      if (!back || look(back) !== look(was)) broken++;
      t = r[0]; undo.push(r[1]); if (undo.length > P.UNDO) undo.shift();
    }
    if (k % 97 === 0) while (undo.length) { const e = undo.pop(); t = P.undo(t, e) ?? t; }
    n++; if (!bought && ids(t) !== all) lost++; if (!whole(t)) wrong++;
  }
  const u = S.shownTown(NOW), from = P.doorOf(u.things.find((x) => x.kind === "bakery")), ways = u.things.filter((x) => x.home != null || C.kind(x.kind).group === "work" && x.kind !== "station").map((x) => P.walkWay(u, from, P.doorOf(x))), t1 = process.hrtime.bigint();
  for (let k = 0; k < 20; k++) P.walkWay(u, from, P.cellOf(13, 30));
  check("10. from the bakery's door a walk leads to every home and yard of the shown town", ways.every((w) => w.length > 0), `${(Number(process.hrtime.bigint() - t1) / 2e7).toFixed(1)} ms a way`);
  check("10. random carrying, box, roads, undo: nothing lost, nothing overlapping, every step taken back exactly", !lost && !wrong && !broken, `${n} steps`);
}
function news() {
  for (const [top, st, name] of [[18, 1, "first showing"], [30, 2, "release"]]) {
    release(top, st);
    const gap = []; for (let l = 2; l <= 60; l++) { const x = C.newsAt(l); if (!x.goods.length && !x.ready.length && !x.building && !x.places && !x.rule && !x.morning && !x.decor) gap.push(l); }
    check(`11. ${name}: every level 2–60 brings something with a picture`, !gap.length, gap.join());
    const a = players({ day: 1 }, 15, () => true, 21).news, b = players({ m3: 1 }, 15, () => true, 21).news;
    check(`11. ${name}: something new on each of the first 21 days`, Math.min(...a, ...b) > 0, `town ${a.join(" ")} · match-3 ${b.join(" ")}`);
  }
}
function misc() {
  release(30, 2);
  let t = S.shownTown(NOW); const now = { now: NOW, level: 12 }, road = []; let d = t.day;
  const a = W.oneTrip(d.waves[0], "butter")[0];
  check("12. the shown town's first wave: «Фрамбини» + круассан is one trip, with «Облако» all four dreams, every supplier is passed", a.slice().sort().join() === "cloud,cr-nutella,frambini" && onTrip(d.waves[0], "butter", "best") && (() => { let x = t; for (const id of a) x = R.choose(x, id); return R.roadOf(R.go(x)).stops.length === 4; })() && d.waves.every((w) => W.oneTrip(w, "butter").length), a.join(" + "));
  const log = LOG(); t = play(t, now, "best", log);
  check("the shown town's first evening: ≥ 3 stars (level 13), the market is built", log.pay.stars >= S.SHOWN.short && log.did.some((x) => x.t === "built" && x.kind === "market"), `${log.pay.stars} stars, ${log.pay.ears} ears, ${log.pay.tokens} tiles; ${log.did.map((x) => x.t).join(" ")}`);
  const n = R.levelUp(t, 13); check("…level 13 puts the carousel under a bow", n[0].waiting.includes("carousel"));
  const s1 = R.settle(t, { now: NOW + DAY, level: 12 })[0], s2 = R.settle(s1, { now: NOW + DAY, level: 12 })[0];
  check("coming back twice changes nothing twice", JSON.stringify(s1) === JSON.stringify(s2) && s1.doorBox > 0, `the box at the door holds ${s1.doorBox}`);
  const g = R.onGift(t, "c1", "norwegian-slice", "2027-01-02")[0]; check("a gift unveils its plinth once, the next plinth stands", R.onGift(g, "c1", "x", "x")[0] === g && g.things.filter((x) => x.kind === "plinth").length === 1 && g.things.filter((x) => x.kind === "monument").length === 4);
  let m = { ...S.newcomer(NOW), seed: "gr" }, acts = []; for (let i = 0; i < 60; i++) { m = R.levelUp(R.onWin(m, "m3", { now: NOW, level: 1 + Math.floor(i / 4) }, ["tiramisu"])[0], 1 + Math.floor(i / 4))[0]; const r = R.griffin(m, { now: NOW, level: 1 + Math.floor(i / 4) }); if (r) { m = r[0]; acts.push(r[1].t + ":" + r[1].kind); } }
  check("«Грифон строит»: the town grows without the town being played", m.things.some((x) => x.kind === "bakery") && m.things.some((x) => x.kind === "puff") && acts.length > 30, acts.slice(0, 14).join(" "));
}

/** Everything that can appear has its picture. */
function pictures() {
  const PUB = path.join(__dirname, "../public/site/app/igra/town"), art = JSON.parse(fs.readFileSync(path.join(DIR, "town/art.json"), "utf8")), there = (f) => fs.existsSync(path.join(PUB, f)), miss = [];
  for (const k of C.KINDS) for (const n of k.id === "home" ? [0, 1, 2, 3, 4].flatMap((look) => [0, 1, 2].flatMap((roof) => [0, 1, 2].map((storey) => C.spriteOf({ kind: "home", home: 0 }, [{ look, roof, storey }])))) : [C.spriteOf({ kind: k.id })]) if (!art[n] || art[n].size !== k.size) miss.push(n);
  for (let look = 1; look <= 5; look++) for (let g = 1; g <= 3; g++) if (!art[`y-${look}-${g}`]) miss.push(`y-${look}-${g}`);
  for (const stage of [1, 2, 3]) for (const size of new Set(C.PUBLIC.map((k) => k.size))) if (!art[`s-site-${stage}-${size}`]) miss.push(`s-site-${stage}-${size}`);
  for (const size of new Set(C.KINDS.map((k) => k.size))) if (size > 1 && !art[`s-bow-${size}`]) miss.push(`s-bow-${size}`);
  for (const n in art) for (const f of [art[n].file, art[n].glow]) if (f && !there(f)) miss.push(`${n}: ${f}`);
  for (const g of G.openGoods(99)) for (const s of "sml") if (!there(`goods/${g.id}-${s}.webp`)) miss.push(`${g.id}-${s}`);
  for (const c of [...G.CRATES, "flour", "bran", "jar"]) if (!there(`crates/${c}.webp`)) miss.push(c);
  for (let w = 0; w < W.PEOPLE; w++) for (const m of ["", "-joy", "-glad"]) if (!there(`faces/${w}${m}.webp`)) miss.push(`face ${w}${m}`);
  for (const p of new Set(Array.from({ length: 40 }, (_, l) => C.placesAt(l + 1)))) for (const f of ["", "-front"]) if (!there(`road/van-${p}${f}.webp`)) miss.push(`van-${p}${f}`);
  check("every kind, home, garden, good, crate, face and van that can appear has its picture", !miss.length, miss.length ? miss.join(" ") : `${C.KINDS.length} kinds, ${G.openGoods(99).length} goods, content to level ${G.RELEASE.level}`);
}
/** What is wrong with a town, or null. */
function wrongWith(t) {
  const m = new Set(), ids = [...t.things, ...t.box].map((x) => x.id);
  for (const x of t.things) for (const [i, j] of P.footprint(x.kind, x.i, x.j, x.flip)) { const c = P.cellOf(i, j); if (m.has(c)) return `${x.kind} overlaps`; if (x.kind !== "station" && !P.openLand(t, i, j)) return `${x.kind} on closed land`; if (t.roads[c]) return `${x.kind} on a road`; m.add(c); }
  if (t.site?.kind === "building" && P.footprint(t.site.ref, t.site.i, t.site.j, t.site.flip).some(([i, j]) => m.has(P.cellOf(i, j)))) return "the site is built over";
  if (new Set(ids).size !== ids.length || ids.some((i) => i >= t.nextId)) return "two things with one number";
  if (!(t.tokens >= 0) || !(t.lunches >= 0) || !(t.doorBox === undefined || t.doorBox >= 0)) return "a purse or a table below nothing";
  return t.homes.some((_, h) => [...t.things, ...t.box].filter((x) => x.home === h).length !== 1) ? "a family without its home" : null;
}
/** One thing done at random, as any screen could ask for it at any moment. */
function anything(t, c) {
  const d = t.day, first = (r) => (r ? r[0] : t), op = int(24);
  if (d && op < 12) {
    if (d.phase === "morning") return R.takeDoor(t, rnd() < 0.3 ? null : pick(d.offer));
    if (d.phase === "counter") return rnd() < 0.1 ? R.askHint(t) : rnd() < 0.6 ? R.choose(t, pick(W.wished(W.wave(d)))) : R.go(t);
    if (d.phase === "road") return R.arrived(t);
    if (d.phase === "bake") return R.baked(t, rnd() < 0.5 ? null : { good: R.byHand(t), clean: rnd() < 0.5, line: [1, 2] });
    if (d.phase === "serve") { const [n] = R.serve(t); return first(R.closeWave(n)) === t ? n : R.closeWave(n)?.[0] ?? n; }
    return R.evening(t, c)[0];
  }
  const b = R.buildable(t, c.level), x = t.things.length ? pick(t.things) : null, y = t.box.length ? pick(t.box) : null;
  switch (op) {
    case 12: return R.onWin(t, "m3", c, ["tiramisu", "x"])[0];
    case 13: return R.onWin(t, "tower", c)[0];
    case 14: return first(R.buyHome(t, c.level, int(3)));
    case 15: return first(R.buy(t, pick(C.DECOR).id, c.level));
    case 16: return t.waiting.length ? first(R.unwrap(t, pick(t.waiting))) : t;
    case 17: return x ? first(P.toBox(t, x.id)) : t;
    case 18: { const s = y && P.freeSpot(t, y.kind); return s ? first(P.put(t, y.id, s.i, s.j, s.flip)) : t; }
    case 19: { const k = pick(["building", "plot", "storey"]), ref = k === "building" ? b.buildings[0]?.id : pick(k === "plot" ? b.plots : b.storeys), s = k === "building" && ref ? P.freeSpot(t, ref) : {}; return ref !== undefined && s ? first(R.chooseSite(t, { kind: k, ref, ...s }, c.level)) : t; }
    case 20: { const r = R.griffin({ ...t, griffin: "on" }, c); return r ? { ...r[0], griffin: t.griffin } : t; }
    case 21: return first(P.paint(t, Array.from({ length: 8 }, (_, m) => P.cellOf(10 + int(25), 12 + m)), int(4)));
    case 22: return pick([() => R.onPurchase(t, ["patyr"], c)[0], () => R.onGift(t, `g${int(1e9)}`, "norwegian-slice", "2027-01-02")[0], () => R.feast(t, c.level) ?? t, () => R.growGarden(t, int(t.homes.length)) ?? t, () => R.growYard(t, pick(G.YARDS), c.level) ?? t, () => first(R.openPresent(t)), () => R.takeBox(t)[0]])();
    default: return R.newDay(t, c);
  }
}
const sorted = (o) => JSON.stringify(o, (_, v) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort()) : v));
/** Anything in any order, levels won elsewhere, midnight, a clock put forward and back, a reload after every tenth step. */
function anyhow() {
  const bad = {}; let n = 0;
  for (let k = 0; k < (has("full") ? 400 : 50); k++) {
    let t = pick([S.shownTown, S.capTown, S.newcomer])(NOW), now = NOW, l = t.level;
    for (let j = 0; j < 300; j++, n++) {
      if (rnd() < 0.02) l += rnd() < 0.1 ? int(12) : 1;
      if (rnd() < 0.04) now += Math.floor((rnd() - 0.35) * 4 * DAY);
      const c = { now, level: l, hot: rnd() < 0.2, full: rnd() < 0.2, room: int(6) };
      if (rnd() < 0.1) t = R.settle(t, c)[0];
      t = anything(t, c);
      if (rnd() < 0.1) { const was = JSON.parse(JSON.stringify(t)); t = mend(JSON.parse(JSON.stringify(t)), now); if (sorted(t) !== sorted(was)) bad["a reload changes the town"] = 1; }
      const w = wrongWith(t); if (w) { bad[w] = (bad[w] ?? 0) + 1; break; }
    }
  }
  check("anything in any order, levels jumping, midnight, the clock put back, reloads: the town stays whole", !Object.keys(bad).length, Object.keys(bad).length ? JSON.stringify(bad) : `${n} steps`);
  const e = { ...S.shownTown(NOW + 40 * DAY), next: 0, nextFrom: R.dayKey(NOW + 40 * DAY), day: null };
  check("what was begun under a wrong clock does not wait for that date", R.settle(e, { now: NOW, level: 12 })[1].some((x) => x.t === "arrived"));
}
/** A field of the save is gone or nonsense: the town still opens, is whole, and a day in it can be finished. */
function broken() {
  const JUNK = [null, -1, 1e9, "", "mango", [], {}, true, 0.5], bad = {}; let n = 0;
  const roads = (o, at = [], out = []) => { if (o && typeof o === "object") for (const k of Object.keys(o)) { out.push([...at, k]); roads(o[k], [...at, k], out); } return out; };
  for (let k = 0; k < (has("full") ? 5000 : 500); k++, n++) {
    let t = pick([S.shownTown, S.capTown, S.newcomer])(NOW); const c = { now: NOW, level: t.level };
    for (let j = int(30); j > 0; j--) t = anything(t, c);
    const x = JSON.parse(JSON.stringify(t)), all = roads(x).filter((p) => p[0] !== "roads" || rnd() < 0.1), p = pick(rnd() < 0.5 ? all : all.filter((q) => q.length < 3)), o = p.slice(0, -1).reduce((a, q) => a[q], x), last = p[p.length - 1];
    if (["v", "things", "homes"].includes(p[0]) && p.length === 1) continue;
    if (rnd() < 0.3) { if (Array.isArray(o)) o.splice(last, 1); else delete o[last]; } else o[last] = pick(JUNK);
    try {
      let m = mend(x, NOW), w = m ? wrongWith(m) : "the town is lost";
      for (let j = 0; !w && j < 30; j++) { m = anything(R.settle(m, c)[0], c); w = wrongWith(m); }
      if (!w) m = play(m, c, "wild");
      if (w) bad[`${p.map((q) => (isNaN(q) ? q : "#")).join(".")}: ${w}`] = 1;
    } catch (e) { bad[`${p.map((q) => (isNaN(q) ? q : "#")).join(".")}: ${e.message}`] = 1; }
  }
  check("a broken save: the town opens, is whole and its day can be finished", !Object.keys(bad).length, Object.keys(bad).length ? JSON.stringify(bad) : `${n} broken saves`);
  const late = mend({ ...JSON.parse(JSON.stringify(S.shownTown(NOW))), level: 27 }, NOW);
  check("goods and houses drawn later reach a town that has passed their level", G.openGoods(27).every((g) => late.goods[g.id]?.made || late.homes.some((h) => h.likes.includes(g.id))) && C.READY.every((k) => k.lvl > 27 || [...late.things, ...late.box].some((x) => x.kind === k.id) || late.waiting.includes(k.id)));
}

/* ── how the players grow ── */
const T = { light: 1.5, take: 4, pick: { any: 5, faces: 7, crates: 10, swap: 14, best: 16 }, road: 1.6, stop: 1.8, hand: 4.6, oven: 1.8, serve: 0.9, between: 2.5, evening: 6 };
const seconds = (log, how, morning) => T.light + T.evening + (morning ? T.take : 0) + log.stops.reduce((a, s, i) => a + (T.road + T.stop * s) * (i > 2 ? 1.5 : 1), 0) + 3 * (T.hand + T.oven + T.between) + log.guests * (T.serve + T.pick[how] / 6);
const MIN = { m3: 1.5, tower: 0.4 }, WIN = { m3: 0.84, tower: 0.83 }; // a game in minutes and the share won: the repository's own bots
function one(mix, mins, on, days, need = [1, 7, 30, 90]) {
  let t = { ...S.newcomer(NOW), seed: "p" + int(1e9), griffin: "on" }, stars = 0, lastBuy = -9, tiles = 0, works = 0, ears = 0; const out = {}, news = [], bank = {};
  let t7 = t;
  for (let d = 0; d < days; d++) {
    const day = NOW + d * DAY; let fresh = 0;
    if (d % 12 === 4) { stars += 4; lastBuy = d; t = R.onPurchase(t, ["patyr"], { now: day, level: level(stars) })[0]; }
    const hot = d - lastBuy <= 1;
    if (on(d)) {
      const c = () => ({ now: day, level: level(stars), hot });
      let r = R.settle(t, c()); t = R.takeBox(r[0])[0]; fresh += r[1].length;
      const grow = (many) => { const u = R.levelUp(t, level(stars)); t = u[0]; fresh += u[1].filter((x) => x.t === "level").length; for (let k = 0; k < (many ? 30 : 1); k++) { const a = R.griffin(t, c()); if (!a) break; t = a[0]; fresh++; } if (many) for (let k = 0; k < 4; k++) { const s = R.shop(t, level(stars)), x = s.decor.filter((y) => y.can && !y.own)[0]; if (s.home || !x) break; t = R.buy(t, x.kind.id, level(stars))[0]; fresh++; } };
      const seq = [];
      for (const k in mix) { bank[k] = (bank[k] ?? 0) + mins * mix[k]; const cost = k === "day" ? 2 : MIN[k]; while (bank[k] >= cost) { bank[k] -= cost; seq.push(k); } }
      for (const k of W.shuffle(seq, rnd)) {
        if (k === "day") {
          const log = LOG(), how = rnd() < 0.35 * Math.exp(-d / 15) ? "faces" : rnd() < 0.5 ? "crates" : "swap", had = t.tokens;
          t = play(t, c(), how, log); stars += log.pay.stars; ears += log.pay.ears; tiles += t.tokens - had; fresh += log.did.filter((x) => ["built", "land", "storey"].includes(x.t)).length;
          bank.day -= seconds(log, how, level(stars) >= 8) / 60 + 0.3 - 2;
        } else {
          if (rnd() > WIN[k]) continue;
          const gold = (rnd() < 0.45 ? 3 : rnd() < 0.55 ? 2 : 1) * (hot ? 2 : 1), w = R.onWin(t, k, c(), ["tiramisu", "vatrushka"]);
          t = w[0]; stars += gold + w[1].stars; ears += M.power(level(stars)); tiles += w[1].tokens; fresh += w[2].filter((x) => ["built", "land", "storey"].includes(x.t)).length;
        }
        works++; grow(k === "day");
      }
      news.push(fresh);
    }
    if (need.includes(d + 1)) out[d + 1] = { level: level(stars), goods: G.openGoods(level(stars)).length, public: t.things.filter((x) => C.PUBLIC.some((k) => k.id === x.kind)).length, homes: t.homes.length, storeys: t.homes.reduce((a, h) => a + h.storey, 0), land: R.plotsWon(t), gardens: t.homes.reduce((a, h) => a + h.garden, 0), yards: Object.values(t.yards).reduce((a, b) => a + b, 0), tiles, works };
  }
  return { out, news, t };
}
function players(mix, mins, on, days) { return one(mix, mins, on, days); }
function measure(l, how, n = 200) {
  const a = []; let t = grown(l, int(1e9));
  for (let i = 0; i < n; i++) { if (i % 20 === 0) t = grown(l, int(1e9)); const log = LOG(); t = { ...play({ ...t, tokens: 300 }, { now: NOW + i * DAY, level: l }, how, log), day: null }; a.push({ net: log.in - log.out, share: log.out / log.in, suns: log.suns, sec: seconds(log, how, l >= 8), dreams: log.dreams / log.guests, trays: log.trays / 3 }); }
  return Object.fromEntries(Object.keys(a[0]).map((k) => [k, mean(a.map((x) => x[k]))]));
}
function tables() {
  for (const [top, st] of has("first") ? [[18, 1]] : [[30, 2]]) {
    release(top, st);
    console.log(`\nContent to level ${top}. Share of waves that leave once, by how one chooses (evening in brackets)`); line("level", "goods", "places", "anything", "most faces", "+ crates", "+ exchange", "best", "all dreams in one");
    for (const l of [1, 2, 3, 4, 5, 6, 8, 10, 12, 13, 15, 16, 18, 20, 24, 30]) { const q = share(l, 200); line(l, G.openGoods(l).length, C.placesAt(l), pct(q.any), `${pct(q.faces)} (${pct(q.late.faces)})`, pct(q.crates), `${pct(q.swap)} (${pct(q.late.swap)})`, pct(q.best), pct(q.dreams)); }
    console.log("\nA day at level 13"); line("how", "seconds", "suns", "stars a minute (suns only)", "tiles", "crates' share", "dreams", "trays");
    for (const how of ["any", "faces", "crates", "swap"]) { const a = measure(13, how); line(how, Math.round(a.sec), a.suns.toFixed(2), (Math.max(1, a.suns) / (a.sec / 60)).toFixed(2), Math.round(a.net), pct(a.share), pct(a.dreams), a.trays.toFixed(1)); }
    console.log("\nLevels, the town only, seven days of the town a real day"); line("level", "stars", "days of the town", "net a day", "earned", "home", "left", "minutes so far");
    let min = 0; for (let l = 1; l <= 30; l++) { const a = measure(l, "crates", 60), per = Math.max(1, a.suns) + (2 + 6) / 7, w = M.starsFor(l) / per, e = w * a.net; min += w * (a.sec / 60 + 0.3); line(l, M.starsFor(l), w.toFixed(1), Math.round(a.net), Math.round(e), C.homePrice(l), Math.round(e - C.homePrice(l)), Math.round(min)); }
    console.log("\nPlayers; purchases 4 000 every 12 days"); line("plays", "how much", "day", "level", "goods", "public", "homes", "storeys", "land", "gardens", "yards", "tiles");
    const res = {};
    for (const [who, mix] of [["match-3", { m3: 1 }], ["tower", { tower: 1 }], ["town", { day: 1 }], ["town + match-3", { day: 0.5, m3: 0.5 }], ["match-3 + tower", { m3: 0.5, tower: 0.5 }], ["all three", { day: 0.5, m3: 0.25, tower: 0.25 }]]) for (const [how, mins, on] of [["light", 6, (d) => [0, 2, 5].includes(d % 7)], ["daily", 15, () => true], ["hooked", 60, () => true]]) {
      const runs = Array.from({ length: how === "hooked" ? 1 : 3 }, () => one(mix, mins, on, how === "hooked" ? 30 : 90).out);
      for (const d of Object.keys(runs[0])) { const m = Object.fromEntries(Object.keys(runs[0][d]).map((k) => [k, mean(runs.map((x) => x[d][k]))])); res[`${who} ${how} ${d}`] = m; line(who, how, d, ...["level", "goods", "public", "homes", "storeys", "land", "gardens", "yards", "tiles"].map((k) => Math.round(m[k]))); }
    }
    console.log("\nLevel after 30 days"); line("", "match-3", "tower", "town", "town + match-3", "match-3 + tower", "all three");
    for (const how of ["light", "daily", "hooked"]) line(how, ...["match-3", "tower", "town", "town + match-3", "match-3 + tower", "all three"].map((w) => res[`${w} ${how} 30`].level.toFixed(1)));
  }
}
if (has("net")) {
  release(30, 2);
  const net = Array.from({ length: 30 }, (_, i) => Math.round(measure(i + 1, "crates", 300).net)), file = path.join(DIR, "town/catalog.ts");
  fs.writeFileSync(file, fs.readFileSync(file, "utf8").replace(/const NET = \[[^\]]*\]/, `const NET = [${net.join(", ")}]`)); console.log(net.join(" "));
} else if (has("tables")) tables();
else { checks(); process.exitCode = bad ? 1 : 0; }
