"use client";

import { useEffect, useRef, useState } from "react";
import { earsOf, earsTo, fmt, giftAt, goodArt, hotLeft, playRoom, type DemoPurchase, type DemoState } from "@/components/game/demo-state";
import { LiveMascot } from "@/components/game/parts";
import type { Fx } from "../fx";
import { Coin, Fire, GiftBox, House, Globe, Crown, Path, List } from "../icons";
import { Badge, Bar, Ear } from "../bits";
import { Stand } from "../stand";
import { useBack } from "../back";
import { Panel, Tasks, Titles } from "../panels";
import { GiftReady, LevelUp } from "../receipt";
import { PlaceView } from "../place";
import { RoadView } from "../road";
import { WorldView } from "../world";
import { LeagueView } from "../league";
import { loadTower, Tower, TOWER_STARS } from "../tower";
import type { Power } from "./engine";
import { LeaveAsk, LevelEnd, OnTop, Pic, PlayLevel, type Grown, type Won } from "./level";
import { isHard, levelAt } from "./levels";
import { frame, pictures, placeAt, placeOf, STEPS } from "./places";
import { bar, CHOOSER, GIFT_STARS, helperOf, helpMoves, keepDays, levelOf, power, readProgress, ready, saveProgress, starsAll, TASKS_ALL, tasksOf, titleAt, titleNo, withStars, type Helper, type Progress } from "./progress";
import { Sound } from "./sound";
import { loadAtlas } from "./view";
import "./m3.css";

// The game's one home: the player's own bakery in the place the world has brought them to, the next gift on the stand in the
// middle of it, and both games under the thumb. A win moves two things, seen right after it: the LEVEL (stars; every level
// changes the bakery, every fifth opens the next place) and the ROAD of gifts (ears of wheat). Four screens: the bakery, the road,
// the world, the week's league. Both games are CHOSEN (owner, 31.12.2026: «должен ждать, когда попадётся?»): whichever is won brings the same.
const FLAME_MOVES = 2;
/** What wins in a row put on the board at the start of the next level. */
const BOOSTS: Power[] = ["rocketH", "bomb", "donut"];
export type PanelId = "flame" | "gifts";
type Tab = "home" | "road" | "world" | "league";
const TABS: [Tab, string, typeof House][] = [["home", "Пекарня", House], ["road", "Подарки", Path], ["world", "Мир", Globe], ["league", "Лига", Crown]];

