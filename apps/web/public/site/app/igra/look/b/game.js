// «Чистый стол»: five screens of the look, really moving. ?s=home|match|tower|win|gift ; ?still=1 stops everything for a picture.
"use strict";
const $ = (q, e = document) => e.querySelector(q), $$ = (q, e = document) => [...e.querySelectorAll(q)];
const Q = new URLSearchParams(location.search), STILL = Q.has("still"), body = document.body;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---------- press: pointerdown drives it (old Safari shows no :active on a quick tap); kept at least 80 ms ---------- */
const DO = {
  next: () => go(ears >= need ? "gift" : "home"),
  tasks: () => sheet("tasks"), settings: () => sheet("settings"), level: () => sheet("level"), close: () => shut(),
  sound: (b) => { sound.on = !sound.on; b.classList.toggle("off", !sound.on); sound.play("tap"); },
  hints: (b) => { hints = !hints; b.classList.toggle("off", !hints); },
  claim: (b) => claim(+b.dataset.i), more: () => { shut(); mv += 5; hud(); bump($("#mv")); rest(); }, leave: () => { shut(); go("home"); },
};
addEventListener("pointerdown", (e) => {
  if (!e.isPrimary) return;
  const b = e.target.closest("[data-p]"), veil = e.target.id === "veil";
  if (performance.now() < ready) return; // a second quick tap belongs to the screen that has just gone
  if (!b && !veil) return pet(e);
  const t0 = performance.now(), was = S;
  if (b) { b.classList.add("p"); sound.play("tap"); if (navigator.vibrate) navigator.vibrate(8); }
  const up = (u) => {
    removeEventListener("pointerup", up); removeEventListener("pointercancel", up);
    if (b) setTimeout(() => b.classList.remove("p"), Math.max(0, 80 - (performance.now() - t0)));
    if (u.type !== "pointerup" || S !== was) return;
    const on = document.elementFromPoint(u.clientX, u.clientY);
    if (veil) return on === e.target && body.dataset.sheet !== "lose" && shut();
    if (!b.contains(on)) return;
    // after touchend: only there an iPhone lets the sound in, so the very first press is heard too
    setTimeout(() => { if (S !== was) return; if (b.dataset.go) go(b.dataset.go); else if (b.dataset.do) DO[b.dataset.do](b); }, 0);
  };
  addEventListener("pointerup", up); addEventListener("pointercancel", up);
});
// Safari: no rubber band, no pinch, no zoom on a double tap
document.addEventListener("touchmove", (e) => e.preventDefault(), { passive: false });
for (const g of ["gesturestart", "dblclick", "contextmenu"]) document.addEventListener(g, (e) => e.preventDefault());
/** the cake on the counter answers a finger too: it hops and lands */
let petted = 0, ready = 0;
function pet(e) {
  if (S !== "home" || body.dataset.sheet || performance.now() - petted < 450) return;
  const q = $(".cake").getBoundingClientRect();
  if (e.clientX < q.left || e.clientX > q.right || e.clientY < q.top || e.clientY > q.bottom) return;
  petted = performance.now();
  $(".cake").animate([{ transform: "none" }, { transform: "scale(1.05,.93)", offset: 0.2 }, { transform: "translateY(-1.6em) scale(.98,1.03)", offset: 0.5, easing: "ease-in" }, { transform: "scale(1.05,.94)", offset: 0.76 }, { transform: "none" }], { duration: 430, easing: "ease-out" });
  setTimeout(() => sound.lay(0), 300);
}
const bump = (el) => el.animate([{ transform: "none" }, { transform: "scale(1.28)", offset: 0.35 }, { transform: "none" }], { duration: 240, easing: "ease-out" });

/* ---------- the road of the gift: the rim of the round window, from below and round ---------- */
const GIFTS = [{ n: "Королевский торт", i: "cake" }, { n: "Торт «Фрамбини»", i: "cake2" }], WIN = 12;
// need = the whole road, ears = won, shown = what has already flown in
let need = 48, ears = 36, shown = 36, level = +(Q.get("lvl") || 27), lstars = 6, gift0 = 0, hints = true;
for (const [q, r] of [[".d", 157], [".e", 152.6], [".f", 160], [".run", 157]]) $(q).setAttribute("d", `M0 ${r}A${r} ${r} 0 1 1 .01 ${r}`), ($(q).len = 2 * Math.PI * r);
$(".marks").innerHTML = [1, 2, 3, 4, 5].map((i) => { const a = (i * Math.PI) / 3; return `<circle r="2.7" cx="${-157 * Math.sin(a)}" cy="${157 * Math.cos(a)}"/>`; }).join("");
function road(n) {
  shown = n;
  const k = Math.min(1, n / need), a = k * 2 * Math.PI;
  for (const q of [".d", ".e", ".f"]) { const L = $(q).len; $(q).style.strokeDasharray = `${L} ${L + 40}`; $(q).style.strokeDashoffset = L * (1 - k) + (k ? 0 : 20); }
  $(".head").setAttribute("transform", `translate(${-157 * Math.sin(a)} ${157 * Math.cos(a)})`);
  $(".n").textContent = Math.max(0, Math.ceil(need - n));
}
function dress() {
  $$(".th").forEach((t) => t.classList.toggle("no", +t.dataset.from > level));
  $$(".lvn").forEach((b) => { b.textContent = level; }); const g = GIFTS[gift0], im = $(".cake img");
  $$("h1").forEach((h) => { h.textContent = g.n; }); if (!im.src.endsWith(`/${g.i}.webp`)) im.src = `img/${g.i}.webp`;
}

/* ---------- three small sheets and «Ещё чуть-чуть» ---------- */
const TASKS = [{ t: "Зайти сегодня", i: "ear", done: true }, { t: "Три в ряд", i: "emb0" }, { t: "Башня", i: "emb1" }], GIVE = 4;
function sheet(n) {
  if (n === "tasks") $("#rows").innerHTML = TASKS.map((t, i) => `<div class="row"><img src="img/${t.i}.webp" alt=""><b>${i ? `<small>Победа</small>` : ""}${t.t}</b>${t.got ? '<svg class="ok" viewBox="0 0 48 48"><path d="M10 25l10 10 19-22"/></svg>' : t.done ? `<button class="btn g s" data-p data-do="claim" data-i="${i}"><i><span>+${GIVE}</span><img src="img/ear.webp" alt=""></i></button>` : `<em>0/1</em>`}</div>`).join("");
  if (n === "level") { $("#lvbar i").style.transform = `scaleX(${lstars / 12})`; $("#lvn").textContent = `${lstars}/12`; $$("#grow>div").forEach((d) => d.classList.toggle("no", +d.dataset.from > level)); }
  body.dataset.sheet = n; $(`#sh-${n}`).animate([{ transform: "scale(.82)" }, { transform: "scale(1.02)", offset: 0.65 }, { transform: "none" }], { duration: 260, easing: "ease-out" });
}
const shut = () => { delete body.dataset.sheet; };
const badge = () => { const n = TASKS.filter((t) => t.done && !t.got).length, e = $("#badge"); e.textContent = n; e.style.visibility = n ? "" : "hidden"; };
function claim(i) {
  if (TASKS[i].got) return;
  TASKS[i].got = true; badge(); shut(); const a = $("#tasksb"), t = ++turnNo;
  award(a, GIVE, () => { if (t === turnNo && S === "home" && ears >= need) setTimeout(() => t === turnNo && S === "home" && go("gift"), 850); });
}
/** ears won: counted at once, seen as they fly in */
function award(from, n, done) {
  ears = Math.min(need, ears + n); bring(from, Math.min(8, n), done);
}
function bring(from, k, done) {
  const s0 = shown, q = $(".ring").getBoundingClientRect(), R = (q.width / 340) * 157, cx = q.left + q.width / 2, cy = q.top + q.height / 2, tall = innerHeight > innerWidth; let i = 0;
  fly(from, k, {
    // each goes to where the bead will be when it arrives; from below they come round the outside of the ring, never across the words
    to: (n) => { const a = (Math.min(need, s0 + ((ears - s0) * n) / k) / need) * 2 * Math.PI; return [cx - R * Math.sin(a), cy + R * Math.cos(a)]; },
    via: (x0, y0, x1, y1) => (y0 < y1 ? [(x0 + x1) / 2, y0 - 20] : x1 < cx - R * 0.2 ? [cx - R * (tall ? 1.3 : 0.9), tall ? y0 - 10 : cy + R * 1.5] : tall ? [[x0 + 6, y0 - R * 0.75], [cx + R * 1.55, y0 - R * 0.55]] : [Math.max(cx + R * 1.1, (x0 + x1) / 2), y0 + 14]),
    each: () => { i++; road(s0 + ((ears - s0) * i) / k); sound.play("goal", 0.5, 1); if (i === k) { if (ears >= need) full(); if (done) done(); } },
  });
}
/** the ring has closed: light runs round it once and the cake hops */
function full() {
  const L = $(".run").len, a = L * 0.16; $(".run").style.strokeDasharray = `${a} ${L * 2}`;
  $(".run").animate([{ strokeDashoffset: a, opacity: 1 }, { strokeDashoffset: -L * 0.86, opacity: 1, offset: 0.9 }, { strokeDashoffset: -L, opacity: 0 }], { duration: 620, easing: "cubic-bezier(.45,0,.4,1)" });
  hop(330, "-1.8em"); setTimeout(() => sound.play("land", 0.6), 330 + 300);
}
const hop = (delay, up, ms = 460) => $(".cake").animate([{ transform: "none" }, { transform: "scale(1.06,.91)", offset: 0.2 }, { transform: `translateY(${up}) scale(.97,1.04)`, offset: 0.48, easing: "ease-in" }, { transform: "scale(1.07,.91)", offset: 0.72 }, { transform: "scale(.99,1.02)", offset: 0.87 }, { transform: "none" }], { duration: ms, delay, easing: "ease-out" });

