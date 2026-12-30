"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { fmt, GUEST_WORTH, hotLeft, ingredient, nextStep, playGain, readyStep, recipeOf, RECIPES, toBuy, WIN_WORTH, type BakeStep, type DemoState } from "@/components/game/demo-state";
import { LiveMascot } from "@/components/game/parts";
import type { Fx } from "../fx";
import { Book, Cakes, Coin, Fire, GiftBox, Hammer } from "../icons";
import { Stand } from "../stand";
import { useBack } from "../back";
import { Album, GuestSpot } from "../guests";
import { Panel, Photo } from "../panels";
import { loadTower, Tower, TOWER_STARS } from "../tower";
import { Board } from "./engine";
import { goalName, LeaveAsk, LevelEnd, OnTop, Pic, PlayLevel, type Won } from "./level";
import { isHard, levelAt } from "./levels";
import { BAKERY, helpMoves, purse, readProgress, room, saveProgress, TASKS, type Progress } from "./progress";
import { guestLevel, guestOf, guestPic, guestsOpen, serve, type Guest } from "./guests";
import { Sound } from "./sound";
import { goalSprite, loadAtlas } from "./view";
import "./m3.css";

// The game's one home: the player's own bakery, and in the middle of it the dessert being baked for real. One button: it
// says what happens next. Every level won with an ingredient waiting puts that ingredient in; without one the levels are
// simply played, and their stars rebuild the bakery.
const FLAME_MOVES = 2;
export type PanelId = "flame" | "recipes" | "gifts";
/** One level in ten is the other game, a breather between the puzzles (the seventh: neither a lesson nor a hard one). */
const isTower = (index: number, step: BakeStep | null) => (step ? step.game === "tower" : (index + 1) % 10 === 7);

