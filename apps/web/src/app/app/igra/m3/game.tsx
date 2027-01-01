"use client";

import { useEffect, useRef, useState } from "react";
import { bakeryLevel, CELLS, cellsOf, fmt, hotLeft, ingredient, levelOf, nextStep, playGain, readyStep, recipeOf, RECIPES, SMALL_GIFTS, STARS_GIFT, toBuy, WIN_CELLS, type BakeStep, type DemoState } from "@/components/game/demo-state";
import { LiveMascot } from "@/components/game/parts";
import type { Fx } from "../fx";
import { Book, Coin, Fire, GiftBox, House } from "../icons";
import { Stand } from "../stand";
import { useBack } from "../back";
import { Growth, Panel, Photo, Prize } from "../panels";
import { loadTower, Tower, TOWER_STARS } from "../tower";
import { Cells, LeaveAsk, LevelEnd, OnTop, Pic, PlayLevel, type Won } from "./level";
import { isHard, levelAt } from "./levels";
import { BAKERY, builtOf, helpMoves, inHand, readProgress, room, saveProgress, TASKS, type Progress } from "./progress";
import { Sound } from "./sound";
import { loadAtlas } from "./view";
import "./m3.css";

// The game's one home: the player's own bakery, and in the middle of it the big dessert being baked for real. Two roads
// stand under each other: the STARS (ten of them = a small gift to the next purchase and a new thing in the bakery) and the
// dessert's next ingredient. Every win moves both. Both games stand there side by side and are CHOSEN (owner, 31.12.2026:
// «должен ждать, когда попадётся?»): whichever is won brings the same.
const FLAME_MOVES = 2;
export type PanelId = "flame" | "recipes" | "gifts";

