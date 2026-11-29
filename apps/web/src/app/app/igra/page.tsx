"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useFx, type Fx } from "./fx";
import { Tower } from "./tower";

// A tappable design demo of the game idea «Своя пекарня». All state lives in this component:
// no login, no API, nothing saved. «Покупка в магазине» only pretends a purchase happened.

/* ── drawn pastry (100 × 100 grid) ─────────────────────────────────────── */
const C = "#f2b25c", D = "#b9742c", K = "#fff0cf", T = "#e0603a", B = "#7a4630", P = "#b0456a", G = "#8bbf3f";
const cut = (d: string) => `<path d="${d}" fill="none" stroke="${D}" stroke-width="4" stroke-linecap="round"/>`;
const ART: Record<string, string> = {
  croissant: `<path d="M10 64c3-27 21-45 40-45s37 18 40 45c-8-7-17-9-23-6 2-11-6-19-17-19s-19 8-17 19c-6-3-15-1-23 6z" fill="${C}"/>${cut("M34 29l5 14M50 23v14M66 29l-5 14M20 45l11 8M80 45l-11 8")}`,
  puffBerry: `<rect x="18" y="18" width="64" height="64" rx="11" fill="${C}"/>${cut("M28 28l14 14M72 28L58 42M28 72l14-14M72 72L58 58")}<circle cx="50" cy="50" r="13" fill="${P}"/><circle cx="46" cy="46" r="3.5" fill="#d98aa6"/>`,
  puffCheese: `<rect x="18" y="18" width="64" height="64" rx="11" fill="${C}"/><rect x="30" y="30" width="40" height="40" rx="7" fill="${K}"/>${cut("M38 42h24M38 50h24M38 58h24")}`,
  puffApple: `<rect x="18" y="18" width="64" height="64" rx="11" fill="${C}"/>${cut("M28 28l14 14M72 28L58 42M28 72l14-14M72 72L58 58")}<circle cx="50" cy="52" r="13" fill="${G}"/><path d="M50 40c1-5 4-7 8-8" fill="none" stroke="${B}" stroke-width="3" stroke-linecap="round"/>`,
  baguette: `<g transform="rotate(-35 50 50)"><rect x="6" y="37" width="88" height="26" rx="13" fill="${C}"/>${cut("M24 42l8 16M40 42l8 16M56 42l8 16M72 42l8 16")}</g>`,
  bread: `<path d="M14 80V50c0-18 16-30 36-30s36 12 36 30v30z" fill="${C}"/>${cut("M33 40l6 13M50 35v15M67 40l-6 13")}`,
  bun: `<path d="M12 68c0-24 17-40 38-40s38 16 38 40z" fill="${C}"/><rect x="12" y="68" width="76" height="11" rx="5.5" fill="${D}"/><ellipse cx="38" cy="46" rx="4" ry="2.5" fill="${K}"/><ellipse cx="54" cy="40" rx="4" ry="2.5" fill="${K}"/><ellipse cx="64" cy="52" rx="4" ry="2.5" fill="${K}"/>`,
  pie: `<circle cx="50" cy="50" r="36" fill="${D}"/><circle cx="50" cy="50" r="29" fill="${C}"/>${cut("M30 38l40 24M30 62l40-24M50 24v52")}`,
  muffin: `<path d="M27 54h46l-7 30H34z" fill="${T}"/><path d="M20 55c0-19 13-31 30-31s30 12 30 31z" fill="${C}"/><circle cx="40" cy="42" r="3.5" fill="${B}"/><circle cx="56" cy="36" r="3.5" fill="${B}"/><circle cx="62" cy="47" r="3.5" fill="${B}"/>`,
  cookie: `<circle cx="50" cy="50" r="35" fill="${C}"/><circle cx="38" cy="38" r="5" fill="${B}"/><circle cx="60" cy="34" r="4" fill="${B}"/><circle cx="64" cy="56" r="5.5" fill="${B}"/><circle cx="42" cy="62" r="4.5" fill="${B}"/>`,
  donut: `<circle cx="50" cy="50" r="36" fill="${C}"/><circle cx="50" cy="50" r="29" fill="#ff9ec4"/><circle cx="50" cy="50" r="11" fill="#fff7ea"/><rect x="30" y="34" width="9" height="3.5" rx="1.7" fill="#fff" transform="rotate(-30 34 36)"/><rect x="60" y="32" width="9" height="3.5" rx="1.7" fill="#ffc800" transform="rotate(40 64 34)"/><rect x="66" y="56" width="9" height="3.5" rx="1.7" fill="#1cb0f6" transform="rotate(-50 70 58)"/><rect x="28" y="60" width="9" height="3.5" rx="1.7" fill="#fff" transform="rotate(20 32 62)"/>`,
  cake: `<rect x="14" y="82" width="72" height="5" rx="2.5" fill="${D}"/><rect x="20" y="48" width="60" height="34" rx="6" fill="${K}"/><rect x="20" y="62" width="60" height="6" fill="#ff9ec4"/><path d="M20 54c0-7 4-11 10-11h40c6 0 10 4 10 11v3c-5 6-10 6-15 0-5 6-10 6-15 0-5 6-10 6-15 0-5 6-10 6-15 0z" fill="${B}"/><circle cx="50" cy="33" r="8" fill="${T}"/>`,
  gift: `<rect x="16" y="42" width="68" height="42" rx="7" fill="#ff4b2b"/><rect x="11" y="28" width="78" height="18" rx="6" fill="#ff6a4d"/><rect x="44" y="28" width="12" height="56" fill="#ffc800"/><path d="M50 28c-14-2-22-9-18-15s14-1 18 15zM50 28c14-2 22-9 18-15s-14-1-18 15z" fill="none" stroke="#ffc800" stroke-width="5" stroke-linejoin="round"/>`,
};
/** Collectible pictures (one kawaii style, drawn for the demo); anything else falls back to the simple shapes above. */
const PICTURES = new Set(["croissant", "bun", "samsa", "pirozhok", "patyr", "village", "borodinsky", "baguette", "vatrushka", "napoleon", "cheesecake", "medovik"]);
function Art({ name, size = 56 }: { name: string; size?: number }) {
  // eslint-disable-next-line @next/next/no-img-element
  if (PICTURES.has(name)) return <img src={`/site/app/igra/${name}.webp`} alt="" width={size} height={size} draggable={false} style={{ display: "block", objectFit: "contain" }} />;
  return <svg width={size} height={size} viewBox="0 0 100 100" dangerouslySetInnerHTML={{ __html: ART[name] ?? "" }} />;
}

