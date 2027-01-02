// «Магазин на улице»: the look in real screens. ?s=home|match|tower|win|gift, ?still=1 = no motion (for pictures)
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const Q = new URLSearchParams(location.search), STILL = Q.has("still"), app = $("#app");
let W = 0, H = 0, R = 10, mode = "", state = "";
// a changed picture gets a new address
const url = n => `img/${n}.webp${n === "wide" ? "?v=4" : ""}`;
const px = v => v + "px", wait = ms => new Promise(r => setTimeout(r, ms)), POP = "cubic-bezier(.3,1.5,.5,1)", OUT = "cubic-bezier(.2,.8,.2,1)";

/* ---- layout: the picture is placed for each screen, the interface is measured in rem ---- */
const PORT = { src: "port", k: 16 / 9 * 1.1, sign: [.0865, (.3275 + .1) / 1.1, .066], glow: [[.4, .4, .46, .17], [.2, .4, .17, .15]] };
// the wide picture has 470 px of sky above its 1620: a taller iPad sees sky there, the shop is never cut
const WIDE = { src: "wide", k: 9 / 16, up: 470 / 1620, sign: [.0395, .316, .049], glow: [[.27, .26, .34, .34], [.12, .27, .11, .3]] };
function layout() {
  W = app.clientWidth || innerWidth; H = app.clientHeight || innerHeight;
  const m = W > H * 1.1 ? "ipl" : W < 600 ? "ph" : "ipp";
  R = m === "ph" ? Math.min(W / 39, H / 74) : m === "ipl" ? Math.min(H / 66, W / 108) : Math.min(W / 63, H / 84);
  document.documentElement.style.fontSize = px(R);
  app.className = app.className.replace(/\b(ph|ipl|ipp)\b/g, "").trim() + " " + m;
  const S = m === "ipl" ? WIDE : PORT, w = $("#world");
  if (mode !== m) { mode = m; w.innerHTML = `<img class="pic" style="top:${-(S.up || 0) * 100}%;height:${100 + (S.up || 0) * 100}%" src="${url(Q.has("day1") && m !== "ipl" ? "day1" : S.src)}" alt=""><img class="sign" style="left:${S.sign[0] * 100}%;top:${S.sign[1] * 100}%;--w:${S.sign[2] * 100}%" src="img/logo.webp" alt="">` + S.glow.map(c => `<i class="glow" style="left:${c[0] * 100}%;top:${c[1] * 100}%;width:${c[2] * 100}%;height:${c[3] * 100}%"></i>`).join(""); if (Q.has("day1")) $(".sign", w).style.display = "none"; }
  const tab = (m === "ipl" ? 3.4 : 8.4) * R, V = H - tab, t = $("#table"); let sw, sh, sx, sy;
  const T = (x, y, c, cb, ry, own) => { Object.assign(t.style, { left: px(x), top: px(y) }); for (const [k, v] of Object.entries({ "--t": own || 0, "--c": c, "--cb": cb, "--ry": ry })) t.style.setProperty(k, px(v)); $$(".tb", t).forEach(e => e.style.display = own ? "" : "none"); };
  if (m === "ipl") {
    // the whole shop from its left edge, the table with the gift and the two buttons stand on one axis
    sw = Math.max(W, V / (WIDE.k * (1 + WIDE.up))); sh = sw * 9 / 16; sx = 0; sy = V - sh + (sh > V ? Math.min(sh - V, .012 * sh) : 0);
    const x = sx + sw * .7378 + .9 * R, y = sy + sh * .619, c = Math.min(sw * .196, (y - 2 * R) / 1.15); T(x, y, c, -c * .07, c * .125); const p = $(".play"), ax = Math.min(x, W - 30.2 * R); p.style.left = px(ax - W / 2); p.style.right = px(W / 2 - ax);  p.style.bottom = px(tab + 3.5 * R);
  } else {
    sw = Math.max(W * (m === "ph" ? 1.06 : 1), (V + 1.4 * R) / S.k); sh = sw * S.k; sx = (W - sw) * (m === "ph" ? .3 : .5); $(".play").style.cssText = "";
    const ph = m === "ph", by = H - (ph ? 20.5 : 21.5) * R, c = (ph ? 15.1 : 18.6) * R, ry = by - (ph ? 7 : 4.4) * R, foot = ry - .2 * R, tt = c * 1.24, ty = foot - tt * .135, sill = foot - c * 1.15 - 1.4 * R;
    sy = Math.max(V + .6 * R - sh, Math.min(0, sill - sh * .5365)); T(W / 2, ty, c, -(foot - ty), ry - ty, tt); t.style.setProperty("--leg", px(H - 15.8 * R - ty));
  }
  // clouds stand where this screen has free sky: [picture, x, y, width] in shares of the screen
  const CL = { ph: [["cloud1", .07, .1, .27], ["cloud2", .68, .088, .2]], ipp: [], ipl: [["cloud1"]] }[m], sc = $("#scene");
  $$(".cloud", sc).forEach(e => e.remove()); (m === "ph" && sy + sh * .255 < H * .17 ? [] : CL).forEach((c, i) => { const e = new Image(); e.className = "cloud"; e.src = `img/${c[0]}.webp`; e.style.cssText = `left:${c[1] * 100}%;top:${px(c[2] * H)};width:${c[3] * 100}%;--dx:${i % 2 ? -12 : 9}%;animation-delay:-${i * 9}s`; m === "ipl" ? w.append(e) : sc.append(e); });
  if (m === "ipl") $$(".cloud", w).forEach((e, i) => { const c = [[.672, .045, .13]][i]; e.style.left = c[0] * 100 + "%"; e.style.top = c[1] * 100 + "%"; e.style.width = c[2] * 100 + "%"; });
  Object.assign(w.style, { width: px(sw), height: px(sh), left: px(sx), top: px(sy) });
  // the board: as wide as it can be, in the height this screen has
  const f = $(".field"); M.want(m === "ph" ? 7 : 8, m === "ph" && H / W > 2 ? 9 : 8); const C = M.C, N = M.N; let top, bot;
  if (m === "ipl") { top = 5.4 * R; bot = H - 1.6 * R; } else { top = 18.2 * R; bot = H - 10 * R; }
  const cell = Math.floor(Math.min((bot - top - .8 * R) / N, (W - (m === "ipp" ? 6 : m === "ipl" ? 46 : 1.8) * R - .8 * R) / C) * 2) / 2, bw = cell * C + .8 * R, bh = cell * N + .8 * R;
  Object.assign(f.style, { width: px(bw), height: px(bh), left: px((W - bw) / 2), top: px(top + Math.min((bot - top - bh) / 2, m === "ph" ? .6 * R : 1e3)) }); M.org((W - bw) / 2 + .4 * R, top + Math.min((bot - top - bh) / 2, m === "ph" ? .6 * R : 1e3) + .4 * R);
  const lx = (W - bw) / 4; app.style.setProperty("--lx", px(m === "ipl" ? Math.max(lx, 11.5 * R) : lx)); M.size(cell);
  const wl = $(".wall").style; if (m === "ipl") { const ww = Math.max(W * 1.02, (H + 9 * R) * 1.5); wl.backgroundSize = px(ww) + " auto"; wl.backgroundPosition = `50% ${px(H - ww / 1.5 + Math.min(0, 0))}`; } else { const wh = H * 1.16; wl.backgroundSize = `auto ${px(wh)}`; wl.backgroundPosition = "50% 100%"; }
  // striped edge: an odd number of stripes, so both ends are alike
  $$(".hud .awn").forEach(a => { const n = Math.round(W / ((m === "ph" ? 3 : 4) * R)) | 1; a.style.setProperty("--n", px(W / n)); });
  Tw.size(); const gw = m === "ph" ? W * 2.3 : W * 1.06, gh = gw * 1520 / 2688;
  for (const e of [$("#veil"), $("#tower .sky")]) for (const [k, v] of Object.entries({ gw, gh, gx: (W - gw) / 2, gb: 0, gy: Math.max(0, H - gh) })) e.style.setProperty("--" + k, px(v));
  const put = (r, a) => $$(r + " > .cl").forEach((e, i) => e.style.cssText = `width:${a[i][0] * 100}%;left:${a[i][1] * 100}%;top:${a[i][2] * 100}%`);
  put("#tower", { ph: [[.3, -.1, .34], [.24, .84, .46]], ipl: [[0, 0, 0], [0, 0, 0]], ipp: [[0, 0, 0], [0, 0, 0]] }[m]);
  put("#veil", { ph: [[.34, -.12, .6], [.26, .82, .53]], ipl: [[0, 0, 0], [0, 0, 0]], ipp: [[0, 0, 0], [0, 0, 0]] }[m]);
  const fx = $("#fx"); fx.width = W; fx.height = H; fx.style.display = P.length ? "" : "none";
}

