"use client";

import { useEffect, useRef, useState } from "react";
import { earsOf, earsTo, fmt, giftAt, goodArt, hotLeft, playRoom, type DemoPurchase, type DemoState, type Road } from "@/components/game/demo-state";
import { LiveMascot } from "@/components/game/parts";
import type { Fx } from "../fx";
import { Coin, Fire, GiftBox, House, Globe, Crown, Path, List } from "../icons";
import { Badge, Bar, Ear } from "../bits";
import { Stand } from "../stand";
import { useBack } from "../back";
import { hush } from "../hush";
import { Panel, Tasks, Titles } from "../panels";
import { GiftReady, LevelUp } from "../receipt";
import { PlaceView } from "../place";
import { RoadView } from "../road";
import { WorldView } from "../world";
import { LeagueView } from "../league";
import { loadTower, Tower, type TowerEnd } from "../tower";
import { towerLevel, type TowerLevel } from "../tower-levels";
import type { Power } from "./engine";
import { LeaveAsk, LevelEnd, OnTop, Pic, PlayLevel, type Grown, type Won } from "./level";
import { isHard, levelAt } from "./levels";
import { pictures, placeAt, placeOf, STEPS, stage } from "./places";
import { bar, CHOOSER, GIFT_STARS, helperOf, helpMoves, keepDays, levelOf, power, readProgress, ready, saveProgress, starsAll, TASKS_ALL, tasksOf, titleAt, titleNo, today, withStars, type Helper, type Progress, type Start } from "./progress";
import { Sound } from "./sound";
import { townOn } from "./switch";
import { loadAtlas } from "./view";
import { isFull, winEars } from "../rewards";
import { Coming } from "../town/coming";
import { TownHome, type TownHomeHandle } from "../town/home";
import { today as todayIn } from "../town/plinth";
import { onGift, onPurchase, onWin, settle, type Did, type Now } from "../town/rules";
import { townShown } from "../town/early";
import { bindSfx } from "../town/sfx";
import { CAP, SHOWN } from "../town/start";
import { useTown, type TownStart } from "../town/state";
import type { Id, Pay } from "../town/types";
import { W } from "../town/words";
import "./m3.css";

// The game's one home: the player's own bakery in the place the world has brought them to, the next gift on the stand in the
// middle of it, and both games under the thumb. A win moves two things, seen right after it: the LEVEL (stars; every level
// changes the bakery, every fifth opens the next place) and the ROAD of gifts (ears of wheat). Four screens: the bakery, the road,
// the world, the week's league. Both games are CHOSEN (owner, 31.12.2026: «должен ждать, когда попадётся?»): whichever is won brings the same.
const FLAME_MOVES = 2;
/** What the board calls its goods, and the shelf's names of them: a won level sends one of them to the town. */
const SHELF: Record<string, Id> = { roll: "meringue-roll", vatrushka: "vatrushka", croissant: "cr-nutella", tiramisu: "tiramisu", cloud: "cloud", norwegian: "norwegian", banana: "banana", cheesecake: "san-sebastian", pistachio: "pistachio-dessert" };
/** What lay in the bag of the demo's purchases, in turn. */
const BAGS: Id[] = ["cr-nutella", "patyr", "frambini", "vatrushka", "norwegian", "cloud"];
/** What wins in a row put on the board at the start of the next level. */
const BOOSTS: Power[] = ["rocketH", "bomb", "donut"];
/** The town first: nothing else is fetched beforehand while it is on its way. */
const later = () => (townOn() ? townShown() : Promise.resolve());
export type PanelId = "flame" | "gifts";
type Tab = "home" | "road" | "world" | "league";
const TABS: [Tab, string, typeof House][] = [["home", "Пекарня", House], ["road", "Подарки", Path], ["world", "Мир", Globe], ["league", "Лига", Crown]];

