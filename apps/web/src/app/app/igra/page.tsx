"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import { almatyDayKey, gameSeason, gameStreak, GAME_STREAK_BONUS, nextStreakBonus, streakBonusPercent } from "@bakery-os/shared";
import { useFx, type Fx } from "./fx";
import { Tower } from "./tower";
import { Match3 } from "./match3";
import { LEVELS } from "./levels";
import { Art, CakeMascot, Flame, LiveMascot, MiniFlame, SetBlock } from "@/components/game/parts";
import { DEMO_SETS, DEMO_TOTAL_CARDS, demoWeeks, fmt, pointsWord, useDemo, weeksWord, type DemoCard, type DemoCoupon, type DemoPurchase, type DemoSet } from "@/components/game/demo-state";

// A tappable design demo of the game. The invented customer lives in components/game/demo-state.ts and is the same one
// the app demo shows: no login, no API. «Покупка в магазине» only pretends a purchase happened.

const MONTHS = ["январь", "февраль", "март", "апрель", "май", "июнь", "июль", "август", "сентябрь", "октябрь", "ноябрь", "декабрь"];
const daysWord = (n: number) => (n % 10 === 1 && n % 100 !== 11 ? "день" : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? "дня" : "дней");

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

const blockOf = (s: DemoSet, open: string[], fresh: string | null) => ({
  name: s.name,
  gift: s.gift,
  giftPicture: s.giftPicture,
  tone: DEMO_SETS.indexOf(s),
  fresh,
  cards: s.cards.map((c) => ({ id: c.id, name: c.name, picture: c.picture, opened: open.includes(c.id) })),
});

type Step =
  | { kind: "streak"; from: number; to: number }
  | { kind: "card"; item: DemoCard; left: number; setName: string }
  | { kind: "gift"; coupon: DemoCoupon; setName: string }
  | { kind: "points"; from: number; to: number };
function stepsOf(p: DemoPurchase): Step[] {
  const steps: Step[] = [{ kind: "streak", from: p.streakFrom, to: p.streakTo }];
  if (p.card && p.set) steps.push({ kind: "card", item: p.card, left: p.left, setName: p.set.name });
  if (p.gift && p.set) steps.push({ kind: "gift", coupon: p.gift, setName: p.set.name });
  steps.push({ kind: "points", from: p.pointsFrom, to: p.pointsTo });
  return steps;
}