/* ---- the finger is answered at once ---- */
let buzzOn = true, calm = 0, firm = 0, last = [-999, -999], near = false;
// after every change of the screen the second tap of a double one (the same spot) is not heard for a while; a tap elsewhere is answered almost at once
addEventListener("pointerdown", e => { near = Math.hypot(e.clientX - last[0], e.clientY - last[1]) < 70; last = [e.clientX, e.clientY]; }, true);
const quiet = () => { const t = performance.now(); return t < firm || (near && t < calm); }, hold = (ms, all = 140) => { const t = performance.now(); calm = Math.max(calm, t + ms); firm = Math.max(firm, t + all); }; const snd = (...a) => STILL || SND.play(...a), buzz = p => { if (buzzOn && !STILL) try { navigator.vibrate?.(p); } catch {} };
addEventListener("pointerdown", e => {
  const b = e.target.closest("[data-tap]"); if (quiet()) return; if (!b) { if (e.target.id === "sheet") sheet(); else if (state === "match" && !e.target.closest("#board")) M.disarm(); return; } const t0 = performance.now(); b.classList.add("dn"); snd("tap"); buzz(8);
  const up = ev => { if (ev.pointerId !== e.pointerId) return; removeEventListener("pointerup", up); removeEventListener("pointercancel", up); const r = b.getBoundingClientRect(), ok = ev.type === "pointerup" && ev.clientX > r.left - 12 && ev.clientX < r.right + 12 && ev.clientY > r.top - 12 && ev.clientY < r.bottom + 12, late = Math.max(0, 60 - (performance.now() - t0));
    setTimeout(() => b.classList.remove("dn"), late + 20); if (!ok) return; const d = b.dataset; setTimeout(() => { if (d.go) go(d.go === "gift" && ears < NEED ? "home" : d.go); else if ("sheet" in d) sheet(d.sheet); else if ("close" in d) sheet(); else if (d.help) M.help(d.help, b); else if ("take" in d) take(); else if ("here" in d) bump($("img", b), 1.16); else if (b.classList.contains("tg")) { const v = b.classList.toggle("on"); if (b.id === "t-snd") { SND.on = v; if (v) snd("pop"); } else { buzzOn = v; buzz(14); } } }, late); };
  addEventListener("pointerup", up); addEventListener("pointercancel", up);
});

/* ---- sheets ---- */
// what is won is kept while the page is open: two cakes come by turns
const CAKE = [{ n: "Королевский торт", i: "hero", c: "hero-cut", s: "g6" }, { n: "Фрамбини", i: "hero-b", c: "", s: "g5" }];
const NEED = 420, WIN = 60; let got = 0, ears = 416, was = 416, starsLeft = 6, level = 14; const now = () => CAKE[got % 2];
const stars = n => n + (n % 10 === 1 && n !== 11 ? " звезда" : n % 10 > 1 && n % 10 < 5 && (n < 10 || n > 20) ? " звезды" : " звёзд"), lvl = () => 1 - starsLeft / 18;
// the home and the small cake of the games; the prize screen is dressed apart, when nobody sees it
function dress() {
  const c = now(); $$("#table .ck,.port .ck").forEach(e => { if (!e.src.endsWith(`/${c.i}.webp`)) e.src = `img/${c.i}.webp`; if (e.closest("#table")) e.alt = c.n; });
  $("#table .road b").textContent = ears; $("#table .fill").style.width = part(ears, .8); $(".lvl em").textContent = level; $(".lvl .fill").style.width = lvl() * 100 + "%";
}
function dressPrize() { const c = now(), p = $("#prize"), e = $(".ck:not(.cut)", p); if (!e.src.endsWith(`/${c.i}.webp`)) e.src = `img/${c.i}.webp`; e.alt = c.n; $("h2", p).textContent = c.n; p.classList.remove("open"); $(".road b", p).textContent = ears; $(".fill", p).style.width = part(ears, .8); }
const part = (n, pad) => `calc((100% - ${pad}rem)*${Math.min(1, n / NEED)})`;
// three stars and the ears of a level won
function earn() { was = ears; ears = Math.min(NEED, ears + WIN); starsLeft -= 3; if (starsLeft <= 0) { starsLeft = 18; level++; } dress(); dressPrize(); }
const ear = n => `<em><img src="img/ear.webp" alt="">${n}</em>`;
const SH = {
  gifts: () => { const past = ["g1", "g2", ...Array.from({ length: got }, (_, k) => CAKE[k % 2].s)].slice(-2); return ["Подарки", `<div class="gr">${past.map(p => `<div class="ok"><img src="img/${p}.webp" alt=""><em>Получен</em></div>`).join("")}<div class="nx"><img src="img/${now().s}.webp" alt="">${ear(`${ears}/${NEED}`)}</div><div><img src="img/${CAKE[(got + 1) % 2].s}.webp" alt="">${ear(NEED)}</div></div>`, 1]; },
  tasks: () => ["Задания", [["p-red", "40 клубник", 70, 5], ["em-tower", "2 башни", 50, 5], ["rocket", "6 ракет", 33, 10]].map(r => `<div class="ro"><img src="img/${r[0]}.webp" alt=""><p>${r[1]}<span class="road"><i class="fill" style="width:calc((100% - .5rem)*${r[2] / 100})"></i></span></p>${ear("+" + r[3])}</div>`).join("")],
  set: () => ["Настройки", `<div class="ro"><img src="img/sound.webp" style="filter:brightness(.55) sepia(1) hue-rotate(140deg) saturate(2.4)" alt=""><p>Звук</p><button class="tg ${SND.on ? "on" : ""}" id="t-snd" data-tap aria-label="Звук"></button></div>` + (navigator.vibrate ? `<div class="ro"><img src="img/hand.webp" alt=""><p>Вибрация</p><button class="tg ${buzzOn ? "on" : ""}" data-tap aria-label="Вибрация"></button></div>` : "")],
  level: () => ["Уровень", `<div class="bg1"><div class="big"><img src="img/level.webp" alt=""><em>${level}</em></div><div class="road"><i class="fill blue" style="width:calc((100% - .8rem)*${lvl()})"></i></div><p>До ${level + 1}-го — ${stars(starsLeft)}</p></div>`],
  coins: () => ["Баллы", `<div class="bg1"><div class="big"><img src="img/coin.webp" alt=""></div><strong>1 240</strong><p>На бонусной карте</p></div>`],
};
function sheet(k) { hold(420); if (!k) return app.classList.remove("op"); const [t, b, wd] = SH[k](); $("#sheet h3").textContent = t; $("#sheet .bd").innerHTML = b; $("#sheet .in").classList.toggle("wd", !!wd); app.classList.add("op"); }

