"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Mascot } from "@/components/game/parts";
import { CUP_REWARDS, fmt, type CupResult } from "@/components/game/demo-state";
import type { Fx } from "../fx";
import { Bolt, Coin, Fire } from "../icons";
import { CUP_LEVEL } from "./cup";
import { Board } from "./engine";
import { MORE_COST } from "./progress";
import { GOAL_NAMES, isHard, KIND_NAMES, levelAt, type Level } from "./levels";
import type { Sound } from "./sound";
import { ATLAS, goalSprite, loadAtlas, SPRITE, View } from "./view";

/** Full-screen layers go straight into .gd-app: on an iPhone the scrolling block is a layer of its own, and what is drawn
    inside it lies under the bottom tabs. */
export function OnTop({ children }: { children: ReactNode }) {
  // found on the first render: a level starts drawing in its first effect and needs its canvases by then
  const [host] = useState(() => (typeof document === "undefined" ? null : document.querySelector(".gd-app")));
  return host ? createPortal(children, host) : null;
}

/** One picture of the game's atlas as a DOM element. */
export function Pic({ name, size, className = "" }: { name: string; size: number; className?: string }) {
  const i = SPRITE[name];
  return (
    <i
      className={`mx-pic ${className}`}
      aria-hidden="true"
      style={{ width: size, height: size, backgroundImage: `url(${ATLAS})`, backgroundSize: `${size * 6}px ${size * 3}px`, backgroundPosition: `${-(i % 6) * size}px ${-Math.floor(i / 6) * size}px` }}
    />
  );
}
export const goalName = (key: number) => (key >= 0 ? KIND_NAMES[key] : GOAL_NAMES[key]);
export function Stars({ got, size }: { got: number; size: number }) {
  return (
    <span className="mx-stars">
      {[0, 1, 2].map((i) => <Pic key={i} name="star" size={size} className={i < got ? "on" : "off"} />)}
    </span>
  );
}

export const HELPERS = [
  { id: "pin", pic: "pin", card: "samsa", photo: "samsa-beef", name: "Скалка", aim: "Выбери клетку" },
  { id: "rocket", pic: "rocketH", card: "baguette", photo: "baguette", name: "Ракета", aim: "Выбери ряд" },
  { id: "bomb", pic: "bomb", card: "cloud", photo: "cloud", name: "Бомба", aim: "Выбери, где взорвать" },
] as const;
type HelperId = (typeof HELPERS)[number]["id"];

const LESSON: Record<NonNullable<Level["teach"]>, { pics: string[]; gives?: string; text: string }> = {
  swap: { pics: ["strawberry", "strawberry", "strawberry"], text: "Собери три в ряд" },
  rocket: { pics: ["samsa", "samsa", "samsa", "samsa"], gives: "rocketH", text: "Четыре в ряд — ракета" },
  plane: { pics: ["kartoshka", "kartoshka", "kartoshka", "kartoshka"], gives: "plane", text: "Квадрат — самолётик" },
  bomb: { pics: ["strawberry", "strawberry", "strawberry", "strawberry", "strawberry"], gives: "bomb", text: "Уголок из пяти — бомба" },
  donut: { pics: ["lemonade", "lemonade", "lemonade", "lemonade", "lemonade"], gives: "donut", text: "Пять в ряд — радужный пончик" },
  combo: { pics: ["rocketH", "bomb"], text: "Соедини два усилителя" },
  crate: { pics: ["crate"], text: "Собирай рядом — ящик сломается" },
  jam: { pics: ["jam"], text: "Собирай прямо на варенье" },
  ice: { pics: ["ice"], text: "Собери фигуру во льду" },
  choco: { pics: ["choco"], text: "Не тронешь шоколад — он растёт" },
};

export interface LevelResult { stars: number; score: number }
/** A game for prizes instead of a level: the board everybody gets, no helpers, the score is the result. */
export interface CupGame { rnd: () => number; energy: number; onDone: (score: number) => CupResult }