export function Bakery({ fx, state, unseen, busy, onPanel, onAdd, onBaked, onBuy, onWin, onCloser, onRoom, onReset, onSound, back }: {
  fx: Fx; state: DemoState; unseen: number; /** Something lies over the bakery: a gift waits with its turn. */ busy: boolean;
  onPanel: (id: PanelId) => void; onAdd: () => void; onBaked: () => void; onBuy: () => void; /** A small gift is won. */ onWin: () => void;
  /** A level is won: the next ingredient is this much closer. */ onCloser: (sum: number) => void;
  /** The renovation has come this far: a recipe may open. */ onRoom: (built: number) => void; onReset: () => void; onSound: () => void; back: React.ReactNode;
}) {
  const [progress, setProgress] = useState<Progress | null>(null);
  const [sheet, setSheet] = useState<"growth" | null>(null);
  /** The gift just won: how many there are with it. */
  const [prize, setPrize] = useState<number | null>(null);
  /** The bakery looked at again after the terrace was opened. */
  const [first, setFirst] = useState(false);
  const [won, setWon] = useState<Won | null>(null);
  /** The run that has brought its reward already: the tower reports a win twice. */
  const paid = useRef(0);
  const [playing, setPlaying] = useState<{ index: number; run: number; step: BakeStep | null; tower: boolean; hand: number } | null>(null);
  const [building, setBuilding] = useState<number | null>(null);
  /** The ingredient on its way from its place to the stand. */
  const [flying, setFlying] = useState<{ icon: string; x: number; y: number; dx: number; dy: number } | null>(null);
  const [joy, setJoy] = useState(0);
  const putting = useRef(false);
  /** When the last level was left: its arrow stands where the arrow out of the game does, and a double tap hit both. */
  const leftAt = useRef(0);
  const slot = useRef<HTMLImageElement>(null);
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
  const built = progress ? builtOf(progress) : 0, bake = state.bake;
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

  const towers = progress?.towers.length ?? 0;
  const start = (tower: boolean) => {
    sound.current!.wake();
    fx.pop();
    setSheet(null);
    setPlaying({ index: tower ? towers : index, run: Date.now(), step, tower, hand: inHand(progress!) });
  };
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
  // ten stars: the gift opens by itself as soon as the bakery is looked at, after the ingredient has gone in
  const gift = !!progress && inHand(progress) >= STARS_GIFT && state.intro && !playing && !busy && !flying && !sheet && prize == null && building == null && !waiting;
  const openGift = () => {
    const n = progress!.gifts + 1;
    change((p) => ({ ...p, gifts: p.gifts + 1 }));
    onWin();
    onRoom(n);
    setFirst(false);
    sound.current!.play("win");
    if (n > TASKS.length) return setPrize(n);
    // a new thing in the bakery first, then the gift itself
    sound.current!.play("build");
    fx.buzz([20, 60, 20, 60, 40]);
    setBuilding(n);
    window.setTimeout(() => { setBuilding(null); setPrize(n); }, 2300);
  };
  const openNow = useRef(openGift);
  openNow.current = openGift;
  useEffect(() => {
    if (!gift) return;
    const t = window.setTimeout(() => openNow.current(), 650);
    return () => clearTimeout(t);
  }, [gift]);
  const exit = (how: "leave" | "again" | "next") => {
    if (how === "leave") {
      leftAt.current = Date.now();
      setPlaying(null);
    } else {
      const at = how === "next" ? playing!.index + 1 : playing!.index;
      setPlaying({ index: at, run: Date.now(), step, tower: playing!.tower, hand: inHand(progress!) });
    }
  };
  if (!progress) return <div className="hx-scene" />;

  const flame = state.streak >= 2 ? FLAME_MOVES : 0;
  const hand = inHand(progress), level = levelOf(progress.gifts), best = SMALL_GIFTS[level - 1];
  const hard = isHard(index), r = bake ? recipeOf(bake.id) : null;
  const hot = hotLeft(state) > 0;
  /** Once per win: the next ingredient comes closer, twice as much while the oven is hot. */
  const reward = (cells: number) => {
    if (!playing || paid.current === playing.run) return;
    paid.current = playing.run;
    const sum = playGain(bake, hot ? cells * 2 : cells), next = nextStep(bake);
    const from = bake ? cellsOf(bake) : 0, came = !!bake && toBuy(bake) - sum < 1, to = came ? CELLS : bake ? cellsOf({ ...bake, play: (bake.play ?? 0) + sum }) : 0;
    setWon(next || hot ? { icon: next?.icon ?? "", name: next?.name ?? "", came: next && came ? next.came : null, from, to: next && sum ? to : from, hot } : null);
    if (sum) onCloser(sum);
  };
  const win = (at: number, tower = false) => (got: number) => {
    reward(WIN_CELLS);
    change((p) => {
      const next = [...(tower ? p.towers : p.stars)], more = Math.max(0, got - (next[at] ?? 0));
      next[at] = (next[at] ?? 0) + more;
      return { ...p, ...(tower ? { towers: next, lostTower: 0 } : { stars: next, lost: 0 }), extra: p.extra + (hot ? more : 0), owed: !!playing?.step };
    });
  };
  const lose = () => change((p) => ({ ...p, lost: p.lost + 1 }));
  const closeSheet = () => { fx.tap(); setSheet(null); };
  const gain = playGain(bake, hot ? WIN_CELLS * 2 : WIN_CELLS) > 0, full = bake ? cellsOf(bake) : 0;
  const terrace = built > BAKERY;
  const spot = building != null ? TASKS[building - 1].at : null;

  return (
    <>
      <div
        className={`hx-scene${building != null ? " show" : ""}`}
        onClickCapture={(e) => { if (Date.now() - leftAt.current < 600) { e.preventDefault(); e.stopPropagation(); } }}
      >
        <div className="hx-room">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={room(building != null ? building - 1 : first && terrace ? BAKERY : built)} alt="" draggable={false} />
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
          {state.coupons.length > 0 && <button onClick={() => { fx.tap(); onPanel("gifts"); }}><i><GiftBox size={38} />{unseen > 0 && <em>{unseen}</em>}</i>Подарки</button>}
        </nav>
        <nav className="hx-side hx-side--r">
          <button onClick={() => { fx.tap(); setSheet("growth"); }}><i><House size={40} /></i>Уровень {bakeryLevel(progress.gifts)}</button>
          <button onClick={onSound} aria-label={state.sound ? "Выключить звук" : "Включить звук"}><i className="small">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#6b3d1c" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500z" fill="#6b3d1c" />{state.sound ? <path d="M15.500 9a4.200 4.200 0 0 1 0 6M18 6.500a7.800 7.800 0 0 1 0 11" /> : <path d="M16 9.500l5 5M21 9.500l-5 5" />}</svg>
          </i></button>
        </nav>

        <div className="hx-table">
          <div className="hx-bird"><LiveMascot kind="home" size={132} /></div>
          <div className={`hx-stand${joy ? " joy" : ""}`} key={joy} ref={stand}><Stand bake={bake} />{joy > 0 && <Sparks at={["50%", "38%"]} />}</div>
        </div>

        <footer className="hx-foot">
          <div className="hx-bake">
            <button className="hx-road" onClick={() => { fx.tap(); setSheet("growth"); }}>
              <span className="pic"><Photo id={best.photo} /></span>
              <span className="what">
                <b>Подарок к покупке</b>
                <Cells star from={Math.min(hand, STARS_GIFT)} to={Math.min(hand, STARS_GIFT)} />
              </span>
            </button>
            {r && bake ? (
              <button className="hx-road" onClick={() => { fx.tap(); onPanel("recipes"); }}>
                <span className="pic"><Photo id={r.photo} /><i>подарок</i></span>
                <span className="what">
                  <span className="line">
                    <b>{step ? <u>{step.came}!</u> : coming && !gain ? `${coming.name} — за покупку` : r.mine}</b>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <span className="mix">{r.steps.map((s, i) => <img key={i} ref={i === bake.done ? slot : undefined} className={i < bake.done ? "done" : i < bake.done + bake.have ? "have" : ""} src={ingredient(s.icon)} alt="" style={flying && i === bake.done ? { opacity: 0 } : undefined} />)}</span>
                  </span>
                  {coming ? <Cells icon={coming.icon} from={full} to={full} /> : <Cells icon={r.steps[r.steps.length - 1].icon} from={CELLS} to={CELLS} />}
                </span>
              </button>
            ) : (
              <button className="hx-road pick" onClick={() => { fx.tap(); onPanel("recipes"); }}>
                <span className="pic"><Book size={44} /></span>
                <span className="what"><b>Что испечём?</b></span>
                <em>Выбрать</em>
              </button>
            )}
            <div className={`hx-games${step ? " ready" : ""}`}>
                {([[false, "match", "Три в ряд", hard ? "трудный уровень" : `уровень ${index + 1}`], [true, "tower", "Башня", progress.tower ? `рекорд ${progress.tower}` : "на рекорд"]] as const).map(([tower, pic, name, sub]) => (
                  <button key={pic} className={`hx-game ${pic}`} onClick={() => start(tower)} disabled={!!flying}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={`/site/app/igra/m3/btn-${pic}.webp?v=1`} alt="" draggable={false} />
                    <span><b>{name}</b>{sub}</span>
                    {/* what a win brings: stars, and the ingredient that waits or comes nearer */}
                    <em className="ic">{hot ? "×2" : "+"}<Pic name="star" size={24} />
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {step ? <img src={ingredient(step.icon)} alt="" /> : gain && coming && <img src={ingredient(coming.icon)} alt="" />}
                    </em>
                  </button>
                ))}
              </div>
          </div>
          <p className="hx-demo">Демо: <button onClick={onBuy}>покупка</button><button onClick={() => { fx.tap(); change((p) => ({ ...p, extra: p.extra + STARS_GIFT - Math.min(STARS_GIFT, Math.max(0, hand)) })); }}>10 звёзд</button><button onClick={() => { onReset(); setFirst(false); setProgress(readProgress()); }}>заново</button></p>
        </footer>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {flying && <img className="hx-fly" src={ingredient(flying.icon)} alt="" style={{ left: flying.x, top: flying.y, ["--dx" as string]: `${flying.dx}px`, ["--dy" as string]: `${flying.dy}px` }} />}
      </div>

      {sheet && (
        <OnTop>
          <Panel title={`Уровень ${bakeryLevel(progress.gifts)}`} onClose={closeSheet}>
            {terrace && <div className="hx-tabs">{["Терраса", "Пекарня"].map((x, i) => <button key={x} className={first === !!i ? "on" : ""} onClick={() => { fx.tap(); setFirst(!!i); setSheet(null); }}>{x}</button>)}</div>}
            <Growth gifts={progress.gifts} hand={hand} recipe={RECIPES.find((x) => x.room)!} />
          </Panel>
        </OnTop>
      )}
      {prize != null && <OnTop><Prize gifts={prize} fx={fx} onDone={() => { fx.tap(); setPrize(null); }} /></OnTop>}

      {playing && (playing.tower
        ? <TowerLevel key={playing.run} pace={Math.max(0.75, Math.min(1.35, 1 + Math.floor(playing.index / 3) * 0.05) - progress.lostTower * 0.1)} fx={fx} scene={terrace ? room(built) : undefined} best={progress.tower} onScore={(n) => change((p) => (n > p.tower ? { ...p, tower: n } : p))} step={playing.step} hand={[playing.hand, hand]} won={won} onWin={win(playing.index, true)} onLose={() => change((p) => ({ ...p, lostTower: p.lostTower + 1 }))} onExit={exit} />
        : (
          <PlayLevel
            key={playing.run}
            index={playing.index}
            won={won}
            fx={fx}
            sound={sound.current}
            flame={flame}
            help={helpMoves(progress.lost)}
            step={playing.step}
            hand={[playing.hand, hand]}
            lesson={!progress.taught.includes(levelAt(playing.index).teach ?? "-")}
            onTaught={(id) => change((p) => (p.taught.includes(id) ? p : { ...p, taught: [...p.taught, id] }))}
            onWin={({ stars: got }) => win(playing.index)(got)}
            onLose={lose}
            onExit={exit}
          />
        ))}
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

/** «Башня»: five layers win it, thirteen bring all three stars, and it goes on up for the record until a layer misses. */
function TowerLevel({ fx, scene, best, onScore, pace, step, hand, won, onWin, onLose, onExit }: { fx: Fx; scene?: string; best: number; onScore: (layers: number) => void; pace: number; step: BakeStep | null; hand: [number, number]; won: Won | null; onWin: (stars: number) => void; onLose: () => void; onExit: (how: "leave" | "again" | "next") => void }) {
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
        {end && <LevelEnd {...end} tower record={was > 0 && end.score > was} step={step} hand={hand} won={won} fx={fx} onExit={onExit} />}
      </div>
    </OnTop>
  );
}
const noop = () => undefined;