/* ---------- drawn words: an arch, a fat raspberry edge with a lip, cream running into gold ---------- */
$$("[data-t]").forEach((el, i) => {
  const t = el.dataset.t, w = t.length * 50 + 60, W = Math.max(440, w), f = 84, T = (y, a) => `<text text-anchor="middle" font-size="${f}" font-weight="900" font-family="Nunito" transform="translate(0 ${y})" ${a}><textPath href="#tp${i}" startOffset="50%">${t}</textPath></text>`;
  el.innerHTML = `<svg viewBox="0 0 ${W} 138"><defs><path id="tp${i}" d="M10 118Q${W / 2} 72 ${W - 10} 118"/><linearGradient id="tg${i}" gradientUnits="userSpaceOnUse" x1="0" y1="34" x2="0" y2="116"><stop offset="0" stop-color="#fffef2"/><stop offset=".48" stop-color="#fff0a8"/><stop offset=".56" stop-color="#ffd84a"/><stop offset="1" stop-color="#ffb01c"/></linearGradient></defs>` +
    T(9, 'fill="#5f0722" stroke="#5f0722" stroke-width="25" stroke-linejoin="round"') + T(0, 'fill="#c51648" stroke="#c51648" stroke-width="25" stroke-linejoin="round"') + T(4, 'fill="#8a0c30" stroke="#8a0c30" stroke-width="6" stroke-linejoin="round"') + T(0, `fill="url(#tg${i})"`) + "</svg>";
});

/* ---------- screens: the place stays, the camera and the cake move, nothing ever goes empty ---------- */
let S = "", turnNo = 0; // turnNo: whatever was begun before the last change of screen stops by itself
function go(s) {
  const from = S; if (s === from) return;
  settle(); S = s; turnNo++; want = null; ready = performance.now() + (STILL || !from ? 0 : s === "gift" ? 950 : s === "win" ? 700 : from === "gift" ? 800 : 350); shut(); $$(".flying").forEach((e) => e.remove()); clearTimeout(idle); tool = sel = drag = null; $$(".sel").forEach((x) => x.classList.remove("sel"));
  let up = false;
  if (s === "match") match();
  if (s === "tower") tower();
  if (s === "home") {
    if (lstars >= 12) { lstars -= 12; level++; up = true; }
    // the gift is taken: the next one is put on the counter only when the won one has flown away
    if (from === "gift") pending = () => { gift0 = 1 - gift0; ears = 0; need = 24; road(0); dress(); badge(); };
    else { road(ears); dress(); badge(); }
  }
  $("#stage").style.setProperty("--up", "0px"); body.dataset.s = s;
  if (from && s !== "win" && s !== "gift") sound.whoosh();
  if (s === "win") win(from);
  if (s === "gift") gift(from);
  if (from === "gift") take();
  if (up) { const t = turnNo; setTimeout(() => { if (t !== turnNo) return; bump($(".lvl")); sound.play("star3", 0.7); }, from === "gift" ? 1000 : 480); }
  setTimeout(() => { if (S !== "match") $("#field").textContent = ""; if (S !== "tower") { $("#pile").textContent = ""; $("#lift").textContent = ""; } }, 300);
}
let pending = null;
function settle() { const f = pending; pending = null; if (f) { $(".cake").getAnimations().forEach((a) => a.cancel()); f(); } }
/** the won cake crouches, flies up and away; the next one drops on the empty stand */
async function take() {
  if (STILL) return settle();
  const t = turnNo, c = $(".cake"), n = $("#home .name");
  n.animate([{ opacity: 0, transform: "scale(.9)" }, { opacity: 0, transform: "scale(.9)", offset: 0.8 }, { opacity: 1, transform: "scale(1.03)", offset: 0.93 }, { opacity: 1, transform: "none" }], { duration: 1050 });
  $(".under").animate([{ opacity: 1 }, { opacity: 0.12, offset: 0.4 }, { opacity: 0.12, offset: 0.7 }, { opacity: 1 }], { duration: 780 });
  await c.animate([{ transform: "none" }, { transform: "scale(1.07,.88)", offset: 0.26, easing: "cubic-bezier(.5,0,.9,.6)" }, { transform: "translateY(-48em) scale(.8) rotate(-7deg)" }], { duration: 430, easing: "ease-out", fill: "forwards" }).finished.catch(() => {});
  if (t !== turnNo) return;
  settle(); c.style.visibility = "hidden"; const im = $(".cake img"); if (im.decode) await im.decode().catch(() => {}); c.style.visibility = ""; if (t !== turnNo) return;
  c.animate([{ transform: "translateY(-46em)", easing: "cubic-bezier(.5,.05,.85,.7)" }, { transform: "none", offset: 0.5 }, { transform: "scale(1.08,.88)", offset: 0.64 }, { transform: "scale(.98,1.03)", offset: 0.82 }, { transform: "none" }], { duration: 560, easing: "ease-out" });
  setTimeout(() => t === turnNo && sound.lay(0), 270);
}
/** a button comes when it may be pressed, not before */
const appear = (el, delay) => el.animate([{ transform: "scale(.7)", opacity: 0 }, { transform: "scale(1.05)", opacity: 1, offset: 0.6 }, { transform: "none", opacity: 1 }], { duration: 260, delay, easing: "ease-out", fill: "backwards" });
const word = (el, delay = 0) => el.animate([{ transform: "scale(.5)", opacity: 0 }, { transform: "scale(1.06)", opacity: 1, offset: 0.6 }, { transform: "none" }], { duration: 300, delay, easing: "ease-out", fill: "backwards" });
async function win(from) {
  if (STILL || !from) return road(ears);
  const t = turnNo; lstars += 3; ears = Math.min(need, ears + WIN); road(shown); const k = TASKS[from === "match" ? 1 : 2]; k.done = true;
  word($("#win .title")); appear($("#win .btn"), 680); sound.end(3, 0.24);
  $$(".stars img").forEach((i, n) => i.animate([{ transform: "scale(1.7) rotate(30deg)", opacity: 0 }, { transform: `scale(1.2) rotate(${[2, 8, 18][n]}deg)`, opacity: 1, offset: 0.35 }, { transform: `rotate(${[-12, 0, 12][n]}deg)`, opacity: 1 }], { duration: 320, delay: 90 + n * 220, easing: "cubic-bezier(.3,1.5,.5,1)", fill: "backwards" }));
  await wait(1000); if (t === turnNo) { bump($(".chip.big img")); bring($(".chip.big img"), 8); }
}
async function gift(from) {
  ears = need; road(need);
  if (STILL) return confetti(40);
  { const n = new Image(); n.src = `img/${GIFTS[1 - gift0].i}.webp`; if (n.decode) n.decode().catch(() => {}); KEEP.push(n); }
  const t = turnNo, q = from ? 200 : 60; // a short hush while the evening falls, then everything at once: the hop, the light, the paper from behind the cake
  word($("#gift .title"), q + 110); word($("#gift .name"), q + 420); appear($("#gift .btn"), 920);
  hop(q, "-3em", 640); $(".glow").animate([{ transform: "scale(.5)", opacity: 0 }, { transform: "scale(1.15)", opacity: 0.85, offset: 0.35 }, { transform: "scale(1)", opacity: 0.28 }], { duration: 1000, delay: q + 110, easing: "ease-out", fill: "backwards" });
  sound.tune("big", (q + 90) / 1000); await wait(q + 130); if (t !== turnNo) return;
  const r = $(".ring").getBoundingClientRect(); shower(90, r.left + r.width / 2, r.top + r.height / 2, r.width * 0.46, Math.min(innerHeight, 900) * 1.05);
  await wait(330); if (t === turnNo) sound.play("land", 0.5);
}
/** What was won flies along an arc to where it is kept. */
function fly(a, n, { to, via, each, src = "ear", size = 44, gap = 60, late = 0, ease = "cubic-bezier(.4,0,.6,1)" }) {
  const p = a.getBoundingClientRect(), x0 = p.left + p.width / 2, y0 = p.top + p.height / 2;
  for (let i = 0; i < n; i++) {
    const e = new Image(), [x1, y1] = to(i), v = via(x0, y0, x1, y1), pts = [[x0, y0], ...(Array.isArray(v[0]) ? v : [v]), [x1, y1]]; e.src = `img/${src}.webp`; e.className = "flying";
    e.style.cssText = `left:${-size / 2}px;top:${-size / 2}px;height:${size}px`; body.append(e);
    e.animate([...Array(11)].map((_, k) => { const t = k / 10; let q = pts; while (q.length > 1) q = q.slice(1).map((b, n) => [q[n][0] + (b[0] - q[n][0]) * t, q[n][1] + (b[1] - q[n][1]) * t]); return { transform: `translate(${q[0][0]}px,${q[0][1]}px) scale(${1 - 0.45 * t})` }; }),
      { duration: 520, delay: late + i * gap, easing: ease, fill: late + i * gap ? "both" : "forwards" }).onfinish = () => { if (!e.isConnected) return; e.remove(); each(); };
    if (i * gap) { e.style.opacity = 0; setTimeout(() => { e.style.opacity = 1; }, late + i * gap); } // they leave one by one, not as a heap
  }
}

