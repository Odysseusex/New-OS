"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Mascot } from "@/components/game/parts";
import { goodArt, type Good } from "@/components/game/demo-state";
import type { Fx } from "../fx";
import { useBack } from "../back";
import { hush } from "../hush";
import { Fire, GiftBox } from "../icons";
import { Bar, Badge, Ear } from "../bits";
import { Board, type Power } from "./engine";
import type { Helper } from "./progress";
import { GOAL_NAMES, isHard, GOODS, levelAt, type Level } from "./levels";
import type { Sound } from "./sound";
import { ATLAS, ATLAS_ROWS, goalSprite, loadAtlas, SPRITE, View } from "./view";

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
      style={{ width: size, height: size, backgroundImage: `url(${ATLAS})`, backgroundSize: `${size * 6}px ${size * ATLAS_ROWS}px`, backgroundPosition: `${-(i % 6) * size}px ${-Math.floor(i / 6) * size}px` }}
    />
  );
}
export const goalName = (key: number, goods: string[]) => (key >= 0 ? GOODS[goods[key]] : GOAL_NAMES[key]);
export function Stars({ got, size }: { got: number; size: number }) {
  return (
    <span className="mx-stars">
      {[0, 1, 2].map((i) => <Pic key={i} name="star" size={size} className={i < got ? "on" : "off"} />)}
    </span>
  );
}

export const HELPERS = [
  { id: "pin", pic: "pin", name: "Скалка", aim: "Разбей любую клетку" },
  { id: "rocket", pic: "rocketH", name: "Ракета", aim: "Выбери ряд" },
  { id: "bomb", pic: "bomb", name: "Бомба", aim: "Выбери, где взорвать" },
] as const;
type HelperId = (typeof HELPERS)[number]["id"];

/** `shape`: where the pieces of the figure stand, drawn with the goods of this very board. */
const ROW = (n: number): [number, number][] => Array.from({ length: n }, (_, i) => [1, i + 1]);
const LESSON: Record<NonNullable<Level["teach"]>, { pics?: string[]; shape?: [number, number][]; gives?: string; text: string }> = {
  swap: { shape: ROW(3), text: "Собери три в ряд" },
  rocket: { shape: ROW(4), gives: "rocketH", text: "Четыре в ряд — ракета" },
  plane: { shape: [[1, 1], [1, 2], [2, 1], [2, 2]], gives: "plane", text: "Квадрат — самолётик" },
  bomb: { shape: [[1, 1], [2, 1], [3, 1], [3, 2], [3, 3]], gives: "bomb", text: "Уголок из пяти — бомба" },
  donut: { shape: ROW(5), gives: "donut", text: "Пять в ряд — радужный пончик" },
  combo: { pics: ["rocketH", "bomb"], text: "Соедини два усилителя" },
  crate: { pics: ["crate"], text: "Собирай рядом — ящик сломается" },
  jam: { pics: ["jam"], text: "Собирай прямо на варенье" },
  ice: { pics: ["ice"], text: "Собери ряд — лёд расколется" },
  choco: { pics: ["choco"], text: "Не тронешь шоколад — он растёт" },
};

/** Leaving in the middle: asked once something would be lost. */
export function LeaveAsk({ onStay, onLeave }: { onStay: () => void; onLeave: () => void }) {
  useBack(onStay);
  return (
    <div className="hx-veil mx-ask" onClick={onStay}>
      <div className="hx-panel" role="dialog" aria-label="Выйти из уровня?" onClick={(e) => e.stopPropagation()}>
        <h2 className="hx-title">Выйти из уровня?</h2>
        <button className="gd-btn" onClick={onStay}>Играть дальше</button>
        <button className="gd-link" onClick={onLeave}>Выйти</button>
      </div>
    </div>
  );
}

export interface LevelResult { stars: number; score: number }