const Heart = ({ size = 20 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7.500-4.600-9.700-9.300C.700 8.200 2.700 4.500 6.300 4.500c2.100 0 3.700 1.100 4.700 2.700h2c1-1.600 2.600-2.700 4.700-2.700 3.600 0 5.600 3.700 4 7.200C19.500 16.400 12 21 12 21z" fill="#ff4b6e" /></svg>
);

export default function IgraDemoPage() {
  const { state, patch, buy: purchase, loseLife, reset } = useDemo();
  const { streak, weekDone, points, open, fresh, coupons, lives, best, sound } = state;
  const hapticRef = useRef<HTMLLabelElement>(null);
  const fx = useFx(hapticRef, sound);
  const [tab, setTab] = useState<"home" | "game" | "album" | "gifts">("home");
  const [game, setGame] = useState<"m3" | "tower">("m3");
  const [flow, setFlow] = useState<Step[]>([]);
  const [at, setAt] = useState(0);
  const [help, setHelp] = useState(false);
  const [coupon, setCoupon] = useState<DemoCoupon | null>(null);
  const [season, setSeason] = useState<{ month: string; left: number; weekLeft: number } | null>(null);
  const [stars, setStars] = useState(0);
  const scroll = useRef<HTMLDivElement>(null);
  const step = flow[at];

  useEffect(() => {
    const day = almatyDayKey(new Date());
    const s = gameSeason(day);
    setSeason({ month: MONTHS[Number(s.key.slice(5)) - 1], left: s.daysLeft, weekLeft: gameStreak([], day).daysLeft });
  }, []);
  useEffect(() => {
    scroll.current?.scrollTo({ top: 0 });
    if (tab !== "home") return;
    try { setStars((JSON.parse(localStorage.getItem("gd.m3.stars.v2") ?? "[]") as number[]).filter((x) => x > 0).length); } catch { /* private window */ }
  }, [tab, game]);

  const onScore = useCallback((score: number) => patch((s) => (score > s.best ? { ...s, best: score } : s)), [patch]);
  const buy = () => {
    fx.tap();
    setAt(0);
    setFlow(stepsOf(purchase()));
  };
  const goOn = () => {
    fx.tap();
    if (at + 1 < flow.length) setAt(at + 1);
    else { setFlow([]); setAt(0); }
  };
  const openTab = (id: typeof tab) => {
    fx.tap();
    setTab(id);
    if (id === "gifts") patch((s) => ({ ...s, seenCoupons: s.coupons.length }));
  };
  const play = (id: typeof game) => { fx.tap(); setGame(id); setTab("game"); };

  const bonus = streakBonusPercent(streak);
  const focus = [...DEMO_SETS].map((s) => ({ s, left: s.cards.filter((c) => !open.includes(c.id)).length })).filter((x) => x.left > 0).sort((a, b) => a.left - b.left)[0]?.s ?? DEMO_SETS[0];
  const unseen = coupons.length - state.seenCoupons;

  return (
    <div className="gd-app">
      <label className="gd-haptic" ref={hapticRef} aria-hidden>
        <input type="checkbox" {...({ switch: "" } as Record<string, string>)} tabIndex={-1} />
      </label>

      <div className="gd-scroll" ref={scroll}>
        <div className="gd-top">
          <Link className="gd-chip gd-back" href="/app/demo" aria-label="Назад в приложение">
            <svg width="20" height="20" viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </Link>
          <span className="gd-chip fire"><MiniFlame size={20} /> {streak}</span>
          <span className="gd-chip hearts"><Heart /> {lives}</span>
          <span className="gd-chip pts"><i>₸</i>{fmt(points)}</span>
          <button className="gd-chip gd-back" aria-label={sound ? "Выключить звук" : "Включить звук"} aria-pressed={sound} onClick={() => patch((s) => ({ ...s, sound: !s.sound }))}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500z" fill="currentColor" />{sound ? <path d="M15.500 9a4.200 4.200 0 0 1 0 6M18 6.500a7.800 7.800 0 0 1 0 11" /> : <path d="M16 9.500l5 5M21 9.500l-5 5" />}</svg>
          </button>
        </div>

        {tab === "home" && (
          <>
            <div className="gd-hero">
              <LiveMascot kind="home" size={156} />
              <div className="gd-bubble" key={weekDone ? "s" : "w"}>
                {weekDone ? <><b>{streak} {weeksWord(streak)}</b> подряд. Ты в ударе!</> : <>Огонёк проголодался! Загляни до воскресенья.</>}
              </div>
            </div>

            <div className="gd-card gd-streak">
              <div className="gd-streak-head">
                <h3>Огонёк</h3>
                {bonus > 0 && <span className="gd-pill">+{bonus} % баллов</span>}
                <button className="gd-help" onClick={() => { fx.tap(); setHelp(true); }} aria-label="Как это работает">?</button>
              </div>
              <div className="gd-streak-main">
                <span className="gd-streak-num">{streak}</span>
                <span className="gd-streak-word">{weeksWord(streak)}<br />подряд</span>
                <Flame size={Math.min(66 + streak * 4, 100)} />
              </div>
              <div className="gd-weeks">
                {demoWeeks(streak).map((w) => <div key={w.n} className={`gd-week${w.lit ? " on" : w.next ? " now" : ""}`}>{w.lit ? <MiniFlame size={20} /> : w.label}</div>)}
              </div>
            </div>

            <div className="gd-games">
              <button className="gd-gamecard" onClick={() => play("m3")}>
                <Art name="berry" size={72} />
                <b>Три в ряд</b>
                <span>Уровень {Math.min(stars + 1, LEVELS.length)}</span>
                <em>Играть</em>
              </button>
              <button className="gd-gamecard" onClick={() => play("tower")}>
                <Art name="medovik" size={72} />
                <b>Башня торта</b>
                <span>Рекорд: {best}</span>
                <em>Играть</em>
              </button>
            </div>

            {season && <p className="gd-season">Коллекция · {season.month} · ещё {season.left} {daysWord(season.left)}</p>}
            <SetBlock {...blockOf(focus, open, fresh)} />
            <button className="gd-link" onClick={() => { fx.tap(); reset(); scroll.current?.scrollTo({ top: 0, behavior: "smooth" }); }}>Начать демо заново</button>
          </>
        )}

        {tab === "game" && (
          <>
            <div className="m3-switch">
              <button className={game === "m3" ? "on" : ""} onClick={() => { fx.tap(); setGame("m3"); }}>Три в ряд</button>
              <button className={game === "tower" ? "on" : ""} onClick={() => { fx.tap(); setGame("tower"); }}>Башня торта</button>
            </div>
            {game === "m3"
              ? <Match3 fx={fx} tries={lives} streak={streak} open={open} onLose={loseLife} onBuy={buy} />
              : <Tower fx={fx} tries={lives} best={best} onStart={loseLife} onScore={onScore} onBuy={buy} />}
          </>
        )}

        {tab === "album" && (
          <>
            <div className="m3-head">
              <h1 className="gd-h1">Коллекция</h1>
              <span className="m3-total">{open.length} / {DEMO_TOTAL_CARDS}</span>
            </div>
            {season && <p className="gd-season gd-season--top">{season.month} · ещё {season.left} {daysWord(season.left)}</p>}
            {DEMO_SETS.map((s) => <SetBlock key={s.id} {...blockOf(s, open, fresh)} />)}
          </>
        )}

        {tab === "gifts" && (
          <>
            <h1 className="gd-h1">Подарки</h1>
            {coupons.length === 0 && (
              <>
                <div className="gd-empty"><Art name="gift" size={84} /><b>Подарков пока нет</b>Собери набор — и получишь подарок</div>
                <SetBlock {...blockOf(focus, open, fresh)} />
              </>
            )}
            {coupons.map((c) => (
              <button className="gd-coupon" key={c.id} onClick={() => { fx.tap(); setCoupon(c); }}><Art name={c.picture} size={60} /><span><b>{c.title}</b>{c.why}</span><em>Показать</em></button>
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
          <button key={id} className={`gd-tab${tab === id ? " on" : ""}`} onClick={() => openTab(id)}>
            <i>{id === "home" ? <MiniFlame size={24} /> : <Art name={id === "game" ? "berry" : id === "album" ? "vatrushka" : "gift"} size={28} />}</i>
            {label}
            {id === "gifts" && unseen > 0 && <span className="dot">{unseen}</span>}
          </button>
        ))}
      </div>

      {help && <Help onClose={() => { fx.tap(); setHelp(false); }} />}
      {coupon && (
        <div className="gd-sheet" onClick={() => setCoupon(null)}>
          <div className="gd-sheet-in gd-ticket" onClick={(e) => e.stopPropagation()}>
            <Art name={coupon.picture} size={92} />
            <h3>{coupon.title}</h3>
            <div className="gd-ticket-qr"><QRCodeSVG value={`22000${coupon.id.length}70412`} size={176} level="M" fgColor="#3c2a1e" /></div>
            <span className="gd-sub">Покажи кассиру · 14 дней</span>
            <button className="gd-btn" onClick={() => { fx.tap(); setCoupon(null); }}>Готово</button>
          </div>
        </div>
      )}
      {step && <Celebration key={at} step={step} at={at} total={flow.length} fx={fx} onNext={goOn} />}
    </div>
  );
}

function Help({ onClose }: { onClose: () => void }) {
  return (
    <div className="gd-sheet" onClick={onClose}>
      <div className="gd-sheet-in gd-rules" onClick={(e) => e.stopPropagation()}>
        <h3>Как это работает</h3>
        <div className="gd-rule">
          <Flame size={40} />
          <div><b>Огонёк</b><span>Покупай с картой каждую неделю</span>
            <p>{GAME_STREAK_BONUS.map((x) => <i key={x.weeks}>{x.weeks} {weeksWord(x.weeks)} <b>+{x.percent} %</b></i>)}</p>
          </div>
        </div>
        <div className="gd-rule">
          <Art name="vatrushka" size={44} />
          <div><b>Коллекция</b><span>Купил новое — открылась карточка. Собрал набор — подарок. Каждый месяц всё новое.</span></div>
        </div>
        <div className="gd-rule">
          <Art name="berry" size={44} />
          <div><b>Игры</b><span>Каждый день 3 жизни, за покупку ещё 2</span></div>
        </div>
        <button className="gd-btn" onClick={onClose}>Понятно</button>
      </div>
    </div>
  );
}

const PARTY = ["#ffffff", "#ffe14d", "#ff4b2b", "#1cb0f6", "#58cc02", "#ff9ec4"];

function Celebration({ step, at, total, fx, onNext }: { step: Step; at: number; total: number; fx: Fx; onNext: () => void }) {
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
  const streakStep = step.kind === "streak" ? { now: streakBonusPercent(step.to), up: streakBonusPercent(step.to) > streakBonusPercent(step.from), next: nextStreakBonus(step.to) } : null;

  return (
    <div className={`gd-over ${tone}`}>
      <div className="gd-rays" />
      {step.kind !== "points" && <Confetti colors={PARTY} />}
      <div className="gd-flow" aria-hidden="true">{Array.from({ length: total }, (_, i) => <i key={i} className={i <= at ? "on" : ""} />)}</div>
      <div className="gd-over-body">
        {step.kind === "streak" && (
          <>
            <div className="gd-big"><Flame size={150} /></div>
            <div className={`gd-count${bump ? " bump" : ""}`}>{n}</div>
            <h2>{weeksWord(n)} подряд!</h2>
            {streakStep && (streakStep.now > 0
              ? <p>{streakStep.up ? "Теперь " : ""}+{streakStep.now} % баллов к каждой покупке</p>
              : streakStep.next && <p>Ещё {streakStep.next.left} {weeksWord(streakStep.next.left)} — и +{streakStep.next.percent} % баллов</p>)}
          </>
        )}
        {step.kind === "card" && (
          <>
            <div className="gd-flip"><div className="gd-flip-in">
              <div className="gd-face back">?</div>
              <div className="gd-face front"><Art name={step.item.picture} size={120} />{step.item.name}</div>
            </div></div>
            <h2>Новая карточка!</h2>
            <p>{step.left === 0 ? `Набор «${step.setName}» собран` : step.left === 1 ? "До подарка осталась одна!" : `«${step.setName}»: осталось ${step.left}`}</p>
          </>
        )}
        {step.kind === "gift" && (
          <>
            <div className="gd-big"><LiveMascot kind="gift" size={290} /></div>
            <h2>Подарок твой!</h2>
            <div className="gd-prize"><Art name={step.coupon.picture} size={72} /><div><span>Набор «{step.setName}»</span><b>{step.coupon.title}</b></div></div>
          </>
        )}
        {step.kind === "points" && (
          <>
            <div className="gd-big"><CakeMascot size={270} /></div>
            <h2>+{step.to - step.from} {pointsWord(step.to - step.from)}</h2>
            <div className="gd-pts"><span>На карте</span><b>{fmt(pts)}</b></div>
          </>
        )}
      </div>
      <button className="gd-btn white" onClick={onNext}>{at + 1 === total ? "Отлично" : "Дальше"}</button>
    </div>
  );
}