/* ---------- confetti on one canvas ---------- */
const fx = $("#fx"), G = fx.getContext("2d");
let bits = [], CW = 0, CH = 0, raining = false;
const PAPER = ["#ff4f78", "#ffc21f", "#63c916", "#2aa7ea", "#ffffff", "#ffe27a"];
function sheetOf() {
  const D = Math.min(innerWidth > 700 ? 1.25 : 1.5, devicePixelRatio || 1);
  CW = innerWidth; CH = innerHeight; fx.width = CW * D; fx.height = CH * D; G.setTransform(D, 0, 0, D, 0, 0);
}
function paint() {
  G.clearRect(0, 0, CW, CH);
  for (const b of bits) {
    G.save(); G.translate(b.x, b.y); G.rotate(b.a); G.scale(1, 0.35 + 0.65 * Math.abs(Math.cos(b.a * 1.7))); G.fillStyle = b.c;
    if (b.q < 0.35) { G.beginPath(); G.arc(0, 0, b.s * 0.6, 0, 7); G.fill(); } else { G.beginPath(); if (G.roundRect) G.roundRect(-b.s, -b.s * 0.5, b.s * 2, b.s, b.s * 0.35); else G.rect(-b.s, -b.s * 0.5, b.s * 2, b.s); G.fill(); }
    G.restore();
  }
}
/** paper bursts from behind a round thing both ways, goes up, then flutters down */
function shower(n, x, y, r, power) {
  if (!raining) { bits = []; sheetOf(); }
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (i / (n - 1) - 0.5) * 3.9 + (Math.random() - 0.5) * 0.3, v = power * (0.55 + Math.random() * 0.75);
    const u = r * (0.9 + Math.random() * 0.25); bits.push({ x: x + Math.cos(a) * u, y: y + Math.sin(a) * u, vx: Math.cos(a) * v * 0.95, vy: Math.sin(a) * v * 0.8 - power * 0.35, s: (5 + Math.random() * 6) * (CW > 600 ? 1.5 : 1), a: Math.random() * 6, v: 150 + Math.random() * 190, w: 3 + Math.random() * 6, c: PAPER[i % 6], q: Math.random() });
  }
  if (raining) return;
  raining = true; let t = performance.now(), d; const no = S;
  const draw = (now) => {
    d = Math.min(0.04, Math.max(0, (now - t) / 1000)); t = now; const k = Math.exp(-2.3 * d);
    for (const b of bits) { b.vx *= k; b.vy = b.vy < 0 ? b.vy * k + power * 1.5 * d : Math.min(b.v, b.vy + power * 1.5 * d); b.x += (b.vx + Math.sin(b.a) * 18) * d; b.y += b.vy * d; b.a += b.w * d; }
    bits = bits.filter((b) => b.y < CH + 20);
    if (bits.length && S === no) { paint(); requestAnimationFrame(draw); } else { G.clearRect(0, 0, CW, CH); bits = []; raining = false; }
  };
  draw(t);
}
/** paper hanging in the air, for a still picture only */
function confetti(n) {
  sheetOf(); let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  bits = [...Array(n * 2)].map((_, i) => ({ x: (i + rnd()) * (CW / n / 2), y: rnd() * CH * 0.62, s: (5 + rnd() * 6) * (CW > 600 ? 1.5 : 1), a: rnd() * 6, c: PAPER[i % 6], q: rnd() }));
  bits = bits.filter((b) => !$$("#gift .title,#gift .name>*,#gift .btn,.cake,.stand").some((e) => { const q = e.getBoundingClientRect(), m = 26; return b.x > q.left - m && b.x < q.right + m && b.y > q.top - m && b.y < q.bottom + m; }) && b.y > 14);
  paint();
}