export function Bakery({ fx, state, unseen, go, onPanel, onAdd, onBaked, onBuy, onCloser, onRoom, onDay, onReset, onSound, back }: {
  fx: Fx; state: DemoState; unseen: number;
  /** Bumped by the page when the button of another screen starts a level. */
  go: number;
  onPanel: (id: PanelId) => void; onAdd: () => void; onBaked: () => void; onBuy: () => void;
  /** A level is won: the next ingredient is this much closer. */ onCloser: (sum: number) => void;
  /** The renovation has come this far: a recipe may open. */ onRoom: (built: number) => void; onDay: () => void; onReset: () => void; onSound: () => void; back: React.ReactNode;
}) {
  const [progress, setProgress] = useState<Progress | null>(null);
  const [sheet, setSheet] = useState<"level" | "repair" | "guest" | "album" | "served" | "room" | null>(null);
  /** The bakery looked at again after the terrace was opened. */
  const [first, setFirst] = useState(false);
  /** «Башня» for fun, on the terrace; the number is the run. */
  const [fun, setFun] = useState(0);
  const [won, setWon] = useState<Won | null>(null);
  /** The run that has brought its reward already: the tower reports a win twice. */
  const paid = useRef(0);
  const [playing, setPlaying] = useState<{ index: number; run: number; step: BakeStep | null; tower: boolean; guest?: { guest: Guest; day: string } } | null>(null);
  const [building, setBuilding] = useState<number | null>(null);
  /** The ingredient on its way from its place to the stand. */
  const [flying, setFlying] = useState<{ icon: string; x: number; y: number; dx: number; dy: number } | null>(null);
  const [joy, setJoy] = useState(0);
  const putting = useRef(false);
  /** When the last level was left: its arrow stands where the arrow out of the game does, and a double tap hit both. */
  const leftAt = useRef(0);
  const slot = useRef<HTMLSpanElement>(null);
  const stand = useRef<HTMLDivElement>(null);
  const sound = useRef<Sound>();
  sound.current ??= new Sound();
  sound.current.on = state.sound;
  useEffect(() => {
    setProgress(readProgress());
    void loadAtlas().then(loadTower).catch(() => undefined);
    const s = sound.current!;
    return () => s.close();
  }, []);
  // the next picture of the room and of the dessert are fetched beforehand, so nothing blinks when they change
  const built = progress?.built ?? 0, bake = state.bake;
  useEffect(() => {
    if (progress && built < TASKS.length) new Image().src = room(built + 1);
  }, [progress, built]);
  useEffect(() => {
    if (!bake) return;
    const r = recipeOf(bake.id);
    if (r.art && bake.done < r.steps.length) new Image().src = `/site/app/igra/bake/${r.art}${bake.done + 1}.webp`;
  }, [bake]);

  const change = (f: (p: Progress) => Progress) => setProgress((p) => {
    const next = f(p ?? readProgress());
    saveProgress(next);
    return next;
  });
  const index = progress?.stars.length ?? 0;
  const step = readyStep(bake), coming = nextStep(bake);
  const lv = levelAt(index);
  // how many pieces of jam or crates there are is counted from the board itself
  const goals = useMemo(() => new Board(lv, 0, () => undefined).goals, [lv]);

  const start = (at = index) => {
    sound.current!.wake();
    fx.pop();
    setSheet(null);
    setPlaying({ index: at, run: Date.now(), step, tower: isTower(at, step) });
  };
  /** Today's guest and their order; null while a newcomer is still at the first level. */
  const today = useMemo(() => (progress && guestsOpen(progress) ? guestOf(progress) : null), [progress]);
  const orderGoals = useMemo(() => (today ? new Board(guestLevel(today.guest), 0, () => undefined).goals : []), [today]);
  useEffect(() => {
    if (!today) return;
    for (const src of [guestPic(today.guest, true), guestPic(guestOf(progress!, 1).guest)]) new Image().src = src;
  }, [today, progress]);
  const openGuest = () => {
    sound.current!.wake();
    fx.pop();
    setSheet(today && !today.done ? "guest" : "album");
  };
  const startGuest = (g: { guest: Guest; day: string }) => {
    sound.current!.wake();
    fx.pop();
    setSheet(null);
    setPlaying({ index: -1, run: Date.now(), step: null, tower: false, guest: g });
  };
  const press = () => {
    if (progress?.owed && step) return put();
    if (bake && !step && today && !today.done) return openGuest();
    if (!bake) return onPanel("recipes");
    sound.current!.wake();
    fx.tap();
    if (isTower(index, step)) start();
    else setSheet("level");
  };
  const pressed = useRef(press);
  pressed.current = press;
  useEffect(() => {
    if (go > 0) pressed.current();
  }, [go]);

  /** Back in the bakery after a win: the ingredient flies into the dessert, which grows before one's eyes. */
  const put = () => {
    const a = slot.current?.getBoundingClientRect(), b = stand.current?.getBoundingClientRect(), box = stand.current?.closest(".gd-app")?.getBoundingClientRect();
    const s = step;
    if (!a || !b || !box || !s || !bake || putting.current) return;
    putting.current = true;
    const x = a.left - box.left + a.width / 2, y = a.top - box.top + a.height / 2;
    setFlying({ icon: s.icon, x, y, dx: b.left + b.width / 2 - box.left - x, dy: b.top + b.height * 0.42 - box.top - y });
    const last = bake.done + 1 === recipeOf(bake.id).steps.length;
    window.setTimeout(() => {
      onAdd();
      change((p) => ({ ...p, owed: false }));
      putting.current = false;
      setFlying(null);
      setJoy((n) => n + 1);
      sound.current!.play("build");
      fx.buzz([18, 30, 40]);
    }, 780);
    if (last) window.setTimeout(onBaked, 1950);
  };
  const putNow = useRef(put);
  putNow.current = put;
  // won, and the game was closed before the ingredient went in: it goes in now
  const waiting = !!progress?.owed && !!step && state.intro && !playing;
  useEffect(() => {
    if (!waiting) return;
    const t = window.setTimeout(() => putNow.current(), leftAt.current ? 420 : 1000);
    return () => clearTimeout(t);
  }, [waiting]);
  const exit = (how: "leave" | "again" | "next") => {
    if (how === "leave") {
      leftAt.current = Date.now();
      // a guest has just been served: their card is turned over in the album
      if (playing?.guest && progress?.guest?.day === playing.guest.day) setSheet("served");
      setPlaying(null);
    } else if (playing?.guest) startGuest(playing.guest);
    else {
      const at = how === "next" ? playing!.index + 1 : playing!.index;
      setPlaying({ index: at, run: Date.now(), step, tower: isTower(at, step) });
    }
  };
  if (!progress) return <div className="hx-scene" />;

  const flame = state.streak >= 2 ? FLAME_MOVES : 0;
  const stars = purse(progress), task = TASKS[built], enough = !!task && stars >= task.cost;
  const hard = isHard(index), r = bake ? recipeOf(bake.id) : null;
  const hot = hotLeft(state) > 0;
  /** Once per win: the next ingredient comes closer, twice as much while the oven is hot. */
  const reward = (worth: number) => {
    if (!playing || paid.current === playing.run) return;
    paid.current = playing.run;
    const sum = playGain(bake, hot ? worth * 2 : worth), next = nextStep(bake);
    const left = bake ? toBuy(bake) - sum : 0;
    setWon(next || hot ? { icon: next?.icon ?? "", name: next?.name ?? "", came: next && left <= 0 ? next.came : null, gain: next ? sum : 0, left, hot } : null);
    if (sum) onCloser(sum);
  };
  const win = (at: number) => (got: number) => {
    reward(WIN_WORTH);
    change((p) => {
      const next = [...p.stars], more = Math.max(0, got - (next[at] ?? 0));
      next[at] = (next[at] ?? 0) + more;
      return { ...p, stars: next, extra: (p.extra ?? 0) + (hot ? more : 0), lost: 0, owed: !!playing?.step };
    });
  };
  const served = (g: { guest: Guest; day: string }) => (got: number) => {
    reward(GUEST_WORTH);
    change((p) => { const s = serve(p, g.guest, g.day, got); return hot ? { ...s, extra: (s.extra ?? 0) + (s.extra ?? 0) - (p.extra ?? 0) } : s; });
  };
  const lose = () => change((p) => ({ ...p, lost: p.lost + 1 }));
  const build = () => {
    if (!enough || building != null) return;
    setSheet(null);
    setFirst(false);
    sound.current!.wake();
    sound.current!.play("build");
    fx.buzz([20, 60, 20, 60, 40]);
    setBuilding(built + 1);
    window.setTimeout(() => {
      change((p) => ({ ...p, built: p.built + 1 }));
      onRoom(built + 1);
      setBuilding(null);
      if (built + 1 === BAKERY || built + 1 === TASKS.length) { fx.big(); setSheet("room"); }
    }, 2300);
  };
  const loseGuest = () => change((p) => ({ ...p, lostGuest: (p.lostGuest ?? 0) + 1 }));
  const closeSheet = () => { fx.tap(); setSheet(null); };
  const terrace = built > BAKERY, from = built >= BAKERY && task && !first ? BAKERY : 0;
  const prize = RECIPES.find((x) => x.room === built);
  const spot = building != null ? TASKS[building - 1].at : null;

  return (
    <>
      <div
        className={`hx-scene${building != null ? " show" : ""}`}
        onClickCapture={(e) => { if (Date.now() - leftAt.current < 600) { e.preventDefault(); e.stopPropagation(); } }}
      >
        <div className="hx-room">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={room(first && terrace && building == null ? BAKERY : built)} alt="" draggable={false} />
          {building != null && spot && (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="mx-room-new" src={room(building)} alt="" draggable={false} style={{ ["--at" as string]: `${spot[0]}% ${spot[1]}%` }} />
              <Sparks at={[`${spot[0]}%`, `${spot[1]}%`]} />
            </>
          )}
        </div>

        <header className="hx-hud">
          {back}
          <button className="hx-chip" onClick={() => { fx.tap(); onPanel("flame"); }} aria-label="Огонёк"><Fire size={27} /><b>{state.streak}</b></button>
          {hot && <button className="hx-chip hx-chip--hot" onClick={() => { fx.tap(); onPanel("flame"); }} aria-label="Печь горячая"><b>×2</b><span>{Math.ceil(hotLeft(state) / 36e5)} ч</span></button>}
          <span className="hx-chip hx-chip--end"><Coin size={26} /><b>{fmt(state.points)}</b></span>
        </header>
        <nav className="hx-side">
          <button onClick={() => { fx.tap(); onPanel("recipes"); }}><i><Book size={38} />{state.fresh && <em>+1</em>}</i>Рецепты</button>
          {state.coupons.length > 0 && <button onClick={() => { fx.tap(); onPanel("gifts"); }}><i><GiftBox size={38} />{unseen > 0 && <em>{unseen}</em>}</i>Забрать</button>}
          {terrace && <button onClick={() => { sound.current!.wake(); fx.pop(); setFun(Date.now()); }}><i><Cakes size={40} /></i>Башня</button>}
        </nav>
        <nav className="hx-side hx-side--r">
          <button onClick={() => { fx.tap(); setSheet("repair"); }}><i><Hammer size={38} />{enough && <em>!</em>}</i>Ремонт</button>
          <button onClick={onSound} aria-label={state.sound ? "Выключить звук" : "Включить звук"}><i className="small">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#6b3d1c" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500z" fill="#6b3d1c" />{state.sound ? <path d="M15.500 9a4.200 4.200 0 0 1 0 6M18 6.500a7.800 7.800 0 0 1 0 11" /> : <path d="M16 9.500l5 5M21 9.500l-5 5" />}</svg>
          </i></button>
        </nav>

        <div className="hx-table">
          <div className="hx-bird"><LiveMascot kind="home" size={132} /></div>
          <div className={`hx-stand${joy ? " joy" : ""}`} key={joy} ref={stand}><Stand bake={bake} />{joy > 0 && <Sparks at={["50%", "38%"]} />}</div>
          {today && <GuestSpot progress={progress} onOpen={openGuest} />}
        </div>

        <footer className="hx-foot">
          <div className="hx-bake">
            {r && bake ? (
              <>
                <div className="hx-bake-top"><b>{r.mine}</b>{coming && !step && <span key={toBuy(bake)} className="left">Купи ещё на {fmt(toBuy(bake))} ₸</span>}{step && <span className="here">{step.came}</span>}</div>
                <div className="hx-slots">
                  {r.steps.map((s, i) => {
                    const how = i < bake.done ? "done" : i < bake.done + bake.have ? "have" : i === bake.done + bake.have ? "next" : "wait";
                    return (
                      <span key={i} className={`hx-slot ${how}`} ref={i === bake.done ? slot : undefined} style={how === "next" ? { ["--p" as string]: `${(bake.money / r.cost) * 360}deg`, ["--q" as string]: `${((bake.money + (bake.play ?? 0)) / r.cost) * 360}deg` } : undefined}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <i><img src={ingredient(s.icon)} alt="" draggable={false} style={flying && i === bake.done ? { opacity: 0 } : undefined} /></i>
                        {s.name}
                      </span>
                    );
                  })}
                </div>
              </>
            ) : <div className="hx-bake-top one"><b>Что испечём?</b></div>}
            <button className={`gd-btn hx-go${step ? " ready" : ""}`} onClick={press} disabled={!!flying}>
              {!bake ? "Выбрать рецепт" : step ? step.add : today && !today.done ? `Угостить ${today.guest.whom}` : "Играть"}
            </button>
          </div>
          <p className="hx-demo">Демо: <button onClick={onBuy}>покупка</button><button onClick={() => { fx.tap(); onDay(); change((p) => ({ ...p, shift: (p.shift ?? 0) + 1 })); }}>день</button><button onClick={() => { fx.tap(); change((p) => ({ ...p, extra: (p.extra ?? 0) + 15 })); }}>звёзды</button><button onClick={() => { onReset(); setFirst(false); setProgress(readProgress()); }}>заново</button></p>
        </footer>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {flying && <img className="hx-fly" src={ingredient(flying.icon)} alt="" style={{ left: flying.x, top: flying.y, ["--dx" as string]: `${flying.dx}px`, ["--dy" as string]: `${flying.dy}px` }} />}
      </div>

      {sheet && (
        <OnTop>
          {sheet === "level" ? (
            <Panel title={`Уровень ${index + 1}`} mark={hard && <span className="m3-hard">трудный</span>} onClose={closeSheet}>
              <div className="hx-goals">
                {goals.map((g) => <div key={g.key}><Pic name={goalSprite(g.key, lv.goods)} size={66} /><b>{g.left}</b><span>{goalName(g.key, lv.goods)}</span></div>)}
              </div>
              <p className="hx-line">Ходов: <b>{lv.moves}</b>{flame > 0 && <em><Fire size={17} /> +{flame}</em>}{progress.lost > 0 && <em>+{helpMoves(progress.lost)}</em>}</p>
              <button className="gd-btn" onClick={() => start()}>Начать</button>
            </Panel>
          ) : sheet === "guest" && today ? (
            <Panel title={today.guest.name} mark={<span className="hx-count">гость дня</span>} onClose={closeSheet}>
              <div className="hx-order">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={guestPic(today.guest)} alt="" draggable={false} />
                <div className="hx-goals">
                  {orderGoals.map((g) => <div key={g.key}><Pic name={goalSprite(g.key, guestLevel(today.guest).goods)} size={58} /><b>{g.left}</b></div>)}
                </div>
              </div>
              <button className="gd-btn" onClick={() => startGuest(today)}>Угостить</button>
              <button className="gd-link" onClick={() => { fx.tap(); setSheet("album"); }}>Все гости</button>
            </Panel>
          ) : sheet === "album" || sheet === "served" ? (
            <Album progress={progress} fresh={sheet === "served" && today?.done ? today.guest : null} onClose={closeSheet} />
          ) : sheet === "room" ? (
            <Panel title={built === BAKERY ? "Пекарня готова!" : "Терраса готова!"} onClose={closeSheet}>
              {prize ? <div className="hx-recipe"><div><Photo id={prize.photo} big /></div><h3>{prize.name}</h3><p className="hx-line">Новый рецепт</p></div> : <div className="hx-peek"><img src={room(built)} alt="" /></div>}
              <button className="gd-btn" onClick={() => { closeSheet(); if (prize) onPanel("recipes"); }}>{prize ? "К рецептам" : "Отлично!"}</button>
            </Panel>
          ) : (
            <Panel title={task ? task.name : "Всё готово!"} onClose={closeSheet}>
              {terrace && <div className="hx-tabs">{["Терраса", "Пекарня"].map((x, i) => <button key={x} className={first === !!i ? "on" : ""} onClick={() => { fx.tap(); setFirst(!!i); setSheet(null); }}>{x}</button>)}</div>}
              <div className="hx-steps">{TASKS.slice(from, from ? TASKS.length : built < BAKERY ? BAKERY : TASKS.length).map((t, i) => <i key={t.name} className={i + from < built ? "on" : i + from === built ? "next" : ""} />)}</div>
              {task && <p className="hx-price"><Pic name="star" size={44} /><b>{Math.min(stars, task.cost)}</b> / {task.cost}</p>}
              <button className="gd-btn" onClick={() => (enough ? build() : (setSheet(null), press()))}>{enough ? "Сделать" : task ? "За звёздами" : "Играть"}</button>
            </Panel>
          )}
        </OnTop>
      )}

      {playing && (playing.tower
        ? <TowerLevel key={playing.run} pace={Math.max(0.75, Math.min(1.35, 1 + Math.floor(playing.index / 10) * 0.08) - progress.lost * 0.1)} fx={fx} step={playing.step} canBuild={enough} won={won} onWin={win(playing.index)} onLose={lose} onExit={exit} />
        : (
          <PlayLevel
            key={playing.run}
            index={playing.index}
            guest={playing.guest?.guest}
            won={won}
            fx={fx}
            sound={sound.current}
            flame={flame}
            help={helpMoves(playing.guest ? progress.lostGuest ?? 0 : progress.lost)}
            step={playing.step}
            canBuild={enough}
            lesson={!playing.guest && !progress.taught.includes(levelAt(playing.index).teach ?? "-")}
            onTaught={(id) => change((p) => (p.taught.includes(id) ? p : { ...p, taught: [...p.taught, id] }))}
            onWin={({ stars: got }) => (playing.guest ? served(playing.guest) : win(playing.index))(got)}
            onLose={playing.guest ? loseGuest : lose}
            onExit={exit}
          />
        ))}
      {fun > 0 && <FunTower key={fun} fx={fx} best={progress.tower ?? 0} place={room(built)} onRecord={(n) => change((p) => ({ ...p, tower: Math.max(p.tower ?? 0, n) }))} onAgain={() => { fx.tap(); setFun(Date.now()); }} onLeave={() => { fx.tap(); leftAt.current = Date.now(); setFun(0); }} />}
    </>
  );
}