function Flame({ size = 96 }: { size?: number }) {
  return (
    <svg className="gd-flame" width={size} height={size * 1.15} viewBox="0 0 100 115">
      <path className="f-out" d="M50 4c7 22 32 32 32 62a32 32 0 0 1-64 0c0-14 7-23 14-32 3 9 7 15 12 15-5-15-2-30 6-45z" fill="#ff4b2b" />
      <path className="f-out" d="M50 22c6 18 24 26 24 48a24 24 0 0 1-48 0c0-10 5-17 10-23 3 7 6 11 10 11-4-12-2-24 4-36z" fill="#ff9600" />
      <path className="f-in" d="M50 58c5 9 15 14 15 26a15 15 0 0 1-30 0c0-10 8-15 15-26z" fill="#ffe14d" />
    </svg>
  );
}
function MiniFlame({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 115">
      <path d="M50 4c7 22 32 32 32 62a32 32 0 0 1-64 0c0-14 7-23 14-32 3 9 7 15 12 15-5-15-2-30 6-45z" fill="#ff9600" />
      <path d="M50 58c5 9 15 14 15 26a15 15 0 0 1-30 0c0-10 8-15 15-26z" fill="#ffe14d" />
    </svg>
  );
}

/** The mascot: a kawaii strawberry cake piece, drawn in three moods. */
function Mascot({ size = 120, mood = "hi" }: { size?: number; mood?: "hi" | "joy" | "worry" }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img className={`gd-mascot${mood === "joy" ? " cheer" : ""}`} src={`/site/app/igra/mascot-${mood}.webp`} alt="" width={size} height={size} draggable={false} />;
}

