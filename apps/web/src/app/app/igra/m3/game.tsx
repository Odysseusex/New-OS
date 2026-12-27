"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { cupStanding, daysWord, ENERGY_STEP, fmt, type CupResult, type DemoState } from "@/components/game/demo-state";
import { LiveMascot } from "@/components/game/parts";
import type { Fx } from "../fx";
import { Album, Bolt, CakeIcon, Coin, Fire, GiftBox, Trophy } from "../icons";
import { cupRandom } from "./cup";
import { Board } from "./engine";
import { goalName, OnTop, Pic, PlayLevel, type CupGame } from "./level";
import { isHard, levelAt } from "./levels";
import { MORE_COST, purse, readProgress, room, saveProgress, TASKS, type Progress } from "./progress";
import { Sound } from "./sound";
import { goalSprite, loadAtlas } from "./view";
import "./m3.css";

// The game's one home: the player's own bakery fills the screen, everything else opens from it. Two ways to play stand
// side by side: levels (free, no limits, stars rebuild the bakery) and the week's cup (an energy a game, prizes).
const FLAME_MOVES = 2;
export type PanelId = "flame" | "energy" | "album" | "gifts" | "cup" | "tower";

export function Bakery({ fx, state, unseen, weekLeft, cup, onPanel, onStartCup, onCupDone, onBuy, onReset, onSound, back }: {
  fx: Fx; state: DemoState; unseen: number; weekLeft: number;
  /** Bumped by the page when «За призы» is pressed inside a panel. */
  cup: number;
  onPanel: (id: PanelId) => void; onStartCup: () => void; onCupDone: (score: number) => CupResult; onBuy: () => void; onReset: () => void; onSound: () => void; back: React.ReactNode;
}) {
  const [progress, setProgress] = useState<Progress | null>(null);
  const [sheet, setSheet] = useState(false);
  const [playing, setPlaying] = useState<{ index: number; run: number; cup?: () => number } | null>(null);
  const [building, setBuilding] = useState<number | null>(null);
  const sound = useRef<Sound>();
  sound.current ??= new Sound();
  sound.current.on = state.sound;
  useEffect(() => {
    setProgress(readProgress());
    void loadAtlas().catch(() => undefined);
    const s = sound.current!;
    return () => s.close();
  }, []);
  // the next picture of the room is fetched beforehand, so the renovation opens at once
  const built = progress?.built ?? 0;
  useEffect(() => {
    if (progress && built < TASKS.length) new Image().src = room(built + 1);
  }, [progress, built]);

  const change = (f: (p: Progress) => Progress) => setProgress((p) => {
    const next = f(p ?? readProgress());
    saveProgress(next);
    return next;
  });
  const startCup = () => {
    if (state.energy < 1) return onPanel("energy");
    sound.current!.wake();
    fx.pop();
    onStartCup();
    setPlaying({ index: 0, run: Date.now(), cup: cupRandom(state.cup.week, state.cup.games) });
  };
  const start = useRef(startCup);
  start.current = startCup;
  useEffect(() => {
    if (cup > 0) start.current();
  }, [cup]);

  const index = progress?.stars.length ?? 0;
  const lv = levelAt(index);
  // how many pieces of jam or crates there are is counted from the board itself
  const goals = useMemo(() => new Board(lv, 0, () => undefined).goals, [lv]);
  if (!progress) return <div className="hx-scene" />;

  const flame = state.streak >= 2 ? FLAME_MOVES : 0;
  const stars = purse(progress);
  const task = TASKS[built];
  const hard = isHard(index);
  const enough = !!task && stars >= task.cost;
  const place = cupStanding(state.cup.best).place;

  const build = () => {
    if (!enough || building != null) return;
    sound.current!.wake();
    sound.current!.play("build");
    fx.buzz([20, 60, 20, 60, 40]);
    setBuilding(built + 1);
    window.setTimeout(() => {
      change((p) => ({ ...p, built: p.built + 1 }));
      setBuilding(null);
    }, 1500);
  };
  const open = (id: PanelId) => { fx.tap(); onPanel(id); };
  const spot = building != null ? TASKS[building - 1].at : null;

  return (
    <>
      <div className="hx-scene">
        <div className="hx-room">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={room(built)} alt="" draggable={false} />
          {building != null && spot && (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="mx-room-new" src={room(building)} alt="" draggable={false} style={{ ["--at" as string]: `${spot[0]}% ${spot[1]}%` }} />
              <span className="mx-sparks" style={{ left: `${spot[0]}%`, top: `${spot[1]}%` }}>
                {Array.from({ length: 12 }, (_, i) => <i key={i} style={{ ["--a" as string]: `${i * 30}deg`, animationDelay: `${(i % 4) * 0.12}s` }} />)}
              </span>
            </>
          )}
        </div>

        <div className="hx-bird"><LiveMascot kind="home" size={168} /></div>

        <header className="hx-hud">
          {back}
          <button className="hx-chip" onClick={() => open("flame")} aria-label="Огонёк"><Fire size={27} /><b>{state.streak}</b></button>
          <button className="hx-chip" onClick={() => open("energy")} aria-label="Энергия">
            <Bolt size={27} /><b>{state.energy}</b>
            <span className="hx-chip-bar"><i style={{ transform: `scaleX(${state.rest / ENERGY_STEP})` }} /></span>
          </button>
          <span className="hx-chip hx-chip--end"><Coin size={26} /><b>{fmt(state.points)}</b></span>
        </header>

        <nav className="hx-side">
          <button onClick={() => open("album")}><i><Album size={38} /></i>Коллекция</button>
          <button onClick={() => open("gifts")}><i><GiftBox size={38} />{unseen > 0 && <em>{unseen}</em>}</i>Подарки</button>
          <button onClick={() => open("tower")}><i><CakeIcon size={38} /></i>Башня</button>
        </nav>
        <nav className="hx-side hx-side--r">
          <button onClick={() => open("cup")}><i className="gold"><Trophy size={40} /></i>{place ? `${place} место` : "Кубок"}</button>
          <button onClick={onSound} aria-label={state.sound ? "Выключить звук" : "Включить звук"}><i className="small">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#6b3d1c" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500z" fill="#6b3d1c" />{state.sound ? <path d="M15.500 9a4.200 4.200 0 0 1 0 6M18 6.500a7.800 7.800 0 0 1 0 11" /> : <path d="M16 9.500l5 5M21 9.500l-5 5" />}</svg>
          </i></button>
        </nav>

        <footer className="hx-foot">
          <button className={`hx-task${enough ? " can" : ""}`} onClick={() => (enough ? build() : (fx.tap(), setSheet(true)))} disabled={building != null}>
            <span className="hx-task-ring" style={{ ["--p" as string]: `${(built / TASKS.length) * 360}deg` }}><b>{built}/{TASKS.length}</b></span>
            <span className="hx-task-name"><small>{!task ? "Ремонт" : enough ? "Можно сделать" : "Моя пекарня"}</small>{task ? task.name : "Пекарня готова!"}</span>
            <em>{task ? (enough ? task.cost : `${stars}/${task.cost}`) : stars} <Pic name="star" size={22} /></em>
          </button>
          <div className="hx-play">
            <button className="hx-btn green" onClick={() => { sound.current!.wake(); fx.tap(); setSheet(true); }}><b>Играть</b><span>{hard ? "Трудный уровень" : "Уровень"} {index + 1}</span></button>
            <button className="hx-btn gold" onClick={() => open("cup")}><b>За призы</b><span><Bolt size={17} /> {state.energy} · ещё {weekLeft} {daysWord(weekLeft)}</span></button>
          </div>
          <p className="hx-demo"><button onClick={onBuy}>Демо: сделать покупку</button><button onClick={() => { onReset(); setProgress(readProgress()); }}>Начать заново</button></p>
        </footer>
      </div>

      {sheet && (
        <OnTop>
          <div className="hx-veil" onClick={() => setSheet(false)}>
            <div className="hx-panel" onClick={(e) => e.stopPropagation()}>
              <h2 className="hx-title">Уровень {index + 1}</h2>
              {hard && <span className="m3-hard">трудный</span>}
              <div className="hx-goals">
                {goals.map((g) => <div key={g.key}><Pic name={goalSprite(g.key)} size={66} /><b>{g.left}</b><span>{goalName(g.key)}</span></div>)}
              </div>
              <p className="hx-line">Ходов: <b>{lv.moves + flame}</b>{flame > 0 && <em><Fire size={17} /> +{flame}</em>}</p>
              <button className="gd-btn" onClick={() => { sound.current!.wake(); fx.pop(); setSheet(false); setPlaying({ index, run: Date.now() }); }}>Играть</button>
            </div>
          </div>
        </OnTop>
      )}

      {playing && (
        <PlayLevel
          key={playing.run}
          index={playing.index}
          cup={playing.cup ? ({ rnd: playing.cup, energy: state.energy, onDone: onCupDone } satisfies CupGame) : undefined}
          fx={fx}
          sound={sound.current}
          flame={flame}
          open={state.open}
          purse={stars}
          canBuild={enough}
          lesson={!playing.cup && !progress.taught.includes(levelAt(playing.index).teach ?? "-")}
          onTaught={(id) => change((p) => (p.taught.includes(id) ? p : { ...p, taught: [...p.taught, id] }))}
          onWin={({ stars: got }) => change((p) => {
            const next = [...p.stars];
            next[playing.index] = Math.max(next[playing.index] ?? 0, got);
            return { ...p, stars: next };
          })}
          onPay={() => change((p) => ({ ...p, paid: p.paid + MORE_COST }))}
          onExit={(how) => {
            if (how === "leave") setPlaying(null);
            else if (playing.cup) startCup();
            else setPlaying({ index: how === "next" ? playing.index + 1 : playing.index, run: Date.now() });
          }}
        />
      )}
    </>
  );
}