export function Bakery({ fx, state, busy, onPanel, onBuy, onPlay, onShown, onGive, onSwap, onReset, onSound, back }: {
  fx: Fx; state: DemoState; /** Something lies over the bakery: a gift waits with its turn. */ busy: boolean;
  onPanel: (id: PanelId) => void; /** The demo's purchase. */ onBuy: () => DemoPurchase;
  /** A level is won: so many ears along the road. */ onPlay: (ears: number) => void;
  /** A gift has been looked at and kept. */ onShown: (id: string) => void; /** …or sent to somebody; false = not sent. */ onGive: (id: string) => Promise<boolean>;
  onSwap: (i: number, id: string) => void; onReset: () => void; onSound: () => void; back: React.ReactNode;
}) {
  const [progress, setProgress] = useState<Progress | null>(null);
  const [tab, setTab] = useState<Tab>("home");
  const [sheet, setSheet] = useState<"titles" | "tasks" | null>(null);
  const [won, setWon] = useState<Won | null>(null);
  /** The run that has brought its reward already: a level reports its win twice. */
  const paid = useRef(0);
  const [playing, setPlaying] = useState<{ index: number; run: number; tower: boolean; bar: { have: number; need: number }; boost: Power[]; level: number } | null>(null);
  /** The level being opened now: the bakery changes before one's eyes. */
  const [opening, setOpening] = useState(false);
  const [levelUp, setLevelUp] = useState<{ level: number; ears: number } | null>(null);
  /** When the last level was left: its arrow stands where the arrow out of the game does, and a double tap hit both. */
  const leftAt = useRef(0);
  const sound = useRef<Sound>();
  sound.current ??= new Sound();
  sound.current.on = state.sound;
  useEffect(() => {
    setProgress(readProgress());
    void loadAtlas().then(loadTower).catch(() => undefined);
    const s = sound.current!;
    return () => s.close();
  }, []);
  // the next pictures are fetched beforehand, so nothing blinks when they change
  const level = progress?.level ?? 0;
  useEffect(() => {
    if (!level) return;
    const { index, step } = placeOf(level), list = [...pictures(placeAt(index), step), ...(step === STEPS - 1 ? pictures(placeAt(index + 1), 0) : [])];
    for (const src of list) new Image().src = src;
  }, [level]);
  useEffect(() => { for (const k of [0, 1, 2]) new Image().src = goodArt(giftAt(state.road.i + k, state.road.swap).id); }, [state.road.i, state.road.swap]);

  const change = (f: (p: Progress) => Progress) => setProgress((p) => {
    const next = f(p ?? readProgress());
    saveProgress(next);
    return next;
  });

  /* ── what waits is shown one thing after another, as soon as the bakery is looked at: gifts first, then the level ── */
  const calm = !!progress && state.intro && !playing && !busy && !sheet && !opening && levelUp == null;
  const gift = calm ? state.coupons.filter((c) => c.fresh).pop() ?? null : null;
  const grow = calm && !gift && levelOf(starsAll(progress!)).level > level;
  const openLevel = () => {
    setTab("home");
    sound.current!.play("build");
    fx.buzz([20, 60, 20, 60, 40]);
    setOpening(true);
    window.setTimeout(() => {
      change((p) => ({ ...p, level: p.level + 1, kit: { ...p.kit, [helperOf(p.level + 1)]: p.kit[helperOf(p.level + 1)] + 1 } }));
      setOpening(false);
      // within what playing may cover of this gift
      const ears = Math.min(playRoom(state.road), power(level + 1));
      if (ears) onPlay(ears);
      setLevelUp({ level: level + 1, ears });
    }, 2300);
  };
  const openNow = useRef(openLevel);
  openNow.current = openLevel;
  useEffect(() => {
    if (!grow) return;
    const t = window.setTimeout(() => openNow.current(), 500);
    return () => clearTimeout(t);
  }, [grow]);
  if (!progress) return <div className="hx-scene" />;

  const { index: at, step } = placeOf(level), place = placeAt(at), index = progress.stars.length, now = bar(progress);
  const flame = state.streak >= 2 ? FLAME_MOVES : 0, hot = hotLeft(state) > 0, road = state.road, next = giftAt(road.i, road.swap), need = earsTo(road.i, road.swap), ears = earsOf(road);
  const title = titleAt(titleNo(level)), gain = Math.min(playRoom(road), power(level) * (hot ? 2 : 1)), todo = ready(progress);
  const start = (tower: boolean, i?: number) => {
    sound.current!.wake();
    fx.pop();
    setSheet(null);
    setPlaying({ index: i ?? (tower ? progress.towers.length : index), run: Date.now(), tower, bar: bar(progress), boost: BOOSTS.slice(0, Math.min(3, progress.row)), level });
  };
  const exit = (how: "leave" | "again" | "next") => {
    if (how === "leave") {
      leftAt.current = Date.now();
      setPlaying(null);
    } else start(playing!.tower, how === "next" ? playing!.index + 1 : playing!.index);
  };
  const win = (got: number) => {
    const { index: i, tower, run } = playing!, first = paid.current !== run;
    if (first) {
      paid.current = run;
      setWon({ good: next, add: gain, from: ears, need, got: ears + gain >= need, hot });
      if (gain) onPlay(gain);
    }
    change((p) => {
      const list = [...(tower ? p.towers : p.stars)], more = Math.max(0, got - (list[i] ?? 0));
      list[i] = (list[i] ?? 0) + more;
      const q = { ...p, ...(tower ? { towers: list, lostTower: 0 } : { stars: list, lost: 0 }), row: p.row + (first ? 1 : 0), day: { ...p.day, wins: p.day.wins + (first ? 1 : 0), stars: p.day.stars + more }, week: { ...p.week, stars: p.week.stars + more } };
      return hot && more ? withStars(q, more) : q;
    });
  };
  const lose = () => change((p) => ({ ...p, row: Math.max(0, p.row - 1), ...(playing!.tower ? { lostTower: p.lostTower + 1 } : { lost: p.lost + 1 }) }));
  const grown: Grown | null = playing && { level: playing.level, from: Math.min(playing.bar.have, playing.bar.need), to: now.have, need: now.need, up: now.have >= now.need };
  const closeSheet = () => { fx.tap(); setSheet(null); };
  const go = (t: Tab) => { fx.tap(); setSheet(null); setTab(t); };

  return (
    <>
      <div
        className={`hx-scene${opening ? " show" : ""}`}
        onClickCapture={(e) => { if (Date.now() - leftAt.current < 600) { e.preventDefault(); e.stopPropagation(); } }}
      >
        <div className="hx-room"><PlaceView place={place} step={step} opening={opening ? step + 1 : undefined} /></div>

        <header className="hx-hud">
          {back}
          <button className="hx-level" onClick={() => { fx.tap(); setSheet("titles"); }} aria-label={`Уровень ${level}`}>
            <Badge level={level} size={48} />
            <span><b>{title.name}</b><Bar from={now.have} need={now.need} /></span>
          </button>
          <button className="hx-chip" onClick={() => { fx.tap(); onPanel("flame"); }} aria-label="Огонёк"><Fire size={27} /><b>{state.streak}</b></button>
          <span className="hx-chip hx-chip--end"><Coin size={26} /><b>{fmt(state.points)}</b></span>
        </header>

        {tab === "home" && (
          <>
            <nav className="hx-side">
              <button onClick={() => { fx.tap(); setSheet("tasks"); }}><i><List size={38} />{todo > 0 && <em>{todo}</em>}</i>Задания</button>
              {state.coupons.length > 0 && <button onClick={() => { fx.tap(); onPanel("gifts"); }}><i><GiftBox size={38} /><em>{state.coupons.length}</em></i>Забрать</button>}
            </nav>
            <nav className="hx-side hx-side--r">
              <button onClick={onSound} aria-label={state.sound ? "Выключить звук" : "Включить звук"}><i className="small">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#6b3d1c" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500z" fill="#6b3d1c" />{state.sound ? <path d="M15.500 9a4.200 4.200 0 0 1 0 6M18 6.500a7.800 7.800 0 0 1 0 11" /> : <path d="M16 9.500l5 5M21 9.500l-5 5" />}</svg>
              </i></button>
              {hot && <button onClick={() => { fx.tap(); onPanel("flame"); }} aria-label="Печь горячая"><i className="small hot">×2</i>{Math.ceil(hotLeft(state) / 36e5)} ч</button>}
            </nav>
            <div className="hx-table">
              <div className="hx-bird"><LiveMascot kind="home" size={132} /></div>
              <button className="hx-stand" onClick={() => go("road")} aria-label={next.name}><Stand road={road} /></button>
            </div>
            <div className="hx-bake">
              <button className="hx-next" onClick={() => go("road")}>
                <span><small>Следующий подарок</small><b>{next.name}</b></span>
                <em>{fmt(ears)}<u>/{fmt(need)}</u><Ear size={24} /></em>
                <Bar gold from={ears} need={need} />
              </button>
              <div className="hx-row" aria-label={`Побед подряд: ${progress.row}`}>
                <b>{progress.row > 0 ? `${progress.row} подряд` : "Серия побед"}</b>
                {BOOSTS.map((b, i) => <i key={b} className={i < progress.row ? "on" : ""}><Pic name={b} size={30} /></i>)}
              </div>
              <div className="hx-games">
                {([[false, "match", "Три в ряд", isHard(index) ? "трудный уровень" : `уровень ${index + 1}`], [true, "tower", "Башня", progress.tower ? `рекорд ${progress.tower}` : "на рекорд"]] as const).map(([tower, pic, name, sub]) => (
                  <button key={pic} className={`hx-game ${pic}`} onClick={() => start(tower)}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={`/site/app/igra/m3/btn-${pic}.webp?v=1`} alt="" draggable={false} />
                    <span><b>{name}</b>{sub}</span>
                    <em><Pic name="star" size={22} />{gain > 0 && <><i>+{gain}</i><Ear size={20} /></>}</em>
                  </button>
                ))}
              </div>
            </div>
          </>
        )}
        {tab === "road" && <RoadView road={road} chooser={titleNo(level) >= CHOOSER} fx={fx} onSwap={onSwap} />}
        {tab === "world" && <WorldView level={level} fx={fx} onHome={() => go("home")} />}
        {tab === "league" && <LeagueView week={progress.week} />}

        <footer className="hx-foot">
          <nav>
            {TABS.map(([id, name, Icon]) => <button key={id} className={tab === id ? "on" : ""} aria-current={tab === id ? "page" : undefined} onClick={() => go(id)}><Icon size={30} />{name}</button>)}
          </nav>
          <p className="hx-demo">Демо: <button onClick={() => { const b = onBuy(); change((p) => withStars(p, b.stars)); }}>покупка</button><button onClick={() => { fx.tap(); change((p) => withStars(p, Math.max(1, now.need - now.have))); }}>уровень</button><button onClick={() => { onReset(); setTab("home"); setProgress(readProgress()); }}>заново</button></p>
        </footer>
      </div>

      {sheet && (
        <OnTop>
          {sheet === "titles"
            ? <Panel title={title.name} mark={<Badge level={level} size={44} />} onClose={closeSheet}><Titles level={level} have={now.have} need={now.need} /></Panel>
            : <Panel title="Сегодня" onClose={closeSheet}><Tasks progress={progress} onTake={(i) => {
              fx.win();
              const t = tasksOf(progress)[i];
              change((p) => ({ ...withStars(p, i < 0 ? TASKS_ALL : t.gives), ...(i < 0 ? { kit: { pin: p.kit.pin + 1, rocket: p.kit.rocket + 1, bomb: p.kit.bomb + 1 } } : {}), day: { ...p.day, stars: p.day.stars, taken: i < 0 ? p.day.taken : [...p.day.taken, i], all: p.day.all || i < 0 } }));
            }} /></Panel>}
        </OnTop>
      )}
      {gift && <OnTop><GiftReady key={gift.id} good={gift.good} days={keepDays(level)} fx={fx} onTake={() => { onShown(gift.id); change((p) => withStars(p, GIFT_STARS)); }} onGive={async () => { const sent = await onGive(gift.id); if (sent) change((p) => withStars(p, GIFT_STARS)); return sent; }} /></OnTop>}
      {levelUp != null && <OnTop><LevelUp {...levelUp} fx={fx} onDone={() => { fx.tap(); setLevelUp(null); }} /></OnTop>}

      {playing && grown && (playing.tower
        ? <TowerLevel key={playing.run} pace={Math.max(0.75, Math.min(1.35, 1 + Math.floor(playing.index / 3) * 0.05) - progress.lostTower * 0.1)} fx={fx} scene={frame(place, step) ?? (step > 2 ? place.to : place.from)} best={progress.tower} onScore={(n) => change((p) => ({ ...p, tower: Math.max(p.tower, n), day: { ...p.day, tower: Math.max(p.day.tower, n) } }))} row={progress.row} grown={grown} won={won} onWin={win} onLose={lose} onExit={exit} />
        : (
          <PlayLevel
            key={playing.run}
            index={playing.index}
            won={won}
            grown={grown}
            row={progress.row}
            fx={fx}
            sound={sound.current}
            flame={flame}
            help={helpMoves(progress.lost)}
            boost={playing.boost}
            kit={progress.kit}
            lesson={!progress.taught.includes(levelAt(playing.index).teach ?? "-")}
            onTaught={(id) => change((p) => (p.taught.includes(id) ? p : { ...p, taught: [...p.taught, id] }))}
            onMade={() => change((p) => ({ ...p, day: { ...p.day, made: p.day.made + 1 } }))}
            onSpend={(id: Helper) => change((p) => ({ ...p, kit: { ...p.kit, [id]: Math.max(0, p.kit[id] - 1) } }))}
            onWin={({ stars: got }) => win(got)}
            onLose={lose}
            onExit={exit}
          />
        ))}
    </>
  );
}