function Confetti({ colors }: { colors: string[] }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = cv.clientWidth, h = cv.clientHeight;
    cv.width = w * dpr; cv.height = h * dpr;
    const g = cv.getContext("2d");
    if (!g) return;
    g.scale(dpr, dpr);
    const parts = Array.from({ length: 150 }, (_, i) => {
      const side = i % 2 ? 1 : -1, a = -Math.PI / 2 + side * (0.15 + Math.random() * 0.7), v = 9 + Math.random() * 11;
      return { x: w / 2 + side * w * 0.42, y: h * 0.62, vx: -side * Math.abs(Math.cos(a)) * v * 0.75, vy: Math.sin(a) * v, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4, s: 6 + Math.random() * 7, c: colors[i % colors.length], round: i % 5 === 0 };
    });
    let raf = 0, frame = 0;
    const draw = () => {
      frame++;
      g.clearRect(0, 0, w, h);
      for (const p of parts) {
        p.vy += 0.32; p.vx *= 0.985; p.x += p.vx; p.y += p.vy; p.r += p.vr;
        g.save();
        g.translate(p.x, p.y); g.rotate(p.r);
        g.globalAlpha = Math.max(0, 1 - frame / 210);
        g.fillStyle = p.c;
        if (p.round) { g.beginPath(); g.arc(0, 0, p.s / 2, 0, 7); g.fill(); } else g.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2 * Math.abs(Math.cos(frame / 9 + p.s)) + 2);
        g.restore();
      }
      if (frame < 220) raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [colors]);
  return <canvas ref={ref} />;
}

/* ── the demo's world ──────────────────────────────────────────────────── */
type Item = { id: string; name: string };
const SETS: { id: string; name: string; gift: string; giftArt: string; items: Item[] }[] = [
  { id: "bake", name: "Выпечка", gift: "Булочка с маком", giftArt: "bun", items: [{ id: "bun", name: "Булочка с маком" }, { id: "samsa", name: "Самса" }, { id: "pirozhok", name: "Пирожок" }] },
  { id: "bread", name: "Хлеб", gift: "Багет", giftArt: "baguette", items: [{ id: "patyr", name: "Патыр" }, { id: "village", name: "Деревенский" }, { id: "borodinsky", name: "Бородинский" }, { id: "baguette", name: "Багет" }] },
  { id: "sweet", name: "Сладкое", gift: "Кусок торта", giftArt: "napoleon", items: [{ id: "croissant", name: "Круассан" }, { id: "vatrushka", name: "Ватрушка с вишней" }, { id: "napoleon", name: "Наполеон" }, { id: "cheesecake", name: "Чизкейк" }, { id: "medovik", name: "Медовик" }] },
];
const START_OPEN = ["bun", "samsa", "patyr", "village", "borodinsky", "croissant"];
const NEXT_ORDER = ["pirozhok", "baguette", "vatrushka", "napoleon", "cheesecake", "medovik"];
const START_POINTS = 1240;
const POINTS_PER_BUY = 34;
const weeksWord = (n: number) => (n % 10 === 1 && n % 100 !== 11 ? "неделя" : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? "недели" : "недель");
const fmt = (n: number) => n.toLocaleString("ru-RU").replace(/ |,/g, " ");

type Step =
  | { kind: "streak"; from: number; to: number }
  | { kind: "card"; item: Item; left: number; setName: string }
  | { kind: "gift"; title: string; gift: string; art: string }
  | { kind: "points"; from: number; to: number };
type Coupon = { id: string; title: string; why: string; art: string };