function Sparks({ at }: { at: [string, string] }) {
  return (
    <span className="mx-sparks" style={{ left: at[0], top: at[1] }}>
      {Array.from({ length: 12 }, (_, i) => <i key={i} style={{ ["--a" as string]: `${i * 30}deg`, animationDelay: `${(i % 4) * 0.12}s` }} />)}
    </span>
  );
}

/** «Башня» as a level: five layers win it, thirteen bring all three stars. */
function TowerLevel({ fx, pace, step, canBuild, won, onWin, onLose, onExit }: { fx: Fx; pace: number; step: BakeStep | null; canBuild: boolean; won: Won | null; onWin: (stars: number) => void; onLose: () => void; onExit: (how: "leave" | "again" | "next") => void }) {
  const [end, setEnd] = useState<{ win: boolean; stars: number; score: number } | null>(null);
  const [ask, setAsk] = useState(false);
  const [speed] = useState(pace);
  const layers = useRef(0), over = useRef(false);
  const starsOf = (n: number) => TOWER_STARS.filter((x) => n >= x).length;
  const done = (n: number) => {
    if (over.current) return;
    over.current = true;
    const stars = starsOf(n);
    if (stars) onWin(stars); else onLose();
    setAsk(false);
    setEnd({ win: stars > 0, stars, score: n });
  };
  const leave = () => {
    if (end) return onExit("leave");
    // the fifth layer has won it already: leaving takes what is built
    if (starsOf(layers.current)) return done(layers.current);
    if (layers.current > 0) setAsk(true); else onExit("leave");
  };
  useBack(leave);
  return (
    <OnTop>
      <div className="mx-level ready tw">
        <button className="mx-back tw-back" aria-label="Выйти" onClick={() => { fx.tap(); leave(); }}>
          <svg width="22" height="22" viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
        <Tower
          fx={fx}
          goal={done}
          pace={speed}
          paused={ask || !!end}
          tries={1}
          best={0}
          onStart={noop}
          onScore={(n) => {
            layers.current = n;
            if (n === TOWER_STARS[0]) onWin(1);
          }}
          onBuy={noop}
        />
        {ask && !end && <LeaveAsk onStay={() => { fx.tap(); setAsk(false); }} onLeave={() => { fx.tap(); onExit("leave"); }} />}
        {end && <LevelEnd {...end} tower step={step} canBuild={canBuild} won={won} fx={fx} onExit={onExit} />}
      </div>
    </OnTop>
  );
}

