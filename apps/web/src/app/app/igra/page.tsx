"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useFx, type Fx } from "./fx";
import { Tower } from "./tower";
import { Match3 } from "./match3";
import { Art, CakeMascot, Flame, LiveMascot, MiniFlame, SetBlock } from "@/components/game/parts";

// A tappable design demo of the game idea «Своя пекарня». All state lives in this component:
// no login, no API, nothing saved. «Покупка в магазине» only pretends a purchase happened.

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
const blockOf = (s: (typeof SETS)[number], open: string[], fresh: string | null) => ({
  name: s.name,
  gift: s.gift,
  giftPicture: s.giftArt,
  tone: SETS.indexOf(s),
  fresh,
  cards: s.items.map((i) => ({ id: i.id, name: i.name, picture: i.id, opened: open.includes(i.id) })),
});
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
  const [game, setGame] = useState<"m3" | "tower">("m3");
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

      <div className="gd-scroll">
        <div className="gd-top">
          <span className="gd-chip fire"><MiniFlame /> {streak}</span>
          <span className="gd-chip hearts">
            <svg width="20" height="20" viewBox="0 0 24 24"><path d="M12 21s-7.500-4.600-9.700-9.300C.700 8.200 2.700 4.500 6.300 4.500c2.100 0 3.700 1.100 4.700 2.700h2c1-1.600 2.600-2.700 4.700-2.700 3.600 0 5.600 3.700 4 7.200C19.500 16.400 12 21 12 21z" fill="#ff4b6e" /></svg>
            {tries}
          </span>
          <span className="gd-chip pts">{fmt(points)}<small>баллов</small></span>
        </div>
        {tab === "home" && (
          <>
            <div className="gd-hero">
              <LiveMascot kind="home" size={170} />
              <div className="gd-bubble" key={safe ? "s" : "w"}>
                {safe ? <><b>{streak} {weeksWord(streak)}</b> подряд. Ты в ударе!</> : <>Огонёк проголодался! Загляни до воскресенья.</>}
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
{!safe && <div className="gd-warn"><i />До воскресенья 2 дня — успей заглянуть</div>}
            </div>

            <SetBlock {...blockOf(focusSet, open, fresh)} />

            <div className="gd-card gd-play">
              <Art name="frambini" size={64} />
              <div><h3>Три в ряд</h3><b>Уровней: 12</b><span>Жизней: {tries}. За покупку +2, каждый день +1</span></div>
              <button className="gd-btn small" onClick={() => { fx.tap(); setGame("m3"); setTab("game"); }}>Играть</button>
            </div>
            <div className="gd-card gd-play">
              <Art name="medovik" size={64} />
              <div><h3>Башня торта</h3><b>Рекорд: {best}</b><span>Попыток: {tries}. За покупку +2, каждый день +1</span></div>
              <button className="gd-btn small" onClick={() => { fx.tap(); setGame("tower"); setTab("game"); }}>Играть</button>
            </div>
            <button className="gd-link" onClick={reset}>Начать демо заново</button>
          </>
        )}

        {tab === "game" && (
          <>
            <div className="m3-switch">
              <button className={game === "m3" ? "on" : ""} onClick={() => { fx.tap(); setGame("m3"); }}>Три в ряд</button>
              <button className={game === "tower" ? "on" : ""} onClick={() => { fx.tap(); setGame("tower"); }}>Башня торта</button>
            </div>
            {game === "m3"
              ? <Match3 fx={fx} tries={tries} streak={streak} open={open} onLose={useTry} onBuy={buy} />
              : <Tower fx={fx} tries={tries} best={best} onStart={useTry} onScore={onScore} onBuy={buy} />}
          </>
        )}

        {tab === "album" && (
          <>
            <h1 className="gd-h1">Коллекция</h1>
            <p className="gd-sub" style={{ margin: 0 }}>Открыто {open.length} из {SETS.reduce((n, s) => n + s.items.length, 0)}. Купил новый товар — открылась карточка.</p>
            {SETS.map((s) => <SetBlock key={s.id} {...blockOf(s, open, fresh)} />)}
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
            <div className="gd-big"><LiveMascot kind="gift" size={300} /></div>
            <h2>{step.title}</h2>
            <div className="gd-prize"><Art name={step.art} size={72} /><div><span>Твой подарок</span><b>{step.gift}</b><span>Покажи купон кассиру</span></div></div>
          </>
        )}
        {step.kind === "points" && (
          <>
            <div className="gd-big"><CakeMascot size={270} /></div>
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