export default function IgraDemoPage() {
  const hapticRef = useRef<HTMLLabelElement>(null);
  const fx = useFx(hapticRef);
  const [tab, setTab] = useState<"home" | "game" | "album" | "gifts">("home");
  const [streak, setStreak] = useState(6);
  const [points, setPoints] = useState(START_POINTS);
  const [open, setOpen] = useState<string[]>(START_OPEN);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [fresh, setFresh] = useState<string | null>(null);
  const [safe, setSafe] = useState(false);
  const [newGifts, setNewGifts] = useState(0);
  const [tries, setTries] = useState(3);
  const [best, setBest] = useState(0);
  const [flow, setFlow] = useState<Step[]>([]);
  const [at, setAt] = useState(0);
  const step = flow[at];

  useEffect(() => {
    try { setBest(Number(localStorage.getItem("gd.tower.best")) || 0); } catch { /* private window */ }
  }, []);
  const useTry = useCallback(() => setTries((t) => Math.max(0, t - 1)), []);
  const onScore = useCallback((score: number) => {
    setBest((b) => {
      if (score <= b) return b;
      try { localStorage.setItem("gd.tower.best", String(score)); } catch { /* private window */ }
      return score;
    });
  }, []);

  const nextItemId = NEXT_ORDER.find((id) => !open.includes(id));
  const focusSet = SETS.find((s) => s.items.some((i) => i.id === nextItemId)) ?? SETS[SETS.length - 1];

  const buy = useCallback(() => {
    fx.tap();
    const steps: Step[] = [{ kind: "streak", from: streak, to: streak + 1 }];
    const gained: Coupon[] = [];
    let nowOpen = open;
    if (nextItemId) {
      const set = SETS.find((s) => s.items.some((i) => i.id === nextItemId))!;
      const item = set.items.find((i) => i.id === nextItemId)!;
      nowOpen = [...open, nextItemId];
      const left = set.items.filter((i) => !nowOpen.includes(i.id)).length;
      steps.push({ kind: "card", item, left, setName: set.name });
      if (left === 0) {
        steps.push({ kind: "gift", title: `Набор «${set.name}» собран!`, gift: set.gift, art: set.giftArt });
        gained.push({ id: `set-${set.id}`, title: set.gift, why: `За набор «${set.name}»`, art: set.giftArt });
      }
    }
    steps.push({ kind: "points", from: points, to: points + POINTS_PER_BUY });
    setStreak(streak + 1); setPoints(points + POINTS_PER_BUY); setOpen(nowOpen); setFresh(nextItemId ?? null); setSafe(true); setTries((t) => Math.min(t + 2, 5));
    if (gained.length) { setCoupons((c) => [...gained, ...c]); setNewGifts((n) => n + gained.length); }
    setAt(0); setFlow(steps);
  }, [fx, streak, open, nextItemId, points]);

  const goOn = () => {
    fx.tap();
    if (at + 1 < flow.length) setAt(at + 1);
    else { setFlow([]); setAt(0); }
  };
  const reset = () => {
    fx.tap();
    setStreak(6); setPoints(START_POINTS); setOpen(START_OPEN); setCoupons([]); setFresh(null); setSafe(false); setNewGifts(0); setTries(3); setTab("home");
  };

  return (
    <div className="gd-app">
      <span className="gd-demo">демо · данные придуманы</span>
      <label className="gd-haptic" ref={hapticRef} aria-hidden>
        <input type="checkbox" {...({ switch: "" } as Record<string, string>)} tabIndex={-1} />
      </label>

      <div className="gd-top">
        <span className="gd-chip fire"><MiniFlame /> {streak}</span>
        <span className="gd-chip hearts">
          <svg width="20" height="20" viewBox="0 0 24 24"><path d="M12 21s-7.500-4.600-9.700-9.300C.700 8.200 2.700 4.500 6.300 4.500c2.100 0 3.700 1.100 4.700 2.700h2c1-1.600 2.600-2.700 4.700-2.700 3.600 0 5.600 3.700 4 7.200C19.500 16.400 12 21 12 21z" fill="#ff4b6e" /></svg>
          {tries}
        </span>
        <span className="gd-chip pts">{fmt(points)}<small>баллов</small></span>
      </div>

      <div className="gd-scroll">
        {tab === "home" && (
          <>
            <div className="gd-hero">
              <Mascot size={112} mood={safe ? "joy" : "worry"} />
              <div className="gd-bubble" key={safe ? "s" : "w"}>
                {safe ? <>Супер! Огонёк <b>в безопасности</b> до следующей недели.</> : <>Огонёк горит уже <b>{streak} {weeksWord(streak)}</b>! Не дай ему погаснуть.</>}
              </div>
            </div>

            <div className="gd-card gd-streak">
              <h3>Огонёк</h3>
              <div className="gd-streak-main">
                <span className="gd-streak-num">{streak}</span>
                <span className="gd-streak-word">{weeksWord(streak)}<br />подряд</span>
                <Flame size={Math.min(74 + streak * 3, 104)} />
              </div>
              <div className="gd-weeks">
                {Array.from({ length: 5 }, (_, i) => {
                  const n = streak - 3 + i + (safe ? 0 : 1);
                  const on = n <= streak;
                  return <div key={n} className={`gd-week${on ? " on" : n === streak + 1 ? " now" : ""}`}>{on ? <MiniFlame size={20} /> : n}</div>;
                })}
              </div>
              <div className={`gd-warn${safe ? " ok" : ""}`}><i />{safe ? "Эта неделя засчитана" : "До конца недели 2 дня — купи, чтобы сохранить огонёк"}</div>
            </div>

            <SetBlock set={focusSet} open={open} fresh={fresh} />

            <div className="gd-card gd-play">
              <Art name="medovik" size={64} />
              <div><h3>Башня торта</h3><b>Рекорд: {best}</b><span>Попыток: {tries}. За покупку +2, каждый день +1</span></div>
              <button className="gd-btn small" onClick={() => { fx.tap(); setTab("game"); }}>Играть</button>
            </div>
            <button className="gd-link" onClick={reset}>Начать демо заново</button>
          </>
        )}

        {tab === "game" && <Tower fx={fx} tries={tries} best={best} onStart={useTry} onScore={onScore} onBuy={buy} />}

        {tab === "album" && (
          <>
            <h1 className="gd-h1">Коллекция</h1>
            <p className="gd-sub" style={{ margin: 0 }}>Открыто {open.length} из {SETS.reduce((n, s) => n + s.items.length, 0)}. Купил новый товар — открылась карточка.</p>
            {SETS.map((s) => <SetBlock key={s.id} set={s} open={open} fresh={fresh} />)}
          </>
        )}

        {tab === "gifts" && (
          <>
            <h1 className="gd-h1">Подарки</h1>
            <p className="gd-sub" style={{ margin: 0 }}>Покажи купон кассиру — и забирай.</p>
            {coupons.length === 0 && <div className="gd-empty"><Art name="gift" size={84} /><br />Подарков пока нет.<br />Собери набор — и получишь подарок.</div>}
            {coupons.map((c) => (
              <div className="gd-coupon" key={c.id}><Art name={c.art} size={60} /><div><b>{c.title}</b><span>{c.why} · действует 14 дней</span></div><em>Показать</em></div>
            ))}
          </>
        )}
      </div>

      {tab === "home" && (
        <div className="gd-cta">
          <button className="gd-btn" onClick={buy}>Покупка в магазине<small>демо: нажми, как будто купил</small></button>
        </div>
      )}

      <div className="gd-tabs">
        {([["home", "Пекарня"], ["game", "Игра"], ["album", "Коллекция"], ["gifts", "Подарки"]] as const).map(([id, label]) => (
          <button key={id} className={`gd-tab${tab === id ? " on" : ""}`} onClick={() => { fx.tap(); setTab(id); if (id === "gifts") setNewGifts(0); }}>
            {id === "home" ? <MiniFlame size={26} /> : id === "game" ? <Art name="medovik" size={28} /> : id === "album" ? <Art name="croissant" size={28} /> : <Art name="gift" size={26} />}
            {label}
            {id === "gifts" && newGifts > 0 && <span className="dot">{newGifts}</span>}
          </button>
        ))}
      </div>

      {step && <Celebration key={at} step={step} last={at === flow.length - 1} fx={fx} onNext={goOn} />}
    </div>
  );
}