/** «Башня» whenever one likes, on the terrace: a record to beat, no stars — the road goes on in the levels. */
function FunTower({ fx, best, place, onRecord, onAgain, onLeave }: { fx: Fx; best: number; place: string; onRecord: (n: number) => void; onAgain: () => void; onLeave: () => void }) {
  const [was] = useState(best);
  const [end, setEnd] = useState<number | null>(null);
  useBack(onLeave);
  return (
    <OnTop>
      <div className="mx-level ready tw">
        <button className="mx-back tw-back" aria-label="Выйти" onClick={onLeave}>
          <svg width="22" height="22" viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
        <Tower fx={fx} free scene={place} goal={(n) => setEnd(n)} paused={end != null} tries={1} best={was} onStart={noop} onScore={(n) => { if (n > was) onRecord(n); }} onBuy={noop} />
        {end != null && (
          <div className="gd-over card mx-win">
            <div className="gd-rays" />
            <div className="gd-over-body">
              <b className="tw-final">{end}</b>
              <h2>{end > was ? "Новый рекорд!" : floors(end)}</h2>
              {end <= was && <p>Рекорд: {was}</p>}
            </div>
            <button className="gd-btn" onClick={onAgain}>Ещё раз</button>
            <button className="m3-end-map" onClick={onLeave}>На террасу</button>
          </div>
        )}
      </div>
    </OnTop>
  );
}
const floors = (n: number) => (n % 10 === 1 && n % 100 !== 11 ? "этаж" : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? "этажа" : "этажей");
const noop = () => undefined;