/** What a won level brought besides its stars: how far along the road of gifts it moved the player. */
export interface Won { good: Good; add: number; from: number; need: number; /** It was the last of them. */ got: boolean; hot: boolean; /** What the town gets: quarters of a lunch for the builders, tiles, a good for a guest. */ town?: { lunch: number; tiles: number; help?: string } }
/** The player's level before this game and now; `up` = the next one is reached. */
export interface Grown { level: number; from: number; to: number; need: number; up: boolean }

const TownGot = ({ n, good, src, amount }: { n?: string; good?: string; /** Any other picture. */ src?: string; amount: number }) => (
  // eslint-disable-next-line @next/next/no-img-element
  amount > 0 ? <span><img src={src ? src : good ? `/site/app/igra/town/goods/${good}-s.webp?v=1` : `/site/app/igra/town/counter/${n}.webp?v=1`} alt="" />{amount === 1 ? "" : amount < 1 ? "¼" : `+${Math.floor(amount)}${["", "¼", "½", "¾"][Math.round((amount % 1) * 4)]}`}</span> : null
);
/** The end of a level, the same for both games: the stars, and the two things they move. */
export function LevelEnd({ win, stars, note, row, grown, won, home = "В пекарню", fx, onExit }: { home?: string; /** One line about how it went. */ note?: string; /** Wins in a row. */ row: number; won: Won | null; win: boolean; stars: number; score?: number; grown: Grown; fx: Fx; onExit: (how: "leave" | "again" | "next") => void }) {
  const go = (how: "leave" | "again" | "next") => () => { fx.tap(); onExit(how); };
  const gift = !!won?.got;
  useEffect(() => hush(700), []);
  return (
    <div className={`gd-over ${win ? "card mx-win" : "m3-lose"}`}>
      {win && <div className="gd-rays" />}
      <div className="gd-over-body">
        {win && <div className="mx-end-stars">{[0, 1, 2].map((s) => <Pic key={s} name="star" size={s === 1 ? 104 : 84} className={s < stars ? "on" : "off"} />)}</div>}
        <Mascot size={win ? (won?.town ? 104 : won?.hot ? 112 : 138) : 180} mood={win ? "joy" : "worry"} />
        <h2>{win ? (row > 2 ? `${row} подряд!` : "Получилось!") : "Почти получилось"}</h2>
        {note && <p>{note}</p>}
        {win && (
          <div className="mx-gain">
            {won?.hot && <span className="x2"><b className="hx-x2">×2</b>Печь горячая</span>}
            <div className="hx-grown">
              <Badge level={grown.level} size={54} />
              <div><b>{grown.up ? "Новый уровень!" : `До уровня ${grown.level + 1}`}</b><Bar from={grown.from} to={grown.to} need={grown.need} /></div>
              <em>{grown.to}/{grown.need}<Pic name="star" size={20} /></em>
            </div>
            {won && (
              <div className="hx-grown">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={goodArt(won.good.id)} alt="" />
                <div><b>{gift ? "Подарок твой!" : won.good.name}</b><Bar gold from={won.from} to={won.from + won.add} need={won.need} /></div>
                <em>{won.add > 0 ? `+${won.add}` : `${won.from}/${won.need}`}<Ear size={20} /></em>
              </div>
            )}
            {won?.town && (
              <div className="hx-grown hx-totown">
                <TownGot n="basket" amount={won.town.lunch / 4} />
                <TownGot n="tile" amount={won.town.tiles} />
                {won.town.help && (won.town.help === "any" ? <TownGot src="/site/app/igra/m3/btn-tower.webp?v=1" amount={1} /> : <TownGot good={won.town.help} amount={1} />)}
              </div>
            )}
          </div>
        )}
      </div>
      {!win && <button className="gd-btn" onClick={go("again")}>Ещё раз</button>}
      {win && (gift ? <button className="gd-btn" onClick={go("leave")}><GiftBox size={34} />Открыть подарок</button>
        : grown.up ? <button className="gd-btn" onClick={go("leave")}>Открыть уровень {grown.level + 1}</button>
          : <button className="gd-btn" onClick={go("next")}>Дальше</button>)}
      {win && (gift || grown.up) ? <button className="m3-end-map" onClick={go("next")}>Следующий уровень</button> : <button className="m3-end-map" onClick={go("leave")}>{home}</button>}
    </div>
  );
}