function SetBlock({ set: s, open, fresh }: { set: (typeof SETS)[number]; open: string[]; fresh: string | null }) {
  const total = s.items.length;
  const got = s.items.filter((i) => open.includes(i.id)).length;
  const left = total - got;
  return (
    <div className={`gd-set gd-set-${s.id}${left === 0 ? " done" : left === 1 ? " almost" : ""}`}>
      <div className="gd-set-top">
        <div className="gd-set-info">
          <b>{s.name}</b>
          <span>{left === 0 ? "Набор собран!" : left === 1 ? "Осталась 1 карточка!" : `Собрано ${got} из ${total}`}</span>
          <div className="gd-steps">{s.items.map((i, n) => <i key={i.id} className={n < got ? "on" : ""} />)}</div>
        </div>
        <div className="gd-prize-tile">
          <em>{left === 0 ? "Получен" : "Подарок"}</em>
          <Art name={s.giftArt} size={62} />
          <strong>{s.gift}</strong>
          {left === 0 && <svg className="ok" width="26" height="26" viewBox="0 0 24 24"><circle cx="12" cy="12" r="12" fill="#58cc02" /><path d="M6.500 12.500l3.500 3.500 7.500-8" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>}
        </div>
      </div>
      <div className="gd-grid">
        {s.items.map((i) => open.includes(i.id)
          ? <div key={i.id} className={`gd-item${fresh === i.id ? " fresh" : ""}`}><Art name={i.id} size={58} />{i.name}</div>
          : (
            <div key={i.id} className="gd-item locked"><div className="shade"><Art name={i.id} size={58} /></div>{i.name}
              <svg className="lock" width="22" height="22" viewBox="0 0 24 24"><rect x="4" y="10" width="16" height="11" rx="3" fill="#b9a488" /><path d="M8 10V7.500a4 4 0 0 1 8 0V10" fill="none" stroke="#b9a488" strokeWidth="2.600" strokeLinecap="round" /></svg>
            </div>
          ))}
      </div>
    </div>
  );
}