/* ---- screens ---- */
function go(s) {
  const from = state; if (s === "gift" && from === "win") leave(); state = s; sheet(); hold(450, s === "win" || s === "gift" ? 420 : 140); if (s === "win") earn(); else if (s === "gift" && from !== "win") { ears = NEED; dressPrize(); if (STILL) openCake(); } app.className = app.className.replace(/\bs-\w+/g, "").trim() + " s-" + s;
  const id = s === "win" || s === "gift" ? "prize" : s; $$(".scr").forEach(e => e.classList.toggle("on", e.id === id));
  if (s === "match") M.start(); else M.stop(); if (s === "tower") Tw.start(); else Tw.stop();
  if (id === "prize") $("#prize").classList.toggle("gift", s === "gift"); if (s !== "win") $$(".fl").forEach(e => e.style.display = "none"); if (STILL) return; if (from && s !== "win" && s !== "gift") SND.whoosh(); if (s === "win") winIn(from); if (s === "gift") giftIn(from);
}
const rect = e => e.getBoundingClientRect();
// what belongs to the win only fades where it stood, the cake goes on alone
function leave() { const p = $("#prize"); for (const e of $$(":scope>h1:not(.t2),:scope>.stars,:scope>.road,:scope>.btn.g", p)) { const a = rect(e), g = e.cloneNode(true), d = getComputedStyle(e).display; g.classList.remove("dn"); g.removeAttribute("data-tap"); g.style.cssText = `position:absolute;display:${d};left:${a.left}px;top:${a.top}px;width:${a.width}px;height:${a.height}px;margin:0;pointer-events:none`; p.append(g); g.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 130, fill: "forwards" }).finished.then(() => g.remove()); } }
const openCake = () => $("#prize").classList.toggle("open", !!now().c);
// one thing travels from where it stood to where it stands now
function travel(e, a, ms, ease = OUT) { const b = rect(e), k = a.width / b.width; e.style.transformOrigin = "0 0"; return e.animate([{ transform: `translate(${a.left - b.left}px,${a.top - b.top}px) scale(${k})` }, { transform: "none" }], { duration: ms, easing: ease }).finished.then(() => e.style.transformOrigin = ""); }
function winIn(from) {
  const sc = $("#prize"), st = $$(".stars img", sc), rot = [-10, 0, 10], src = from && $(`#${from} .port .ck`), ck = $(".cake", sc);
  SND.end(3, .24); buzz([30, 50, 30]); const a = src && rect(src); if (a && a.width) travel(ck, a, 460, "cubic-bezier(.3,.9,.3,1.12)");
  $("h1", sc).animate([{ transform: "scale(.6)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 260, delay: 160, easing: POP, fill: "backwards" });
  st.forEach((e, i) => { e.animate([{ transform: `rotate(${rot[i]}deg) scale(0)`, opacity: 0 }, { transform: `rotate(${rot[i]}deg) scale(1)`, opacity: 1 }], { duration: 320, delay: 130 + i * 220, easing: POP, fill: "backwards" }); });
  for (const e of [$(".road", sc), $(".btn.g", sc)]) e.animate([{ transform: "translateY(24px)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 260, delay: 260, easing: OUT, fill: "backwards" });
  const road = $(".road", sc), fill = $(".fill", road), b = $("b", road), ic = $(".ic", road); const full = ears, won = ears - was; b.textContent = was; fill.style.transformOrigin = "0 0"; fill.animate([{ transform: `scaleX(${was / full})` }, { transform: "none" }], { duration: 460, delay: 1330, easing: OUT, fill: "backwards" });
  setTimeout(() => { if (state !== "win") return b.isConnected && (b.textContent = full); const to = rect(ic), fr = rect(st[1]); for (let i = 0; i < 4; i++) fly("img/ear.webp", fr.left + fr.width / 2, fr.top + fr.height / 2, to.left + to.width / 2, to.top + to.height / 2, to.height, i * 70, (i - 1.5) * 70).then(() => { if (state !== "win") return; b.textContent = Math.round(was + won * (i + 1) / 4); bump(ic); snd("goal", .5); }); }, 800);
}
const bump = (e, k = 1.18) => e.animate([{ transform: `scale(${k})` }, { transform: "scale(1)" }], { duration: 160, easing: "ease-out" });
function fly(src, x0, y0, x1, y1, h, delay, bow, ms = 540) {
  const e = new Image(); e.className = "fl"; e.src = src; e.style.cssText = `position:absolute;left:0;top:0;height:${h}px;z-index:9;opacity:0`; app.append(e);
  const k = []; for (let i = 0; i <= 12; i++) { const t = i / 12, u = t * t * (3 - 2 * t), x = x0 + (x1 - x0) * u + bow * Math.sin(Math.PI * t), y = y0 + (y1 - y0) * u - 50 * Math.sin(Math.PI * t); k.push({ transform: `translate(${x}px,${y}px) translate(-50%,-50%) scale(${1 + .4 * Math.sin(Math.PI * t)})`, opacity: 1 }); }
  return e.animate(k, { duration: ms, delay, easing: "linear" }).finished.then(() => e.remove());
}
let wasCake; function giftIn() {
  const sc = $("#prize"), ck = $(".cake", sc), fl = $(".flash", sc), T = 420;
  // the same cake grows, then opens with one pop: the picture is changed while it is pressed flat in the light
  if (wasCake) travel(ck, wasCake, T, "cubic-bezier(.3,.9,.3,1.1)");
  SND.tune("big", .1); buzz([30, 50, 30, 50, 60]);
  for (const e of [$(".t2", sc), $("h2", sc), $(".btn.r", sc)]) e.animate([{ transform: "translateY(24px)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 280, delay: 120, easing: OUT, fill: "backwards" });
  setTimeout(() => { if (state !== "gift") return; ck.style.transformOrigin = "50% 92%"; ck.animate([{ transform: "none", easing: "ease-in" }, { transform: "scale(1.07,.88)", offset: .2, easing: OUT }, { transform: "scale(.96,1.07)", offset: .5, easing: "ease-in-out" }, { transform: "scale(1.02,.98)", offset: .76, easing: "ease-in-out" }, { transform: "none" }], { duration: 480 }).finished.then(() => ck.style.transformOrigin = "");
    fl.animate([{ opacity: 0, transform: "scale(.5)" }, { opacity: 1, transform: "scale(.95)", offset: .3 }, { opacity: 1, transform: "scale(1.05)", offset: .45 }, { opacity: 0, transform: "scale(1.45)" }], { duration: 340 });
  }, T + 20);
  setTimeout(() => { if (state !== "gift") return; openCake(); const r = rect(ck); snd("pop", .8); for (const k of [-1, 1]) burst(r.left + r.width * (.5 + k * .42), r.top + r.height * .45, 24, 0, k); }, T + 150);
}
// «Забрать»: the cake itself flies into the gifts, and only then another one stands on the table
async function take() {
  if (state !== "gift") return; const p = $("#prize"), ck = $(".cake", p), a = rect(ck), t = $('.tabs a[data-sheet="gifts"]'), e = new Image(), pic = p.classList.contains("open") ? now().c : now().i;
  e.src = `img/${pic}.webp`; e.style.cssText = `position:absolute;left:0;top:0;width:${a.width}px;z-index:9;transform-origin:0 0;transform:translate(${a.left}px,${a.top}px)`; app.append(e); ck.style.opacity = 0; wasCake = null; got++; ears = 250;
  go("home"); dress(); $("#table .ck").animate([{ transform: "translateY(-30px) scale(.8)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 320, delay: 420, easing: POP, fill: "backwards" }); const b = rect(t);
  await e.animate([{ transform: `translate(${a.left}px,${a.top}px)` }, { transform: `translate(${b.left + b.width / 2 - a.width * .07}px,${H - 8.4 * R}px) scale(.14)` }], { duration: 480, easing: "cubic-bezier(.5,0,.6,1)" }).finished; e.remove(); ck.style.opacity = ""; dressPrize(); bump($("img", t), 1.35); snd("pop"); buzz(14);
}
/* sparks: one canvas, only while something burns */
let P = [], raf = 0, tk = 0; const CO = ["#ffd23d", "#ff6c90", "#fff", "#5fe0e0", "#98dd18"];
function burst(x, y, n, co, side) { if (STILL) return; const big = n > 20; for (let i = 0; i < n; i++) { const a = side ? (side > 0 ? 0 : Math.PI) + (Math.random() - .5) * 2.2 : Math.random() * 6.28, v = 2 + Math.random() * (big ? 9 : 4); P.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - (big ? 4 : 1), l: 1, r: 2.5 + Math.random() * (big ? 5 : 3), c: co || CO[i % 5] }); } if (!raf) { $("#fx").style.display = ""; raf = requestAnimationFrame(tick); } }
function tick(now) { const k = Math.min(2.5, Math.max(.3, (now - (tk || now - 16.7)) / 16.7)); tk = now; const c = $("#fx"), g = c.getContext("2d"); g.clearRect(0, 0, c.width, c.height); P = P.filter(p => (p.l -= .028 * k) > 0); for (const p of P) { p.x += p.vx * k; p.y += p.vy * k; p.vy += .22 * k; p.vx *= .97 ** k; g.globalAlpha = Math.min(1, p.l * 2); g.fillStyle = p.c; g.beginPath(); g.arc(p.x, p.y, p.r * p.l ** .4, 0, 7); g.fill(); } raf = P.length ? requestAnimationFrame(tick) : tk = 0; if (!raf) c.style.display = "none"; }

/* ---- «Три в ряд»: small but real ---- */
const M = (() => {
  const K = ["red", "green", "gold", "blue", "pink"], A = ["#ff3b30", "#8bd61c", "#ffd23a", "#21d3d6", "#ff5fa0"], el = $("#board"), SP = ["rocket", "bomb", "donut"]; let C = 7, N = 9, wc = 7, wn = 9, ox = 0, oy = 0, chain = 0, hot = [], gr = null, cell = 50, G = [], busy = false, goal, mv, arm = null, run0 = 0, nudge = 0, flying = 0, left = [3, 2, 1];
  // . = one of our goods, # cake box, > rocket, o bomb, @ donut. The goods are dealt so that no three stand together and at least seven ordinary moves exist
  const MAPS = { 7: [".......", ".......", ".......", "....>..", ".......", ".......", "..o....", ".......", "###@###"], 8: ["........", "........", "........", ".>......", "........", ".....o..", "........", "###@.###"] };
  const pic = t => `img/t-${typeof t === "number" ? "p-" + K[t] : t}.webp`;
  const pos = p => `translate(${p.c * cell}px,${p.r * cell}px)`, good = p => p && typeof p.t === "number", at = (r, c) => G[r]?.[c], anim = (p, k, o) => p.e.animate(k, o).finished;
  function rnd(seed) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }
  function deal() { const map = MAPS[C].slice(C === 7 ? 9 - N : 0), test = (T, r, c) => typeof T[r]?.[c] === "number";
    for (let s = Q.has("still") ? (C === 7 ? 11 : 5) : 1 + (Math.random() * 1e6 | 0); ; s++) { const q = rnd(s * 7919 + 17), T = map.map(x => [...x].map(ch => ch === "." ? 0 : ch)); for (let r = 0; r < N; r++) for (let c = 0; c < C; c++) if (T[r][c] === 0) { let t, k = 0; do t = q() * 5 | 0; while (k++ < 20 && ((T[r][c - 1] === t && T[r][c - 2] === t) || (T[r - 1]?.[c] === t && T[r - 2]?.[c] === t))); T[r][c] = t; } const n = moves(T); if (n.length >= 7 && n.some(m => m[0] > 1 && m[0] < N - 3) && !trio(T)) return T; } }
  const trio = T => { for (let r = 0; r < N; r++) for (let c = 0; c < C; c++) { const t = T[r][c]; if (typeof t !== "number") continue; if (T[r][c + 1] === t && T[r][c + 2] === t) return true; if (T[r + 1]?.[c] === t && T[r + 2]?.[c] === t) return true; } return false; };
  function moves(T) { const o = [], num = (r, c) => typeof T[r]?.[c] === "number"; for (let r = 0; r < N; r++) for (let c = 0; c < C; c++) for (const [dr, dc] of [[0, 1], [1, 0]]) if (num(r, c) && num(r + dr, c + dc) && T[r][c] !== T[r + dr][c + dc]) { const a = T[r][c], b = T[r + dr][c + dc]; T[r][c] = b; T[r + dr][c + dc] = a; if (trio(T)) o.push([r, c, r + dr, c + dc]); T[r][c] = a; T[r + dr][c + dc] = b; } return o; }
  const plain = () => G.map(x => x.map(p => p ? p.t : null));
  function make(t, r, c) { const e = document.createElement("div"); e.className = "pc" + (t === "box" ? " cr" : typeof t === "string" ? " sp" : ""); e.innerHTML = `<img src="${pic(t)}" alt="">`; el.append(e); const p = { t, r, c, e }; size1(p); return p; }
  const size1 = p => { p.e.style.width = p.e.style.height = px(cell); p.e.style.transform = pos(p); };
  // a turned iPad or a hidden address bar never deals a begun game anew: the new size waits for the next one
  const want = (c, n) => { wc = c; wn = n; if (state !== "match" || !el.firstChild) { C = c; N = n; } }, org = (x, y) => { ox = x; oy = y; gr = null; };
  function size(s) { cell = s; el.style.width = px(C * s); el.style.height = px(N * s); $$(".cell", el).forEach((d, i) => { d.style.cssText = `width:${s}px;height:${s}px;left:${i % C * s}px;top:${(i / C | 0) * s}px`; }); G.flat().forEach(p => p && size1(p)); }
  function start() { run0++; if (wc !== C || wn !== N) { C = wc; N = wn; layout(); } chain = 0; hot = []; next = null; d0 = null; gr = null; shoot = []; ring = []; beam = []; el.innerHTML = ""; for (let i = 0; i < C * N; i++) { const d = document.createElement("div"); d.className = "cell"; d.innerHTML = "<i></i>"; el.append(d); } G = deal().map((x, r) => x.map((ch, c) => make(ch === "#" ? "box" : ch === ">" ? "rocket" : ch === "o" ? "bomb" : ch === "@" ? "donut" : ch, r, c))); goal = [8, 6]; shown = [8, 6]; mv = 18; flying = 0; $$(".plus").forEach(e => e.remove()); busy = false; disarm(); left = [3, 2, 1]; $$(".help .rnd:not(.cool)").forEach((b, i) => { b.classList.remove("nil"); $("em", b).textContent = left[i]; }); size(cell); hud(); hint(); }
  let shown = [8, 6]; const hud = () => { [0, 1].forEach(i => { const e = $("#g" + i), v = Math.max(0, shown[i]); e.textContent = v || "✓"; e.parentNode.classList.toggle("ok", !v); }); $("#moves").textContent = mv; };
  // four quiet seconds: one possible pair sways once
  function hint() { clearTimeout(nudge); if (STILL) return; nudge = setTimeout(() => { if (state !== "match") return; if (!busy && !arm) { const o = moves(plain()), m = o[o.length * Math.random() | 0]; if (m) for (const [p, k] of [[at(m[0], m[1]), 1], [at(m[2], m[3]), -1]]) { const dx = (m[3] - m[1]) * k * cell * .16, dy = (m[2] - m[0]) * k * cell * .16; $("img", p.e).animate([{ transform: "none" }, { transform: `translate(${dx}px,${dy}px) scale(1.06)` }, { transform: "none" }, { transform: `translate(${dx}px,${dy}px) scale(1.06)` }, { transform: "none" }], { duration: 760, easing: "ease-in-out" }); } } hint(); }, 4000); }
  const mid = p => [ox + (p.c + .5) * cell, oy + (p.r + .5) * cell], goalAt = i => (gr ??= $$(".gs img").map(rect))[i];
  // what is wanted flies to the panel and is counted when it arrives
  function toGoal(p, i) { const [x, y] = mid(p), t = goalAt(i), my = run0; flying++; fly(`img/${i ? "box" : "p-red"}.webp`, x, y, t.left + t.width / 2, t.top + t.height / 2, cell * .8, 0, (Math.random() - .5) * 60, 460).then(() => { if (my !== run0) return; flying--; shown[i]--; hud(); bump($$(".gs img")[i], 1.25); snd("goal", .7, .96 + Math.random() * .1); }); }
  const count = p => { const i = p.t === 0 ? 0 : p.t === "box" ? 1 : -1; if (i >= 0 && goal[i] > 0) { goal[i]--; toGoal(p, i); } };
  function kill(p) { if (G[p.r][p.c] !== p) return; G[p.r][p.c] = null; const [x, y] = mid(p); burst(x, y, 8, good(p) ? A[p.t] : p.t === "box" ? "#dff3fa" : "#ffd23d"); 
    if (p.t === "box") { $("img", p.e).src = pic("box-open"); snd("crate", .9, .92 + Math.random() * .2); } count(p); anim(p, [{ transform: pos(p) + " scale(1)" }, { transform: pos(p) + " scale(1.16)", offset: .35 }, { transform: pos(p) + " scale(0)" }], { duration: p.t === "box" ? 240 : 170, easing: "ease-in", fill: "forwards" }).then(() => p.e.remove()); }
  // a list of [piece, when]: the rocket bursts each one as it passes, a bomb in a ring, a donut one after another
  function plan(p, t0 = 0, seen = new Map, tint = 0) { seen.set(p, t0); const add = (q, t) => { if (!q || seen.has(q)) return; if (good(q) || q.t === "box") seen.set(q, t); else plan(q, t, seen); };
    if (p.t === "rocket") { shoot.push([p, t0]); G[p.r].forEach(q => add(q, t0 + Math.abs(q ? q.c - p.c : 0) * 32)); } else if (p.t === "bomb") { ring.push([p, t0]); for (let r = -1; r < 2; r++) for (let c = -1; c < 2; c++) add(at(p.r + r, p.c + c), t0 + 60 + (Math.abs(r) + Math.abs(c)) * 20); } else if (p.t === "donut") { const k = tint; let i = 0; G.flat().forEach(q => { if (q?.t === k) { beam.push([p, q, t0 + i * 45]); add(q, t0 + 120 + i++ * 45); } }); } return seen; }
  let shoot = [], ring = [], beam = [];
  async function fire(seen) { const at0 = (t, f) => setTimeout(f, t), my = run0;
    for (const [p, t] of shoot) at0(t, () => { const y = p.r * cell, x = p.c * cell; snd("rocket", .8); buzz(10); for (const k of [-1, 1]) { const e = document.createElement("div"), d = k > 0 ? C - p.c : p.c + 1; e.style.cssText = `position:absolute;left:${x}px;top:${y}px;width:${cell}px;height:${cell}px;z-index:5`; e.innerHTML = `<i style="position:absolute;top:30%;height:40%;width:${cell * 2.2}px;${k > 0 ? "right:50%" : "left:50%"};border-radius:9em;background:linear-gradient(${k > 0 ? 90 : 270}deg,rgba(255,255,255,0),rgba(255,240,170,.95))"></i><img src="${pic("rocket")}" style="position:relative;width:100%;height:100%;object-fit:contain;transform:scaleX(${k})">`; el.append(e); e.animate([{ transform: "none" }, { transform: `translateX(${k * d * cell}px)` }], { duration: d * 32 + 20, easing: "linear" }).finished.then(() => e.remove()); } });
    for (const [p, t] of ring) at0(t, () => { const e = document.createElement("i"); e.style.cssText = `position:absolute;left:${(p.c - 1) * cell}px;top:${(p.r - 1) * cell}px;width:${cell * 3}px;height:${cell * 3}px;border-radius:50%;z-index:5;background:radial-gradient(closest-side,rgba(255,255,255,.95),rgba(255,214,90,.85) 45%,rgba(255,170,40,0))`; el.append(e); snd("bomb"); buzz([18, 20, 26]); e.animate([{ transform: "scale(.2)", opacity: 1 }, { transform: "scale(1.15)", opacity: 1, offset: .5 }, { transform: "scale(1.3)", opacity: 0 }], { duration: 300, easing: "ease-out" }).finished.then(() => e.remove()); });
    if (beam.length) snd("zap");
    for (const [p, q, t] of beam) at0(t, () => { const dx = (q.c - p.c) * cell, dy = (q.r - p.r) * cell, e = document.createElement("i"); e.style.cssText = `position:absolute;left:${(p.c + .5) * cell}px;top:${(p.r + .5) * cell - 3}px;width:${Math.hypot(dx, dy)}px;height:6px;border-radius:3px;z-index:5;transform-origin:0 50%;background:linear-gradient(90deg,#fff,#ffe169);`; el.append(e); const r = `rotate(${Math.atan2(dy, dx)}rad)`; e.animate([{ transform: r + " scaleX(0)", opacity: 1 }, { transform: r + " scaleX(1)", opacity: 1, offset: .45 }, { transform: r + " scaleX(1)", opacity: 0 }], { duration: 260 }).finished.then(() => e.remove()); });
    shoot = []; ring = []; beam = []; let last = 0; for (const [p, t] of seen) { last = Math.max(last, t); at0(t, () => my === run0 && kill(p)); } await wait(last + 150); }
  function lines() { const s = new Set; for (const [dr, dc] of [[0, 1], [1, 0]]) for (let r = 0; r < N; r++) for (let c = 0; c < C; c++) { const a = at(r, c), b = at(r + dr, c + dc), d = at(r + 2 * dr, c + 2 * dc); if (good(a) && good(b) && good(d) && a.t === b.t && a.t === d.t) s.add(a).add(b).add(d); } return s; }
  // four in a line leave a rocket, a corner or a cross a bomb, five a donut: where the finger was, else in the middle
  function gifts(s) { const left = new Set(s), o = []; while (left.size) { const a = left.values().next().value, g = [a]; left.delete(a); for (let i = 0; i < g.length; i++) for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const q = at(g[i].r + dr, g[i].c + dc); if (q && left.has(q) && q.t === a.t) { left.delete(q); g.push(q); } }
      const in2 = (r, c) => g.some(q => q.r === r && q.c === c), len = (q, dr, dc) => { let n = 1, k = 1; while (in2(q.r + dr * k, q.c + dc * k)) n++, k++; k = 1; while (in2(q.r - dr * k, q.c - dc * k)) n++, k++; return n; }; let h = 0, v = 0; g.forEach(q => { h = Math.max(h, len(q, 0, 1)); v = Math.max(v, len(q, 1, 0)); });
      const t = Math.max(h, v) > 4 ? "donut" : h > 2 && v > 2 ? "bomb" : g.length > 3 ? "rocket" : ""; if (t) o.push([g.find(q => hot.includes(q)) || (t === "bomb" && g.find(q => len(q, 0, 1) > 2 && len(q, 1, 0) > 2)) || g[g.length >> 1], t]); } return o; }
  function turn(p, t) { const [x, y] = mid(p); count(p); p.t = t; p.e.classList.add("sp"); $("img", p.e).src = pic(t); burst(x, y, 12, "#fff"); bump($("img", p.e), 1.45); snd("made", .8); }
  async function settle() { const w = []; for (let c = 0; c < C; c++) { let k = N - 1; for (let r = N - 1; r >= 0; r--) { const p = G[r][c]; if (!p) continue; if (p.t === "box") { k = r - 1; continue; } if (k !== r) { G[k][c] = p; G[r][c] = null; w.push([p, r, k]); p.r = k; } k--; } let n = 0; for (let r = k; r >= 0; r--) { n++; const p = make(Math.random() * 5 | 0, r, c); G[r][c] = p; w.push([p, -n, r]); } }
    await Promise.all(w.map(([p, a, b]) => { const d = 90 + Math.sqrt(b - a) * 105, x = `translate(${p.c * cell}px,`; p.e.style.transform = pos(p); return anim(p, [{ transform: x + a * cell + "px)", easing: "cubic-bezier(.45,0,.85,.65)" }, { transform: x + b * cell + "px) scale(1)", offset: .8 }, { transform: x + (b * cell + cell * .05) + "px) scale(1.06,.9)", offset: .9 }, { transform: pos(p) + " scale(1)" }], { duration: d + 90 }); })); if (w.length) snd("land", Math.min(.5, .12 * w.length)); }
  async function run(still) { const my = run0; hud(); hint(); if (!still) await settle(); let s; while (my === run0 && (s = lines()).size) { SND.pop(++chain); const born = gifts(s); hot = []; for (const p of [...s]) for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const q = at(p.r + dr, p.c + dc); if (q?.t === "box") s.add(q); } born.forEach(([p, t]) => s.delete(p)); s.forEach(kill); born.forEach(([p, t]) => turn(p, t)); await wait(140); await settle(); } if (my !== run0) return; chain = 0;
    if (goal[0] <= 0 && goal[1] <= 0) { busy = true; while (flying > 0) await wait(40); await wait(220); if (state === "match" && my === run0) go("win"); return; } if (!moves(plain()).length) await mix(); if (mv <= 0) { await plus5(); if (my !== run0) return; mv = 5; hud(); bump($("#moves"), 1.4); snd("goal", .7); const bx = G.flat().find(p => p?.t === "box" && good(at(p.r - 1, p.c))); if (bx) turn(at(bx.r - 1, bx.c), "bomb"); else snd("made", .8); } free(); }
  // the moves are out: five more come, seen on their way to the panel
  async function plus5() { const e = document.createElement("b"), t = rect($("#moves")), x = ox + C * cell / 2, y = oy + N * cell / 2; e.className = "plus"; e.textContent = "+5"; app.append(e); snd("made", .8); const at = (x, y, k) => `translate(${x}px,${y}px) translate(-50%,-50%) scale(${k})`;
    await e.animate([{ transform: at(x, y, .3), opacity: 0 }, { transform: at(x, y, 1.15), opacity: 1, offset: .2, easing: OUT }, { transform: at(x, y, 1), opacity: 1, offset: .34 }, { transform: at(x, y, 1), opacity: 1 }], { duration: 700 }).finished;
    await e.animate([{ transform: at(x, y, 1) }, { transform: at(t.left + t.width / 2, t.top + t.height / 2, .36) }], { duration: 460, easing: "cubic-bezier(.5,0,.5,1)", fill: "forwards" }).finished; e.remove(); }
  // no move left, or the whisk: the goods change places
  async function mix() { const g = G.flat().filter(good), T = plain(); let k = 0; do { const t = g.map(p => p.t); for (let i = t.length - 1; i; i--) { const j = Math.random() * (i + 1) | 0; [t[i], t[j]] = [t[j], t[i]]; } g.forEach((p, i) => T[p.r][p.c] = t[i]); } while ((trio(T) || moves(T).length < 3) && k++ < 400);
    snd("swap"); await Promise.all(g.map(p => anim(p, [{ transform: pos(p) }, { transform: `translate(${(C - 1) / 2 * cell}px,${(N - 3) / 2 * cell}px) scale(.5) rotate(200deg)` }], { duration: 260, easing: "ease-in", fill: "forwards" }))); g.forEach(p => { p.t = T[p.r][p.c]; $("img", p.e).src = pic(p.t); p.e.getAnimations().forEach(a => a.cancel()); }); snd("swap"); await Promise.all(g.map(p => anim(p, [{ transform: `translate(${(C - 1) / 2 * cell}px,${(N - 3) / 2 * cell}px) scale(.5) rotate(-120deg)` }, { transform: pos(p) }], { duration: 320, easing: OUT }))); }
  async function use(p, tint) { busy = true; chain = 0; mv--; hud(); await fire(plan(p, 0, new Map, tint)); run(); }
  async function swap(a, b) { busy = true; hint(); const sw = (p, q) => { [p.r, p.c, q.r, q.c] = [q.r, q.c, p.r, p.c]; G[p.r][p.c] = p; G[q.r][q.c] = q; }, fa = pos(a), fb = pos(b); sw(a, b); a.e.style.zIndex = 2; a.e.style.transform = pos(a); b.e.style.transform = pos(b); snd("swap", .6); await Promise.all([anim(a, [{ transform: fa + " scale(1.16)" }, { transform: pos(a) + " scale(1)" }], { duration: 130, easing: "ease-out" }), anim(b, [{ transform: fb }, { transform: pos(b) }], { duration: 130, easing: "ease-out" })]); a.e.style.zIndex = "";
    const pw = [a, b].find(p => !good(p)); if (pw) { const o = pw === a ? b : a; return use(pw, good(o) ? o.t : 0); } if (!lines().size) { sw(a, b); const x = pos(a), y = pos(b); a.e.style.transform = x; b.e.style.transform = y; snd("nope", .7); await Promise.all([anim(a, [{ transform: fb }, { transform: x }], { duration: 150 }), anim(b, [{ transform: fa }, { transform: y }], { duration: 150 })]); return free(); } mv--; chain = 0; hot = [a, b]; run(true); }
  /* helpers: the pin breaks one thing, the cream makes a good a rocket, the whisk stirs the board */
  const disarm = () => { arm = null; $("#match").classList.remove("aim", "bag"); $$(".rnd.arm").forEach(b => b.classList.remove("arm")); }, I = { pin: 0, bag: 1, whisk: 2 };
  function spend(k) { const i = I[k], b = $$(".help .rnd")[i]; $("em", b).textContent = --left[i]; if (!left[i]) b.classList.add("nil"); disarm(); }
  async function help(k, b) { if (!left[I[k]]) { snd("nope", .7); return void b.animate([{ transform: "none" }, { transform: "translateX(-4px)" }, { transform: "translateX(4px)" }, { transform: "none" }], { duration: 180 }); } if (k === "whisk") { const my = run0; while (busy && my === run0) await wait(40); if (my !== run0 || !left[2]) return; spend(k); busy = true; await mix(); return free(); } if (arm === k) return disarm(); disarm(); arm = k; b.classList.add("arm"); $("#match").classList.add("aim"); $("#match").classList.toggle("bag", k === "bag"); }
  async function aimed(p) { const k = arm; if (k === "bag" && !good(p)) return shy(p); spend(k); busy = true; chain = 0; const my = run0, r = { left: ox, top: oy }, e = new Image(); e.src = `img/${k}.webp`; e.style.cssText = `position:absolute;left:${r.left + p.c * cell}px;top:${r.top + p.r * cell - cell * .5}px;width:${cell * 1.3}px;z-index:9;transform-origin:20% 90%`; app.append(e);
    await e.animate([{ transform: "translateY(-30px) rotate(25deg)", opacity: 0 }, { transform: "translateY(-10px) rotate(38deg)", opacity: 1, offset: .45 }, { transform: "rotate(-14deg)", opacity: 1, offset: .75 }, { transform: "rotate(-8deg)", opacity: 0 }], { duration: 380, easing: "ease-in" }).finished; e.remove(); if (my !== run0) return; buzz(14);
    if (k === "pin") { if (good(p) || p.t === "box") { snd("crumb", .8); kill(p); await wait(150); } else await fire(plan(p)); return run(); } p.t = "rocket"; p.e.classList.add("sp"); $("img", p.e).src = pic("rocket"); const [x, y] = mid(p); burst(x, y, 12, "#fff"); bump($("img", p.e), 1.4); snd("made", .8); free(); }
  const shy = p => { snd("nope", .5); anim(p, [{ transform: pos(p) }, { transform: pos(p) + " rotate(-3deg)" }, { transform: pos(p) + " rotate(3deg)" }, { transform: pos(p) }], { duration: 160 }); };
  /* the finger is never refused: a move made while the board still falls is done as soon as it rests */
  let d0 = null, next = null; const spot = e => [Math.floor((e.clientY - oy) / cell), Math.floor((e.clientX - ox) / cell)];
  function free() { busy = false; $$(".pc.sel", el).forEach(e => e !== d0?.p.e && e.classList.remove("sel")); const n = next; next = null; if (!n || performance.now() - n.t > 1200) return; if (n.aim) { const p = at(n.r, n.c); if (p && arm) aimed(p); } else act(n.r, n.c, n.dr, n.dc); }
  function act(r, c, dr, dc) { if (busy) { next = { r, c, dr, dc, t: performance.now() }; return; } const p = at(r, c), q = at(r + dr, c + dc); if (!p || p.t === "box") return; if (!dr && !dc) return void (good(p) || use(p, 0)); if (q && q.t !== "box") swap(p, q); }
  el.addEventListener("pointerdown", e => { if (quiet() || d0) return; hint(); // one finger plays, a second one or the palm is not heard
    const [r, c] = spot(e), p = at(r, c); if (!p) return; if (arm) return busy ? void (next = { r, c, aim: 1, t: performance.now() }) : aimed(p); if (p.t === "box") return void (busy || shy(p)); d0 = { id: e.pointerId, p, r, c, x: e.clientX, y: e.clientY }; p.e.classList.add("sel"); });
  addEventListener("pointermove", e => { if (d0?.id !== e.pointerId) return; const dx = e.clientX - d0.x, dy = e.clientY - d0.y; if (Math.max(Math.abs(dx), Math.abs(dy)) < cell * .35) return; const { p, r, c } = d0; p.e.classList.remove("sel"); d0 = null; Math.abs(dx) > Math.abs(dy) ? act(r, c, 0, Math.sign(dx)) : act(r, c, Math.sign(dy), 0); });
  addEventListener("pointercancel", e => { if (d0?.id !== e.pointerId) return; d0.p.e.classList.remove("sel"); d0 = null; }); addEventListener("pointerup", e => { if (d0?.id !== e.pointerId) return; const { p, r, c } = d0; p.e.classList.remove("sel"); d0 = null; act(r, c, 0, 0); });
  return { start, want, disarm, set mv(v) { mv = v; hud(); }, org, grid: () => plain(), get busy() { return busy; }, stop: () => { run0++; clearTimeout(nudge); disarm(); d0 = null; }, size, help, moves: () => moves(plain()).length, get C() { return C; }, get N() { return N; }, get goal() { return goal; }, set goal(v) { goal = v; shown = [...v]; hud(); } };
})();

/* ---- «Башня»: round layers, each hung on a pulley under the awning ---- */
const Tw = (() => {
  const root = $("#tw"); let L = [], lw = 250, hh = 90, st = 50, mv = null, r = 0, t0 = 0, wd, rig, cam = 0, lock = false, run = 0, row = 0;
  const START = [[0, 1], [.012, 1], [-.015, .98], [.01, .965], [-.012, .95]], ORD = [0, 3, 1, 4, 2, 5], GOAL = 10, pl = () => lw * (mode === "ph" ? 1.05 : 1.2);
  // the layer turns just inside the edge (on a lying iPad: before the panels); a layer laid by less than half of itself falls
  const swing = w => Math.min(mode === "ipl" ? W / 2 - w / 2 - (parseFloat(app.style.getPropertyValue("--lx")) + 10.5 * R) : (W - w) / 2 - 6, lw * (mode === "ph" ? 1.05 : mode === "ipp" ? .7 : .84)), missAt = w => w * .5;
  const baseY = () => H - (mode === "ph" ? 3.4 : 2.4) * R - pl() * .4, railY = () => (mode === "ipl" ? 4.2 : 15.7) * R;
  function size() { lw = mode === "ph" ? W * .44 : mode === "ipl" ? Math.min(W * .25, H * .37) : Math.min(W * .42, H * .33); hh = lw * .37; st = hh * .575; if (state === "tower" && wd) rebuild(); }
  // the iPad was turned: the same cake is built anew for the new screen, a layer on its way hangs again
  function rebuild() { run++; rig?.remove(); rig = null; $$(".ly", wd).forEach(e => e.remove()); L.forEach(o => wd.append(o.e = layer(o.k))); draw(); if (L.length >= GOAL) return void setTimeout(() => state === "tower" && go("win"), 300); hang(); lock = false; }
  // the n-th layer: its lowest point stands on the front edge of the top below it
  const yOf = n => baseY() - n * st + lw * .047 - hh, xOf = o => W / 2 + o.x * lw - o.w * lw / 2;
  const box = (e, x, y, w) => Object.assign(e.style, { left: px(x), top: px(y), width: px(w), height: px(hh) });
  function draw() { if (!wd) return; L.forEach((o, i) => box(o.e, xOf(o), yOf(i), o.w * lw)); const s = $(".stb", wd), w = pl(); Object.assign(s.style, { width: px(w), left: px(W / 2 - w / 2), top: px(baseY() - w * .078) }); cam = view(); wd.style.transform = `translateY(${px(cam)})`; const rl = $(".rail", root); rl.style.top = px(railY()); }
  // the camera: the place for the next layer never comes nearer than this to the awning
  const view = () => Math.max(0, railY() + lw * (mode === "ipl" ? .5 : .62) + hh * .9 - yOf(L.length));
  const layer = k => { const e = document.createElement("div"); e.className = "ly"; e.innerHTML = `<img src="img/y${k}.webp" alt="">`; return e; };
  function hang() { rig?.remove(); rig = null; const a = L[L.length - 1], k = ORD[L.length % 6], w = a.w * lw, y0 = railY(), y = yOf(L.length) + cam - hh * 1.05, e = layer(k), ty = y - y0 + hh * .24, hk = lw * .2; rig = document.createElement("div"); rig.className = "rig"; Object.assign(rig.style, { top: px(y0), width: px(w), height: px(1) });
    rig.innerHTML = `<div class="up"><svg width="${w}" height="${ty}"><g fill="none" stroke-linecap="round"><path id="c" d="M${w / 2} ${hk}L${w * .09} ${ty}M${w / 2} ${hk}L${w * .91} ${ty}" stroke="#1a4a60" stroke-width="${R * .55}"/><path d="M${w / 2} ${hk}L${w * .09} ${ty}M${w / 2} ${hk}L${w * .91} ${ty}" stroke="#ffd23d" stroke-width="${R * .28}"/></g></svg><img class="trl" src="img/trolley.webp" alt="" style="width:${lw * .2}px;top:${lw * .01}px"></div>`; box(e, 0, y - y0, w); rig.append(e); root.append(rig); mv = { w: a.w, k, e, x: 0 }; }
  function start() { stop(); run++; lock = false; row = 0; root.innerHTML = `<div class="rail"></div><div class="wd"><img class="stb" src="img/stand.webp" alt=""></div>`; rig = null; wd = $(".wd", root); L = START.map((f, i) => { const e = layer(ORD[i % 6]); wd.append(e); return { x: f[0], w: f[1], k: ORD[i % 6], e }; }); draw(); hang(); $("#tn").textContent = L.length; if (STILL) { mv.x = W / 2 - lw / 2 - swing(lw) * (mode === "ph" ? .6 : .3); rig.style.transform = `translateX(${px(mv.x)})`; } else { t0 = performance.now(); r = requestAnimationFrame(loop); } }
  function loop(t) { if (mv && !lock) { const w = mv.w * lw, amp = swing(w); mv.x = W / 2 - w / 2 + Math.sin((t - t0) / 700 - 1.57) * amp; rig.style.transform = `translateX(${px(mv.x)})`; } r = requestAnimationFrame(loop); }
  async function drop() { if (lock || !mv || STILL) return; lock = true; const my = run, a = L[L.length - 1], n = L.length, me = mv, w = me.w * lw, al = xOf(a), d = me.x - al, ad = Math.abs(d), y1 = yOf(n) + cam, y0 = y1 - hh * 1.05;
    $(".up", rig).animate([{ transform: "none", opacity: 1 }, { transform: `translateY(${px(-lw * .25)})`, opacity: 0 }], { duration: 160, easing: "ease-in", fill: "forwards" }); const e = me.e; box(e, me.x, yOf(n), w); wd.append(e);
    await e.animate([{ transform: `translateY(${px(y0 - y1)})` }, { transform: "none" }], { duration: 170, easing: "cubic-bezier(.5,0,.9,.5)" }).finished; if (my !== run) return; const neat = ad < lw * .03; buzz(neat ? [12, 24, 14] : 10);
    if (ad >= missAt(w)) { row = 0; snd("flop"); buzz([60, 40, 90]); const k = Math.sign(d); e.animate([{ transform: "none" }, { transform: `translate(${px(k * w * .42)},${px(st * .5)}) rotate(${k * 16}deg)`, offset: .3, easing: "cubic-bezier(.5,0,.9,.6)" }, { transform: `translate(${px(k * w * .8)},${px(H * .8)}) rotate(${k * 70}deg)` }], { duration: 640, easing: "ease-out", fill: "forwards" }).finished.then(() => e.remove()); await wait(470); if (my !== run) return; return back(); }
    row = neat ? row + 1 : 0; SND.lay(row); if (!neat) snd("crumb", 1, 1, .05); let l = Math.max(me.x, al), rr = Math.min(me.x + w, al + w); if (neat) { l = al; rr = al + w; for (const x of [l, rr]) burst(x, y1 + hh * .6, 10, x === l ? "#fff" : "#ffd23d"); } const nw = rr - l;
    if (!neat) { const c = document.createElement("div"), cw = w - nw, k = Math.sign(d), cx = k > 0 ? rr : me.x; c.className = "ly ct " + (k > 0 ? "R" : "L"); c.innerHTML = `<img src="img/y${me.k}.webp" alt="" style="width:${w}px;height:${hh}px;${k > 0 ? "right" : "left"}:0">`; box(c, cx, yOf(n), cw); wd.append(c); c.animate([{ transform: "none" }, { transform: `translate(${px(k * (cw * .6 + 14))},${px(st * .3)}) rotate(${k * 14}deg)`, offset: .25, easing: "cubic-bezier(.5,0,.9,.6)" }, { transform: `translate(${px(k * (cw + lw * .3))},${px(H * .75)}) rotate(${k * 80}deg)` }], { duration: 720, easing: "ease-out", fill: "forwards" }).finished.then(() => c.remove()); }
    L.push({ x: (l + nw / 2 - W / 2) / lw, w: nw / lw, k: me.k, e }); $("#tn").textContent = L.length; bump($("#tn"), 1.25); const c0 = cam; draw(); e.style.transformOrigin = "50% 100%"; e.animate([{ transform: "scale(1.04,.84)" }, { transform: "scale(.985,1.05)" }, { transform: "none" }], { duration: 220, easing: "ease-out" }); wd.animate([{ transform: `translateY(${px(c0)})` }, { transform: `translateY(${px(cam)})` }], { duration: 280, easing: OUT });
    if (L.length >= GOAL) { rig.remove(); rig = null; mv = null; await wait(420); if (my === run && state === "tower") go("win"); return; } fresh(); }
  // the next one rides in from the side
  function fresh() { hang(); rig.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 140 }); t0 = performance.now() - (L.length % 2 ? 0 : 700 * Math.PI); lock = false; }
  // a miss: nobody is thrown out. Two layers step down one by one with their number, and one goes on
  async function back() { const my = run, n = Math.max(START.length, L.length - 2); while (L.length > n) { const o = L.pop(); snd("tick"); $("#tn").textContent = L.length; await o.e.animate([{ transform: "none", opacity: 1 }, { transform: `translateY(${px(-st * .5)}) scale(.9)`, opacity: 0 }], { duration: 110, easing: "ease-in", fill: "forwards" }).finished; o.e.remove(); if (my !== run) return; } const c0 = cam; draw(); wd.animate([{ transform: `translateY(${px(c0)})` }, { transform: `translateY(${px(cam)})` }], { duration: 300, easing: OUT }); await wait(c0 === cam ? 0 : 160); if (my === run) fresh(); }
  const stop = () => { cancelAnimationFrame(r); r = 0; run++; };
  // the whole screen is the button, whatever the thumb lies on
  $("#tower").addEventListener("pointerdown", e => e.target.closest("[data-tap]") || quiet() || drop()); return { start, stop, size, get n() { return L.length; } };
})();

addEventListener("pointerup", () => { if (state === "win") wasCake = rect($("#prize .cake")); }, true);
if (STILL) app.classList.add("still"); if (Q.has("day1")) app.classList.add("day1");
// one finger only, nothing zooms or slides away under it
for (const e of ["gesturestart", "dblclick", "contextmenu"]) addEventListener(e, v => v.preventDefault(), { passive: false });
document.addEventListener("touchmove", e => e.cancelable && e.preventDefault(), { passive: false });
let later = 0; const again = () => { if (app.clientWidth !== W || app.clientHeight !== H) layout(); }; addEventListener("resize", () => { again(); clearTimeout(later); later = setTimeout(again, 350); });
layout(); dress(); dressPrize();
// the first screen is shown whole, not piece by piece; the rest is fetched behind it
const keep = [], pre = n => { const i = new Image(); i.src = url(n); keep.push(i); return i.decode().catch(() => 0); };
const show = () => { if (state) return; app.classList.add("rdy"); go(Q.get("s") || "home"); [mode === "ipl" ? "port" : "wide", "wall", "sky", "hero-cut", "hero-b", "stand", "trolley", "star", "y0", "y1", "y2", "y3", "y4", "y5", ..."p-red p-green p-gold p-blue p-pink box box-open rocket bomb donut".split(" ").map(n => "t-" + n), "g1", "g2", "g6", "g5", "close"].reduce((p, n) => p.then(() => pre(n)), Promise.resolve()); };
Promise.race([Promise.all([...[mode === "ipl" ? "wide" : "port", "hero", "table", "em-match", "em-tower", "logo"].map(pre), document.fonts ? document.fonts.load("900 20px Nunito", "Три 14") : 0]), wait(5000)]).then(show, show);