/* ---------- «Три в ряд»: a small honest board, enough to feel it ---------- */
const COLS = 7, ROWS = 8, SRC = ["p0", "p1", "p2", "p3", "p4"], X = -1;
const START = ["4402214", "0323133", "3431214", "4r12121", "04202d2", "0204342", "xx100xx", "xx313xx"]; // 18 possible moves
let grid, F = $("#field"), busy = true, mv, goal, seen, flying = 0, CELL = 50, idle = 0, sel = null, drag = null, tool = null, want = null, played = 0;
const put = (t, ms, ease) => {
  const to = `translate(${t.c * 100}%,${t.r * 100}%)`, from = t.e.style.transform; t.e.style.transform = to;
  if (ms) t.e.animate([{ transform: from }, { transform: to }], { duration: ms, easing: ease });
};
function tile(k, r, c) {
  const e = document.createElement("div"), im = new Image(); e.className = "t"; im.decoding = "sync"; im.src = `img/t-${k === X ? "choc" : k === 8 ? "rocket" : k === 9 ? "donut" : SRC[k]}.webp`; im.alt = "";
  e.append(im); F.append(e); const t = { k, r, c, e, im }; put(t); return t;
}
const size = () => { CELL = F.clientWidth / COLS || CELL; };
// where the chocolate lies in the later games: never the same twice running
const LIE = [["..xxx..", "..xxx.."], ["x......", "xx.....", "xxx...."], [".......", "xxxxxxx"], ["......x", ".....xx", "....xxx"], ["x.....x", "xx...xx"], ["...x...", "..xxx..", ".xxxxx."], ["xx...xx", "xx...xx"]];
function begin() {
  if (STILL || !played++) return START;
  const lie = LIE[(played - 2) % LIE.length], any = (n) => (Math.random() * n) | 0;
  for (let n = 0; n < 400; n++) {
    const g = [...Array(ROWS)].map((_, r) => [...Array(COLS)].map((_, c) => (lie[r - ROWS + lie.length] || "")[c] === "x" ? "x" : String(any(5))));
    const a = any(COLS), b = (a + 2 + any(3)) % COLS; g[1 + any(4)][a] = "r"; g[1 + any(4)][b] = "d";
    grid = g.map((row, r) => row.map((ch, c) => ({ k: ch === "x" ? X : ch === "r" ? 8 : ch === "d" ? 9 : +ch, r, c })));
    if (lines().size || g.flat().filter((q) => q === "0").length < 7) continue;
    let m = 0; for (const t of all()) for (const [y, x] of [[0, 1], [1, 0]]) { const q = grid[t.r + y] && grid[t.r + y][t.c + x]; if (!q || t.k < 0 || q.k < 0 || t.k > 4 || q.k > 4) continue; turn(t, q); if (lines().size) m++; turn(t, q); }
    if (m >= 14) return g.map((x) => x.join(""));
  }
  return START;
}
function match() {
  const from = begin(); F.textContent = ""; busy = false; mv = 18; goal = [7, 6]; seen = [7, 6]; flying = 0; hud(); size();
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const e = document.createElement("i"); e.className = "c" + ((r + c) % 2 ? " d" : ""); e.style.cssText = `left:calc(var(--c)*${c} + .75px);top:calc(var(--c)*${r} + .75px)`; F.append(e);
  }
  grid = from.map((row, r) => [...row].map((ch, c) => tile(ch === "x" ? X : ch === "r" ? 8 : ch === "d" ? 9 : +ch, r, c)));
  $$("[data-help]").forEach((b) => { b.querySelector("em").textContent = b.dataset.n; b.classList.remove("none"); }); think();
}
const hud = () => { $("#mv").textContent = mv; $("#g0").textContent = Math.max(0, seen[0]); $("#g1").textContent = Math.max(0, seen[1]); $$("#match .gl").forEach((g, i) => g.classList.toggle("ok", seen[i] <= 0)); };
const at2 = (e) => { const b = F.getBoundingClientRect(); return { c: Math.floor((e.clientX - b.left) / CELL), r: Math.floor((e.clientY - b.top) / CELL), x: e.clientX, y: e.clientY }; };
const pick = (t) => { if (sel) sel.e.classList.remove("s"); sel = t; if (t) t.e.classList.add("s"); };
const shake = (t) => { t.im.animate([0, -7, 6, -4, 0].map((x) => ({ transform: `translateX(${x}%)` })), { duration: 220 }); sound.play("nope", 0.7); };
/* the board is never deaf: what the finger does while pieces still fall is kept and done the moment they rest */
const near4 = (a, b) => Math.abs(a.r - b.r) + Math.abs(a.c - b.c) === 1, here = (t) => grid[t.r] && grid[t.r][t.c] === t;
function rest() {
  busy = false; think(); const w = want; want = null;
  if (!w || performance.now() - w.t > 900 || S !== "match" || body.dataset.sheet || !here(w.q) || w.q.r !== w.r || w.q.c !== w.c) return;
  if (w.help) { if (tool) help(w.q); } else if (w.d) swipe(w.q, w.d); else touch(w.q);
}
const keep = (q, more) => { want = { q, r: q.r, c: q.c, t: performance.now(), ...more }; };
function swipe(a, [y, x]) {
  pick(null); const b = grid[a.r + y] && grid[a.r + y][a.c + x]; if (!here(a) || !b) return;
  if (b.k === X) return shake(a); move(a, b);
}
// a tap fires a rocket or a donut; two taps on neighbours swap them
function touch(t) {
  const a = sel; pick(null);
  if (a && a !== t && here(a) && near4(a, t)) return move(a, t);
  if (t.k > 4) return fire(t);
  if (a !== t) pick(t);
}
F.addEventListener("pointerdown", (e) => {
  if (!e.isPrimary || S !== "match") return;
  const p = at2(e), t = grid[p.r] && grid[p.r][p.c]; if (!t) return;
  if (!busy) think();
  if (tool) return busy ? keep(t, { help: true }) : help(t);
  if (t.k === X) { if (!busy) { pick(null); shake(t); } return; }
  drag = p; p.q = t; if (!busy && sel !== t) sound.play("tap", 0.5);
  if (!t.im.getAnimations().length) t.im.animate([{ transform: "none" }, { transform: "scale(.9)", offset: 0.4 }, { transform: "none" }], { duration: 170, easing: "ease-out" });
});
addEventListener("pointermove", (e) => {
  if (!drag || !e.isPrimary) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (Math.hypot(dx, dy) < CELL * 0.35) return;
  const d = Math.abs(dx) > Math.abs(dy) ? [0, Math.sign(dx)] : [Math.sign(dy), 0], t = drag.q; drag = null; if (!here(t)) return;
  if (busy) keep(t, { d }); else swipe(t, d);
});
addEventListener("pointercancel", () => { drag = null; });
addEventListener("pointerup", (e) => {
  if (!e.isPrimary || !drag) return;
  const t = drag.q; drag = null; if (S !== "match" || !here(t)) return;
  if (!busy) return touch(t);
  if (want && !want.d && !want.help && near4(want.q, t)) keep(want.q, { d: [t.r - want.q.r, t.c - want.q.c] }); else keep(t, {});
});
/* the three helpers: pick one, then a cell. The rolling pin takes one, the rocket a row, the bomb three by three */
$$("[data-help]").forEach((b) => b.addEventListener("pointerdown", () => {
  if (performance.now() < ready) return;
  if (b.querySelector("em").textContent === "0") return sound.play("nope", 0.7);
  const on = tool !== b; $$(".sel").forEach((x) => x.classList.remove("sel")); pick(null); tool = on ? b : null; if (on) b.classList.add("sel");
}));
const all = () => grid.flat().filter(Boolean);
const around = (t, kind) => all().filter((q) => (kind === "pin" ? q === t : kind === "rocket" ? q.r === t.r : Math.abs(q.r - t.r) < 2 && Math.abs(q.c - t.c) < 2));
/** something happens a little later, if the board is still the same one */
const later = (ms, f) => { const no = turnNo; if (ms <= 0) f(); else setTimeout(() => no === turnNo && f(), ms); };
/** a helper's own picture does the work over the cell */
function prop(src, t, frames, ms, z = 1.3) {
  const e = new Image(); e.src = `img/${src}.webp`; e.className = "prop"; e.style.cssText = `left:${(t.c + 0.5 - z / 2) * CELL}px;top:${(t.r + 0.5 - z / 2) * CELL}px;width:${z * CELL}px;height:${z * CELL}px`; F.append(e);
  e.animate(frames, { duration: ms, fill: "forwards" }).onfinish = () => e.remove();
}
function help(t) {
  const b = tool, n = b.querySelector("em"), k = b.dataset.help, hit = around(t, k); tool = null; b.classList.remove("sel"); n.textContent = +n.textContent - 1; if (n.textContent === "0") b.classList.add("none");
  if (k === "rocket") { beam(t); hit.forEach((q) => { q.at = Math.abs(q.c - t.c) * STEP; q.fast = true; }); }
  if (k === "pin") { prop("pin", t, [{ transform: "translate(30%,-34%) rotate(28deg)", opacity: 0 }, { transform: "translate(34%,-44%) rotate(38deg)", opacity: 1, offset: 0.35, easing: "ease-in" }, { transform: "rotate(-14deg)", opacity: 1, offset: 0.7 }, { transform: "rotate(-14deg)", opacity: 0 }], 260); hit.forEach((q) => { q.at = 175; }); sound.play("crate", 0.8, 1, 0.16); }
  if (k === "bomb") { // it swells, goes off, and the nearest fly first
    const T = 210; prop("bomb", t, [{ transform: "scale(.5)", opacity: 0 }, { transform: "scale(1)", opacity: 1, offset: 0.35 }, { transform: "scale(.94)", opacity: 1, offset: 0.55, easing: "ease-in" }, { transform: "scale(1.35)", opacity: 1 }], T, 1.15); sound.play("bomb", 1, 1, T / 1000 - 0.02); later(T, () => boom(t));
    hit.forEach((q) => { const y = q.r - t.r, x = q.c - t.c; q.at = T + Math.hypot(x, y) * 34; q.push = [x * 46, y * 46]; });
  }
  burst(new Set(hit));
}
function fire(t) { mv--; hud(); const hit = new Set(); blow(t, hit); burst(hit); }
const STEP = 38; // the rocket needs so many ms for a cell
/** what a power-up takes and when it reaches each piece; whatever power-up it touches goes off when it is reached */
function blow(t, hit, k0, at = 0) {
  if (t.gone) return; t.gone = true;
  const add = (q, d) => { if (hit.has(q)) q.at = Math.min(q.at || 0, d); else { q.at = d; hit.add(q); } };
  add(t, at); at = t.at || 0;
  if (t.k === 8) { t.flown = true; later(at, () => beam(t)); around(t, "rocket").forEach((q) => { const d = at + Math.abs(q.c - t.c) * STEP; if (q.k > 4 && !q.gone) blow(q, hit, undefined, d); else if (q !== t) { add(q, d); q.fast = true; } }); return; }
  // the ring spins and sends a light to every piece of one kind; each bursts when its light comes
  const near = all().filter((q) => q.k >= 0 && q.k < 5), k = k0 === undefined ? (near.length ? near[(Math.random() * near.length) | 0].k : 0) : k0;
  const mine = near.filter((q) => q.k === k && !hit.has(q)).sort((a, b) => Math.hypot(a.r - t.r, a.c - t.c) - Math.hypot(b.r - t.r, b.c - t.c)), long = 200 + mine.length * 35, { r, c } = t;
  later(at, () => { sound.play("zap"); t.e.style.zIndex = 5; t.im.animate([{ transform: "none" }, { transform: "scale(1.3) rotate(160deg)", offset: 0.3 }, { transform: "scale(1.25) rotate(560deg)" }], { duration: long + 40, easing: "cubic-bezier(.3,.2,.7,1)" }); });
  mine.forEach((q, i) => { const d = at + 160 + i * 35; later(d, () => light(r, c, q)); add(q, d + 200); }); t.at = at + long;
}
function light(r, c, q) {
  const e = document.createElement("i"), s = CELL, x0 = c * s, y0 = r * s, x1 = q.c * s, y1 = q.r * s, mx = (x0 + x1) / 2 + (y1 - y0) * 0.18, my = (y0 + y1) / 2 - (x1 - x0) * 0.18; e.className = "light"; F.append(e);
  e.animate([0, 0.25, 0.5, 0.75, 1].map((t) => { const u = 1 - t; return { transform: `translate(${u * u * x0 + 2 * u * t * mx + t * t * x1}px,${u * u * y0 + 2 * u * t * my + t * t * y1}px) scale(${0.6 + t * 0.5})` }; }), { duration: 200, easing: "cubic-bezier(.4,0,.8,.8)" }).onfinish = () => e.remove();
}
function boom(t) {
  const at = `translate(${t.c * 100}%,${t.r * 100}%)`;
  for (const [cls, to, ms] of [["boom", 3.3, 300], ["boom ringy", 3.6, 260]]) { const e = document.createElement("i"); e.className = cls; F.append(e);
    e.animate([{ transform: at + " scale(.5)", opacity: 1 }, { transform: at + ` scale(${to * 0.9})`, opacity: 1, offset: 0.55 }, { transform: at + ` scale(${to})`, opacity: 0 }], { duration: ms, easing: "cubic-bezier(.1,.7,.3,1)" }).onfinish = () => e.remove(); }
  $(".frame").animate([[0, 0], [4, 2], [-4, -2], [3, -1], [-2, 1], [0, 0]].map(([x, y]) => ({ transform: `translate(calc(-50% + ${x}px),${y}px)` })), { duration: 190 });
}
/** the rocket really flies along its row, both ways, evenly; every piece goes when it is reached */
function beam(t) {
  sound.play("rocket", 0.8);
  for (const d of [-1, 1]) { const e = document.createElement("div"), y = t.r * 100, x = t.c * 100, n = (d < 0 ? t.c : COLS - 1 - t.c) + 2.6; e.className = "beam"; e.innerHTML = `<i style="transform:scaleX(${d})"></i><img src="img/t-rocket.webp" alt="" style="transform:rotate(${d > 0 ? 45 : -135}deg)">`; F.append(e);
    e.animate([{ transform: `translate(${x}%,${y}%)` }, { transform: `translate(${x + d * n * 100}%,${y}%)` }], { duration: n * STEP }).onfinish = () => e.remove(); }
}
const turn = (a, b) => { [a.r, b.r] = [b.r, a.r]; [a.c, b.c] = [b.c, a.c]; grid[a.r][a.c] = a; grid[b.r][b.c] = b; };
function lines() {
  const out = new Set();
  const run = (g) => { let s = 0; for (let i = 1; i <= g.length; i++) if (i === g.length || !g[i] || !g[s] || g[i].k !== g[s].k || g[i].k > 4 || g[i].k < 0) { if (i - s > 2 && g[s]) for (let j = s; j < i; j++) out.add(g[j]); s = i; } };
  for (let r = 0; r < ROWS; r++) run(grid[r]);
  for (let c = 0; c < COLS; c++) run(grid.map((x) => x[c]));
  return out;
}
/** the best swap that is on the board, or nothing */
function possible() {
  let best = null, top = 0;
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) for (const [y, x] of [[0, 1], [1, 0]]) {
    const a = grid[r][c], b = grid[r + y] && grid[r + y][c + x]; if (!a || !b || a.k < 0 || b.k < 0 || a.k > 4 || b.k > 4) continue;
    turn(a, b); const h = [...lines()]; turn(a, b); if (!h.length) continue;
    const v = h.length + 4 * h.filter((t) => t.k === 0 && goal[0] > 0).length + (goal[1] > 0 ? 3 * h.filter((t) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([p, q]) => { const z = grid[t.r + p] && grid[t.r + p][t.c + q]; return z && z.k === X; })).length : 0);
    if (v > top) { top = v; best = [a, b]; }
  }
  return best;
}
/** nobody is left without a move: after a while the board shows one, and mixes itself when there is none */
function think() {
  clearTimeout(idle); if (STILL || S !== "match") return;
  idle = setTimeout(() => {
    if (busy || S !== "match" || !hints || tool || sel) return think();
    const m = possible(), p = m || all().filter((t) => t.k > 4).slice(0, 1);
    p.forEach((t, i) => { const o = m ? p[1 - i] : t, x = (o.c - t.c) * 11, y = (o.r - t.r) * 11; t.im.animate([{ transform: "none" }, { transform: `translate(${x}%,${y}%) scale(1.06)`, offset: 0.25 }, { transform: "none", offset: 0.5 }, { transform: `translate(${x}%,${y}%) scale(1.06)`, offset: 0.75 }, { transform: "none" }], { duration: 900, easing: "ease-in-out" }); });
    think();
  }, 4500);
}
async function mix() {
  const t = all().filter((q) => q.k >= 0 && q.k < 5), at = t.map((q) => [q.r, q.c]);
  for (let n = 0; n < 300; n++) {
    for (let i = at.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [at[i], at[j]] = [at[j], at[i]]; }
    t.forEach((q, i) => { [q.r, q.c] = at[i]; grid[q.r][q.c] = q; });
    if (!lines().size && possible()) break;
  }
  sound.play("swap", 0.6); t.forEach((q) => put(q, 340, "cubic-bezier(.4,0,.2,1)")); await wait(360);
}
async function move(a, b) {
  const t = turnNo, E = "cubic-bezier(.35,0,.25,1)"; busy = true; sound.play("swap", 0.6); a.e.style.zIndex = 2;
  a.im.animate([{ transform: "none" }, { transform: "scale(1.1)", offset: 0.5 }, { transform: "none" }], { duration: 195, easing: "ease-in-out" });
  turn(a, b); put(a, 190, E); put(b, 190, E); await wait(190); if (t !== turnNo) return;
  const hit = lines(), pow = [a, b].filter((q) => q.k > 4);
  for (const q of pow) { const o = q === a ? b : a; blow(q, hit, o.k < 5 ? o.k : undefined); }
  if (!hit.size) { turn(a, b); put(a, 190, E); put(b, 190, E); sound.play("nope", 0.7); await wait(190); a.e.style.zIndex = ""; if (t === turnNo) rest(); return; }
  a.e.style.zIndex = ""; mv--; hud(); await burst(hit, pow.length ? null : a, pow.length ? null : b);
}
/** burst, fall, and again while anything stands three in a row; four give a rocket, five the rainbow ring */
async function burst(hit, a, b) {
  const t = turnNo; busy = true;
  for (let n = 1; hit.size; n++) {
    let make = null;
    for (const m of [a, b]) if (m && hit.has(m) && m.k < 5) { const k = [...hit].filter((q) => q.k === m.k && (q.r === m.r || q.c === m.c)).length; if (k > 3) make = { r: m.r, c: m.c, k: k > 4 ? 9 : 8 }; if (make) break; }
    a = b = null;
    [...hit].forEach((q) => q.k > 4 && !q.gone && blow(q, hit, undefined, q.at || 0));
    pop(hit, n); await wait(Math.max(...[...hit].map((q) => q.at || 0)) + 110); if (t !== turnNo) return;
    if (make && !grid[make.r][make.c]) { const q = (grid[make.r][make.c] = tile(make.k, make.r, make.c)); q.im.animate([{ transform: "scale(.2)" }, { transform: "scale(1.2)", offset: 0.6 }, { transform: "none" }], { duration: 190 }); sound.play("made", 0.8); }
    await fall(); if (t !== turnNo) return; hit = lines();
  }
  if (goal[0] <= 0 && goal[1] <= 0) {
    while (flying > 0) { await wait(40); if (t !== turnNo) return; }
    // the board is glad: a wave runs over it
    sound.tune("yay"); all().forEach((q) => q.im.animate([{ transform: "none" }, { transform: "translateY(-22%) scale(1.06)", offset: 0.4, easing: "ease-in" }, { transform: "scale(1.06,.92)", offset: 0.75 }, { transform: "none" }], { duration: 380, delay: (q.c + ROWS - q.r) * 32, easing: "ease-out" }));
    await wait(950); if (t === turnNo) go("win"); return;
  }
  if (mv <= 0) { await wait(250); if (t !== turnNo) return; sound.tune("lose", 0.08); return sheet("lose"); }
  if (!possible() && !all().some((q) => q.k > 4)) { await mix(); if (t !== turnNo) return; }
  rest();
}
function pop(hit, n) {
  const from = F.getBoundingClientRect(), to = $$("#match .gl").map((g) => g.firstElementChild.getBoundingClientRect()); // before anything is changed
  sound.pop(n); const more = new Set(); let choc = 0, sent = [0, 0];
  for (const t of hit) if (t.k !== X) for (const [y, x] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const q = grid[t.r + y] && grid[t.r + y][t.c + x]; if (q && q.k === X && !hit.has(q)) { q.at = more.has(q) ? Math.min(q.at, t.at || 0) : t.at || 0; more.add(q); } }
  const gone = [...new Set([...hit, ...more])].filter((t) => grid[t.r][t.c] === t), few = gone.length > 9 ? 3 : 4;
  const no = turnNo; let first = 1e9;
  for (const t of gone) {
    grid[t.r][t.c] = null; const g = t.k === 0 ? 0 : t.k === X ? 1 : -1, d = t.at || 0; let way = -1; if (t.k === X) { choc++; first = Math.min(first, d); }
    if (g >= 0) { goal[g]--; if (sent[g] < 6 && seen[g] > 0) { way = sent[g]++; flying++; } else seen[g]--; }
    later(d, () => {
      if (d > 0) sound.play("pop", 0.32);
      spark(t, few);
      // what flies to the order is the piece itself: the one on the board is gone at once
      if (way >= 0) { t.e.remove(); return collect(t, g, d ? 0 : way, from, to[g]); }
      if (t.flown) return t.e.remove();
      const at = `translate(${t.c * 100}%,${t.r * 100}%)`, [x, y] = t.push || [0, 0];
      if (t.fast) { t.e.animate([{ transform: at + " scale(1)", opacity: 1 }, { transform: at + " scale(.3)", opacity: 0 }], { duration: 110, easing: "ease-in", fill: "forwards" }).onfinish = () => t.e.remove(); return; }
      t.e.animate([{ transform: at + " scale(1)" }, { transform: `translate(${t.c * 100 + x * 0.4}%,${t.r * 100 + y * 0.4}%) scale(1.15)`, opacity: 1, offset: 0.3 }, { transform: `translate(${t.c * 100 + x}%,${t.r * 100 + y}%) scale(.2)`, opacity: 0 }], { duration: t.push ? 230 : 170, fill: "forwards" }).onfinish = () => t.e.remove();
    });
  }
  if (choc) later(first, () => no === turnNo && sound.play("choco", 0.9, 0.92 + Math.random() * 0.2));
}
/** what the order asks for flies up to it */
function collect(t, g, i, b, q) {
  const no = turnNo, s = CELL, x = b.left + (t.c + 0.5) * s, y = b.top + (t.r + 0.5) * s, X1 = q.left + q.width / 2, Y1 = q.top + q.height / 2;
  // it comes into its own place from straight below, never over its neighbour
  fly({ getBoundingClientRect: () => ({ left: x, top: y, width: 0, height: 0 }) }, 1, { to: () => [X1, Y1], via: () => [X1 + (x - X1) * 0.12, Y1 + Math.max(40, (y - Y1) * 0.42)], each: () => { if (no !== turnNo) return; flying--; seen[g]--; hud(); bump($$("#match .gl")[g].firstElementChild); sound.play("goal", 0.7, 1); }, src: g ? "t-choc" : "t-p0", size: s, gap: 0, late: i * 55, ease: "cubic-bezier(.45,0,.8,.7)" });
}
const TINT = ["#ff3b3b", "#9bd93a", "#ffd766", "#4cc4f5", "#ff7fb4"];
function spark(t, n) {
  const s = CELL;
  for (let i = 0; i < n; i++) {
    const e = document.createElement("i"), a = (i / n) * 6.28 + 0.5, x = (t.c + 0.5) * s, y = (t.r + 0.5) * s, z = s * 0.16;
    e.style.cssText = `position:absolute;left:${-z / 2}px;top:${-z / 2}px;width:${z}px;height:${z}px;border-radius:50%;background:${TINT[t.k] || "#8a4a22"};z-index:3`; F.append(e);
    e.animate([{ transform: `translate(${x}px,${y}px)` }, { transform: `translate(${x + Math.cos(a) * s * 0.75}px,${y + Math.sin(a) * s * 0.75}px) scale(.1)` }], { duration: 340, easing: "cubic-bezier(.1,.7,.3,1)" }).onfinish = () => e.remove();
  }
}
async function fall() {
  let max = 0, n = 0;
  for (let c = 0; c < COLS; c++) for (let top = ROWS - 1; top >= 0;) {
    if (grid[top][c] && grid[top][c].k === X) { top--; continue; }
    let end = top; while (end >= 0 && !(grid[end][c] && grid[end][c].k === X)) end--;
    const live = []; for (let r = top; r > end; r--) if (grid[r][c]) live.push(grid[r][c]);
    const open = end < 0; let y = -1;
    for (let r = top; r > end; r--) {
      let t = live.shift();
      if (!t) { if (!open) { grid[r][c] = null; continue; } t = tile(Math.floor(Math.random() * 5), y--, c); }
      const d = r - t.r; grid[r][c] = t; if (!d) continue;
      const ms = Math.sqrt((2 * d) / 62) * 1000 + 40; t.r = r; put(t, ms, "cubic-bezier(.45,.05,.8,.75)"); max = Math.max(max, ms); n++;
      t.im.animate([{ transform: "none" }, { transform: "translateY(4%) scale(1.07,.9)" }, { transform: "none" }], { duration: 120, delay: ms - 10 });
    }
    top = end;
  }
  await wait(max); if (max && S === "match") sound.play("land", Math.min(0.5, 0.12 * n)); await wait(20);
}

