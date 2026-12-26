"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Mascot, MiniFlame } from "@/components/game/parts";
import type { Fx } from "../fx";
import { Board } from "./engine";
import { goalSprite, loadAtlas } from "./view";
import { isHard, levelAt } from "./levels";
import { goalName, OnTop, Pic, PlayLevel, Stars } from "./level";
import { purse, readProgress, room, saveProgress, TASKS, type Progress } from "./progress";
import { Sound } from "./sound";
import "./m3.css";

// «Три в ряд»: the player's own bakery on the screen, a big «Играть», and stars that rebuild the bakery step by step.
const FLAME_MOVES = 2;

export function Match3({ fx, sound: on, tries, streak, open, onLose, onBuy }: {
  fx: Fx; sound: boolean; tries: number; streak: number; open: string[]; onLose: () => void; onBuy: () => void;
}) {
  const [progress, setProgress] = useState<Progress | null>(null);
  const [sheet, setSheet] = useState(false);
  const [playing, setPlaying] = useState<{ index: number; run: number } | null>(null);
  const [building, setBuilding] = useState<number | null>(null);
  const sound = useRef<Sound>();
  sound.current ??= new Sound();
  sound.current.on = on;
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
  const index = progress?.stars.length ?? 0;
  const lv = levelAt(index);
  // how many pieces of jam or crates there are is counted from the board itself
  const goals = useMemo(() => new Board(lv, 0, () => undefined).goals, [lv]);
  if (!progress) return <div className="mx-room" />;

  const flame = streak >= 2 ? FLAME_MOVES : 0;
  const stars = purse(progress);
  const task = TASKS[built];
  const hard = isHard(index);
  const enough = !!task && stars >= task.cost;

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

  return (
    <>
      <div className="mx-room">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="mx-room-pic" src={room(built)} alt="" draggable={false} />
        {building != null && (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="mx-room-pic mx-room-new" src={room(building)} alt="" draggable={false} style={{ ["--at" as string]: `${TASKS[building - 1].at[0]}% ${TASKS[building - 1].at[1]}%` }} />
            <span className="mx-sparks" style={{ left: `${TASKS[building - 1].at[0]}%`, top: `${TASKS[building - 1].at[1]}%` }}>
              {Array.from({ length: 12 }, (_, i) => <i key={i} style={{ ["--a" as string]: `${i * 30}deg`, animationDelay: `${(i % 4) * 0.12}s` }} />)}
            </span>
          </>
        )}
        <div className="mx-top">
          <span className="mx-purse"><Pic name="star" size={26} /> {stars}</span>
          <span className="mx-steps" aria-label={`Ремонт: ${built} из ${TASKS.length}`}>{TASKS.map((t, i) => <i key={t.name} className={i < built ? "on" : ""} />)}</span>
        </div>
        <span className="mx-bird"><Mascot size={112} /></span>
        <div className="mx-foot">
          {task ? (
            <button className={`mx-task${enough ? " can" : ""}`} onClick={() => (enough ? build() : (fx.tap(), setSheet(true)))} disabled={building != null}>
              <span><small>{enough ? "Можно сделать" : "Дальше"}</small><b>{task.name}</b></span>
              <em>{enough ? "" : `${stars}/`}{task.cost} <Pic name="star" size={20} /></em>
            </button>
          ) : (
            <div className="mx-task done"><span><b>Пекарня готова!</b></span></div>
          )}
          <button className={`gd-btn mx-play${hard ? " orange" : ""}`} onClick={() => { sound.current!.wake(); fx.tap(); setSheet(true); }}>Уровень {index + 1}{hard && <small>трудный</small>}</button>
        </div>
      </div>

      {sheet && (
        <OnTop>
          <div className="m3-dim" onClick={() => setSheet(false)}>
            <div className="m3-sheet" onClick={(e) => e.stopPropagation()}>
              <b className="m3-sheet-title">Уровень {index + 1}</b>
              {hard && <span className="m3-hard">трудный</span>}
              <div className="m3-sheet-goals mx-sheet-goals">
                {goals.map((g) => <div key={g.key}><Pic name={goalSprite(g.key)} size={58} /><b>{g.left}</b><span>{goalName(g.key)}</span></div>)}
              </div>
              <div className="m3-sheet-moves">Ходов: <b>{lv.moves + flame}</b>{flame > 0 && <em><MiniFlame size={16} /> +{flame}</em>}</div>
              {tries > 0 ? (
                <button className="gd-btn" onClick={() => { sound.current!.wake(); fx.pop(); setSheet(false); setPlaying({ index, run: Date.now() }); }}>Играть</button>
              ) : (
                <>
                  <p className="m3-sheet-note">Жизни закончились. Завтра будет ещё 3, а с покупкой — прямо сейчас.</p>
                  <button className="gd-btn orange" onClick={onBuy}>Покупка в магазине<small>демо: +2 жизни</small></button>
                </>
              )}
            </div>
          </div>
        </OnTop>
      )}

      {playing && (
        <PlayLevel
          key={playing.run}
          index={playing.index}
          fx={fx}
          sound={sound.current}
          flame={flame}
          open={open}
          tries={tries}
          lesson={!progress.taught.includes(levelAt(playing.index).teach ?? "-")}
          onTaught={(id) => change((p) => (p.taught.includes(id) ? p : { ...p, taught: [...p.taught, id] }))}
          onWin={({ stars: got }) => change((p) => {
            const next = [...p.stars];
            next[playing.index] = Math.max(next[playing.index] ?? 0, got);
            return { ...p, stars: next };
          })}
          onLose={onLose}
          onBuy={onBuy}
          onExit={(how) => setPlaying(how === "again" ? { index: playing.index, run: Date.now() } : null)}
        />
      )}
    </>
  );
}
export { Stars };
