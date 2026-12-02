// «Своя пекарня» — an IDEA film for the owner's family and staff (28.11.2026): what a game inside the
// customer app could be. Nothing shown here is built yet; every screen is a drawn mock-up, and the
// school names are examples. Render:  node tools/render.js --html game.html --out out/svoya-pekarnya.mp4
(function () {
  const V = window.V;
  V.cfg.preroll = 0;
  const S = 1; // phone scale
  const A = "../assets/";

  // Times (seconds).
  const T = { title: [0, 6.5], loop: [6.5, 10], coll: [16.5, 12], streak: [28.5, 10], levels: [38.5, 12], game: [50.5, 13], schools: [63.5, 13], rules: [76.5, 10.5], stages: [87, 12] };
  V.cfg.duration = T.stages[0] + T.stages[1];

  const top = (pill) => `<div class="gs-top"><img src="${A}icon-192.png" alt=""><b>Своя пекарня</b>${pill ? `<span class="gs-pill">${pill}</span>` : ""}</div>`;
  const fadeOut = (tl, el, dur) => tl.to(el, { autoAlpha: 0, duration: 0.45, ease: "power1.in" }, dur - 0.45);
  // Several texts in one place; show(i) at a time.
  const swap = (items, cls = "") => `<span class="gs-swap ${cls}">${items.map((t) => `<span>${t}</span>`).join("")}</span>`;
  const swapInit = (els) => els.forEach((el, i) => gsap.set(el, { autoAlpha: i === 0 ? 1 : 0 }));
  const swapTo = (tl, els, i, at) => els.forEach((el, k) => tl.set(el, { autoAlpha: k === i ? 1 : 0 }, at));
  const chipIn = (tl, el, at, hold = 2.1) => {
    gsap.set(el, { autoAlpha: 0, y: 30 });
    tl.to(el, { autoAlpha: 1, y: 0, duration: 0.4 }, at).to(el, { autoAlpha: 0, y: 14, duration: 0.3, ease: "power1.in" }, at + hold);
  };

  // ── always on screen ───────────────────────────────────────────────────
  V.scene({
    id: "frame", layer: "persistent", start: 0, duration: 1,
    html: `<div class="poster-frame"></div><div class="g-foot"><span>Своя пекарня · идея для обсуждения</span><span>Ar Amir</span></div>`,
    build() {},
  });

  // ── 1. title ───────────────────────────────────────────────────────────
  V.scene({
    id: "title", start: T.title[0], duration: T.title[1],
    html: () => {
      const spots = [["croissant", 250, 210, 150, -12], ["cake", 1500, 180, 170, 8], ["puffBerry", 330, 720, 130, 10], ["donut", 1480, 700, 140, -8], ["bread", 760, 130, 110, 6], ["cookie", 1100, 830, 110, -10]];
      return `${spots.map(([n, x, y, s, r]) => `<div class="g-float" style="left:${x}px;top:${y}px;transform:rotate(${r}deg)">${V.art(n, s)}</div>`).join("")}
      <div class="g-title">
        <div class="g-logo"></div>
        <p class="t-eyebrow">Идея для обсуждения</p>
        <h1 class="t-display">Своя пекарня</h1>
        <div class="orn"><i></i><em></em><i></i></div>
        <p class="t-text">Игра в приложении Ar Amir</p>
        <p class="t-small t-muted">для школьников, подростков и их семей</p>
      </div>`;
    },
    build({ tl, q, qa, dur }) {
      q(".g-logo").appendChild(V.logo(150));
      tl.from(qa(".g-title > *"), { y: 34, autoAlpha: 0, stagger: 0.16, duration: 0.8 }, 0.2);
      qa(".g-float").forEach((el, i) => {
        tl.from(el, { autoAlpha: 0, scale: 0.6, duration: 0.7, ease: "back.out(1.6)" }, 0.5 + i * 0.12);
        tl.to(el, { y: i % 2 ? 16 : -16, duration: dur - 1, ease: "sine.inOut" }, 1);
      });
      fadeOut(tl, qa(".g-title, .g-float"), dur);
    },
  });

  // ── 2. how it works ────────────────────────────────────────────────────
  V.scene({
    id: "loop", start: T.loop[0], duration: T.loop[1],
    html: `<div class="g-wrap">
      <div class="g-loop-copy">
        <p class="t-eyebrow">Как это работает</p>
        <h2 class="t-h2" style="font-size:84px">Игру двигает<br>настоящая покупка</h2>
        <p class="t-text t-muted">Купил в магазине — получил ход в игре. Вырос в игре — получил подарок товаром и пришёл снова.</p>
      </div>
      <div class="g-diagram"></div>
    </div>`,
    build({ tl, q, dur }) {
      const cx = 1290, cy = 520, r = 285;
      const box = q(".g-diagram");
      box.innerHTML = `<svg class="g-ring" width="1920" height="1080"><circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#a8823f" stroke-width="4" stroke-dasharray="4 16" stroke-linecap="round"/></svg>`;
      const logo = V.logo(140);
      logo.classList.add("g-loop-logo");
      logo.style.left = cx - 70 + "px";
      logo.style.top = cy - 70 + "px";
      box.appendChild(logo);
      const nodes = [["cart", "Покупка в магазине", "above"], ["phone", "Ход в игре", "below"], ["gift", "Подарок товаром", "below"], ["door", "Снова в магазин", "below"]];
      const els = nodes.map(([icon, label, side], i) => {
        const a = -Math.PI / 2 + (i * Math.PI) / 2;
        const el = V.h(`<div class="g-node ${side}" style="left:${cx + r * Math.cos(a)}px;top:${cy + r * Math.sin(a)}px"><i>${V.art(icon, 84)}</i><span><b>${label}</b></span></div>`);
        box.appendChild(el);
        return el;
      });
      const dot = V.h('<div class="g-dot"></div>');
      box.appendChild(dot);
      tl.from(q(".g-loop-copy").children, { y: 28, autoAlpha: 0, stagger: 0.25 }, 0.1);
      tl.from(q(".g-ring"), { autoAlpha: 0, duration: 0.6 }, 0.4).from(logo, { autoAlpha: 0, scale: 0.7, duration: 0.6 }, 0.5);
      els.forEach((el, i) => tl.from(el, { autoAlpha: 0, scale: 0.6, duration: 0.55, ease: "back.out(1.7)" }, 0.9 + i * 0.9));
      // The dot goes round: one quarter per node, then keeps circling.
      const st = { a: -Math.PI / 2 };
      const place = () => gsap.set(dot, { left: cx + r * Math.cos(st.a), top: cy + r * Math.sin(st.a) });
      place();
      tl.from(dot, { autoAlpha: 0, duration: 0.3 }, 0.9);
      tl.to(st, { a: -Math.PI / 2 + Math.PI * 3.5, duration: dur - 1.6, ease: "none", onUpdate: place }, 1.1);
      els.forEach((el, i) => {
        for (let lap = 0; lap < 2; lap++) {
          const at = 1.1 + ((i + lap * 4) / 7) * (dur - 1.6);
          if (at < dur - 0.8) tl.to(el.firstElementChild, { scale: 1.12, duration: 0.18, yoyo: true, repeat: 1, ease: "power1.out" }, at);
        }
      });
      fadeOut(tl, q(".g-wrap"), dur);
    },
  });

  // ── feature scenes ─────────────────────────────────────────────────────
  function feature({ id, time, num, eyebrow, title, lines, screen }) {
    const [start, dur] = time;
    V.scene({
      id, start, duration: dur,
      html: `<div class="g-wrap"><div class="g-phone"></div><div class="g-copy">
        <div class="g-head"><span class="step-num">${num}</span><p class="t-eyebrow">${eyebrow}</p></div>
        <h2 class="t-h2">${title}</h2>
        ${lines.map((l) => `<p class="t-text g-line">${l}</p>`).join("")}
      </div></div>`,
      build({ tl, q, qa }) {
        const phone = V.phone({ scale: S });
        q(".g-phone").appendChild(phone);
        const view = phone.querySelector(".phone-view");
        const gs = V.h('<div class="gs"></div>');
        view.appendChild(gs);
        tl.from(phone, { y: 60, autoAlpha: 0, duration: 0.8 }, 0)
          .from(q(".g-head"), { y: 24, autoAlpha: 0 }, 0.15)
          .from(q(".g-copy h2"), { y: 24, autoAlpha: 0 }, 0.3)
          .from(qa(".g-line"), { y: 24, autoAlpha: 0, stagger: 1.1 }, 0.8);
        screen({ gs, tl, dur });
        fadeOut(tl, q(".g-wrap"), dur);
      },
    });
  }

  // 3. collection
  feature({
    id: "collection", time: T.coll, num: 1, eyebrow: "Коллекция", title: "«Попробуй всё»",
    lines: ["Альбом из наших настоящих товаров.", "Купил новый товар — открылась его карточка.", "Собрал набор — <b>подарок</b>."],
    screen({ gs, tl }) {
      const items = [["croissant", "Круассан", 1], ["bread", "Хлеб", 1], ["puffBerry", "Слойка с вишней", 0], ["baguette", "Багет", 1], ["bun", "Булочка", 1], ["puffCheese", "Слойка с сыром", 0], ["samsa", "Самса", 0], ["pie", "Пирог", 0], ["muffin", "Кекс", 1], ["cookie", "Печенье", 0], ["donut", "Пончик", 0], ["cake", "Торт", 0]];
      gs.innerHTML = `${top("Пекарь")}
        <div class="gs-title">Коллекция<span class="gs-count">${swap(["5", "6", "7"])} из 12</span></div>
        <div class="gs-grid">${items.map(([art, name]) => `<div class="gs-card"><div class="gs-face gs-locked">${V.art("lock", 26)}<span>${name}</span></div><div class="gs-face gs-open">${V.art(art, 60)}<span>${name}</span></div><div class="gs-ring"></div></div>`).join("")}</div>
        <div class="gs-chip c1">${V.art("cart", 24)}<span>Покупка: слойка с вишней</span></div>
        <div class="gs-chip c2">${V.art("cart", 24)}<span>Покупка: слойка с сыром</span></div>
        <div class="gs-banner"><i>${V.art("gift", 34)}</i><div><b>Набор «Слойки» собран</b><span>Подарок: слойка на выбор</span></div></div>`;
      const cards = Array.from(gs.querySelectorAll(".gs-card"));
      cards.forEach((c, i) => {
        gsap.set(c.querySelector(".gs-open"), { autoAlpha: items[i][2] ? 1 : 0 });
        gsap.set(c.querySelector(".gs-ring"), { autoAlpha: 0 });
      });
      const count = Array.from(gs.querySelectorAll(".gs-count .gs-swap > span"));
      swapInit(count);
      const flip = (i, at, n) => {
        const c = cards[i];
        tl.to(c, { scaleX: 0, duration: 0.22, ease: "power2.in" }, at)
          .set(c.querySelector(".gs-open"), { autoAlpha: 1 }, at + 0.22)
          .to(c, { scaleX: 1, duration: 0.34, ease: "back.out(2.2)" }, at + 0.22)
          .fromTo(c.querySelector(".gs-ring"), { autoAlpha: 1, scale: 1 }, { autoAlpha: 0, scale: 1.25, duration: 0.8, ease: "power2.out" }, at + 0.3);
        swapTo(tl, count, n, at + 0.25);
      };
      chipIn(tl, gs.querySelector(".c1"), 2.4);
      flip(2, 3.4, 1);
      chipIn(tl, gs.querySelector(".c2"), 5.3);
      flip(5, 6.3, 2);
      const banner = gs.querySelector(".gs-banner");
      gsap.set(banner, { autoAlpha: 0, y: 40 });
      tl.to(banner, { autoAlpha: 1, y: 0, duration: 0.5, ease: "back.out(1.5)" }, 8.3);
      [2, 5].forEach((i) => tl.to(cards[i], { y: -6, duration: 0.22, yoyo: true, repeat: 1 }, 8.4));
    },
  });

  // 4. streak
  feature({
    id: "streak", time: T.streak, num: 2, eyebrow: "Серия", title: "Огонёк",
    lines: ["Покупка каждую неделю — серия растёт.", "Пропустил неделю — огонёк гаснет.", "За длинную серию — <b>подарок</b>."],
    screen({ gs, tl }) {
      gs.innerHTML = `${top("Пекарь")}
        <div class="gs-flame">${V.art("flame", 190)}<span class="gs-flame-n"><b>5</b><b>6</b></span></div>
        <p class="gs-big"><span>5 недель подряд</span><span>6 недель подряд</span></p>
        <div class="gs-weeks">${[1, 2, 3, 4, 5, 6, 7, 8].map((n) => `<div class="gs-week ${n <= 5 ? "on" : ""}">${n === 6 ? "<u></u>" : ""}${n <= 6 ? V.art("flame", 34) : V.art("lock", 22)}<span>${n} неделя</span></div>`).join("")}</div>
        <div class="gs-goal">${V.art("gift", 34)}<div>Подарок за 8 недель<small>Осталось: ${swap(["3 недели", "2 недели"])}</small></div></div>
        <div class="gs-chip">${V.art("cart", 24)}<span>Покупка на этой неделе</span></div>`;
      const nums = Array.from(gs.querySelectorAll(".gs-flame-n b"));
      const words = Array.from(gs.querySelectorAll(".gs-big span"));
      const left = Array.from(gs.querySelectorAll(".gs-goal .gs-swap > span"));
      [nums, words, left].forEach(swapInit);
      const w6 = gs.querySelectorAll(".gs-week")[5];
      const fill = w6.querySelector("u"), fl = w6.querySelector("svg");
      gsap.set([fill, fl], { autoAlpha: 0 });
      const flame = gs.querySelector(".gs-flame svg");
      tl.to(flame, { scale: 1.05, duration: 0.9, yoyo: true, repeat: 9, ease: "sine.inOut", transformOrigin: "50% 80%" }, 0.6);
      chipIn(tl, gs.querySelector(".gs-chip"), 2.6);
      const at = 3.7;
      tl.to(fill, { autoAlpha: 1, duration: 0.3 }, at).fromTo(fl, { autoAlpha: 0, scale: 0.3 }, { autoAlpha: 1, scale: 1, duration: 0.45, ease: "back.out(2.4)" }, at + 0.1);
      tl.set(w6.querySelector("span"), { color: "#1f1712" }, at);
      [nums, words, left].forEach((g) => swapTo(tl, g, 1, at + 0.2));
      tl.fromTo(gs.querySelector(".gs-flame"), { scale: 1 }, { scale: 1.16, duration: 0.25, yoyo: true, repeat: 1, ease: "power2.out" }, at + 0.1);
    },
  });

  // 5. levels + gifts
  feature({
    id: "levels", time: T.levels, num: 3, eyebrow: "Рост", title: "Уровень пекаря",
    lines: ["Ученик → Пекарь → Шеф → Легенда.", "Подарки — <b>товаром</b>: круассан, кусок торта.", "За самое редкое достижение — целый торт."],
    screen({ gs, tl }) {
      const stops = ["Ученик", "Пекарь", "Шеф", "Легенда"];
      gs.innerHTML = `${top("")}
        <div class="gs-me"><div class="gs-ava">${V.art("hat", 84)}</div><p>Айгерим</p><div class="gs-rank"><span>Пекарь</span><span>Шеф</span></div></div>
        <div class="gs-track"><div class="line"></div><div class="fill"></div>${stops.map((s, i) => `<div class="gs-stop ${i < 2 ? "on" : ""}" style="left:${(i * 100) / 3}%"><i></i>${i === 2 ? "<u></u>" : ""}<span>${s}</span></div>`).join("")}</div>
        <div class="gs-xp">Очки: <span class="xp">1 180</span> из 1 500</div>
        <div class="gs-coupon">${V.art("croissant", 84)}<div><small>Подарок за уровень</small><b>Круассан</b><em>Покажите кассиру</em></div></div>`;
      const rank = Array.from(gs.querySelectorAll(".gs-rank span"));
      swapInit(rank);
      const fill = gs.querySelector(".fill"), xp = gs.querySelector(".xp"), dotOn = gs.querySelector(".gs-stop u");
      gsap.set(fill, { width: "52%" });
      gsap.set(dotOn, { autoAlpha: 0 });
      const st = { v: 1180 };
      tl.to(fill, { width: "66.600%", duration: 2.6, ease: "power1.inOut" }, 1.8);
      tl.to(st, { v: 1500, duration: 2.6, ease: "power1.inOut", onUpdate: () => (xp.textContent = V.fmt(Math.round(st.v / 10) * 10)) }, 1.8);
      tl.fromTo(dotOn, { autoAlpha: 0, scale: 0.4 }, { autoAlpha: 1, scale: 1, duration: 0.4, ease: "back.out(3)" }, 4.4);
      swapTo(tl, rank, 1, 4.5);
      tl.fromTo(gs.querySelector(".gs-ava"), { scale: 1 }, { scale: 1.14, duration: 0.25, yoyo: true, repeat: 1 }, 4.45);
      const coupon = gs.querySelector(".gs-coupon");
      gsap.set(coupon, { autoAlpha: 0, y: 60 });
      tl.to(coupon, { autoAlpha: 1, y: 0, duration: 0.6, ease: "back.out(1.4)" }, 5.6);
      tl.to(coupon.querySelector("svg"), { rotation: -8, duration: 0.35, yoyo: true, repeat: 3, ease: "sine.inOut" }, 6.4);
    },
  });

  // 6. the mini-game
  feature({
    id: "game", time: T.game, num: 4, eyebrow: "Мини-игра", title: "«Башня торта»",
    lines: ["Ставишь коржи ровно — башня растёт.", "Попытки даёт покупка, одна в день — бесплатно.", "Рейтинг недели среди друзей."],
    screen({ gs, tl }) {
      const N = 7;
      gs.innerHTML = `${top("")}
        <div class="gs-score"><span>Попыток: 3</span><b>${swap(Array.from({ length: N + 1 }, (_, i) => String(i)))}</b><span>Рекорд: 11</span></div>
        <div class="gs-arena"><div class="gs-plate"></div></div>
        <div class="gs-banner"><i>${V.art("crown", 34)}</i><div><b>Счёт 7 — третье место недели</b><span>Ещё попытка — после покупки</span></div></div>`;
      const arena = gs.querySelector(".gs-arena");
      const score = Array.from(gs.querySelectorAll(".gs-score .gs-swap > span"));
      swapInit(score);
      const colors = ["#f6e6c6", "#6f3d2c", "#e2a184", "#f6e6c6", "#6f3d2c", "#e2a184", "#f6e6c6"];
      const off = [0, 9, -7, 11, -5, 7, 44];
      const W = 190, H = 38, AW = 354, baseY = 590 - 44 - H;
      for (let i = 0; i < N; i++) {
        const last = i === N - 1;
        const w = last ? W - 37 : W;
        const x = (AW - W) / 2 + off[i];
        const y = baseY - i * H;
        const el = V.h(`<div class="gs-layer" style="width:${W}px;background:${colors[i]}"></div>`);
        arena.appendChild(el);
        const fromLeft = i % 2 === 0;
        const t0 = 1.3 + i * 1.12;
        gsap.set(el, { x: fromLeft ? -W - 10 : AW + 10, y: 70, autoAlpha: 1 });
        tl.to(el, { x, duration: 0.6, ease: "none" }, t0)
          .to(el, { y, duration: 0.3, ease: "power2.in" }, t0 + 0.6)
          .to(el, { scaleY: 0.86, duration: 0.07, yoyo: true, repeat: 1, transformOrigin: "50% 100%" }, t0 + 0.9);
        swapTo(tl, score, i + 1, t0 + 0.9);
        if (last) {
          // It landed off to the side: the part hanging over is cut off and falls.
          const piece = V.h(`<div class="gs-layer" style="width:37px;background:${colors[i]}"></div>`);
          arena.appendChild(piece);
          gsap.set(piece, { x: x + w, y, autoAlpha: 0 });
          tl.set(el, { width: w }, t0 + 0.92).set(piece, { autoAlpha: 1 }, t0 + 0.92)
            .to(piece, { y: y + 330, x: x + w + 40, rotation: 70, duration: 0.8, ease: "power2.in" }, t0 + 0.95)
            .to(piece, { autoAlpha: 0, duration: 0.2 }, t0 + 1.6);
        }
      }
      const banner = gs.querySelector(".gs-banner");
      gsap.set(banner, { autoAlpha: 0, y: 40 });
      tl.to(banner, { autoAlpha: 1, y: 0, duration: 0.5, ease: "back.out(1.5)" }, 10);
    },
  });

  // 7. friends + schools
  feature({
    id: "schools", time: T.schools, num: 5, eyebrow: "Вместе", title: "Друзья и битва школ",
    lines: ["Привёл друга — <b>подарок обоим</b> после его первой покупки.", "Ученики выбирают школу — очки идут в общий счёт.", "Школа-победитель недели получает приз."],
    screen({ gs, tl }) {
      const rows = [["Школа № 1", 1240, 66], ["Гимназия № 2", 1580, 84], ["Школа № 3", 960, 51]];
      gs.innerHTML = `${top("Шеф")}
        <div class="gs-box"><h4>Приведи друга</h4>
          <div class="gs-pair">
            <div class="gs-who" style="left:0"><i style="background:#ad5a3e">А</i>Айгерим<br><em>${V.art("gift", 14)} подарок</em></div>
            <div class="gs-link"></div>
            <div class="gs-who" style="right:0"><i style="background:#a8823f">Д</i>Дана<br><em>${V.art("gift", 14)} подарок</em></div>
          </div>
        </div>
        <div class="gs-box"><h4>Битва школ<small>пример</small></h4>
          ${rows.map(([n], i) => `<div class="gs-row ${i === 1 ? "lead" : ""}"><div class="nm"><span>${n}${i === 1 ? `<span class="gs-crown">${V.art("crown", 20)}</span>` : ""}</span><b class="pts">0</b></div><div class="bar"><i></i></div></div>`).join("")}
          <div class="gs-xp" style="text-align:left;margin-top:14px">До конца недели: 2 дня</div>
        </div>
        <div class="gs-goal gs-prize">${V.art("cake", 40)}<div>Приз школе-победителю<small>Например: торт на класс</small></div></div>`;
      const link = gs.querySelector(".gs-link"), who = gs.querySelectorAll(".gs-who"), gifts = gs.querySelectorAll(".gs-who em");
      gsap.set(link, { scaleX: 0 });
      gsap.set(who[1], { autoAlpha: 0, scale: 0.6 });
      gsap.set(gifts, { autoAlpha: 0, y: 8 });
      tl.to(link, { scaleX: 1, duration: 0.8, ease: "power1.inOut" }, 1.6)
        .to(who[1], { autoAlpha: 1, scale: 1, duration: 0.45, ease: "back.out(2)" }, 2.3)
        .to(gifts, { autoAlpha: 1, y: 0, duration: 0.4, stagger: 0.15, ease: "back.out(2)" }, 3.3);
      const crown = gs.querySelector(".gs-crown");
      gsap.set(crown, { autoAlpha: 0, scale: 0.3 });
      gs.querySelectorAll(".gs-row").forEach((row, i) => {
        const st = { v: 0 }, pts = row.querySelector(".pts");
        const at = 5 + i * 0.25;
        tl.to(row.querySelector(".bar i"), { width: rows[i][2] + "%", duration: 2.2, ease: "power2.out" }, at);
        tl.to(st, { v: rows[i][1], duration: 2.2, ease: "power2.out", onUpdate: () => (pts.textContent = V.fmt(Math.round(st.v / 10) * 10)) }, at);
      });
      tl.to(crown, { autoAlpha: 1, scale: 1, duration: 0.45, ease: "back.out(3)" }, 7.8);
      tl.from(gs.querySelector(".gs-prize"), { autoAlpha: 0, y: 30, duration: 0.5 }, 8.6);
    },
  });

  // ── 8. the rules ───────────────────────────────────────────────────────
  V.scene({
    id: "rules", start: T.rules[0], duration: T.rules[1],
    html: `<div class="g-center">
      <p class="t-eyebrow">Что не меняется и чего не будет</p>
      <div class="g-rules">
        <div class="g-rule"><em></em><div><h3>Бонусная программа остаётся как есть</h3><p>Игра — в том же приложении, на той же карте.</p></div></div>
        <div class="g-rule"><em></em><div><h3>Ценные подарки — только за настоящие покупки</h3><p>Покупку записывает касса, её нельзя подделать.</p></div></div>
        <div class="g-rule"><em></em><div><h3>Без платных прокруток и розыгрышей на деньги</h3><p>Интерес держат коллекция, уровни и соревнование.</p></div></div>
      </div>
    </div>`,
    build({ tl, q, qa, dur }) {
      tl.from(q(".t-eyebrow"), { y: 20, autoAlpha: 0 }, 0.1).from(qa(".g-rule"), { x: -40, autoAlpha: 0, stagger: 1.5, duration: 0.8 }, 0.6);
      fadeOut(tl, q(".g-center"), dur);
    },
  });

  // ── 9. the stages ──────────────────────────────────────────────────────
  V.scene({
    id: "stages", start: T.stages[0], duration: T.stages[1],
    html: `<div class="g-center">
      <p class="t-eyebrow">С чего начать</p>
      <div class="g-stages">
        <div class="g-stage"><span class="step-num">1</span><h3>Основа</h3><p>Коллекция, огонёк, уровни, подарки товаром, «приведи друга»</p></div>
        <div class="g-stage"><span class="step-num">2</span><h3>Мини-игра</h3><p>«Башня торта» с рейтингом недели</p></div>
        <div class="g-stage"><span class="step-num">3</span><h3>Битва школ</h3><p>Общий счёт школы и приз победителю недели</p></div>
      </div>
      <p class="g-ask"><span>Решить вместе:</span> бюджет подарков в месяц и первый шаг</p>
    </div>`,
    build({ tl, q, qa, dur }) {
      tl.from(q(".t-eyebrow"), { y: 20, autoAlpha: 0 }, 0.1)
        .from(qa(".g-stage"), { y: 50, autoAlpha: 0, stagger: 0.9, duration: 0.8, ease: "back.out(1.3)" }, 0.5)
        .from(q(".g-ask"), { y: 20, autoAlpha: 0 }, 4);
      fadeOut(tl, q(".g-center"), dur);
    },
  });
})();
