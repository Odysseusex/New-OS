// «Игра» — the film for the buyer's screen (the till's second monitor), 16:9, silent, looping.
// The living characters are short clips (assets/igra/clips/<name>/NNN.jpg, 24 fps, 120 frames, first
// frame = last frame, so they loop); everything else is HTML animated by one GSAP timeline.
// Frames:  node tools/clips.js      Render:  node tools/render.js --html igra.html --out out/igra.mp4
// Every figure here mirrors the game's rules (packages/shared/src/game.ts): the flame's bonus is
// +1 % / +2 % / +3 % of points at 2 / 4 / 8 weeks in a row, the collection is 17 cards.
(function () {
  const V = window.V;
  const A = "../assets/";
  const G = A + "igra/";
  const T = { hook: [0, 7.5], flame: [7.5, 10.5], coll: [18, 10], gift: [28, 7], tower: [35, 8], call: [43, 9] };
  const END = T.call[0] + T.call[1];
  V.cfg.duration = END;
  const CUTS = [T.flame[0], T.coll[0], T.gift[0], T.tower[0], T.call[0]];
  const BONUS = [{ weeks: 2, percent: 1 }, { weeks: 4, percent: 2 }, { weeks: 8, percent: 3 }];
  const CARDS = ["patyr", "village", "keremet", "baguette", "borodinsky", "pirozhok", "samsa", "vatrushka", "nut-bun", "bun", "plushka", "frambini", "banana", "napoleon", "cheesecake", "norwegian", "medovik"];

  const FLAME = `<svg viewBox="0 0 100 115"><path d="M50 4c7 22 32 32 32 62a32 32 0 0 1-64 0c0-14 7-23 14-32 3 9 7 15 12 15-5-15-2-30 6-45z" fill="#ff4b2b"/><path d="M50 22c6 18 24 26 24 48a24 24 0 0 1-48 0c0-10 5-17 10-23 3 7 6 11 10 11-4-12-2-24 4-36z" fill="#ff9600"/><path d="M50 58c5 9 15 14 15 26a15 15 0 0 1-30 0c0-10 8-15 15-26z" fill="#ffe14d"/></svg>`;
  const LOCK = `<svg width="34" height="34" viewBox="0 0 24 24"><rect x="4" y="10" width="16" height="11" rx="3" fill="#d9c4a6"/><path d="M8 10V7a4 4 0 0 1 8 0v3" fill="none" stroke="#d9c4a6" stroke-width="2.6" stroke-linecap="round"/></svg>`;

  // ── helpers ────────────────────────────────────────────────────────────
  const words = (text) => text.split(" ").map((w) => `<span>${w} </span>`).join("");
  const letters = (text) => Array.from(text).map((c) => `<span>${c === " " ? "&nbsp;" : c}</span>`).join("");
  const pop = (tl, els, at, { stagger = 0.05, y = 46, dur = 0.55 } = {}) => {
    gsap.set(els, { autoAlpha: 0, y, scale: 0.7 });
    tl.to(els, { autoAlpha: 1, y: 0, scale: 1, duration: dur, ease: "back.out(1.9)", stagger }, at);
  };
  const rise = (tl, els, at, { stagger = 0.06, y = 34, dur = 0.5 } = {}) => {
    gsap.set(els, { autoAlpha: 0, y });
    tl.to(els, { autoAlpha: 1, y: 0, duration: dur, ease: "power3.out", stagger }, at);
  };
  // Repeatable "random": the render must give the same frame for the same time.
  const rnd = (seed) => () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
  const CONF = ["#ff9600", "#ffc800", "#58cc02", "#1cb0f6", "#ff5c8a", "#a560f0", "#ff4b2b"];
  const confetti = (root, tl, at, cx, cy, n = 46, seed = 7, spread = 620) => {
    const r = rnd(seed);
    for (let i = 0; i < n; i++) {
      const el = V.h(`<i class="conf" style="background:${CONF[i % CONF.length]}"></i>`);
      root.appendChild(el);
      const a = r() * Math.PI * 2, d = spread * (0.35 + r() * 0.75), up = 160 + r() * 260;
      gsap.set(el, { x: cx, y: cy, autoAlpha: 0, rotation: r() * 360, scale: 0.5 + r() * 0.8 });
      const t = at + r() * 0.12;
      tl.set(el, { autoAlpha: 1 }, t)
        .to(el, { x: cx + Math.cos(a) * d, duration: 1.7, ease: "power2.out" }, t)
        .to(el, { y: cy + Math.sin(a) * d * 0.5 - up, duration: 0.55, ease: "power2.out" }, t)
        .to(el, { y: cy + 520 + r() * 300, duration: 1.25, ease: "power2.in" }, t + 0.55)
        .to(el, { rotation: "+=" + (360 + r() * 720), duration: 1.8, ease: "none" }, t)
        .to(el, { autoAlpha: 0, duration: 0.3 }, t + 1.5);
    }
  };

  // Four-point sparkles (the art's own) twinkling in the free corners of a scene.
  const STAR = (c) => `<svg viewBox="0 0 100 100"><path d="M50 2c5 30 18 43 48 48-30 5-43 18-48 48-5-30-18-43-48-48 30-5 43-18 48-48z" fill="${c}" stroke="#7a4a1e" stroke-width="5" stroke-linejoin="round"/></svg>`;
  const sparkles = (root, tl, dur, spots) => spots.forEach(([x, y, size, c = "#ffd23f"], i) => {
    const el = V.h(`<span class="deco" style="left:${x}px;top:${y}px;width:${size}px;height:${size}px">${STAR(c)}</span>`);
    root.appendChild(el);
    gsap.set(el, { scale: 0, rotation: -30, autoAlpha: 0 });
    const period = 1.9 + (i % 3) * 0.35;
    for (let t = 0.8 + i * 0.37; t < dur - 1; t += period) {
      tl.to(el, { scale: 1, rotation: 10, autoAlpha: 1, duration: 0.45, ease: "back.out(2.5)" }, t)
        .to(el, { scale: 0, rotation: 50, autoAlpha: 0, duration: 0.4, ease: "power2.in" }, t + 0.95);
    }
  });

  // ── clips ──────────────────────────────────────────────────────────────
  const clips = [];
  const clip = (name, key, { x = 0, y = 0, s = 1 } = {}) => {
    const [start, dur] = T[key];
    const el = V.h(`<img class="clip" alt="" src="${G}clips/${name}/001.jpg">`);
    gsap.set(el, { x, y, scale: s });
    clips.push({ el, name, start, end: start + dur, frame: 1 });
    return el;
  };
  const showFrame = (c, t) => {
    if (t < c.start - 0.7 || t > c.end + 0.7) return null;
    const local = (((t - c.start) % 5) + 5) % 5;
    const n = (Math.floor(local * 24 + 1e-6) % 120) + 1;
    if (n === c.frame) return null;
    c.frame = n;
    c.el.src = `${G}clips/${c.name}/${String(n).padStart(3, "0")}.jpg`;
    return c.el.decode().catch(() => null);
  };
  // A frame of the film is ready only when the clips' own frames are decoded, so seeking is async.
  V.afterBoot = () => {
    const seek = window.__seek;
    window.__seek = (t) => {
      seek(t);
      return Promise.all(clips.map((c) => showFrame(c, t))).then(() => true);
    };
    return window.__seek(0);
  };

  // ── always on screen: the QR, and the wipes between scenes ─────────────
  V.scene({
    id: "fx", layer: "persistent", start: 0, duration: END,
    html: `<i class="wipe w1"></i><i class="wipe w2"></i><i class="wipe w3"></i>
      <div class="qrcard"><div class="qr"><img src="${A}qr-app-plain.svg" alt=""><i><img src="${A}icon-192.png" alt=""></i></div><b>Игра в приложении</b><em>ar-amir.com/app</em></div>`,
    build({ tl, q, qa }) {
      const [w1, w2, w3] = qa(".wipe");
      gsap.set([w1, w2, w3], { skewX: -12, xPercent: -112 });
      const cover = (c) => [w1, w2, w3].forEach((w, i) => tl.set(w, { xPercent: -112 }, c - 0.5 + i * 0.06 - 0.01).to(w, { xPercent: 0, duration: 0.34, ease: "power2.in" }, c - 0.46 + i * 0.06));
      const leave = (c) => [w3, w2, w1].forEach((w, i) => tl.to(w, { xPercent: 112, duration: 0.36, ease: "power2.out" }, c + 0.04 + i * 0.06));
      // The film loops: it opens with the wipe leaving and ends with it covering the frame.
      tl.set([w1, w2, w3], { xPercent: 0 }, 0);
      leave(0);
      CUTS.forEach((c) => { cover(c); leave(c); });
      cover(END);
      const card = q(".qrcard");
      CUTS.forEach((c) => tl.to(card, { scale: 1.06, duration: 0.18, ease: "power2.out", yoyo: true, repeat: 1 }, c + 0.5));
      tl.to(card, { scale: 1.74, duration: 0.75, ease: "back.out(1.5)" }, T.call[0] + 0.75)
        .to(card, { scale: 1.8, duration: 0.5, ease: "sine.inOut", yoyo: true, repeat: 7 }, T.call[0] + 1.9)
        .to(card, { scale: 1, duration: 0.5, ease: "power2.inOut" }, END - 0.95);
    },
  });

  // ── 1. hook ────────────────────────────────────────────────────────────
  V.scene({
    id: "hook", start: T.hook[0], duration: T.hook[1],
    html: `<div class="hook-top">
        <div class="eyebrow"><img src="${A}icon-192.png" alt="">Новое в приложении Ar Amir</div>
        <h1 class="title t-or">${letters("Игра")}</h1>
      </div>
      <div class="hook-chips">
        <div class="chip" style="background:var(--red)">${FLAME}Огонёк</div>
        <div class="chip" style="background:var(--green)"><img src="${G}vatrushka.webp" alt="">Коллекция</div>
        <div class="chip" style="background:var(--blue)"><img src="${G}norwegian.webp" alt="">Башня торта</div>
      </div>`,
    build({ root, tl, q, qa }) {
      sparkles(root, tl, T.hook[1], [[1500, 70, 70], [1740, 250, 90, "#ff9600"], [1380, 250, 54], [1650, 470, 60]]);
      root.prepend(clip("k1", "hook", { x: 40, y: 216, s: 0.8 }));
      pop(tl, q(".eyebrow"), 0.5);
      gsap.set(qa(".title span"), { autoAlpha: 0, y: 120, rotation: -14, scale: 0.5 });
      tl.to(qa(".title span"), { autoAlpha: 1, y: 0, rotation: 0, scale: 1, duration: 0.7, ease: "back.out(2.2)", stagger: 0.09 }, 0.75);
      tl.to(qa(".title span"), { y: -26, duration: 0.3, ease: "power2.out", yoyo: true, repeat: 1, stagger: 0.08 }, 3.6);
      const chips = qa(".chip");
      gsap.set(chips, { autoAlpha: 0, x: -80, scale: 0.8 });
      tl.to(chips, { autoAlpha: 1, x: 0, scale: 1, duration: 0.55, ease: "back.out(1.8)", stagger: 0.28 }, 1.7);
      confetti(root, tl, 1.0, 420, 250, 40, 11, 560);
    },
  });

  // ── 2. the flame ───────────────────────────────────────────────────────
  V.scene({
    id: "flame", start: T.flame[0], duration: T.flame[1],
    html: `<div class="col">
        <h1 class="title t-re">${letters("Огонёк")}</h1>
        <p class="line">${words("Покупка каждую неделю —")}</p>
        <p class="line">${words("огонёк горит")}</p>
        <div class="weeks">${Array.from({ length: 8 }, (_, i) => {
          const b = BONUS.find((x) => x.weeks === i + 1);
          return `<div class="week"><span class="off">${FLAME}</span><span class="on">${FLAME}</span><small>${i + 1}</small>${b ? `<span class="tag">+${b.percent} %</span>` : ""}</div>`;
        }).join("")}</div>
        <p class="line flame-note">${words("баллов к каждой покупке")}</p>
      </div>`,
    build({ root, tl, q, qa }) {
      sparkles(root, tl, T.flame[1], [[1240, 120, 80], [1560, 200, 60, "#ff9600"], [1760, 90, 96], [1060, 300, 50]]);
      root.prepend(clip("k2", "flame", { x: 290, y: 346, s: 0.68 }));
      pop(tl, qa(".title span"), 0.55, { stagger: 0.06, y: 90 });
      rise(tl, qa(".line:not(.flame-note) span"), 1.1);
      const weeks = qa(".week");
      rise(tl, weeks, 1.9, { stagger: 0.06 });
      weeks.forEach((w, i) => {
        const on = w.querySelector(".on"), tag = w.querySelector(".tag");
        gsap.set(on, { autoAlpha: 0, scale: 0.3 });
        const at = 2.9 + i * 0.55;
        tl.to(on, { autoAlpha: 1, scale: 1, duration: 0.42, ease: "back.out(2.6)" }, at)
          .add(() => w.classList.add("lit"), at).add(() => w.classList.remove("lit"), at - 0.01)
          .to(w, { y: -14, duration: 0.16, ease: "power2.out", yoyo: true, repeat: 1 }, at);
        if (tag) {
          gsap.set(tag, { autoAlpha: 0, scale: 0.3, xPercent: -50, transformOrigin: "50% 100%" });
          tl.to(tag, { autoAlpha: 1, scale: 1, duration: 0.5, ease: "back.out(2.4)" }, at + 0.18);
        }
        tl.to(on, { scaleY: 1.1, scaleX: 0.95, duration: 0.5, ease: "sine.inOut", yoyo: true, repeat: 11, transformOrigin: "50% 90%" }, at + 0.45 + (i % 3) * 0.1);
      });
      rise(tl, qa(".flame-note span"), 7.6);
      tl.to(qa(".tag"), { scale: 1.16, duration: 0.22, ease: "power2.out", yoyo: true, repeat: 1, stagger: 0.14 }, 8.3);
    },
  });
  // «lit» is a class, not a tween: keep it right when the film is sought backwards too.
  V.onSeek((t) => {
    const local = t - T.flame[0];
    document.querySelectorAll("#scene-flame .week").forEach((w, i) => w.classList.toggle("lit", local >= 2.9 + i * 0.55));
  });

  // ── 3. the collection ──────────────────────────────────────────────────
  const FLIP0 = 2.3, FLIP = 0.26;
  V.scene({
    id: "coll", start: T.coll[0], duration: T.coll[1],
    html: `<div class="coll-head">
        <h1 class="title t-gr">${letters("Коллекция")}</h1>
        <p class="line">${words("Купили — открыли карточку")}</p>
      </div>
      <div class="coll-side"><img src="${G}mascot-joy.webp" alt=""><div class="counter"><b>0</b><small>из ${CARDS.length}</small></div></div>
      <div class="grid">${CARDS.map((c) => `<div class="card"><div class="face back"><img src="${G}${c}.webp" alt="">${LOCK}</div><div class="face front"><img src="${G}${c}.webp" alt=""></div></div>`).join("")}</div>`,
    build({ root, tl, q, qa }) {
      sparkles(root, tl, T.coll[1], [[1560, 90, 84], [1760, 250, 64, "#58cc02"], [1380, 230, 50]]);
      pop(tl, qa(".title span"), 0.55, { stagger: 0.05, y: 90 });
      rise(tl, qa(".line span"), 1.15);
      const cards = qa(".card");
      pop(tl, cards, 0.9, { stagger: 0.04, y: 60 });
      pop(tl, q(".coll-side img"), 1.0);
      pop(tl, q(".counter"), 1.5);
      tl.to(q(".coll-side img"), { y: -22, duration: 0.42, ease: "sine.inOut", yoyo: true, repeat: 17 }, 1.7);
      cards.forEach((card, i) => {
        const back = card.querySelector(".back"), front = card.querySelector(".front");
        gsap.set(front, { rotationY: -180 });
        const at = FLIP0 + i * FLIP;
        tl.to(back, { rotationY: 180, duration: 0.5, ease: "power2.inOut" }, at)
          .to(front, { rotationY: 0, duration: 0.5, ease: "power2.inOut" }, at)
          .to(card, { scale: 1.16, duration: 0.25, ease: "power2.out", yoyo: true, repeat: 1 }, at)
          .to(front.querySelector("img"), { rotation: 8, duration: 0.14, ease: "sine.inOut", yoyo: true, repeat: 3 }, at + 0.45);
      });
      const done = FLIP0 + CARDS.length * FLIP + 0.3;
      tl.to(cards, { y: -26, duration: 0.24, ease: "power2.out", yoyo: true, repeat: 1, stagger: { each: 0.035, from: "start" } }, done)
        .to(q(".counter"), { scale: 1.18, duration: 0.25, ease: "back.out(3)", yoyo: true, repeat: 1 }, done);
      confetti(root, tl, done, 1230, 640, 70, 23, 760);
      confetti(root, tl, done + 0.15, 340, 640, 30, 29, 360);
    },
  });
  V.onSeek((t) => {
    const el = document.querySelector("#scene-coll .counter b");
    if (!el) return;
    const n = Math.max(0, Math.min(CARDS.length, Math.floor((t - T.coll[0] - FLIP0 - 0.25) / FLIP) + 1));
    el.textContent = String(n);
  });

  // ── 4. the gift ────────────────────────────────────────────────────────
  V.scene({
    id: "gift", start: T.gift[0], duration: T.gift[1],
    html: `<div class="col" style="width:760px">
        <h1 class="title t-pi">${letters("Подарок")}</h1>
        <p class="line">${words("Собрали набор —")}</p>
        <p class="line">${words("получили подарок")}</p>
      </div>`,
    build({ root, tl, qa }) {
      sparkles(root, tl, T.gift[1], [[1500, 120, 84], [1740, 300, 64, "#ff5c8a"], [320, 760, 90], [640, 900, 56, "#ff5c8a"]]);
      root.prepend(clip("k3", "gift", { x: 250, y: 300, s: 0.72 }));
      pop(tl, qa(".title span"), 0.55, { stagger: 0.05, y: 90 });
      rise(tl, qa(".line span"), 1.15);
      confetti(root, tl, 1.5, 1180, 520, 50, 41, 520);
    },
  });

  // ── 5. the tower ───────────────────────────────────────────────────────
  V.scene({
    id: "tower", start: T.tower[0], duration: T.tower[1],
    html: `<div class="col col-tower">
        <h1 class="title t-bl">${letters("Башня торта")}</h1>
        <p class="line">${words("Игра прямо в приложении")}</p>
        <div class="score">Этаж <b>1</b></div>
      </div>`,
    build({ root, tl, q, qa }) {
      sparkles(root, tl, T.tower[1], [[300, 760, 84], [600, 900, 60, "#1cb0f6"], [960, 470, 56]]);
      root.prepend(clip("k4", "tower", { x: 110, y: 216, s: 0.8 }));
      pop(tl, qa(".title span"), 0.55, { stagger: 0.04, y: 90 });
      rise(tl, qa(".line span"), 1.2);
      pop(tl, q(".score"), 1.8);
      for (let i = 0; i < 11; i++) tl.to(q(".score b"), { scale: 1.3, duration: 0.12, ease: "power2.out", yoyo: true, repeat: 1 }, 2.5 + i * 0.42);
    },
  });
  V.onSeek((t) => {
    const el = document.querySelector("#scene-tower .score b");
    if (el) el.textContent = String(Math.max(1, Math.min(12, Math.floor((t - T.tower[0] - 2.5) / 0.42) + 2)));
  });

  // ── 6. the call ────────────────────────────────────────────────────────
  V.scene({
    id: "call", start: T.call[0], duration: T.call[1],
    html: `<div class="cta">
        <h1 class="title t-or">${words("Наведите камеру")}</h1>
        <p class="line">${words("телефона на QR-код")}</p>
        <div class="steps">
          <div class="chip" style="background:var(--red)">Огонёк</div>
          <div class="chip" style="background:var(--green)">Коллекция</div>
          <div class="chip" style="background:var(--blue)">Башня торта</div>
        </div>
      </div>`,
    build({ root, tl, qa }) {
      root.prepend(clip("k5", "call", { x: 30, y: 194, s: 0.82 }));
      pop(tl, qa(".title span"), 0.6, { stagger: 0.12, y: 80 });
      rise(tl, qa(".line span"), 1.1);
      const chips = qa(".chip");
      gsap.set(chips, { autoAlpha: 0, x: -70, scale: 0.8 });
      tl.to(chips, { autoAlpha: 1, x: 0, scale: 1, duration: 0.5, ease: "back.out(1.8)", stagger: 0.22 }, 1.5);
    },
  });
})();
