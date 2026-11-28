"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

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
function Art({ name, size = 56 }: { name: string; size?: number }) {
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

/** The mascot: a little bun in a baker's hat. */
function Mascot({ size = 120, cheer = false }: { size?: number; cheer?: boolean }) {
  return (
    <svg className={`gd-mascot${cheer ? " cheer" : ""}`} width={size} height={size} viewBox="0 0 200 200">
      <ellipse cx="100" cy="188" rx="52" ry="8" fill="rgba(60,30,0,0.13)" />
      <path className="arm-l" d="M40 128c-14 2-22 10-24 20" fill="none" stroke="#d9913a" strokeWidth="12" strokeLinecap="round" />
      <path className="arm-r" d="M160 128c14 2 22 10 24 20" fill="none" stroke="#d9913a" strokeWidth="12" strokeLinecap="round" />
      <path d="M76 180v-10M124 180v-10" stroke="#d9913a" strokeWidth="12" strokeLinecap="round" />
      <ellipse cx="100" cy="124" rx="68" ry="56" fill="#f2b25c" />
      <path d="M38 112c8-30 32-44 62-44s54 14 62 44c-18-12-40-16-62-16s-44 4-62 16z" fill="#f8c97c" />
      <path d="M72 82l6 12M100 78v13M128 82l-6 12" stroke="#d9913a" strokeWidth="5" strokeLinecap="round" />
      <path d="M70 60V46a20 20 0 1 1 14-34 18 18 0 0 1 32 0 20 20 0 1 1 14 34v14z" fill="#fff" stroke="#f0dfc6" strokeWidth="4" strokeLinejoin="round" />
      <rect x="68" y="56" width="64" height="14" rx="6" fill="#fff" stroke="#f0dfc6" strokeWidth="4" />
      <circle cx="62" cy="136" r="9" fill="#ff9f8a" opacity="0.75" />
      <circle cx="138" cy="136" r="9" fill="#ff9f8a" opacity="0.75" />
      <g className="eye"><circle cx="78" cy="120" r="10" fill="#3c2a1e" /><circle cx="81" cy="116" r="3.5" fill="#fff" /></g>
      <g className="eye"><circle cx="122" cy="120" r="10" fill="#3c2a1e" /><circle cx="125" cy="116" r="3.5" fill="#fff" /></g>
      {cheer ? (
        <path d="M86 138c4 14 24 14 28 0z" fill="#7a2f1e" stroke="#3c2a1e" strokeWidth="4" strokeLinejoin="round" />
      ) : (
        <path d="M88 138c6 8 18 8 24 0" fill="none" stroke="#3c2a1e" strokeWidth="5" strokeLinecap="round" />
      )}
    </svg>
  );
}

/* ── sound + touch ─────────────────────────────────────────────────────── */
type Fx = { tap: () => void; pop: () => void; win: () => void; big: () => void; tick: () => void; buzz: (p: number | number[]) => void };
function useFx(hapticRef: React.RefObject<HTMLLabelElement>): Fx {
  const ctxRef = useRef<AudioContext | null>(null);
  return useMemo(() => {
    const ctx = () => {
      try {
        if (!ctxRef.current) {
          const A = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
          ctxRef.current = new A();
        }
        if (ctxRef.current.state === "suspended") void ctxRef.current.resume();
        return ctxRef.current;
      } catch {
        return null;
      }
    };
    const note = (freq: number, at: number, dur: number, type: OscillatorType = "triangle", vol = 0.16, to?: number) => {
      const c = ctx();
      if (!c) return;
      const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + at;
      o.type = type;
      o.frequency.setValueAtTime(freq, t);
      if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(c.destination);
      o.start(t);
      o.stop(t + dur + 0.03);
    };
    const buzz = (p: number | number[]) => {
      try {
        if (typeof navigator.vibrate === "function" && navigator.vibrate(p)) return;
      } catch { /* not allowed here */ }
      // iPhone: a switch control gives one light system tap when toggled from a touch.
      hapticRef.current?.click();
    };
    return {
      buzz,
      tap: () => { note(520, 0, 0.07, "sine", 0.1); buzz(8); },
      tick: () => note(880, 0, 0.05, "square", 0.04),
      pop: () => { note(420, 0, 0.16, "sine", 0.18, 980); buzz(18); },
      win: () => { [523, 659, 784, 1047].forEach((f, i) => note(f, i * 0.09, 0.22)); buzz([20, 40, 30]); },
      big: () => {
        [523, 659, 784, 1047, 1319].forEach((f, i) => note(f, i * 0.085, 0.28));
        [1047, 1319, 1568].forEach((f) => note(f, 0.5, 0.6, "triangle", 0.1));
        buzz([30, 50, 30, 50, 60]);
      },
    };
  }, [hapticRef]);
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
  { id: "puff", name: "Слойки", gift: "Слойка на выбор", giftArt: "puffBerry", items: [{ id: "puffBerry", name: "Слойка с вишней" }, { id: "puffCheese", name: "Слойка с сыром" }, { id: "puffApple", name: "Слойка с яблоком" }] },
  { id: "bread", name: "Хлеб", gift: "Багет", giftArt: "baguette", items: [{ id: "bread", name: "Хлеб" }, { id: "bun", name: "Булочка" }, { id: "baguette", name: "Багет" }] },
  { id: "sweet", name: "Сладкое", gift: "Кусок торта", giftArt: "cake", items: [{ id: "croissant", name: "Круассан" }, { id: "muffin", name: "Кекс" }, { id: "cookie", name: "Печенье" }, { id: "donut", name: "Пончик" }, { id: "pie", name: "Пирог" }, { id: "cake", name: "Торт" }] },
];
const START_OPEN = ["puffBerry", "puffCheese", "bread", "bun", "croissant", "muffin"];
const NEXT_ORDER = ["puffApple", "baguette", "cookie", "donut", "pie", "cake"];
const LEVELS = [{ name: "Ученик", from: 0 }, { name: "Пекарь", from: 500 }, { name: "Шеф", from: 1500, gift: "Круассан", giftArt: "croissant" }, { name: "Легенда", from: 3000, gift: "Торт", giftArt: "cake" }];
const levelOf = (xp: number) => LEVELS.reduce((best, l, i) => (xp >= l.from ? i : best), 0);
const XP_PER_BUY = 160;
const weeksWord = (n: number) => (n % 10 === 1 && n % 100 !== 11 ? "неделя" : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? "недели" : "недель");
const fmt = (n: number) => n.toLocaleString("ru-RU").replace(/ |,/g, " ");

type Step =
  | { kind: "streak"; from: number; to: number }
  | { kind: "card"; item: Item; left: number; setName: string }
  | { kind: "gift"; title: string; gift: string; art: string }
  | { kind: "level"; name: string; fromXp: number; toXp: number; gift?: string; art?: string };
type Coupon = { id: string; title: string; why: string; art: string };

export default function IgraDemoPage() {
  const hapticRef = useRef<HTMLLabelElement>(null);
  const fx = useFx(hapticRef);
  const [tab, setTab] = useState<"home" | "album" | "gifts">("home");
  const [streak, setStreak] = useState(6);
  const [xp, setXp] = useState(1180);
  const [open, setOpen] = useState<string[]>(START_OPEN);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [fresh, setFresh] = useState<string | null>(null);
  const [safe, setSafe] = useState(false);
  const [newGifts, setNewGifts] = useState(0);
  const [flow, setFlow] = useState<Step[]>([]);
  const [at, setAt] = useState(0);
  const step = flow[at];

  const lvl = levelOf(xp);
  const next = LEVELS[lvl + 1];
  const lvlPct = next ? Math.round(((xp - LEVELS[lvl].from) / (next.from - LEVELS[lvl].from)) * 100) : 100;
  const nextItemId = NEXT_ORDER.find((id) => !open.includes(id));
  const focusSet = SETS.find((s) => s.items.some((i) => i.id === nextItemId)) ?? SETS[SETS.length - 1];
  const focusOpen = focusSet.items.filter((i) => open.includes(i.id)).length;
  const focusLeft = focusSet.items.length - focusOpen;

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
    const toXp = xp + XP_PER_BUY;
    const up = levelOf(toXp) > lvl ? LEVELS[levelOf(toXp)] : null;
    steps.push({ kind: "level", name: up ? up.name : "", fromXp: xp, toXp, gift: up?.gift, art: up?.giftArt });
    if (up?.gift && up.giftArt) gained.push({ id: `lvl-${up.name}`, title: up.gift, why: `За уровень «${up.name}»`, art: up.giftArt });
    setStreak(streak + 1); setXp(toXp); setOpen(nowOpen); setFresh(nextItemId ?? null); setSafe(true);
    if (gained.length) { setCoupons((c) => [...gained, ...c]); setNewGifts((n) => n + gained.length); }
    setAt(0); setFlow(steps);
  }, [fx, streak, open, nextItemId, xp, lvl]);

  const goOn = () => {
    fx.tap();
    if (at + 1 < flow.length) setAt(at + 1);
    else { setFlow([]); setAt(0); }
  };
  const reset = () => {
    fx.tap();
    setStreak(6); setXp(1180); setOpen(START_OPEN); setCoupons([]); setFresh(null); setSafe(false); setNewGifts(0); setTab("home");
  };

  return (
    <div className="gd-app">
      <span className="gd-demo">демо · данные придуманы</span>
      <label className="gd-haptic" ref={hapticRef} aria-hidden>
        <input type="checkbox" {...({ switch: "" } as Record<string, string>)} tabIndex={-1} />
      </label>

      <div className="gd-top">
        <span className="gd-chip fire"><MiniFlame /> {streak}</span>
        <span className="gd-chip xp">
          <svg width="20" height="20" viewBox="0 0 24 24"><path d="M12 2l3 6.5 7 .9-5.1 4.8 1.3 7L12 17.8 5.800 21.200l1.300-7L2 9.400l7-.9z" fill="#1cb0f6" /></svg>
          {fmt(xp)}
        </span>
        <span className="gd-chip lvl">{LEVELS[lvl].name}</span>
      </div>

      <div className="gd-scroll">
        {tab === "home" && (
          <>
            <div className="gd-hero">
              <Mascot size={112} cheer={safe} />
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

            <div className="gd-card">
              <div className="gd-row"><h3>Набор «{focusSet.name}»</h3><span className="gd-sub">{focusOpen} из {focusSet.items.length}</span></div>
              <div className="gd-minis">
                {focusSet.items.slice(0, 4).map((i) => {
                  const has = open.includes(i.id);
                  return <div key={i.id} className={`gd-mini${has ? "" : " locked"}${i.id === nextItemId ? " next" : ""}`}>{has ? <Art name={i.id} size={46} /> : <span style={{ fontSize: 26, fontWeight: 900 }}>?</span>}</div>;
                })}
              </div>
              <div className="gd-bar"><i style={{ width: `${(focusOpen / focusSet.items.length) * 100}%` }} /></div>
              <p className="gd-almost" style={{ margin: "10px 0 0" }}>
                {focusLeft === 0 ? "Все наборы собраны!" : focusLeft === 1 ? `Осталась 1 карточка до подарка: ${focusSet.gift.toLowerCase()}` : `Ещё ${focusLeft} — и подарок: ${focusSet.gift.toLowerCase()}`}
              </p>
            </div>

            <div className="gd-card">
              <div className="gd-row"><h3>Уровень</h3><span className="gd-sub">{next ? `${fmt(xp)} из ${fmt(next.from)}` : fmt(xp)}</span></div>
              <div className="gd-row" style={{ margin: "8px 0", fontSize: 18, fontWeight: 900 }}>
                <span>{LEVELS[lvl].name}</span>{next && <span style={{ color: "var(--purple-d)" }}>{next.name}</span>}
              </div>
              <div className="gd-bar purple"><i style={{ width: `${lvlPct}%` }} /></div>
              {next?.gift && <p className="gd-sub" style={{ margin: "10px 0 0" }}>За уровень «{next.name}» — {next.gift.toLowerCase()} в подарок</p>}
            </div>
            <button className="gd-link" onClick={reset}>Начать демо заново</button>
          </>
        )}

        {tab === "album" && (
          <>
            <h1 className="gd-h1">Коллекция</h1>
            <p className="gd-sub" style={{ margin: 0 }}>Открыто {open.length} из {SETS.reduce((n, s) => n + s.items.length, 0)}. Купил новый товар — открылась карточка.</p>
            {SETS.map((s) => {
              const got = s.items.filter((i) => open.includes(i.id)).length;
              return (
                <div className="gd-set" key={s.id}>
                  <div className="gd-set-head"><b>{s.name}</b><span className={got === s.items.length ? "done" : ""}>{got === s.items.length ? "Собран · подарок получен" : `${got} из ${s.items.length} · подарок: ${s.gift.toLowerCase()}`}</span></div>
                  <div className="gd-grid">
                    {s.items.map((i) => open.includes(i.id)
                      ? <div key={i.id} className={`gd-item${fresh === i.id ? " fresh" : ""}`}><Art name={i.id} size={58} />{i.name}</div>
                      : <div key={i.id} className="gd-item locked"><span style={{ fontSize: 34 }}>?</span>{i.name}</div>)}
                  </div>
                </div>
              );
            })}
          </>
        )}

        {tab === "gifts" && (
          <>
            <h1 className="gd-h1">Подарки</h1>
            <p className="gd-sub" style={{ margin: 0 }}>Покажи купон кассиру — и забирай.</p>
            {coupons.length === 0 && <div className="gd-empty"><Art name="gift" size={84} /><br />Подарков пока нет.<br />Собери набор или подними уровень.</div>}
            {coupons.map((c) => (
              <div className="gd-coupon" key={c.id}><Art name={c.art} size={60} /><div><b>{c.title}</b><span>{c.why}</span></div><em>Показать</em></div>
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
        {([["home", "Пекарня"], ["album", "Коллекция"], ["gifts", "Подарки"]] as const).map(([id, label]) => (
          <button key={id} className={`gd-tab${tab === id ? " on" : ""}`} onClick={() => { fx.tap(); setTab(id); if (id === "gifts") setNewGifts(0); }}>
            {id === "home" ? <MiniFlame size={26} /> : id === "album" ? <Art name="croissant" size={26} /> : <Art name="gift" size={26} />}
            {label}
            {id === "gifts" && newGifts > 0 && <span className="dot">{newGifts}</span>}
          </button>
        ))}
      </div>

      {step && <Celebration key={at} step={step} last={at === flow.length - 1} fx={fx} onNext={goOn} />}
    </div>
  );
}

const PARTY = ["#ffffff", "#ffe14d", "#ff4b2b", "#1cb0f6", "#58cc02", "#ff9ec4"];

function Celebration({ step, last, fx, onNext }: { step: Step; last: boolean; fx: Fx; onNext: () => void }) {
  const [n, setN] = useState(step.kind === "streak" ? step.from : 0);
  const [bump, setBump] = useState(false);
  const [xpNow, setXpNow] = useState(step.kind === "level" ? step.fromXp : 0);
  const levelUp = step.kind === "level" && step.name !== "";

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
      timers.push(setTimeout(() => setXpNow(step.toXp), 350));
      for (let i = 0; i < 8; i++) timers.push(setTimeout(() => fx.tick(), 400 + i * 90));
      timers.push(setTimeout(() => (levelUp ? fx.big() : fx.win()), 1200));
    }
    return () => timers.forEach(clearTimeout);
  }, [step, fx, levelUp]);

  const tone = step.kind === "streak" ? "fire" : step.kind === "card" ? "card" : step.kind === "gift" ? "gift" : levelUp ? "level" : "card";
  const lv = step.kind === "level" ? levelOf(step.fromXp) : 0;
  const goal = step.kind === "level" ? (LEVELS[lv + 1]?.from ?? step.toXp) : 1;
  const base = step.kind === "level" ? LEVELS[lv].from : 0;
  const pct = Math.min(100, Math.round(((xpNow - base) / (goal - base)) * 100));

  return (
    <div className={`gd-over ${tone}`}>
      <div className="gd-rays" />
      {(step.kind !== "level" || levelUp) && <Confetti colors={PARTY} />}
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
            <div className="gd-big"><Mascot size={170} cheer /></div>
            <h2>{step.title}</h2>
            <div className="gd-prize"><Art name={step.art} size={72} /><div><span>Твой подарок</span><b>{step.gift}</b><span>Покажи купон кассиру</span></div></div>
          </>
        )}
        {step.kind === "level" && (
          <>
            {levelUp ? <div className="gd-big"><Mascot size={160} cheer /></div> : <div className="gd-big"><svg width="130" height="130" viewBox="0 0 24 24"><path d="M12 2l3 6.5 7 .9-5.1 4.8 1.3 7L12 17.8 5.800 21.200l1.300-7L2 9.400l7-.9z" fill="#fff" /></svg></div>}
            <h2>{levelUp ? `Новый уровень: ${step.name}!` : `+${XP_PER_BUY} очков`}</h2>
            {!levelUp && <p>Ещё немного — и новый уровень с подарком.</p>}
            <div className="gd-xp">
              <div className="gd-row"><span>{LEVELS[lv].name}</span><span>{fmt(xpNow)} / {fmt(goal)}</span></div>
              <div className="gd-bar"><i style={{ width: `${pct}%` }} /></div>
            </div>
            {levelUp && step.gift && step.art && <div className="gd-prize"><Art name={step.art} size={72} /><div><span>Подарок за уровень</span><b>{step.gift}</b><span>Покажи купон кассиру</span></div></div>}
          </>
        )}
      </div>
      <button className="gd-btn white" onClick={onNext}>{last ? "Отлично" : "Дальше"}</button>
    </div>
  );
}