export function Bakery({ fx, state, busy, onPanel, onBuy, onPlay, onShown, onGive, onSwap, onReset, onSound, back }: {
  fx: Fx; state: DemoState; /** Something lies over the bakery: a gift waits with its turn. */ busy: boolean;
  onPanel: (id: PanelId) => void; /** The demo's purchase. */ onBuy: () => DemoPurchase;
  /** A level is won: so many ears along the road. */ onPlay: (ears: number) => void;
  /** A gift has been looked at and kept. */ onShown: (id: string) => void; /** …or sent to somebody; false = not sent. */ onGive: (id: string) => Promise<boolean>;
  onSwap: (i: number, id: string) => void; onReset: (from?: Start, road?: Road) => void; onSound: () => void; back: React.ReactNode;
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
  const sound = useRef<Sound>();
  sound.current ??= new Sound();
  sound.current.on = state.sound;
  useEffect(() => {
    setProgress(readProgress());
    void later().then(loadAtlas).then(loadTower).catch(() => undefined);
    const s = sound.current!;
    return () => s.close();
  }, []);
  // the next pictures are fetched beforehand, so nothing blinks when they change
  const level = progress?.level ?? 0;
  useEffect(() => {
    if (!level) return;
    const { index, step } = placeOf(level), list = [...pictures(placeAt(index), step), ...(step === STEPS - 1 ? pictures(placeAt(index + 1), 0) : [])];
    void later().then(() => { for (const src of list) new Image().src = src; });
  }, [level]);
  useEffect(() => { void later().then(() => { for (const k of [0, 1, 2]) new Image().src = goodArt(giftAt(state.road.i + k, state.road.swap).id); }); }, [state.road.i, state.road.swap]);

  /* ── the bakers' town: its own store beside ours; `town` is null with the switch off and nothing below touches it ── */
  const [on] = useState(townOn), store = useTown(), town = on ? store.town : null, home = useRef<TownHomeHandle>(null), [townBusy, setTownBusy] = useState(on), [townHeld, setTownHeld] = useState(on), onBusy = useRef((busy: boolean, held: boolean) => { setTownBusy(busy); setTownHeld(held); }).current;
  const clock = useRef<() => Now>(() => ({ now: Date.now(), level: 1 }));
  clock.current = () => ({ now: Date.now(), level: progress?.level ?? 1, hot: hotLeft(state) > 0, full: isFull(state.road), room: playRoom(state.road) });
  const now = useRef(() => clock.current()).current;
  const known = !!progress;
  useEffect(() => {
    if (!on || !known) return;
    bindSfx(sound.current!);
    // somebody who was only beginning begins with a meadow, not with a town already grown
    store.load(readProgress().level < 5 ? "newcomer" : "shown");
    // what was begun yesterday happens, the box at the door fills: on opening, on coming back, once a minute
    const look = () => {
      if (document.visibilityState !== "visible") return;
      const r = store.act((t) => settle(t, now()));
      if (r[1].length) home.current?.tell(r[1]);
      setProgress((p) => { if (!p) return p; const q = today(p); return q.day === p.day && q.week.key === p.week.key ? p : q; });
    };
    look();
    const t = window.setInterval(look, 6e4);
    document.addEventListener("visibilitychange", look);
    window.addEventListener("pageshow", look);
    return () => { bindSfx(null); clearInterval(t); document.removeEventListener("visibilitychange", look); window.removeEventListener("pageshow", look); };
  }, [on, known, store.load, store.act, now]); // eslint-disable-line react-hooks/exhaustive-deps

  const change = (f: (p: Progress) => Progress) => setProgress((p) => {
    const next = f(p ?? readProgress());
    saveProgress(next);
    return next;
  });

  /* ── what waits is shown one thing after another, as soon as the bakery is looked at: gifts first, then the level ── */
  const quiet = !!progress && (on ? !townHeld && tab === "home" : state.intro) && !playing && !busy && !sheet && !opening && levelUp == null, calm = quiet && !(on && townBusy);
  // the button under a won game says «Открыть подарок»: the gift goes before the town's own news
  const gift = quiet ? state.coupons.filter((c) => c.fresh).pop() ?? null : null;
  const grow = calm && !gift && levelOf(starsAll(progress!)).level > level;
  const openLevel = () => {
    if (on) {
      const ears = winEars(state.road, level + 1, false);
      change((p) => ({ ...p, level: p.level + 1, kit: { ...p.kit, [helperOf(p.level + 1)]: p.kit[helperOf(p.level + 1)] + 1 } }));
      if (ears) onPlay(ears);
      setLevelUp({ level: level + 1, ears });
      return;
    }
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
    const t = window.setTimeout(() => openNow.current(), on ? 250 : 500);
    return () => clearTimeout(t);
  }, [grow, on]);
  if (!progress) return <div className="hx-scene" />;

  const { index: at, step } = placeOf(level), place = placeAt(at), index = progress.stars.length, filled = bar(progress);
  const flame = state.streak >= 2 ? FLAME_MOVES : 0, hot = hotLeft(state) > 0, road = state.road, next = giftAt(road.i, road.swap), need = earsTo(road.i, road.swap), ears = earsOf(road);
  const title = titleAt(titleNo(level)), tower = towerLevel(progress.towers.length), gain = winEars(road, level, hot), todo = ready(progress);
  const start = (tower: boolean, i?: number) => {
    sound.current!.wake();
    fx.pop();
    setSheet(null);
    setPlaying({ index: i ?? (tower ? progress.towers.length : index), run: Date.now(), tower, bar: bar(progress), boost: BOOSTS.slice(0, Math.min(3, progress.row)), level });
  };
  const exit = (how: "leave" | "again" | "next") => {
    if (how === "leave") {
      // its arrow stands where the arrow out of the game does, and a double tap hit both
      hush(600);
      setPlaying(null);
    } else start(playing!.tower, how === "next" ? playing!.index + 1 : playing!.index);
  };
  const win = (got: number) => {
    const { index: i, tower, run } = playing!, first = paid.current !== run;
    let extra = 0;
    if (first) {
      paid.current = run;
      const t = on ? store.act((x) => onWin(x, tower ? "tower" : "m3", now(), tower ? [] : levelAt(i).goods.map((k) => SHELF[k]).filter(Boolean))) : null;
      if (t) {
        extra = t[1].stars;
        home.current?.tell(t[2], true);
      }
      const sent = t?.[2].find((d): d is Extract<Did, { t: "help" }> => d.t === "help");
      setWon({ good: next, add: gain, from: ears, need, got: ears + gain >= need, hot, ...(t ? { town: { lunch: t[1].quarters, tiles: t[1].tokens, help: sent?.good } } : {}) });
      if (gain) onPlay(gain);
    }
    change((p) => {
      const list = [...(tower ? p.towers : p.stars)], more = Math.max(0, got - (list[i] ?? 0));
      list[i] = (list[i] ?? 0) + more;
      const q = { ...p, ...(tower ? { towers: list, lostTower: 0 } : { stars: list, lost: 0 }), row: p.row + (first ? 1 : 0), day: { ...p.day, wins: p.day.wins + (first ? 1 : 0), stars: p.day.stars + more }, week: { ...p.week, stars: p.week.stars + more } };
      return withStars(q, (hot ? more : 0) + extra);
    });
  };
  const lose = () => change((p) => ({ ...p, row: Math.max(0, p.row - 1), ...(playing!.tower ? { lostTower: p.lostTower + 1 } : { lost: p.lost + 1 }) }));
  const grown: Grown | null = playing && { level: playing.level, from: Math.min(playing.bar.have, playing.bar.need), to: filled.have, need: filled.need, up: filled.have >= filled.need };
  const closeSheet = () => { fx.tap(); setSheet(null); };
  const go = (t: Tab) => { fx.tap(); setSheet(null); setTab(t); };
  const pages = (
    <>
      {tab === "road" && <RoadView road={road} chooser={titleNo(level) >= CHOOSER} fx={fx} onSwap={onSwap} />}
      {tab === "world" && <WorldView level={level} fx={fx} onHome={() => go("home")} />}
      {tab === "league" && <LeagueView week={progress.week} />}
      {on && tab !== "home" && <TabBack onBack={() => go("home")} />}
    </>
  );
  const purchase = () => {
    const b = onBuy();
    change((p) => withStars(p, b.stars));
    if (on) { const r = store.act((t) => onPurchase(t, [BAGS[(state.bought ?? 0) % BAGS.length]], now())); home.current?.tell(r[1]); }
  };
  const restart = (kind: TownStart) => {
    const from = kind === "newcomer" ? { level: 1, short: 0 } : kind === "cap" ? CAP : SHOWN, way = kind === "newcomer" ? { i: 0, buy: 0, play: 0 } : kind === "cap" ? CAP.road : SHOWN.road;
    onReset({ level: from.level, short: from.short }, { ...way });
    setSheet(null); setLevelUp(null); setTab("home"); setProgress(readProgress());
    store.reset(kind);
    home.current?.reset();
  };
  /** A gift was received: it stands in the town for ever. */
  const keep = (id: string, good: Id) => {
    change((p) => withStars(p, GIFT_STARS));
    if (on) { const r = store.act((t) => onGift(t, id, good, todayIn())); home.current?.tell(r[1]); }
  };

  return (
    <>
      {on ? town && (
        <div className="tn-f-guard">
          <TownHome
            ref={home} store={store} now={now} state={state} hot={hot} level={level} title={title.name} bar={filled} tab={tab} onTab={go}
            free={!playing && !busy && !sheet && levelUp == null && !gift} rest={calm && !gift && !grow}
            onBusy={onBusy} onPay={(pay: Pay) => { change((p) => { const q = withStars(p, pay.stars), h = pay.helper; return h ? { ...q, kit: { ...q.kit, [h]: q.kit[h] + 1 } } : q; }); if (pay.ears) onPlay(pay.ears); }}
            onGame={(isTower) => start(isTower)} onStar={() => { fx.tap(); setSheet("titles"); }} onGifts={() => { fx.tap(); onPanel("gifts"); }} onHot={() => { fx.tap(); onPanel("flame"); }} onSound={onSound} onTouch={() => sound.current!.wake()}
            back={back}
            demo={<p className="hx-demo"><button onClick={() => restart("shown")}>заново</button><button onClick={() => restart("newcomer")}>с нуля</button><button onClick={() => restart("cap")}>полный колос</button><button onClick={purchase}>покупка</button></p>}
          >{pages}</TownHome>
        </div>
      ) : <div
        className={`hx-scene${opening ? " show" : ""}`}
      >
        <div className="hx-room"><PlaceView place={place} step={step} opening={opening ? step + 1 : undefined} /></div>

        <header className="hx-hud">
          {back}
          <button className="hx-level" onClick={() => { fx.tap(); setSheet("titles"); }} aria-label={`Уровень ${level}`}>
            <Badge level={level} size={58} />
            <span><b className={title.name.length > 9 ? "long" : undefined}>{title.name}</b><Bar from={filled.have} need={filled.need} /></span>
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
                {([[false, "match", "Три в ряд", isHard(index) ? "трудный уровень" : `уровень ${index + 1}`], [true, "tower", "Башня", tower.tiers ? "свадебный торт" : tower.hard ? "трудный уровень" : `уровень ${progress.towers.length + 1}`]] as const).map(([isTower, pic, name, sub]) => (
                  <button key={pic} className={`hx-game ${pic}`} onClick={() => start(isTower)}>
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
        {pages}

        <footer className="hx-foot">
          <nav>
            {TABS.map(([id, name, Icon]) => <button key={id} className={tab === id ? "on" : ""} aria-current={tab === id ? "page" : undefined} onClick={() => go(id)}><Icon size={30} />{name}</button>)}
          </nav>
          <p className="hx-demo">Демо: <button onClick={purchase}>покупка</button><button onClick={() => { fx.tap(); change((p) => withStars(p, Math.max(1, filled.need - filled.have))); }}>уровень</button><button onClick={() => { onReset(); setTab("home"); setProgress(readProgress()); }}>заново</button></p>
        </footer>
      </div>}

      {sheet && (
        <OnTop>
          {sheet === "titles"
            ? <Panel title={title.name} onClose={closeSheet}>{on && <div className="tn-f-mine"><button onClick={() => { closeSheet(); onPanel("flame"); }}><Fire size={34} /><b>{state.streak}</b></button><span><Coin size={32} /><b>{fmt(state.points)}</b></span></div>}<Titles level={level} have={filled.have} need={filled.need} /></Panel>
            : <Panel title="Сегодня" onClose={closeSheet}><Tasks progress={progress} onTake={(i) => {
              fx.win();
              const t = tasksOf(progress)[i];
              change((p) => ({ ...withStars(p, i < 0 ? TASKS_ALL : t.gives), ...(i < 0 ? { kit: { pin: p.kit.pin + 1, rocket: p.kit.rocket + 1, bomb: p.kit.bomb + 1 } } : {}), day: { ...p.day, stars: p.day.stars, taken: i < 0 ? p.day.taken : [...p.day.taken, i], all: p.day.all || i < 0 } }));
            }} /></Panel>}
        </OnTop>
      )}
      {gift && <OnTop><GiftReady key={gift.id} good={gift.good} days={keepDays(level)} fx={fx} onTake={() => { hush(600); onShown(gift.id); keep(gift.id, gift.good.id); }} onGive={async () => { const sent = await onGive(gift.id); if (sent) { hush(600); keep(gift.id, gift.good.id); } return sent; }} /></OnTop>}
      {levelUp != null && <OnTop><LevelUp {...levelUp} news={on ? <Coming level={levelUp.level} /> : undefined} fx={fx} onDone={() => { fx.tap(); hush(600); setLevelUp(null); if (on) home.current?.grown(); }} /></OnTop>}

      {playing && grown && (playing.tower
        ? <TowerLevelView key={playing.run} no={playing.index} pace={1 - Math.min(4, progress.lostTower) * 0.08} fx={fx} scene={stage(place, step)} onLaid={(exact) => exact && change((p) => ({ ...p, day: { ...p.day, exact: (p.day.exact ?? 0) + 1 } }))} row={progress.row} grown={grown} won={won} home={on ? W.toTown : undefined} onWin={win} onLose={lose} onExit={exit} />
        : (
          <PlayLevel
            key={playing.run}
            index={playing.index}
            won={won}
            grown={grown}
            home={on ? W.toTown : undefined}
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

const TabBack = ({ onBack }: { onBack: () => void }) => { useBack(onBack); return null; };

/** «Башня», one of its levels: an order to finish (tower-levels.ts). */
function TowerLevelView({ no, fx, scene, pace, row, grown, won, home, onLaid, onWin, onLose, onExit }: { no: number; fx: Fx; scene?: string; pace: number; row: number; grown: Grown; won: Won | null; home?: string; onLaid: (exact: boolean) => void; onWin: (stars: number) => void; onLose: () => void; onExit: (how: "leave" | "again" | "next") => void }) {
  const [end, setEnd] = useState<TowerEnd | null>(null);
  const [ask, setAsk] = useState(false);
  // both belong to this run: a loss changes the pace of the next one only
  const [speed] = useState(pace), [spec] = useState(() => towerLevel(no));
  const laid = useRef(0);
  const leave = () => {
    if (end || !laid.current) onExit("leave"); else setAsk(true);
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
          level={spec}
          no={no}
          pace={speed}
          paused={ask || !!end}
          onLaid={(exact) => { laid.current++; onLaid(exact); }}
          onEnd={(e) => {
            if (e.win) onWin(e.stars); else onLose();
            setAsk(false);
            setEnd(e);
          }}
        />
        {ask && !end && <LeaveAsk onStay={() => { fx.tap(); setAsk(false); }} onLeave={() => { fx.tap(); onExit("leave"); }} />}
        {end && <LevelEnd home={home} win={end.win} stars={end.stars} score={0} note={towerNote(end, spec)} row={row} grown={grown} won={won} fx={fx} onExit={onExit} />}
      </div>
    </OnTop>
  );
}
/** One fact about how it went. */
function towerNote(e: TowerEnd, s: TowerLevel) {
  if (e.win) return e.left > 0.995 ? "Торт целый" : `Уцелело ${Math.round(e.left * 100)}% торта`;
  const n = e.missing;
  return s.exact ? `Не хватило ${n} «Идеально»` : `Не хватило ${n} ${n === 1 ? "этажа" : "этажей"}`;
}