/** «Башня»: five layers win it, thirteen bring all three stars, and it goes on up for the record until a layer misses. */
function TowerLevel({ fx, scene, best, onScore, pace, row, grown, won, onWin, onLose, onExit }: { fx: Fx; scene?: string; best: number; onScore: (layers: number) => void; pace: number; row: number; grown: Grown; won: Won | null; onWin: (stars: number) => void; onLose: () => void; onExit: (how: "leave" | "again" | "next") => void }) {
  const [end, setEnd] = useState<{ win: boolean; stars: number; score: number } | null>(null);
  const [ask, setAsk] = useState(false);
  const [speed] = useState(pace), [was] = useState(best);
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
          scene={scene}
          goal={done}
          pace={speed}
          paused={ask || !!end}
          tries={1}
          best={was}
          onStart={noop}
          onScore={(n) => {
            layers.current = n;
            onScore(n);
            if (TOWER_STARS.some((x) => x === n)) onWin(starsOf(n));
          }}
          onBuy={noop}
        />
        {ask && !end && <LeaveAsk onStay={() => { fx.tap(); setAsk(false); }} onLeave={() => { fx.tap(); onExit("leave"); }} />}
        {end && <LevelEnd {...end} tower record={was > 0 && end.score > was} row={row} grown={grown} won={won} fx={fx} onExit={onExit} />}
      </div>
    </OnTop>
  );
}
const noop = () => undefined;