/** Counts up to `to` once it is on the screen. */
function CountUp({ to, from = 0, onTick }: { to: number; from?: number; onTick?: () => void }) {
  const [n, setN] = useState(from);
  const tick = useRef(onTick);
  tick.current = onTick;
  useEffect(() => {
    const steps = Math.min(16, Math.max(1, Math.abs(to - from)));
    const timers = Array.from({ length: steps }, (_, i) => window.setTimeout(() => {
      setN(Math.round(from + ((to - from) * (i + 1)) / steps));
      tick.current?.();
    }, 450 + i * 55));
    return () => timers.forEach(clearTimeout);
  }, [to, from]);
  return <>{fmt(n)}</>;
}

export function PlayLevel({ index, cup, fx, sound, flame, open, purse, lesson, canBuild, onTaught, onWin, onPay, onExit }: {
  index: number; cup?: CupGame; fx: Fx; sound: Sound; flame: number; open: string[]; purse: number; lesson: boolean; canBuild: boolean;
  onTaught: (id: string) => void; onWin: (r: LevelResult) => void; onPay: () => void; onExit: (how: "leave" | "again" | "next") => void;
}) {
  const [lv] = useState(() => (cup ? CUP_LEVEL : levelAt(index)));
  const root = useRef<HTMLDivElement>(null);
  const area = useRef<HTMLDivElement>(null);
  const live = useRef<HTMLCanvasElement>(null);
  const still = useRef<HTMLCanvasElement>(null);
  const movesEl = useRef<HTMLElement>(null);
  const goalEls = useRef<(HTMLDivElement | null)[]>([]);
  const barEl = useRef<HTMLElement>(null);
  const starEls = useRef<(HTMLSpanElement | null)[]>([]);
  const view = useRef<View | null>(null);
  const phase = useRef<"play" | "finale" | "over">("play");
  const [ready, setReady] = useState(false);
  const [teach, setTeach] = useState(lesson && !!lv.teach);
  const [helper, setHelper] = useState<HelperId | null>(null);
  const [used, setUsed] = useState<HelperId[]>([]);
  const [leaving, setLeaving] = useState(false);
  const [more, setMore] = useState<null | { left: number }>(null);
  const extra = useRef(false);
  const [end, setEnd] = useState<null | { win: boolean; stars: number; score: number; cup?: CupResult }>(null);
  const scoreEl = useRef<HTMLElement>(null);
  const cb = useRef({ onWin, fx, onTaught, purse, cup });
  cb.current = { onWin, fx, onTaught, purse, cup };

  useEffect(() => {
    let dead = false;
    let v: View | null = null;
    let ro: ResizeObserver | null = null;
    const top = lv.stars[2] * 1.12;
    const shown = [0, 0, 0, 0];
    void Promise.all([loadAtlas(), document.fonts.load("900 40px Nunito").catch(() => undefined)]).then(([img]) => {
      if (dead || !live.current || !still.current) return;
      const board = cb.current.cup ? new Board(lv, 0, () => undefined, cb.current.cup.rnd) : new Board(lv, flame, () => undefined);
      board.goals.forEach((g, i) => {
        shown[i] = g.left;
        const n = goalEls.current[i]?.querySelector("b");
        if (n) n.textContent = String(g.left);
      });
      const paintGoal = (i: number) => {
        const el = goalEls.current[i];
        if (!el) return;
        const n = el.querySelector("b")!;
        n.textContent = String(Math.max(0, shown[i]));
        if (shown[i] <= 0) el.classList.add("ok");
        el.classList.remove("hit");
        void el.offsetWidth;
        el.classList.add("hit");
      };
      const finish = () => {
        const b = v!.board;
        if (phase.current === "over") return;
        phase.current = "over";
        const c = cb.current.cup;
        if (c) {
          sound.play("win");
          cb.current.fx.buzz([30, 50, 30, 50, 60]);
          setEnd({ win: true, stars: 0, score: b.score, cup: c.onDone(b.score) });
          return;
        }
        const got = b.score >= lv.stars[2] ? 3 : b.score >= lv.stars[1] ? 2 : 1;
        sound.play("win");
        cb.current.fx.buzz([30, 50, 30, 50, 60]);
        cb.current.onWin({ stars: got, score: b.score });
        setEnd({ win: true, stars: got, score: b.score });
      };
      const rest = () => {
        const b = v!.board;
        if (phase.current === "finale") {
          if (!b.finale()) window.setTimeout(() => !dead && finish(), 350);
          return;
        }
        if (phase.current !== "play") return;
        if (cb.current.cup ? b.moves <= 0 : b.done) {
          phase.current = "finale";
          b.open = false;
          if (b.moves > 0) v!.praise("Сладкий финал!");
          window.setTimeout(() => {
            if (!dead && !b.finale()) finish();
          }, 650);
          return;
        }
        if (b.moves <= 0) {
          const left = b.goals.reduce((a, g) => a + Math.max(0, g.left), 0);
          if (!extra.current && cb.current.purse >= MORE_COST) setMore({ left });
          else lose();
        }
      };
      v = new View(live.current, still.current, img, board, sound, {
        moves: (n) => {
          const el = movesEl.current;
          if (!el) return;
          el.textContent = String(n);
          el.parentElement!.classList.toggle("low", n <= 5);
        },
        goal: (i) => {
          shown[i]--;
          // chocolate may have grown meanwhile: the counter never says less than the board
          if (v!.board.goals[i].left > shown[i]) shown[i] = v!.board.goals[i].left;
          paintGoal(i);
        },
        goalAt: (i) => {
          const el = goalEls.current[i], box = root.current!.getBoundingClientRect();
          if (!el) return { x: box.width / 2, y: 0 };
          const r = el.getBoundingClientRect();
          return { x: r.left - box.left + 20, y: r.top - box.top + r.height / 2 };
        },
        score: (n) => {
          if (scoreEl.current) scoreEl.current.textContent = fmt(n);
          if (barEl.current) barEl.current.style.transform = `scaleX(${Math.min(1, n / top)})`;
          lv.stars.forEach((s, i) => {
            const el = starEls.current[i];
            if (el && n >= s && !el.classList.contains("on")) {
              el.classList.add("on");
              sound.play("star", 0.7);
            }
          });
        },
        rest,
        moved: () => {
          if (lesson && lv.teach) cb.current.onTaught(lv.teach);
          setTeach(false);
        },
        buzz: (strong) => cb.current.fx.buzz(strong ? [18, 20, 26] : 10),
      });
      const lose = () => {
        phase.current = "over";
        sound.play("lose");
        setEnd({ win: false, stars: 0, score: v!.board.score });
      };
      loseRef.current = lose;
      stopRef.current = () => {
        board.open = false;
        finish();
      };
      const fit = () => {
        const box = root.current!.getBoundingClientRect(), a = area.current!.getBoundingClientRect();
        v!.layout(box.width, box.height, { x: a.left - box.left, y: a.top - box.top, w: a.width, h: a.height });
      };
      fit();
      ro = new ResizeObserver(() => {
        const box = root.current?.getBoundingClientRect();
        if (box && live.current && Math.abs(box.height - live.current.clientHeight) + Math.abs(box.width - live.current.clientWidth) < 1 && ready) return;
        fit();
      });
      ro.observe(root.current!);
      v.showHand = lesson && lv.teach === "swap";
      view.current = v;
      if (process.env.NODE_ENV !== "production" || window.location.search.includes("probe")) (window as unknown as { __m3: View }).__m3 = v;
      v.start();
      setReady(true);
    });
    return () => {
      dead = true;
      v?.stop();
      ro?.disconnect();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const loseRef = useRef<() => void>(() => undefined);
  const stopRef = useRef<() => void>(() => undefined);

  /* ── touch: straight to the board, no React in between ── */
  const press = useRef<{ x: number; y: number; cell: [number, number]; done: boolean } | null>(null);
  const at = (e: React.PointerEvent) => {
    const box = root.current!.getBoundingClientRect();
    return { x: e.clientX - box.left, y: e.clientY - box.top };
  };
  const down = (e: React.PointerEvent) => {
    sound.wake();
    const v = view.current;
    if (!v || phase.current !== "play") return;
    const p = at(e), cell = v.cellAt(p.x, p.y);
    press.current = cell ? { ...p, cell, done: false } : null;
  };
  const move = (e: React.PointerEvent) => {
    const t = press.current, v = view.current;
    if (!t || t.done || !v || v.helper) return;
    const p = at(e), dx = p.x - t.x, dy = p.y - t.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < v.s * 0.3) return;
    t.done = true;
    const [r, c] = t.cell;
    v.drag([r, c], Math.abs(dx) > Math.abs(dy) ? [r, c + Math.sign(dx)] : [r + Math.sign(dy), c]);
  };
  const up = () => {
    const t = press.current, v = view.current;
    press.current = null;
    if (!t || t.done || !v) return;
    const mine = v.helper;
    if (v.tap(t.cell) && mine) {
      setUsed((u) => [...u, mine]);
      setHelper(null);
    }
  };
  const pick = (id: HelperId) => {
    const v = view.current;
    if (!v || phase.current !== "play") return;
    fx.tap();
    const next = helper === id ? null : id;
    v.helper = next;
    v.selected = null;
    setHelper(next);
  };

  const hard = !cup && isHard(index);
  const lessonNow = teach && lv.teach ? LESSON[lv.teach] : null;
  return (
    <OnTop>
      <div className={`mx-level${ready ? " ready" : ""}${hard ? " hard" : ""}${cup ? " cup" : ""}`} ref={root}>
        <div className="mx-hud">
          <button className="mx-back" aria-label="Выйти" onClick={() => { fx.tap(); if (cup && phase.current === "play") setLeaving(true); else onExit("leave"); }}>
            <svg width="22" height="22" viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </button>
          {cup && <div className="mx-score"><b ref={scoreEl}>0</b><span>очков</span></div>}
          {!cup && <div className="mx-goals">
            {lv.goals.map((g, i) => (
              <div key={g.k} className="mx-goal" ref={(el) => { goalEls.current[i] = el; }}>
                <Pic name={goalSprite(g.k)} size={38} />
                <b>{g.n || ""}</b>
                <svg className="mx-ok" width="24" height="24" viewBox="0 0 24 24"><circle cx="12" cy="12" r="11" fill="#4fbf1e" /><path d="M6.500 12.500l3.500 3.500 7.500-8" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>
              </div>
            ))}
          </div>}
          <div className="mx-moves"><b ref={movesEl}>{lv.moves + (cup ? 0 : flame)}</b><span>ходов</span></div>
        </div>
        <div className={`mx-bar${cup ? " coins" : ""}`}>
          <i ref={barEl} />
          {cup ? CUP_REWARDS.map((x, i) => <span key={i} ref={(el) => { starEls.current[i] = el; }} style={{ left: `${(x.from / (lv.stars[2] * 1.12)) * 100}%` }}><Coin size={22} />+{x.points}</span>) : lv.stars.map((s, i) => <span key={i} ref={(el) => { starEls.current[i] = el; }} style={{ left: `${(s / (lv.stars[2] * 1.12)) * 100}%` }}><Pic name="star" size={24} /></span>)}
        </div>
        <div className="mx-area" ref={area} />
        {cup ? <div className="mx-tools mx-same">Поле у всех одинаковое</div> : <div className="mx-tools">
          {HELPERS.map((b) => {
            const has = open.includes(b.card), gone = used.includes(b.id);
            return (
              <button key={b.id} className={`mx-tool${helper === b.id ? " on" : ""}${!has ? " locked" : gone ? " gone" : ""}`} disabled={!has || gone} onClick={() => pick(b.id)} aria-label={b.name}>
                <Pic name={b.pic} size={46} />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {has ? <em>{gone ? 0 : 1}</em> : <span className="mx-need"><img src={`/site/app/photo/${b.photo}-s.webp`} alt="" /></span>}
              </button>
            );
          })}
        </div>}
        <canvas className="mx-still" ref={still} />
        <canvas className="mx-live" ref={live} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { press.current = null; }} />
        {helper && <p className="mx-say">{HELPERS.find((b) => b.id === helper)!.aim}</p>}
        {lessonNow && !helper && (
          <div className="mx-lesson">
            <span>{lessonNow.pics.map((p, i) => <Pic key={i} name={p} size={30} />)}{lessonNow.gives && <><u>=</u><Pic name={lessonNow.gives} size={36} /></>}</span>
            <b>{lessonNow.text}</b>
          </div>
        )}

        {more && (
          <div className="mx-dim">
            <div className="mx-box">
              <Mascot size={132} mood="worry" />
              <b className="mx-title">{more.left <= 6 ? "Чуть-чуть не хватило!" : "Ходы закончились"}</b>
              <button className="gd-btn" onClick={() => {
                fx.pop();
                extra.current = true;
                onPay();
                const b = view.current!.board;
                b.moves += 5;
                b.emit({ t: "moves", n: b.moves });
                setMore(null);
              }}>+5 ходов<small>за {MORE_COST} <Pic name="star" size={16} /> · есть {purse}</small></button>
              <button className="gd-link" onClick={() => { fx.tap(); setMore(null); loseRef.current(); }}>Закончить</button>
            </div>
          </div>
        )}
        {leaving && (
          <div className="mx-dim" onClick={() => setLeaving(false)}>
            <div className="mx-box" onClick={(e) => e.stopPropagation()}>
              <b className="mx-title">Закончить игру?</b>
              <p>Набранные очки засчитаются</p>
              <button className="gd-btn" onClick={() => { fx.tap(); setLeaving(false); }}>Играть дальше</button>
              <button className="gd-link" onClick={() => { fx.tap(); setLeaving(false); stopRef.current(); }}>Закончить</button>
            </div>
          </div>
        )}
        {end?.cup && <CupEnd r={end.cup} energy={cup?.energy ?? 0} fx={fx} onAgain={() => onExit("again")} onDone={() => onExit("leave")} />}
        {end && !end.cup && (
          <div className={`gd-over ${end.win ? "card mx-win" : "m3-lose"}`}>
            {end.win && <div className="gd-rays" />}
            <div className="gd-over-body">
              {end.win && <div className="mx-end-stars">{[0, 1, 2].map((s) => <Pic key={s} name="star" size={s === 1 ? 104 : 84} className={s < end.stars ? "on" : "off"} />)}</div>}
              <Mascot size={end.win ? 190 : 180} mood={end.win ? "joy" : "worry"} />
              <h2>{end.win ? "Уровень пройден!" : "Попробуем ещё?"}</h2>
              {end.win && <p><CountUp to={end.score} /></p>}
            </div>
            {!end.win && <button className="gd-btn white" onClick={() => { fx.tap(); onExit("again"); }}>Ещё раз</button>}
            {end.win && (canBuild
              ? <button className="gd-btn white" onClick={() => { fx.tap(); onExit("leave"); }}>Обновить пекарню</button>
              : <button className="gd-btn white" onClick={() => { fx.tap(); onExit("next"); }}>Дальше</button>)}
            <button className="m3-end-map" onClick={() => { fx.tap(); onExit(end.win && canBuild ? "next" : "leave"); }}>{end.win && canBuild ? "Следующий уровень" : "В пекарню"}</button>
          </div>
        )}
        {!cup && flame > 0 && ready && <span className="mx-flame"><Fire size={18} /> +{flame} хода</span>}
      </div>
    </OnTop>
  );
}

function CupEnd({ r, energy, fx, onAgain, onDone }: { r: CupResult; energy: number; fx: Fx; onAgain: () => void; onDone: () => void }) {
  const up = r.after.place !== r.before.place;
  return (
    <div className="gd-over mx-cupend">
      <div className="gd-rays" />
      <div className="gd-over-body">
        <div className="mx-won"><Coin size={74} /><b>+<CountUp to={r.won} onTick={fx.tick} /></b><span>баллов на карту</span></div>
        <div className="mx-result">
          <div><span>Очки</span><b>{fmt(r.score)}</b></div>
          <div><span>Лучшие</span><b>{fmt(r.best)}</b></div>
        </div>
        <div className={`mx-place${up ? " up" : ""}`}>
          <span>Место в кубке</span>
          <b>{up && r.before.place && <><s>{r.before.place}</s><i>→</i></>}{r.after.place ?? "—"}</b>
          <em>{r.after.prize ? r.after.prize.name : `До призов ${fmt(r.after.need)}`}</em>
        </div>
      </div>
      {energy > 0
        ? <><button className="gd-btn white" onClick={() => { fx.tap(); onAgain(); }}>Ещё раз <Bolt size={24} /> {energy}</button><button className="m3-end-map" onClick={() => { fx.tap(); onDone(); }}>В пекарню</button></>
        : <button className="gd-btn white" onClick={() => { fx.tap(); onDone(); }}>Готово</button>}
    </div>
  );
}