export function PlayLevel({ index, won, grown, home, row, fx, sound, flame, help, boost, kit, lesson, onTaught, onMade, onSpend, onWin, onLose, onExit }: {
  index: number; won: Won | null; grown: Grown; home?: string; row: number; fx: Fx; sound: Sound; flame: number; help: number; lesson: boolean;
  /** Power-ups on the board from the start. */ boost: Power[]; /** Helpers in store, besides one of each for every level. */ kit: Record<Helper, number>; onMade: () => void; onSpend: (id: Helper) => void;
  onTaught: (id: string) => void; onWin: (r: LevelResult) => void; onLose: () => void; onExit: (how: "leave" | "again" | "next") => void;
}) {
  const [lv] = useState(() => levelAt(index));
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
  const [end, setEnd] = useState<null | { win: boolean; stars: number; score: number }>(null);
  const [ask, setAsk] = useState(false);
  // the count of moves belongs to the board once it is drawn: a win resets `help`, and the figure must not jump
  const [total] = useState(lv.moves + flame + help);
  const skip = useRef<() => void>(() => undefined);
  /** The arrow and the phone's «Back»: nothing done yet leaves at once, the finale is cut short, the rest is asked. */
  const leave = () => {
    if (end) return onExit("leave");
    if (phase.current === "finale") return skip.current();
    if (phase.current === "over") return;
    if (view.current && (view.current.board.moves < total || used.length)) setAsk(true);
    else onExit("leave");
  };
  useBack(leave);
  const cb = useRef({ onWin, onLose, fx, onTaught, onMade });
  cb.current = { onWin, onLose, fx, onTaught, onMade };

  useEffect(() => {
    let dead = false;
    let v: View | null = null;
    let ro: ResizeObserver | null = null;
    const top = lv.stars[2] * 1.12;
    const shown = [0, 0, 0, 0];
    void Promise.all([loadAtlas(), document.fonts.load("900 40px Nunito").catch(() => undefined)]).then(([img]) => {
      if (dead || !live.current || !still.current) return;
      const board = new Board(lv, flame + help, () => undefined);
      board.bless(boost);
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
      const stars = () => (v!.board.score >= lv.stars[2] ? 3 : v!.board.score >= lv.stars[1] ? 2 : 1);
      const finish = () => {
        const b = v!.board;
        if (phase.current === "over") return;
        phase.current = "over";
        const got = stars();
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
        if (b.done) {
          phase.current = "finale";
          b.open = false;
          setAsk(false);
          // saved now, not after the fireworks: whoever closes the game here has won
          cb.current.onWin({ stars: stars(), score: b.score });
          const since = Date.now();
          skip.current = () => {
            if (dead || phase.current !== "finale" || Date.now() - since < 500) return;
            b.rush();
            finish();
          };
          if (b.moves > 0) v!.praise("Победа!");
          window.setTimeout(() => {
            if (!dead && phase.current === "finale" && !b.finale()) finish();
          }, 650);
          return;
        }
        if (b.moves <= 0) lose();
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
        made: () => cb.current.onMade(),
        buzz: (strong) => cb.current.fx.buzz(strong ? [18, 20, 26] : 10),
      });
      const lose = () => {
        phase.current = "over";
        sound.play("lose");
        cb.current.onLose();
        setEnd({ win: false, stars: 0, score: v!.board.score });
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

  /* ── touch: straight to the board, no React in between ── */
  const press = useRef<{ x: number; y: number; cell: [number, number]; done: boolean } | null>(null);
  const at = (e: React.PointerEvent) => {
    const box = root.current!.getBoundingClientRect();
    return { x: e.clientX - box.left, y: e.clientY - box.top };
  };
  const down = (e: React.PointerEvent) => {
    sound.wake();
    const v = view.current;
    if (phase.current === "finale") return skip.current();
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
      // the one every level gives goes first, then those in store
      if (used.includes(mine)) onSpend(mine);
      else setUsed((u) => [...u, mine]);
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

  const hard = isHard(index);
  const lessonNow = teach && lv.teach ? LESSON[lv.teach] : null;
  return (
    <OnTop>
      <div className={`mx-level${ready ? " ready" : ""}${hard ? " hard" : ""}`} ref={root}>
        <div className="mx-hud">
          <button className="mx-back" aria-label="Выйти" onClick={() => { fx.tap(); leave(); }}>
            <svg width="22" height="22" viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </button>
          <div className="mx-goals">
            {lv.goals.map((g, i) => (
              <div key={g.k} className="mx-goal" ref={(el) => { goalEls.current[i] = el; }}>
                <Pic name={goalSprite(g.k, lv.goods)} size={38} />
                <b>{g.n || ""}</b>
                <svg className="mx-ok" width="24" height="24" viewBox="0 0 24 24"><circle cx="12" cy="12" r="11" fill="#4fbf1e" /><path d="M6.500 12.500l3.500 3.500 7.500-8" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>
              </div>
            ))}
          </div>
          <div className="mx-moves"><b ref={movesEl}>{total}</b><span>ходов</span></div>
        </div>
        <div className={"mx-bar"}>
          <i ref={barEl} />
          {lv.stars.map((s, i) => <span key={i} ref={(el) => { starEls.current[i] = el; }} style={{ left: `${(s / (lv.stars[2] * 1.12)) * 100}%` }}><Pic name="star" size={24} /></span>)}
        </div>
        <div className="mx-area" ref={area} />
        <div className="mx-tools">
          {HELPERS.map((b) => {
            const left = (used.includes(b.id) ? 0 : 1) + kit[b.id], gone = !left;
            return (
              <button key={b.id} className={`mx-tool${helper === b.id ? " on" : ""}${gone ? " gone" : ""}`} disabled={gone} onClick={() => pick(b.id)} aria-label={b.name}>
                <Pic name={b.pic} size={46} />
                <em>{left}</em>
              </button>
            );
          })}
        </div>
        <canvas className="mx-still" ref={still} />
        <canvas className="mx-live" ref={live} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { press.current = null; }} />
        {helper && <p className="mx-say">{HELPERS.find((b) => b.id === helper)!.aim}</p>}
        {lessonNow && !helper && (
          <div className="mx-lesson">
            <span>{lessonNow.pics?.map((p, i) => <Pic key={i} name={p} size={30} />)}{lessonNow.shape && <span className="mx-shape">{lessonNow.shape.map(([r, c]) => <i key={`${r}${c}`} style={{ gridArea: `${r} / ${c}` }}><Pic name={lv.goods[lv.goals.find((g) => g.k >= 0)?.k ?? 0]} size={26} /></i>)}</span>}{lessonNow.gives && <><u>=</u><Pic name={lessonNow.gives} size={36} /></>}</span>
            <b>{lessonNow.text}</b>
          </div>
        )}

        {ask && !end && <LeaveAsk onStay={() => { fx.tap(); setAsk(false); }} onLeave={() => { fx.tap(); onExit("leave"); }} />}
        {end && <LevelEnd home={home} {...end} note={end.win ? undefined : "+3 хода на новую попытку"} row={row} grown={grown} won={won} fx={fx} onExit={onExit} />}
        {flame > 0 && ready && <span className="mx-flame"><Fire size={18} /> +{flame} хода</span>}
      </div>
    </OnTop>
  );
}