/* ---------- «Башня»: a tap lays the layer, what hangs over is cut off and falls, twelve high is a win ---------- */
// a layer = [kind, from, to, where its own picture begins]; the picture is a window into a long strip, never squeezed
const TOP = 12, OVER = 0.93; // a layer sinks a little into the cream of the one below
let pile, mid = 0, at = 0, drop = false, kind = 3, row = 0;
const OFF = [1.1, 0.3, 2.2, 0.4, 1.5, 2.6], NEXT = [4, 2, 1, 3, 0, 1];
const TW = [[0, 0, 1, 0], [3, 0.02, 1, 0.02], [2, 0.02, 0.97, 0], [4, 0.05, 0.97, 0.03], [5, 0.05, 0.94, 0], [1, 0.05, 0.94, 0]];
const slab = (k, a, b, t, i) => `<div class="l" style="--n:${b - a};--x:${a};--o:${OFF[k]}rem;--q:${t};${i === undefined ? "" : `bottom:calc(var(--h)*${i * OVER} - ${i}px);`}background-image:url(img/l${k}.webp)"></div>`;
let W = 200, H = 40, LIFT = 320, EDGE = 390; // measured once for a screen size: nothing is measured while a layer falls
function wpx() {
  const l = $("#pile .l"); W = l.offsetWidth / (pile[0][2] - pile[0][1]); H = l.offsetHeight;
  LIFT = parseFloat(getComputedStyle($("#lift")).bottom) - parseFloat(getComputedStyle($("#pile")).bottom);
  EDGE = innerWidth > innerHeight ? $("#tower .pf.rt").getBoundingClientRect().left : innerWidth;
}
/** where the flying layer is now, from its place over the tower */
const swing = () => { const m = /matrix\((.+)\)/.exec(getComputedStyle($("#lift")).transform); return (m ? +m[1].split(",")[4] : 0) - mid; };
const stars3 = (n) => $$(".st3 img").forEach((x, i) => { const no = n < [6, 9, TOP][i]; if (!no && x.classList.contains("no")) bump(x); x.classList.toggle("no", no); });
function tower() {
  row = 0; drop = true; pile = TW.map((x) => [...x]); const P = $("#pile"); P.style.transform = "none";
  P.innerHTML = `<img class="st" src="img/stand2.webp" alt=""><i class="sh"></i><div id="cakes">${pile.map((x, i) => slab(...x, i)).join("")}</div>`;
  $("#fl").textContent = pile.length; stars3(pile.length); wpx(); const t = turnNo; setTimeout(() => t === turnNo && lift(), STILL ? 0 : 380);
}
function lift() {
  if (S !== "tower" && !STILL) return;
  const w = pile[pile.length - 1], L = $("#lift"), n = w[2] - w[1]; mid = ((w[1] + w[2]) / 2 - 0.5) * W;
  // the whole layer always stays on the screen: the swing is what is left beside it
  const amp = Math.max(40, Math.min(EDGE - innerWidth / 2 - (n * W) / 2 - 22, W * 0.95)), side = pile.length % 2 ? 1 : -1;
  L.getAnimations().forEach((a) => a.cancel()); drop = false; kind = NEXT[pile.length % 6];
  L.innerHTML = `<i class="card" style="--n:${n}"></i>` + slab(kind, w[1], w[2], 0);
  if (STILL) { L.style.transform = `translateX(${amp * 0.62}px)`; return; }
  L.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 120 });
  // the swing is given to the screen whole, so it never stutters
  L.animate([{ transform: `translateX(${side * amp}px)` }, { transform: `translateX(${-side * amp}px)` }], { duration: Math.PI * (660 - pile.length * 10), iterations: Infinity, direction: "alternate", easing: "cubic-bezier(.364,0,.636,1)" });
}
/** the twelfth lies: the eye goes back to see all of it, a strawberry is put on top, it hops as one body, paper flies */
async function crown() {
  const no = turnNo, P = $("#pile"), C = $("#cakes"), last = pile[pile.length - 1], foot = $("#pile .st").offsetWidth * 0.447, bottom = parseFloat(getComputedStyle(P).bottom), lying = innerWidth > innerHeight, big = Math.min(H * 1.35, W * 0.34);
  const high = foot + H * (OVER * (TOP - 1) + 1) + big * 0.86, room = innerHeight - (bottom - foot) - (lying ? 16 : $("#tower .bar").getBoundingClientRect().bottom + 12), k = Math.min(1, room / high);
  $("#lift").textContent = ""; P.style.transform = `translateY(0px) scale(${k})`; $("#stage").style.setProperty("--up", "0px"); await wait(470); if (no !== turnNo) return;
  const b = new Image(); b.src = "img/p0.webp"; b.className = "berry"; b.style.cssText = `height:${big}px;left:${((last[1] + last[2]) / 2 - 0.5) * W}px;bottom:${H * (OVER * (TOP - 1) + 1) - TOP - big * 0.14}px`; if (b.decode) await b.decode().catch(() => {}); if (no !== turnNo) return; C.append(b);
  await b.animate([{ transform: `translate(-50%,-${innerHeight * 0.5}px) rotate(-16deg)` }, { transform: "translate(-50%,0) rotate(0deg)" }], { duration: 260, easing: "cubic-bezier(.5,.05,.85,.7)" }).finished.catch(() => {}); if (no !== turnNo) return;
  sound.lay(0); b.animate([{ transform: "translate(-50%,0)" }, { transform: "translate(-50%,0) scale(1.14,.8)", offset: 0.35 }, { transform: "translate(-50%,0) scale(.96,1.06)", offset: 0.7 }, { transform: "translate(-50%,0)" }], { duration: 230, easing: "ease-out" }); await wait(210); if (no !== turnNo) return;
  sound.tune("yay", 0.06); C.animate([{ transform: "none" }, { transform: "scale(1.035,.95)", offset: 0.2 }, { transform: `translateY(-${H * 0.55}px) scale(.985,1.02)`, offset: 0.48, easing: "ease-in" }, { transform: "scale(1.035,.95)", offset: 0.74 }, { transform: "scale(.995,1.012)", offset: 0.88 }, { transform: "none" }], { duration: 560, easing: "ease-out" });
  await wait(130); if (no !== turnNo) return; const q = b.getBoundingClientRect(); shower(34, q.left + q.width / 2, q.top + q.height / 2, q.width * 0.5, 520);
  await wait(1050); if (no === turnNo) go("win");
}
$("#tower").addEventListener("pointerdown", async (e) => {
  if (!e.isPrimary || e.target.closest("button") || drop || STILL || S !== "tower" || !$("#lift .l")) return;
  drop = true; const no = turnNo; at = swing(); $("#lift").getAnimations().forEach((a) => a.cancel()); $("#lift").style.transform = `translateX(${at + mid}px)`;
  const L = $("#lift .l"), K = $("#lift .card"), last = pile[pile.length - 1], d0 = at / W, thin = last[2] - last[1] < 0.35, ok = Math.abs(d0) < (thin ? 0.08 : 0.04), d = ok ? 0 : d0, k = kind;
  // 1. the card slides out from under it
  K.animate([{ transform: "none", opacity: 1 }, { transform: `translateX(${(d0 < 0 ? -1 : 1) * 55}%)`, opacity: 0 }], { duration: 80, easing: "ease-in", fill: "forwards" });
  await wait(60);
  // 2. it falls
  if (no !== turnNo) return;
  const y = LIFT - H * OVER * Math.min(pile.length, 6) + pile.length + 1;
  await L.animate([{ transform: "none" }, { transform: `translate(${ok ? -at : 0}px,${y}px)` }], { duration: 180, easing: "cubic-bezier(.5,.05,.85,.7)", fill: "forwards" }).finished.catch(() => {});
  if (no !== turnNo) return;
  const more = ok && last[2] - last[1] < 0.6 ? 0.06 : 0, a = Math.max(0, Math.max(last[1], last[1] + d) - more), b = Math.min(1, Math.min(last[2], last[2] + d) + more) /* a thin tower gets some width back for an exact hit */, t0 = last[1] + d, P = $("#cakes"), i = pile.length;
  L.remove();
  const cut = (x0, x1, dir) => { // 4. what hung over tips over the edge and falls
    P.insertAdjacentHTML("beforeend", slab(k, x0, x1, x0 - t0, i)); const c = P.lastElementChild; c.style.transformOrigin = dir > 0 ? "0 100%" : "100% 100%"; c.style.zIndex = 3;
    c.animate([{ transform: "none", easing: "ease-in" }, { transform: `translate(${dir * 10}px,6px) rotate(${dir * 18}deg)`, offset: 0.24, easing: "cubic-bezier(.45,0,.9,.6)" }, { transform: `translate(${dir * 74}px,${innerHeight * 0.75}px) rotate(${dir * 150}deg)` }], { duration: 640, fill: "forwards" }).onfinish = () => c.remove();
    crumbs(P, dir > 0 ? x0 : x1, i, W);
  };
  if (b - a < 0.08) { cut(t0, t0 + last[2] - last[1], d < 0 ? -1 : 1); row = 0; sound.play("flop"); await wait(420); return no === turnNo && lift(); }
  pile.push([k, a, b, more ? 0 : a - t0]); P.insertAdjacentHTML("beforeend", slab(k, a, b, more ? 0 : a - t0, i)); const N = P.lastElementChild;
  if (!ok) cut(...(d > 0 ? [b, t0 + last[2] - last[1], 1] : [t0, a, -1]));
  row = ok ? row + 1 : 0; sound.lay(row); if (!ok) sound.play("crumb", 1, 1, 0.05); if (navigator.vibrate) navigator.vibrate(ok ? [10, 30, 14] : 12); $("#fl").textContent = pile.length; bump($("#fl")); stars3(pile.length);
  // 3. it lands: the top three give way, cream puffs out at both ends
  const three = $$("#pile .l").filter((x) => x === N || !x.getAnimations().length).slice(-3);
  three.forEach((x, n) => { x.style.transformOrigin = "50% 100%"; const s = (n + 1) / three.length; x.animate([{ transform: "none" }, { transform: `scale(${1 + 0.035 * s},${1 - 0.13 * s})`, offset: 0.4 }, { transform: `scale(${1 - 0.01 * s},${1 + 0.03 * s})`, offset: 0.75 }, { transform: "none" }], { duration: 210, easing: "ease-out" }); });
  for (const [x, v] of [[a, -1], [b, 1]]) for (let n = 0; n < 4; n++) {
    const p = document.createElement("i"); p.className = "puff"; p.style.cssText = `left:${(x - 0.5) * W}px;bottom:calc(var(--h)*${i * OVER})`; P.append(p);
    p.animate([{ transform: "scale(.3)", opacity: 1 }, { transform: `translate(${v * (12 + n * 9)}px,${-4 - ((n * 13) % 20)}px) scale(${1 - n * 0.14})`, opacity: 1, offset: 0.45 }, { transform: `translate(${v * (18 + n * 12)}px,${8 - n * 4}px) scale(.1)`, opacity: 0 }], { duration: 380, easing: "ease-out" }).onfinish = () => p.remove();
  }
  if (ok) { const g = document.createElement("i"); g.className = "flash"; N.append(g); g.animate([{ opacity: 0 }, { opacity: 1, offset: 0.25 }, { opacity: 0 }], { duration: 520, fill: "forwards" }).onfinish = () => g.remove();
    if (pile.length < TOP || innerWidth > innerHeight) $(".word").animate([{ transform: "scale(.5)", opacity: 0 }, { transform: "scale(1)", opacity: 1, offset: 0.2 }, { transform: "scale(1)", opacity: 1, offset: 0.75 }, { transform: "scale(1.05)", opacity: 0 }], { duration: 760 }); }
  await wait(170); if (no !== turnNo) return;
  const up = `calc(var(--h)*${Math.max(0, pile.length - 6) * OVER})`; if (pile.length >= TOP) return crown(); $("#pile").style.transform = `translateY(${up})`; $("#stage").style.setProperty("--up", up);
  lift();
});
function crumbs(P, x, i, W) {
  for (let n = 0; n < 7; n++) { const p = document.createElement("i"), z = 3 + (n % 3) * 1.5; p.style.cssText = `position:absolute;left:${(x - 0.5) * W}px;bottom:calc(var(--h)*${i * 0.965 + (n % 4) * 0.22});width:${z}px;height:${z}px;border-radius:40%;background:${["#f2c878", "#8a4a22", "#fff3dc"][n % 3]};z-index:4`; P.append(p);
    const v = (n - 3) * 7; p.animate([{ transform: "none" }, { transform: `translate(${v}px,${-14 - (n % 3) * 7}px)`, offset: 0.3, easing: "ease-in" }, { transform: `translate(${v * 2.4}px,120px)`, opacity: 0 }], { duration: 560, easing: "ease-out" }).onfinish = () => p.remove(); }
}
/** the device is turned or Safari's bars come and go: everything is measured anew, a game goes on */
let sized = 0;
addEventListener("resize", () => { clearTimeout(sized); body.classList.add("turn"); G.clearRect(0, 0, 9999, 9999); bits = [];
  sized = setTimeout(() => { body.classList.remove("turn"); if (S === "match") { size(); drag = null; } if (S === "tower" && $("#pile .l")) { wpx(); if (!drop && $("#lift .l")) lift(); } }, 120); });

if (STILL) body.classList.add("still");
dress(); badge();
const other = () => ["cake2", "l0", "l1", "l2", "l3", "l4", "l5", "stand2", "p0", "pin", "bomb", "t-p0", "t-p1", "t-p2", "t-p3", "t-p4", "t-choc", "t-rocket", "t-donut", innerWidth > innerHeight && innerWidth > 599 ? "bgl2" : "bgp2"].map((n) => { const i = new Image(); i.src = `img/${n}.webp${n.startsWith("bg") ? "?v=2" : ""}`; if (i.decode) i.decode().catch(() => {}); return i; });
const KEEP = STILL ? [] : other(); // held, so that they stay decoded
Promise.race([Promise.all([...$$("img").map((i) => i.decode().catch(() => {})), document.fonts.load("900 20px Nunito", "Я1").catch(() => {})]), wait(6000)]).then(() => { go(Q.get("s") || "home"); setTimeout(() => { document.title = "Ар Амир"; body.dataset.ready = 1; }, 700); });
