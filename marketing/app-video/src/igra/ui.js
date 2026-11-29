// «Игра»: how the screen works — a film about the INTERFACE. One phone with the game's real styles
// (apps/web/src/app/app/igra/igra.css) and the same markup as the screens; a "camera" moves over it
// and the words on the left name what is being looked at. Nothing is generated: HTML + GSAP only.
// Render:  node tools/render.js --html igra-ui.html --out out/igra-ui.mp4
// The customer shown is invented; the rules mirror packages/shared/src/game.ts.
(function () {
  const V = window.V;
  const A = "../assets/";
  const G = A + "igra/";
  // Times (seconds): intro, flame, new card, album, gift, tower, help, outro.
  const T = { intro: 0, flame: 5, card: 15, album: 25, gift: 34, tower: 41, help: 50, outro: 56, end: 62 };
  V.cfg.duration = T.end;

  const FL = (cls = "", w = 80) => `<svg class="${cls}" width="${w}" height="${Math.round(w * 1.15)}" viewBox="0 0 100 115"><path d="M50 4c7 22 32 32 32 62a32 32 0 0 1-64 0c0-14 7-23 14-32 3 9 7 15 12 15-5-15-2-30 6-45z" fill="#ff4b2b"/><path d="M50 22c6 18 24 26 24 48a24 24 0 0 1-48 0c0-10 5-17 10-23 3 7 6 11 10 11-4-12-2-24 4-36z" fill="#ff9600"/><path d="M50 58c5 9 15 14 15 26a15 15 0 0 1-30 0c0-10 8-15 15-26z" fill="#ffe14d"/></svg>`;
  const MINI = (s) => `<svg width="${s}" height="${s}" viewBox="0 0 100 115"><path d="M50 4c7 22 32 32 32 62a32 32 0 0 1-64 0c0-14 7-23 14-32 3 9 7 15 12 15-5-15-2-30 6-45z" fill="#ff9600"/><path d="M50 58c5 9 15 14 15 26a15 15 0 0 1-30 0c0-10 8-15 15-26z" fill="#ffe14d"/></svg>`;
  const GIFT = (s) => `<svg width="${s}" height="${s}" viewBox="0 0 100 100"><rect x="16" y="42" width="68" height="42" rx="7" fill="#ff4b2b"/><rect x="11" y="28" width="78" height="18" rx="6" fill="#ff6a4d"/><rect x="44" y="28" width="12" height="56" fill="#ffc800"/><path d="M50 28c-14-2-22-9-18-15s14-1 18 15zM50 28c14-2 22-9 18-15s-14-1-18 15z" fill="none" stroke="#ffc800" stroke-width="5" stroke-linejoin="round"/></svg>`;
  const LOCK = `<svg class="lock" width="22" height="22" viewBox="0 0 24 24"><rect x="4" y="10" width="16" height="11" rx="3" fill="#b9a488"/><path d="M8 10V7.500a4 4 0 0 1 8 0V10" fill="none" stroke="#b9a488" stroke-width="2.600" stroke-linecap="round"/></svg>`;
  const OK = `<svg class="ok" width="26" height="26" viewBox="0 0 24 24"><circle cx="12" cy="12" r="12" fill="#58cc02"/><path d="M6.500 12.500l3.500 3.500 7.500-8" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const HEART = `<svg width="22" height="22" viewBox="0 0 24 24"><path d="M12 21s-7.500-4.600-9.700-9.300C.700 8.200 2.700 4.500 6.300 4.500c2.100 0 3.700 1.100 4.700 2.700h2c1-1.600 2.600-2.700 4.700-2.700 3.600 0 5.600 3.700 4 7.200C19.500 16.400 12 21 12 21z"/></svg>`;
  const art = (name, s) => `<img src="${G}${name}.webp" alt="" width="${s}" height="${s}" style="display:block;object-fit:contain">`;

  // The invented customer's collection. `late` = the card this film opens in front of the viewer.
  const SETS = [
    { name: "Хлеб", gift: "Багет", giftArt: "baguette", cards: [["Патыр", "patyr", 1], ["Деревенский", "village", 1], ["Керемет", "keremet", 0], ["Багет", "baguette", 1], ["Бородинский", "borodinsky", 0]] },
    { name: "Выпечка", gift: "Ватрушка с вишней", giftArt: "vatrushka", cards: [["Пирожок", "pirozhok", 1], ["Самса", "samsa", 1], ["Ватрушка с вишней", "vatrushka", 1], ["Булочка с орехами", "nut-bun", 1], ["Булочка с маком", "bun", 1], ["Плюшка", "plushka", 1]] },
    { name: "Торты", gift: "Фрамбини порционный", giftArt: "norwegian", cards: [["Фрамбини", "frambini", 0], ["Банан в шоколаде", "banana", 0], ["Наполеон", "napoleon", 1], ["Испанский чизкейк", "cheesecake", 0], ["Норвежский торт", "norwegian", 0], ["Медовый", "medovik", 0]] },
  ];
  const item = ([name, pic, open], late) => `<div class="gd-item${open ? "" : " locked"}${late ? " late" : ""}">${open && !late ? art(pic, 58) : `<div class="shade">${art(pic, 58)}</div>`}${late ? `<div class="opened" style="position:absolute;left:0;right:0;top:8px;display:grid;place-items:center">${art(pic, 58)}</div>` : ""}${name}${open && !late ? "" : LOCK}</div>`;
  // `live`: the set as it is BEFORE the film opens its last card (the film then finishes it).
  const setBlock = (s, tone, live) => {
    const total = s.cards.length, got = s.cards.filter((c) => c[2]).length;
    const done = got === total && !live;
    const shown = live ? got - 1 : got;
    return `<div class="gd-set gd-set-t${tone % 3}${done ? " done" : ""}">
      <div class="gd-set-top">
        <div class="gd-set-info"><b>${s.name}</b><span class="state">${done ? "Набор собран!" : total - shown === 1 ? "Осталась 1 карточка!" : `Собрано ${shown} из ${total}`}</span>
          <div class="gd-steps">${s.cards.map((c, n) => `<i class="${n < shown ? "on" : ""}"></i>`).join("")}</div></div>
        <div class="gd-prize-tile"><em>${done ? "Получен" : "Подарок"}</em>${art(s.giftArt, 62)}<strong>${s.gift}</strong>${done || live ? OK : ""}</div>
      </div>
      <div class="gd-grid">${s.cards.map((c, n) => item(c, live && n === total - 1)).join("")}</div>
    </div>`;
  };
  const tab = (id, label, icon, on) => `<button class="gd-tab${on ? " on" : ""}" data-tab="${id}">${icon}${label}</button>`;

  const PHONE = `<div class="ph"><div class="ph-in">
    <div class="ph-status"><b>9:41</b><i></i><span><svg width="18" height="12" viewBox="0 0 18 12" fill="currentColor"><rect x="0" y="8" width="3" height="4" rx="1"/><rect x="5" y="5.500" width="3" height="6.500" rx="1"/><rect x="10" y="3" width="3" height="9" rx="1"/><rect x="15" y="0" width="3" height="12" rx="1"/></svg><svg width="27" height="13" viewBox="0 0 27 13" fill="none"><rect x=".75" y=".75" width="22.500" height="11.500" rx="3.600" stroke="currentColor" stroke-opacity=".45" stroke-width="1.500"/><rect x="2.600" y="2.600" width="18.800" height="7.800" rx="2" fill="currentColor"/></svg></span></div>
    <div class="gd"><div class="gd-app">
      <div class="gd-scroll">
        <div class="scr" data-scr="home">
          <div class="gd-top"><span class="gd-chip fire">${MINI(22)} <b class="w-chip" style="font-weight:900">3</b></span><span class="gd-chip pts" style="margin-left:auto"><b class="c-chip" style="font-weight:900">9</b><small>из 17 карточек</small></span></div>
          <div class="gd-hero"><div class="masc" style="position:relative;width:112px;height:112px;flex-shrink:0"><img class="gd-mascot m-hi" src="${G}mascot-hi.webp" width="112" height="112" alt="" style="position:absolute;inset:0"><img class="gd-mascot m-joy" src="${G}mascot-joy.webp" width="112" height="112" alt="" style="position:absolute;inset:0"></div>
            <div class="gd-bubble"><span class="say-a">Привет! Серия 3 недели — продолжим?</span><span class="say-b" style="position:absolute;left:14px;right:14px;top:12px">4 недели подряд. Ты в ударе!</span></div></div>
          <div class="gd-card gd-streak">
            <div class="gd-streak-head"><h3>Огонёк</h3><span class="gd-pill"><span class="p-a">+1 % баллов</span><span class="p-b" style="position:absolute;left:0;right:0;text-align:center">+2 % баллов</span></span><button class="gd-help">?</button></div>
            <div class="gd-streak-main"><span class="gd-streak-num">3</span><span class="gd-streak-word">недели<br>подряд</span>${FL("gd-flame")}</div>
            <div class="gd-weeks">
              <div class="gd-week on">${MINI(20)}</div><div class="gd-week on">${MINI(20)}</div>
              <div class="gd-week now w4"><span class="w4-a">+2%</span><span class="w4-b" style="position:absolute">${MINI(20)}</span></div>
              <div class="gd-week w5">5</div><div class="gd-week">6</div>
            </div>
          </div>
          <div class="today-wrap" style="overflow:hidden"><div class="gd-card gd-today">${art("plushka", 56)}<div><b>Новая карточка: «Плюшка»</b></div></div></div>
          <p class="gd-season">Коллекция · декабрь · до конца 19 дней</p>
          ${setBlock(SETS[1], 1, true)}
        </div>
        <div class="scr" data-scr="album">
          <div class="gd-top"><span class="gd-chip fire">${MINI(22)} 4</span><span class="gd-chip pts" style="margin-left:auto">10<small>из 17 карточек</small></span></div>
          <h1 class="gd-h1">Коллекция</h1><p class="gd-sub" style="margin:0">Открыто 10 из 17 · до 31 декабря</p>
          ${SETS.map((s, i) => setBlock(s, i, false)).join("")}
        </div>
        <div class="scr" data-scr="gifts">
          <div class="gd-top"><span class="gd-chip fire">${MINI(22)} 4</span><span class="gd-chip pts" style="margin-left:auto">10<small>из 17 карточек</small></span></div>
          <h1 class="gd-h1">Подарки</h1>
          <div class="gd-coupon">${art("vatrushka", 60)}<div><b>Ватрушка с вишней</b><span>За набор «Выпечка»</span></div><em>Купон</em></div>
        </div>
        <div class="scr" data-scr="game">
          <div class="gd-top"><span class="gd-chip fire">${MINI(22)} 4</span><span class="gd-chip pts" style="margin-left:auto">10<small>из 17 карточек</small></span></div>
          <div class="gd-game-hud"><span class="gd-hearts">${HEART}${HEART}${HEART}</span><b class="gd-game-score">0</b><span class="gd-game-best">Рекорд: 14</span></div>
          <div class="gd-game" style="height:470px"><div class="tw"><div class="plate"></div></div></div>
        </div>
      </div>
      <div class="gd-tabs">${tab("home", "Пекарня", MINI(26), true)}${tab("game", "Игра", art("norwegian", 28))}${tab("album", "Коллекция", art("vatrushka", 28))}${tab("gifts", "Подарки", GIFT(26))}</div>
      <div class="gd-sheet"><div class="gd-sheet-in gd-rules"><h3>Как это работает</h3>
        <div class="gd-rule">${FL("", 40)}<div><b>Огонёк</b><span>Покупка с картой каждую неделю. Чем дольше серия, тем больше баллов:</span><p><i>2 недели <b>+1 %</b></i><i>4 недели <b>+2 %</b></i><i>8 недель <b>+3 %</b></i></p></div></div>
        <div class="gd-rule">${art("vatrushka", 44)}<div><b>Коллекция</b><span>Купил новое — открылась карточка, одна в день. Собрал набор — подарок. Каждый месяц коллекция новая.</span></div></div>
        <div class="gd-rule">${art("norwegian", 44)}<div><b>Игра</b><span>Одна попытка в день и ещё две за каждую покупку.</span></div></div>
        <button class="gd-btn">Понятно</button></div></div>
    </div></div>
    <div class="ph-home"></div>
  </div></div>`;

  const words = (t) => t.split(" ").map((w) => `<span>${w} </span>`).join("");
  const STEPS = [
    { key: "intro", html: `<div class="eyebrow"><img src="${A}icon-192.png" alt="">Приложение Ar Amir</div><h1 class="title t-or" style="font-size:210px">${words("Игра")}</h1><p class="line">${words("Как это устроено")}</p>` },
    { key: "flame", n: 1, c: "var(--red)", cls: "t-re", title: "Огонёк", lines: ["Покупка с картой каждую неделю", "Дольше серия — больше баллов"] },
    { key: "card", n: 2, c: "var(--green)", cls: "t-gr", title: "Карточки", lines: ["Купили новое — открылась карточка", "Собрали набор — подарок"] },
    { key: "album", n: 3, c: "var(--green)", cls: "t-gr", title: "Коллекция", lines: ["17 карточек в трёх наборах", "Каждый месяц — новая"] },
    { key: "gift", n: 4, c: "var(--pink)", cls: "t-pi", title: "Подарки", lines: ["Купон за собранный набор", "Покажите его на кассе"] },
    { key: "tower", n: 5, c: "var(--blue)", cls: "t-bl", title: "Башня торта", lines: ["Попытка каждый день", "И ещё две за покупку"] },
    { key: "help", n: 6, c: "var(--purple)", cls: "t-pu", title: "Правила", lines: ["Всегда под кнопкой «?»"] },
    { key: "outro", html: `<div class="eyebrow"><img src="${A}icon-192.png" alt="">Приложение Ar Amir</div><h1 class="title t-or" style="font-size:210px">${words("Игра")}</h1><p class="line">${words("в приложении Ar Amir")}</p>` },
  ];
  const ORDER = ["intro", "flame", "card", "album", "gift", "tower", "help", "outro"];

  V.scene({
    id: "ui", start: 0, duration: T.end,
    html: `${STEPS.map((s) => `<div class="say" data-say="${s.key}">${s.html || `<div class="num" style="background:${s.c}">${s.n}</div><h1 class="title ${s.cls}">${words(s.title)}</h1>${s.lines.map((l) => `<p class="line">${words(l)}</p>`).join("")}`}</div>`).join("")}
      <div class="stage-r"><div class="cam">${PHONE}</div></div>`,
    build({ root, tl, q, qa }) {
      const cam = q(".cam"), ph = q(".ph"), inner = q(".ph-in");
      const scr = (n) => q(`.scr[data-scr="${n}"]`);
      // Where an element sits inside the phone (its own px, before any camera move).
      // Read from the layout itself, so the camera, the scrolling and the tweens do not disturb it.
      const at = (el) => {
        let x = 0, y = 0;
        for (let n = el; n && n !== ph; n = n.offsetParent) { x += n.offsetLeft + (n.clientLeft || 0); y += n.offsetTop + (n.clientTop || 0); }
        return { x: x - (el.clientLeft || 0), y: y - (el.clientTop || 0), w: el.offsetWidth, h: el.offsetHeight };
      };
      const mid = (el) => { const r = at(el); return { x: r.x + r.w / 2, y: r.y + r.h / 2 }; };
      // The camera: the phone point (x, y) goes to the middle of the right part, at scale s.
      const CX = 590, CY = 540;
      const look = (time, { x = 207, y = 434, s = 1.15 }, dur = 1.1) => tl.to(cam, { x: CX - x * s, y: CY - y * s, scale: s, duration: dur, ease: "power3.inOut" }, time);
      const tap = (time, el, dy = 0) => {
        const m = mid(el), dot = V.h('<i class="tapdot"></i>');
        ph.appendChild(dot);
        gsap.set(dot, { left: m.x, top: m.y - dy, scale: 0.4, autoAlpha: 0 });
        tl.to(dot, { scale: 1, autoAlpha: 1, duration: 0.18, ease: "power2.out" }, time - 0.25)
          .to(dot, { scale: 1.7, autoAlpha: 0, duration: 0.4, ease: "power2.out" }, time);
        tl.to(el, { scale: 0.92, duration: 0.1, yoyo: true, repeat: 1 }, time - 0.05);
      };
      const ring = (time, el, hold = 2.2, pad = 6, dy = 0) => {
        const r = at(el), box = V.h('<i class="ring"></i>');
        ph.appendChild(box);
        gsap.set(box, { left: r.x - pad, top: r.y - pad - dy, width: r.w + pad * 2, height: r.h + pad * 2, autoAlpha: 0, scale: 1.25 });
        tl.to(box, { autoAlpha: 1, scale: 1, duration: 0.35, ease: "back.out(2)" }, time)
          .to(box, { scale: 1.05, duration: 0.45, ease: "sine.inOut", yoyo: true, repeat: Math.max(1, Math.round(hold / 0.45) - 1) }, time + 0.35)
          .to(box, { autoAlpha: 0, duration: 0.25 }, time + hold);
      };
      const tabs = Object.fromEntries(qa(".gd-tab").map((b) => [b.dataset.tab, b]));
      const go = (time, name) => {
        tap(time, tabs[name]);
        qa(".scr").forEach((s) => tl.set(s, { autoAlpha: s.dataset.scr === name ? 1 : 0 }, time + 0.08));
        qa(".gd-tab").forEach((b) => tl.add(() => 0, time)); // (classes are set on seek, below)
      };

      // ── everything is measured in its final layout, then put into its starting state ──
      const home = scr("home"), album = scr("album");
      const streak = q(".gd-streak"), todayWrap = q(".today-wrap"), liveSet = home.querySelector(".gd-set"), late = home.querySelector(".gd-item.late");
      const P = {
        streak: at(streak), hero: at(q(".gd-hero")), pill: q(".gd-pill"), help: q(".gd-help"), w4: q(".w4"),
        today: at(todayWrap), set: at(liveSet), coupon: at(q(".gd-coupon")), game: at(q(".gd-game")), hud: at(q(".gd-game-hud")),
        albumH: album.offsetHeight, viewH: q(".gd-scroll").offsetHeight,
      };
      const todayH = todayWrap.offsetHeight;
      qa(".scr").forEach((s) => gsap.set(s, { autoAlpha: s.dataset.scr === "home" ? 1 : 0 }));
      gsap.set(q(".gd-sheet"), { autoAlpha: 0 });
      gsap.set(q(".gd-sheet-in"), { yPercent: 100 });
      gsap.set([q(".m-joy"), q(".say-b"), q(".p-b"), q(".w4-b")], { autoAlpha: 0 });
      gsap.set(late.querySelector(".opened"), { autoAlpha: 0, scale: 0.4 });
      gsap.set(liveSet.querySelector(".ok"), { autoAlpha: 0, scale: 0 });

      // ── the words ──
      const says = Object.fromEntries(qa(".say").map((el) => [el.dataset.say, el]));
      ORDER.forEach((key, i) => {
        const el = says[key], from = T[key], to = i + 1 < ORDER.length ? T[ORDER[i + 1]] : T.end;
        const parts = [...el.querySelectorAll(".eyebrow, .num, .title span, .line span")];
        gsap.set(el, { autoAlpha: 0 });
        gsap.set(parts, { autoAlpha: 0, y: 40 });
        tl.set(el, { autoAlpha: 1 }, from + 0.25)
          .to(parts, { autoAlpha: 1, y: 0, duration: 0.5, ease: "back.out(1.6)", stagger: 0.045 }, from + 0.3);
        // the second line waits for what it names
        if (key !== "outro") tl.to(el, { autoAlpha: 0, x: -40, duration: 0.3, ease: "power2.in" }, to - 0.15);
      });

      // ── intro: the phone comes up ──
      tl.to(cam, { y: CY - 434 * 1.15, rotation: 0, duration: 1.1, ease: "back.out(1.3)" }, 0.5);
      // living things inside the phone
      tl.to(q(".masc"), { y: -7, duration: 0.6, ease: "sine.inOut", yoyo: true, repeat: Math.floor(T.end / 0.6) }, 0);
      const flame = q(".gd-streak-main .gd-flame");
      gsap.set(flame, { transformOrigin: "50% 100%", width: 80, height: 92 });
      tl.to(flame, { scaleY: 1.08, scaleX: 0.96, duration: 0.42, ease: "sine.inOut", yoyo: true, repeat: Math.floor(T.end / 0.42) }, 0);

      // ── 1. the flame: a purchase makes it 4 weeks ──
      look(T.flame, { x: 207, y: P.streak.y + P.streak.h / 2 - 40, s: 1.95 });
      const buy = T.flame + 3.4;
      tl.to(q(".gd-streak-num"), { scale: 1.5, duration: 0.2, ease: "power2.out", yoyo: true, repeat: 1 }, buy)
        .to(flame, { width: 96, height: 110, duration: 0.6, ease: "back.out(2.5)" }, buy)
        .to(q(".m-hi"), { autoAlpha: 0, duration: 0.2 }, buy).to(q(".m-joy"), { autoAlpha: 1, duration: 0.2 }, buy)
        .to(q(".masc"), { scale: 1.18, duration: 0.22, ease: "power2.out", yoyo: true, repeat: 1 }, buy)
        .to(q(".say-a"), { autoAlpha: 0, duration: 0.2 }, buy).to(q(".say-b"), { autoAlpha: 1, duration: 0.25 }, buy + 0.1)
        .to(q(".w4-a"), { autoAlpha: 0, duration: 0.15 }, buy + 0.2).to(q(".w4-b"), { autoAlpha: 1, duration: 0.3 }, buy + 0.25)
        .fromTo(q(".w4-b"), { scale: 0.3 }, { scale: 1, duration: 0.4, ease: "back.out(3)" }, buy + 0.25)
        .to(q(".p-a"), { autoAlpha: 0, duration: 0.15 }, buy + 0.9).to(q(".p-b"), { autoAlpha: 1, duration: 0.2 }, buy + 0.95)
        .to(P.pill, { scale: 1.3, duration: 0.25, ease: "back.out(3)", yoyo: true, repeat: 1 }, buy + 0.95);
      ring(buy + 1.6, P.pill, 2.6, 5);
      ring(T.flame + 1.3, q(".gd-streak-main"), 1.7, 2);

      // ── 2. the new card finishes a set ──
      const down = Math.max(0, P.today.y - 250);
      tl.to(home, { y: -down, duration: 1.1, ease: "power3.inOut" }, T.card);
      look(T.card, { x: 207, y: P.today.y - down + (todayH + P.set.h) / 2 + 20, s: 1.6 });
      tl.to(todayWrap, { height: todayH, autoAlpha: 1, duration: 0.5, ease: "back.out(1.4)" }, T.card + 1.3)
        .fromTo(todayWrap.querySelector(".gd-today"), { scale: 0.8 }, { scale: 1, duration: 0.5, ease: "back.out(2.2)" }, T.card + 1.3);
      const flip = T.card + 3.6;
      tl.to(late, { rotationY: 90, duration: 0.22, ease: "power2.in" }, flip)
        .set(late.querySelector(".shade"), { autoAlpha: 0 }, flip + 0.22).set(late.querySelector(".lock"), { autoAlpha: 0 }, flip + 0.22)
        .set(late.querySelector(".opened"), { autoAlpha: 1, scale: 1 }, flip + 0.22)
        .to(late, { rotationY: 0, duration: 0.3, ease: "back.out(2)" }, flip + 0.22)
        .to(late, { scale: 1.2, duration: 0.2, ease: "power2.out", yoyo: true, repeat: 1 }, flip + 0.3)
        .to(liveSet.querySelector(".ok"), { autoAlpha: 1, scale: 1, duration: 0.45, ease: "back.out(3)" }, flip + 1.0)
        .to(liveSet.querySelector(".gd-prize-tile"), { scale: 1.14, duration: 0.25, ease: "back.out(3)", yoyo: true, repeat: 1 }, flip + 1.0)
        .to(q(".c-chip"), { scale: 1.5, duration: 0.2, yoyo: true, repeat: 1 }, flip + 0.4);
      ring(T.card + 2.0, todayWrap.querySelector('.gd-today'), 1.4, 4, down);
      ring(flip + 1.5, liveSet.querySelector(".gd-prize-tile"), 2.6, 5, down);

      // ── 3. the album ──
      look(T.album - 0.2, { s: 1.15 });
      go(T.album + 0.9, "album");
      const run = Math.max(0, P.albumH - P.viewH + 10);
      tl.to(album, { y: -run, duration: 5.4, ease: "sine.inOut" }, T.album + 2.2);
      look(T.album + 1.4, { x: 207, y: 430, s: 1.32 }, 1.2);

      // ── 4. the gift ──
      go(T.gift + 0.5, "gifts");
      look(T.gift + 0.7, { x: 207, y: P.coupon.y + P.coupon.h / 2 - 20, s: 1.85 });
      tl.fromTo(q(".gd-coupon"), { scale: 0.6, autoAlpha: 0 }, { scale: 1, autoAlpha: 1, duration: 0.55, ease: "back.out(2.2)" }, T.gift + 0.8);
      ring(T.gift + 2.4, q(".gd-coupon"), 3, 6);

      // ── 5. the tower ──
      go(T.tower + 0.5, "game");
      look(T.tower + 0.7, { x: 207, y: P.hud.y + (P.game.y + P.game.h - P.hud.y) / 2, s: 1.42 });
      const tw = q(".tw"), COL = ["#ffd66b", "#fff3e0", "#ff9ec4", "#8a5a3c", "#ffd66b", "#c9a0f0", "#fff3e0", "#ff9ec4", "#ffd66b"];
      const FIRST = T.tower + 2.1, STEP = 0.72;
      COL.forEach((c, i) => {
        const el = V.h(`<i class="lay" style="background:${c}"></i>`);
        tw.appendChild(el);
        const rest = 470 - 26 - 16 - 38 * (i + 1) - 6, off = (i % 2 ? 1 : -1) * (i % 3) * 5;
        gsap.set(el, { top: 30, x: i % 2 ? 190 : -190, autoAlpha: 0 });
        const t0 = FIRST + i * STEP;
        tl.set(el, { autoAlpha: 1 }, t0 - 0.5)
          .to(el, { x: off, duration: 0.5, ease: "sine.inOut" }, t0 - 0.5)
          .to(el, { top: rest, duration: 0.2, ease: "power2.in" }, t0)
          .to(el, { scaleY: 0.8, scaleX: 1.08, duration: 0.08, yoyo: true, repeat: 1, transformOrigin: "50% 100%" }, t0 + 0.2)
          .to(q(".gd-game-score"), { scale: 1.4, duration: 0.1, yoyo: true, repeat: 1 }, t0 + 0.2);
      });
      V.onSeek((t) => { q(".gd-game-score").textContent = String(Math.max(0, Math.min(COL.length, Math.floor((t - FIRST - 0.2) / STEP) + 1))); });
      ring(T.tower + 1.2, q(".gd-hearts"), 1.6, 6);

      // ── 6. the rules ──
      go(T.help + 0.4, "home");
      tl.set(home, { y: 0 }, T.help + 0.45);
      look(T.help + 0.5, { s: 1.2 });
      tap(T.help + 1.9, P.help);
      tl.to(q(".gd-sheet"), { autoAlpha: 1, duration: 0.25 }, T.help + 2.0)
        .to(q(".gd-sheet-in"), { yPercent: 0, duration: 0.5, ease: "power3.out" }, T.help + 2.0);
      look(T.help + 2.3, { x: 207, y: 560, s: 1.42 }, 1.2);

      // ── outro ──
      tl.to(q(".gd-sheet-in"), { yPercent: 100, duration: 0.4, ease: "power2.in" }, T.outro + 0.2)
        .to(q(".gd-sheet"), { autoAlpha: 0, duration: 0.3 }, T.outro + 0.4);
      look(T.outro + 0.3, { s: 1.15 });
      tl.to(cam, { y: "+=14", duration: 1.2, ease: "sine.inOut", yoyo: true, repeat: 3 }, T.outro + 1.5);

      // The starting state that changes the layout or the camera comes last: everything above was measured without it.
      gsap.set(todayWrap, { height: 0, autoAlpha: 0 });
      gsap.set(cam, { x: CX - 207 * 1.15, y: CY - 434 * 1.15 + 900, scale: 1.15, rotation: 6 });
      window.__P = { P, todayH };

      // Things that are text or a class, not a tween: set from the time alone.
      const tabAt = [[0, "home"], [T.album + 0.98, "album"], [T.gift + 0.58, "gifts"], [T.tower + 0.58, "game"], [T.help + 0.48, "home"]];
      V.onSeek((t) => {
        const cur = tabAt.filter(([from]) => t >= from).pop()[1];
        qa(".gd-tab").forEach((b) => b.classList.toggle("on", b.dataset.tab === cur));
        const after = t >= buy;
        q(".gd-streak-num").textContent = after ? "4" : "3";
        q(".w-chip").textContent = after ? "4" : "3";
        q(".w4").classList.toggle("on", t >= buy + 0.25); q(".w4").classList.toggle("now", t < buy + 0.25);
        q(".w5").classList.toggle("now", t >= buy + 0.25);
        const opened = t >= flip + 0.22;
        q(".c-chip").textContent = opened ? "10" : "9";
        late.classList.toggle("locked", !opened);
        liveSet.classList.toggle("done", t >= flip + 1.0);
        liveSet.querySelector(".state").textContent = t >= flip + 1.0 ? "Набор собран!" : "Осталась 1 карточка!";
        liveSet.querySelector(".gd-prize-tile em").textContent = t >= flip + 1.0 ? "Получен" : "Подарок";
        liveSet.querySelectorAll(".gd-steps i").forEach((i, n, all) => i.classList.toggle("on", n < all.length - 1 || opened));
      });
    },
  });

  // ── always on screen: the QR, and the wipe at the loop's seam ──
  V.scene({
    id: "fx", layer: "persistent", start: 0, duration: T.end,
    html: `<div class="qrcard ui"><div class="qr"><img src="${A}qr-app-plain.svg" alt=""><i><img src="${A}icon-192.png" alt=""></i></div><div><b>Наведите камеру</b><em>ar-amir.com/app</em></div></div>
      <i class="wipe w1"></i><i class="wipe w2"></i><i class="wipe w3"></i>`,
    build({ tl, q, qa }) {
      const [w1, w2, w3] = qa(".wipe");
      gsap.set([w1, w2, w3], { skewX: -12, xPercent: -112 });
      tl.set([w1, w2, w3], { xPercent: 0 }, 0);
      [w3, w2, w1].forEach((w, i) => tl.to(w, { xPercent: 112, duration: 0.36, ease: "power2.out" }, 0.04 + i * 0.06));
      [w1, w2, w3].forEach((w, i) => tl.set(w, { xPercent: -112 }, T.end - 0.51 + i * 0.06).to(w, { xPercent: 0, duration: 0.34, ease: "power2.in" }, T.end - 0.46 + i * 0.06));
      tl.to(q(".qrcard"), { scale: 1.12, duration: 0.5, ease: "back.out(2)" }, T.outro + 1)
        .to(q(".qrcard"), { scale: 1.16, duration: 0.5, ease: "sine.inOut", yoyo: true, repeat: 5 }, T.outro + 1.6)
        .to(q(".qrcard"), { scale: 1, duration: 0.4 }, T.end - 0.9);
    },
  });
})();