const PARTY = ["#ffffff", "#ffe14d", "#ff4b2b", "#1cb0f6", "#58cc02", "#ff9ec4"];

function Celebration({ step, last, fx, onNext }: { step: Step; last: boolean; fx: Fx; onNext: () => void }) {
  const [n, setN] = useState(step.kind === "streak" ? step.from : 0);
  const [bump, setBump] = useState(false);
  const [pts, setPts] = useState(step.kind === "points" ? step.from : 0);

  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];
    if (step.kind === "streak") {
      fx.pop();
      timers.push(setTimeout(() => { setN(step.to); setBump(true); fx.win(); }, 750));
    } else if (step.kind === "card") {
      fx.pop();
      timers.push(setTimeout(() => fx.win(), 950));
    } else if (step.kind === "gift") {
      fx.big();
    } else {
      const { from, to } = step;
      for (let i = 1; i <= 8; i++) timers.push(setTimeout(() => { setPts(Math.round(from + ((to - from) * i) / 8)); fx.tick(); }, 350 + i * 80));
      timers.push(setTimeout(() => fx.win(), 1150));
    }
    return () => timers.forEach(clearTimeout);
  }, [step, fx]);

  const tone = step.kind === "streak" ? "fire" : step.kind === "gift" ? "gift" : step.kind === "points" ? "points" : "card";

  return (
    <div className={`gd-over ${tone}`}>
      <div className="gd-rays" />
      {step.kind !== "points" && <Confetti colors={PARTY} />}
      <div className="gd-over-body">
        {step.kind === "streak" && (
          <>
            <div className="gd-big"><Flame size={170} /></div>
            <div className={`gd-count${bump ? " bump" : ""}`}>{n}</div>
            <h2>{weeksWord(n)} подряд!</h2>
            <p>Огонёк стал больше. Приходи на следующей неделе — и он вырастет ещё.</p>
          </>
        )}
        {step.kind === "card" && (
          <>
            <div className="gd-flip"><div className="gd-flip-in">
              <div className="gd-face back">?</div>
              <div className="gd-face front"><Art name={step.item.id} size={120} />{step.item.name}</div>
            </div></div>
            <h2>Новая карточка!</h2>
            <p>{step.left === 0 ? `Набор «${step.setName}» собран целиком` : step.left === 1 ? `До подарка в наборе «${step.setName}» осталась всего 1` : `В наборе «${step.setName}» осталось ${step.left}`}</p>
          </>
        )}
        {step.kind === "gift" && (
          <>
            <div className="gd-big"><Mascot size={180} mood="joy" /></div>
            <h2>{step.title}</h2>
            <div className="gd-prize"><Art name={step.art} size={72} /><div><span>Твой подарок</span><b>{step.gift}</b><span>Покажи купон кассиру</span></div></div>
          </>
        )}
        {step.kind === "points" && (
          <>
            <div className="gd-big"><Mascot size={150} mood="hi" /></div>
            <h2>+{step.to - step.from} баллов</h2>
            <p>За эту покупку — на бонусную карту.</p>
            <div className="gd-pts"><span>На карте</span><b>{fmt(pts)}</b></div>
          </>
        )}
      </div>
      <button className="gd-btn white" onClick={onNext}>{last ? "Отлично" : "Дальше"}</button>
    </div>
  );
}
