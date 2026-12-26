"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { Fx } from "./fx";
import { Art, Mascot, MiniFlame } from "@/components/game/parts";
import { CREAM, KINDS, KIND_NAMES, LEVELS, N, type Goal, type Level } from "./levels";

// «Три в ряд» for the game demo: the pieces are our own pastry (the collection's pictures), a map of levels, goals
// («собери 15 самс», «убери крем»), specials (4 in a line = a striped piece, an L/T = a «пирог-взрыв», 5 in a line =
// a «торт-бомба»), and the tie to the app's progress: opened collection cards give boosters, a burning flame gives
// extra moves. A DEMO: everything lives in the component; only the stars per level are kept in this browser.

// One strong colour under every pastry: on a small screen the colour is read before the picture.
const PLATES = ["#ff9cc2", "#ffc45e", "#8ecbff", "#c3a5f7", "#ff9a8b", "#a5dc6b"];
const FLAME_MOVES = 2;
const STORE_KEY = "gd.m3.stars.v2";

type Sp = null | "h" | "v" | "wrap" | "bomb";
type Tile = { id: number; kind: number; sp: Sp; r: number; c: number; from?: number; fall?: number; pop?: number; born?: boolean; target?: number };
type Board = { tiles: Map<number, Tile>; grid: (number | null)[][]; cream: number[][]; next: number };
type Run = { dir: "h" | "v"; k: number; cells: number[] };
type FlyIn =
  | { t: "crumb"; x: number; y: number; dx: number; dy: number; color: string }
  | { t: "beam"; dir: "h" | "v"; at: number }
  | { t: "boom"; x: number; y: number }
  | { t: "pts"; x: number; y: number; text: string }
  | { t: "word"; text: string };
type Fly = FlyIn & { id: number };

/** Boosters come from the collection: the card has to be opened (bought) first. */
const BOOSTERS = [
  { id: "samsa", card: "samsa", name: "Самса", does: "Убирает одну фишку" },
  { id: "baguette", card: "baguette", name: "Багет", does: "Убирает весь ряд" },
  { id: "napoleon", card: "napoleon", name: "Наполеон", does: "Взрыв 3 × 3" },
] as const;
type BoosterId = (typeof BOOSTERS)[number]["id"];

export function readStars(): number[] {
  try {
    const v = JSON.parse(localStorage.getItem(STORE_KEY) ?? "[]");
    return Array.isArray(v) ? v.map((x) => Number(x) || 0) : [];
  } catch {
    return [];
  }
}
function saveStars(stars: number[]) {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(stars)); } catch { /* private window */ }
}

const key = (r: number, c: number) => r * N + c;
const rowOf = (k: number) => Math.floor(k / N);
const colOf = (k: number) => k % N;
const rnd = (n: number) => Math.floor(Math.random() * n);
const sleep = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));
const frames = () => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())));
const fallMs = (rows: number) => 120 + rows * 42;
const STAR = "M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9z";

function Star({ on, size = 22 }: { on: boolean; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" className={`m3-star${on ? " on" : ""}`}><path d={STAR} /></svg>;
}

/* ───────────────────────── the whole game: map ↔ level ───────────────────────── */

export function Match3({ fx, tries, streak, open, onLose, onBuy }: {
  fx: Fx; tries: number; streak: number; open: string[]; onLose: () => void; onBuy: () => void;
}) {
  const [stars, setStars] = useState<number[]>([]);
  const [picked, setPicked] = useState<number | null>(null);
  const [playing, setPlaying] = useState<number | null>(null);
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => setStars(readStars()), []);
  useEffect(() => { top.current?.closest(".gd-scroll")?.scrollTo({ top: 0 }); }, [playing]);

  const done = (index: number, got: number) => {
    setStars((s) => {
      const next = [...s];
      next[index] = Math.max(next[index] ?? 0, got);
      saveStars(next);
      return next;
    });
  };

  if (playing != null) {
    return (
      <>
      <div ref={top} />
      <PlayLevel
        key={playing}
        index={playing}
        fx={fx}
        flame={streak >= 2}
        open={open}
        tries={tries}
        onWin={(got) => done(playing, got)}
        onLose={onLose}
        onBuy={onBuy}
        onExit={(next) => { setPlaying(null); setPicked(next ?? null); }}
      />
      </>
    );
  }

  const reached = Math.min(stars.filter((s) => s > 0).length, LEVELS.length - 1);
  const total = stars.reduce((a, b) => a + b, 0);
  return (
    <>
      <div ref={top} />
      <div className="m3-head">
        <h1 className="gd-h1">Уровень {reached + 1}</h1>
        <span className="m3-total"><Star on size={20} /> {total} / {LEVELS.length * 3}</span>
      </div>

      <div className="gd-card m3-perks">
        <h3>Из твоей коллекции</h3>
        <div className="m3-perk-row">
          {BOOSTERS.map((b) => {
            const has = open.includes(b.card);
            return (
              <div key={b.id} className={`m3-perk${has ? "" : " off"}`}>
                <Art name={b.card} size={46} />
                <b>{b.name}</b>
                <span>{has ? b.does : "Открой карточку"}</span>
              </div>
            );
          })}
        </div>
        {streak >= 2 && <div className="m3-flame"><MiniFlame size={18} /> Огонёк: +{FLAME_MOVES} хода в каждом уровне</div>}
      </div>

      <LevelMap stars={stars} reached={reached} onPick={(i) => { fx.tap(); setPicked(i); }} />

      {picked != null && (
        <StartSheet
          index={picked}
          flame={streak >= 2}
          tries={tries}
          best={stars[picked] ?? 0}
          onClose={() => setPicked(null)}
          onBuy={onBuy}
          onPlay={() => { fx.pop(); setPicked(null); setPlaying(picked); }}
        />
      )}
    </>
  );
}

const ROW = 92;
/** The road through the points as one smooth line (each stretch leaves and arrives straight down). */
function road(points: { x: number; y: number }[]) {
  return points.map((p, i) => {
    if (!i) return `M${p.x} ${p.y}`;
    const a = points[i - 1], mid = (a.y + p.y) / 2;
    return `C${a.x} ${mid} ${p.x} ${mid} ${p.x} ${p.y}`;
  }).join("");
}
function LevelMap({ stars, reached, onPick }: { stars: number[]; reached: number; onPick: (i: number) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const fit = () => setWidth(el.clientWidth);
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // someone far along the road starts at their own level, not at the first one
  useEffect(() => {
    if (!width || reached < 3) return;
    const scroll = box.current?.closest(".gd-scroll");
    const now = box.current?.querySelector(".m3-node.now");
    if (scroll && now) scroll.scrollTo({ top: scroll.scrollTop + now.getBoundingClientRect().top - scroll.clientHeight * 0.45 });
  }, [width, reached]);
  const height = LEVELS.length * ROW + 70;
  const points = LEVELS.map((_, i) => ({ x: width * (0.5 + Math.sin(i * 1.05) * 0.29), y: i * ROW + 54 }));
  const walked = road(points.slice(0, reached + 1));
  return (
    <div className="m3-map" ref={box} style={{ height }}>
      {width > 0 && (
        <>
          <svg className="m3-path" width={width} height={height}>
            <path className="edge" d={road(points)} />
            <path d={road(points)} />
            {reached > 0 && <path className="walked" d={walked} />}
            <path className="stitch" d={road(points)} />
          </svg>
          {LEVELS.map((_, i) => {
            const got = stars[i] ?? 0;
            const state = i < reached || got > 0 ? "done" : i === reached ? "now" : "lock";
            return (
              <button
                key={i}
                className={`m3-node ${state}${(i + 1) % 10 === 0 ? " big" : ""}`}
                style={{ left: points[i].x, top: points[i].y }}
                disabled={state === "lock"}
                aria-label={`Уровень ${i + 1}`}
                onClick={() => onPick(i)}
              >
                <b>{i + 1}</b>
                {got > 0 && <span className="m3-node-stars">{[0, 1, 2].map((s) => <Star key={s} on={s < got} size={17} />)}</span>}
                {state === "now" && <span className={`m3-node-bird${points[i].x > width / 2 ? " left" : ""}`}><Mascot size={66} /></span>}
              </button>
            );
          })}
        </>
      )}
    </div>
  );
}

function GoalIcon({ k, size = 34 }: { k: number; size?: number }) {
  if (k === CREAM) return <span className="m3-cream-icon" style={{ width: size, height: size }} />;
  return <Art name={KINDS[k]} size={size} />;
}
function goalTotal(lv: Level, g: Goal) {
  if (g.k !== CREAM) return g.n;
  let n = 0;
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) n += lv.cream?.(r, c) ?? 0;
  return n;
}

/** Full-screen layers go straight into .gd-app: on an iPhone the scrolling block is its own layer, so a sheet drawn
    inside it lies UNDER the bottom tabs and its button cannot be seen. */
function OnTop({ children }: { children: ReactNode }) {
  const [host, setHost] = useState<Element | null>(null);
  useEffect(() => setHost(document.querySelector(".gd-app")), []);
  return host ? createPortal(children, host) : null;
}

function StartSheet({ index, flame, tries, best, onClose, onPlay, onBuy }: {
  index: number; flame: boolean; tries: number; best: number; onClose: () => void; onPlay: () => void; onBuy: () => void;
}) {
  const lv = LEVELS[index];
  return (
    <OnTop>
    <div className="m3-dim" onClick={onClose}>
      <div className="m3-sheet" onClick={(e) => e.stopPropagation()}>
        <b className="m3-sheet-title">Уровень {index + 1}</b>
        {(index + 1) % 10 === 0 && <span className="m3-hard">трудный</span>}
        <div className="m3-sheet-stars">{[0, 1, 2].map((s) => <Star key={s} on={s < best} size={30} />)}</div>
        <div className="m3-sheet-goals">
          {lv.goals.map((g) => (
            <div key={g.k}><GoalIcon k={g.k} size={52} /><b>{goalTotal(lv, g)}</b><span>{g.k === CREAM ? "крем" : KIND_NAMES[g.k]}</span></div>
          ))}
        </div>
        <div className="m3-sheet-moves">Ходов: <b>{lv.moves}</b>{flame && <em><MiniFlame size={16} /> +{FLAME_MOVES} от огонька</em>}</div>
        {tries > 0 ? (
          <button className="gd-btn" onClick={onPlay}>Играть<small>жизней: {tries}</small></button>
        ) : (
          <>
            <p className="m3-sheet-note">Жизни закончились. Завтра будет ещё 3, а с покупкой — прямо сейчас.</p>
            <button className="gd-btn orange" onClick={onBuy}>Покупка в магазине<small>демо: +2 жизни</small></button>
          </>
        )}
      </div>
    </div>
    </OnTop>
  );
}

/* ───────────────────────── one level ───────────────────────── */

function PlayLevel({ index, fx, flame, open, tries, onWin, onLose, onBuy, onExit }: {
  index: number; fx: Fx; flame: boolean; open: string[]; tries: number;
  onWin: (stars: number) => void; onLose: () => void; onBuy: () => void; onExit: (next?: number) => void;
}) {
  const lv = LEVELS[index];
  const G = useRef<Board>(null as unknown as Board);
  if (!G.current) G.current = makeBoard(lv);
  const [, setVer] = useState(0);
  const draw = useCallback(() => setVer((v) => v + 1), []);
  const movesRef = useRef(lv.moves + (flame ? FLAME_MOVES : 0));
  const scoreRef = useRef(0);
  const leftRef = useRef(lv.goals.map((g) => goalTotal(lv, g)));
  const busy = useRef(false);
  const alive = useRef(true);
  const [sel, setSel] = useState<number | null>(null);
  const [hint, setHint] = useState<number[]>([]);
  const [mode, setMode] = useState<BoosterId | null>(null);
  const [used, setUsed] = useState<BoosterId[]>([]);
  const [fly, setFly] = useState<Fly[]>([]);
  const [end, setEnd] = useState<null | { win: boolean; stars: number }>(null);
  const [shuffling, setShuffling] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const moved = useRef(false);
  const [flameShown, setFlameShown] = useState(flame);
  const flyId = useRef(0);
  const boardEl = useRef<HTMLDivElement>(null);
  const touch = useRef<{ x: number; y: number; cell: number; moved: boolean } | null>(null);
  const hintTimer = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; clearTimeout(hintTimer.current); };
  }, []);
  useEffect(() => {
    if (!flameShown) return;
    const t = setTimeout(() => setFlameShown(false), 2200);
    return () => clearTimeout(t);
  }, [flameShown]);

  /* ── effects ── */
  const addFly = useCallback((items: FlyIn[], life: number) => {
    const made = items.map((f) => ({ ...f, id: ++flyId.current }) as Fly);
    setFly((list) => [...list, ...made]);
    setTimeout(() => {
      if (!alive.current) return;
      const gone = new Set(made.map((f) => f.id));
      setFly((list) => list.filter((f) => !gone.has(f.id)));
    }, life);
  }, []);

  /* ── board helpers ── */
  const B = () => G.current;
  const at = (r: number, c: number): Tile | null => {
    if (r < 0 || r >= N || c < 0 || c >= N) return null;
    const id = B().grid[r][c];
    return id == null ? null : B().tiles.get(id) ?? null;
  };
  const atKey = (k: number) => at(rowOf(k), colOf(k));
  const kindAt = (r: number, c: number) => { const t = at(r, c); return t && t.sp !== "bomb" ? t.kind : -9; };
  const swapKeys = (a: number, b: number) => {
    const g = B().grid;
    const ra = rowOf(a), ca = colOf(a), rb = rowOf(b), cb = colOf(b);
    const ia = g[ra][ca], ib = g[rb][cb];
    g[ra][ca] = ib; g[rb][cb] = ia;
    const ta = ia == null ? null : B().tiles.get(ia), tb = ib == null ? null : B().tiles.get(ib);
    if (ta) { ta.r = rb; ta.c = cb; ta.fall = 0; }
    if (tb) { tb.r = ra; tb.c = ca; tb.fall = 0; }
  };
  const runThrough = (k: number) => {
    const r = rowOf(k), c = colOf(k), kind = kindAt(r, c);
    if (kind < 0) return false;
    let h = 1, v = 1;
    for (let x = c - 1; x >= 0 && kindAt(r, x) === kind; x--) h++;
    for (let x = c + 1; x < N && kindAt(r, x) === kind; x++) h++;
    for (let y = r - 1; y >= 0 && kindAt(y, c) === kind; y--) v++;
    for (let y = r + 1; y < N && kindAt(y, c) === kind; y++) v++;
    return h >= 3 || v >= 3;
  };
  const findRuns = (): Run[] => {
    const runs: Run[] = [];
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N;) {
        const k = kindAt(r, c);
        let e = c + 1;
        if (k >= 0) {
          while (e < N && kindAt(r, e) === k) e++;
          if (e - c >= 3) runs.push({ dir: "h", k, cells: Array.from({ length: e - c }, (_, i) => key(r, c + i)) });
        }
        c = e;
      }
    }
    for (let c = 0; c < N; c++) {
      for (let r = 0; r < N;) {
        const k = kindAt(r, c);
        let e = r + 1;
        if (k >= 0) {
          while (e < N && kindAt(e, c) === k) e++;
          if (e - r >= 3) runs.push({ dir: "v", k, cells: Array.from({ length: e - r }, (_, i) => key(r + i, c)) });
        }
        r = e;
      }
    }
    return runs;
  };
  const groupRuns = (runs: Run[]): Run[][] => {
    const parent = runs.map((_, i) => i);
    const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
    const owner = new Map<number, number>();
    runs.forEach((run, i) => run.cells.forEach((k) => {
      const o = owner.get(k);
      if (o == null) owner.set(k, i); else parent[find(i)] = find(o);
    }));
    const groups = new Map<number, Run[]>();
    runs.forEach((run, i) => { const p = find(i); groups.set(p, [...(groups.get(p) ?? []), run]); });
    return Array.from(groups.values());
  };
  const decide = (group: Run[], moved: number[]): { sp: Sp; at: number; kind: number } | null => {
    const cells = new Set(group.flatMap((g) => g.cells));
    const longest = group.reduce((m, g) => (g.cells.length > m.cells.length ? g : m));
    const hasH = group.some((g) => g.dir === "h"), hasV = group.some((g) => g.dir === "v");
    const sp: Sp = longest.cells.length >= 5 ? "bomb" : hasH && hasV ? "wrap" : longest.cells.length === 4 ? (longest.dir === "h" ? "h" : "v") : null;
    if (!sp) return null;
    let spot = moved.find((k) => cells.has(k));
    if (spot == null && sp === "wrap") {
      const seen = new Map<number, number>();
      group.forEach((g) => g.cells.forEach((k) => seen.set(k, (seen.get(k) ?? 0) + 1)));
      spot = Array.from(seen).find(([, n]) => n > 1)?.[0];
    }
    return { sp, at: spot ?? longest.cells[1], kind: longest.k };
  };
  const mostCommonKind = () => {
    const n = KINDS.map(() => 0);
    B().tiles.forEach((t) => { if (t.sp !== "bomb") n[t.kind]++; });
    return n.indexOf(Math.max(...n));
  };

  /** Adds what the specials inside `clear` destroy, again and again, until nothing new fires. */
  const expand = (clear: Set<number>, beams: FlyIn[]) => {
    const queue = Array.from(clear);
    const fired = new Set<number>();
    let bombs = 0;
    while (queue.length) {
      const k = queue.pop()!;
      const t = atKey(k);
      if (!t || !t.sp || fired.has(t.id)) continue;
      fired.add(t.id);
      const r = rowOf(k), c = colOf(k);
      let add: number[] = [];
      if (t.sp === "h") { add = Array.from({ length: N }, (_, x) => key(r, x)); beams.push({ t: "beam", dir: "h", at: r }); }
      else if (t.sp === "v") { add = Array.from({ length: N }, (_, y) => key(y, c)); beams.push({ t: "beam", dir: "v", at: c }); }
      else if (t.sp === "wrap") {
        for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) if (at(r + dr, c + dc)) add.push(key(r + dr, c + dc));
        beams.push({ t: "boom", x: (c + 0.5) * 12.5, y: (r + 0.5) * 12.5 });
      } else if (t.sp === "bomb") {
        bombs++;
        const target = t.target ?? mostCommonKind();
        if (target >= 0) B().tiles.forEach((o) => { if (o.kind === target && o.sp !== "bomb") add.push(key(o.r, o.c)); });
        beams.push({ t: "boom", x: (c + 0.5) * 12.5, y: (r + 0.5) * 12.5 });
      }
      for (const a of add) if (!clear.has(a)) { clear.add(a); queue.push(a); }
    }
    return bombs;
  };

  /** One clear: pop, count goals and cream, score, remove, put the new specials in. */
  const blast = async (clear: Set<number>, creates: { sp: Sp; at: number; kind: number }[], chain: number, beams: FlyIn[], bombs: number) => {
    const left = leftRef.current;
    const crumbs: FlyIn[] = [];
    let cx = 0, cy = 0, maxDelay = 0;
    const origin = beams.find((b) => b.t === "boom") as { x: number; y: number } | undefined;
    clear.forEach((k) => {
      const t = atKey(k);
      if (!t) return;
      const r = rowOf(k), c = colOf(k);
      const delay = origin && bombs ? Math.round(Math.hypot((c + 0.5) * 12.5 - origin.x, (r + 0.5) * 12.5 - origin.y) * 6) : 0;
      maxDelay = Math.max(maxDelay, delay);
      t.pop = delay;
      t.born = false;
      cx += c; cy += r;
      lv.goals.forEach((g, i) => { if (g.k === t.kind && t.sp !== "bomb" && left[i] > 0) left[i]--; });
      if (B().cream[r][c]) {
        B().cream[r][c]--;
        lv.goals.forEach((g, i) => { if (g.k === CREAM && left[i] > 0) left[i]--; });
      }
      if (crumbs.length < 90) {
        for (let i = 0; i < 4; i++) {
          const a = Math.random() * Math.PI * 2, d = 26 + Math.random() * 34;
          crumbs.push({ t: "crumb", x: (c + 0.5) * 12.5, y: (r + 0.5) * 12.5, dx: Math.cos(a) * d, dy: Math.sin(a) * d - 12, color: t.sp === "bomb" ? "#ffd35a" : PLATES[t.kind] });
        }
      }
    });
    const gained = clear.size * 60 * chain + creates.length * 200;
    scoreRef.current += gained;
    const n = Math.max(clear.size, 1);
    addFly([...beams, ...crumbs.map((cr) => ({ ...cr }))], 750);
    addFly([{ t: "pts", x: ((cx / n) + 0.5) * 12.5, y: ((cy / n) + 0.5) * 12.5, text: `+${gained}` }], 900);
    if (chain >= 2) addFly([{ t: "word", text: chain >= 4 ? "Божественно!" : chain === 3 ? "Отлично!" : "Вкусно!" }], 1100);
    if (bombs) fx.big(); else if (beams.length) fx.pop(); else fx.hit(chain - 1);
    draw();
    await sleep(270 + maxDelay);
    clear.forEach((k) => {
      const id = B().grid[rowOf(k)][colOf(k)];
      if (id != null) { B().tiles.delete(id); B().grid[rowOf(k)][colOf(k)] = null; }
    });
    for (const cr of creates) {
      const r = rowOf(cr.at), c = colOf(cr.at);
      if (B().grid[r][c] != null) continue;
      const t = addTile(B(), cr.sp === "bomb" ? -1 : cr.kind, r, c, cr.sp);
      t.born = true;
    }
    draw();
  };

  /** Everything falls down, new pastry drops in from above. */
  const fall = async () => {
    let longest = 0;
    for (let c = 0; c < N; c++) {
      let write = N - 1;
      for (let r = N - 1; r >= 0; r--) {
        const id = B().grid[r][c];
        if (id == null) continue;
        if (r !== write) {
          B().grid[write][c] = id; B().grid[r][c] = null;
          const t = B().tiles.get(id)!;
          t.r = write; t.fall = write - r; t.born = false;
          longest = Math.max(longest, write - r);
        }
        write--;
      }
      for (let r = write; r >= 0; r--) {
        const t = addTile(B(), rnd(KINDS.length), r, c, null);
        t.from = r - (write + 1);
        t.fall = write + 1;
        longest = Math.max(longest, write + 1);
      }
    }
    draw();
    await frames();
    B().tiles.forEach((t) => { delete t.from; });
    draw();
    await sleep(fallMs(longest) + 40);
    B().tiles.forEach((t) => { t.fall = 0; t.pop = undefined; t.born = false; });
  };

  /** Clears, falls and cascades until the board is still. `initial` = cells a special swap or a booster destroys. */
  const resolve = async (initial: Set<number> | null, moved: number[]) => {
    let chain = 0;
    let first = initial;
    let swap = moved;
    while (alive.current) {
      const groups = groupRuns(findRuns());
      const clear = new Set(first ?? []);
      const creates: { sp: Sp; at: number; kind: number }[] = [];
      for (const g of groups) {
        g.forEach((run) => run.cells.forEach((k) => clear.add(k)));
        const d = decide(g, swap);
        if (d) creates.push(d);
      }
      if (!clear.size) break;
      chain++;
      const beams: FlyIn[] = [];
      const bombs = expand(clear, beams);
      await blast(clear, creates, chain, beams, bombs);
      await fall();
      first = null;
      swap = [];
    }
  };

  const findMove = (): number[] | null => {
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        for (const [dr, dc] of [[0, 1], [1, 0]]) {
          const a = at(r, c), b = at(r + dr, c + dc);
          if (!a || !b) continue;
          const ka = key(r, c), kb = key(r + dr, c + dc);
          if (a.sp === "bomb" || b.sp === "bomb" || (a.sp && b.sp)) return [ka, kb];
          swapKeys(ka, kb);
          const ok = runThrough(ka) || runThrough(kb);
          swapKeys(ka, kb);
          if (ok) return [ka, kb];
        }
      }
    }
    return null;
  };

  const shuffle = async () => {
    setShuffling(true);
    addFly([{ t: "word", text: "Перемешиваем" }], 1100);
    await sleep(350);
    const tiles = Array.from(B().tiles.values()).filter((t) => !t.sp);
    for (let tries = 0; tries < 60; tries++) {
      const kinds = tiles.map((t) => t.kind).sort(() => Math.random() - 0.5);
      tiles.forEach((t, i) => { t.kind = kinds[i]; });
      if (!findRuns().length && findMove()) break;
    }
    draw();
    await sleep(350);
    setShuffling(false);
  };

  const scheduleHint = () => {
    clearTimeout(hintTimer.current);
    hintTimer.current = setTimeout(() => {
      if (!alive.current || busy.current) return;
      setHint(findMove() ?? []);
    }, index === 0 ? 1600 : 5000);
  };
  useEffect(() => { scheduleHint(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const goalsDone = () => leftRef.current.every((n) => n <= 0);
  const starsFor = (score: number) => (score >= lv.stars[2] ? 3 : score >= lv.stars[1] ? 2 : 1);

  /** The goals are met with moves to spare: the moves turn into striped pastry that go off. */
  const finale = async () => {
    addFly([{ t: "word", text: "Сладкий финал!" }], 1300);
    await sleep(600);
    const picks: number[] = [];
    while (movesRef.current > 0 && picks.length < 8 && alive.current) {
      const pool = Array.from(B().tiles.values()).filter((t) => !t.sp);
      if (!pool.length) break;
      const t = pool[rnd(pool.length)];
      t.sp = Math.random() < 0.5 ? "h" : "v";
      t.born = true;
      movesRef.current--;
      picks.push(key(t.r, t.c));
      fx.tick();
      draw();
      await sleep(140);
    }
    scoreRef.current += movesRef.current * 500;
    movesRef.current = 0;
    if (picks.length) await resolve(new Set(picks), []);
  };

  const afterTurn = async () => {
    if (!alive.current) return;
    if (goalsDone()) {
      await finale();
      const got = starsFor(scoreRef.current);
      onWin(got);
      fx.big();
      setEnd({ win: true, stars: got });
      return;
    }
    if (movesRef.current <= 0) {
      onLose();
      fx.fail();
      setEnd({ win: false, stars: 0 });
      return;
    }
    if (!findMove()) await shuffle();
    busy.current = false;
    scheduleHint();
  };

  const trySwap = async (a: number, b: number) => {
    if (busy.current || end) return;
    const ta = atKey(a), tb = atKey(b);
    if (!ta || !tb) return;
    busy.current = true;
    setSel(null); setHint([]); clearTimeout(hintTimer.current);
    swapKeys(a, b);
    draw();
    fx.tap();
    await sleep(190);
    const special = ta.sp === "bomb" || tb.sp === "bomb" || (!!ta.sp && !!tb.sp);
    if (!special && !runThrough(a) && !runThrough(b)) {
      swapKeys(a, b);
      draw();
      fx.tick();
      await sleep(190);
      busy.current = false;
      scheduleHint();
      return;
    }
    movesRef.current--;
    moved.current = true;
    let initial: Set<number> | null = null;
    if (special) {
      initial = new Set([a, b]);
      if (ta.sp === "bomb" && tb.sp === "bomb") {
        ta.target = -2; tb.target = -2;
        for (let k = 0; k < N * N; k++) initial.add(k);
      } else if (ta.sp === "bomb" || tb.sp === "bomb") {
        const bomb = ta.sp === "bomb" ? ta : tb, other = bomb === ta ? tb : ta;
        bomb.target = other.kind;
        if (other.sp) {
          B().tiles.forEach((t) => { if (t.kind === other.kind && !t.sp) { t.sp = other.sp === "wrap" ? "wrap" : Math.random() < 0.5 ? "h" : "v"; t.born = true; } });
          draw();
          await sleep(420);
        }
      }
    }
    await resolve(initial, [a, b]);
    await afterTurn();
  };

  const applyBooster = async (id: BoosterId, cell: number) => {
    if (busy.current) return;
    busy.current = true;
    setMode(null); setHint([]); clearTimeout(hintTimer.current);
    setUsed((u) => [...u, id]);
    moved.current = true;
    const r = rowOf(cell), c = colOf(cell);
    const cells = new Set<number>();
    if (id === "samsa") cells.add(cell);
    if (id === "baguette") { for (let x = 0; x < N; x++) cells.add(key(r, x)); addFly([{ t: "beam", dir: "h", at: r }], 700); }
    if (id === "napoleon") {
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) if (at(r + dr, c + dc)) cells.add(key(r + dr, c + dc));
      addFly([{ t: "boom", x: (c + 0.5) * 12.5, y: (r + 0.5) * 12.5 }], 700);
    }
    await resolve(cells, []);
    await afterTurn();
  };

  /* ── input ── */
  const cellAt = (x: number, y: number) => {
    const box = boardEl.current!.getBoundingClientRect();
    const c = Math.floor(((x - box.left) / box.width) * N), r = Math.floor(((y - box.top) / box.height) * N);
    return r >= 0 && r < N && c >= 0 && c < N ? key(r, c) : null;
  };
  const tapCell = (cell: number) => {
    if (busy.current || end) return;
    if (mode) { void applyBooster(mode, cell); return; }
    if (sel == null) { fx.tap(); setSel(cell); return; }
    if (sel === cell) { setSel(null); return; }
    const near = Math.abs(rowOf(sel) - rowOf(cell)) + Math.abs(colOf(sel) - colOf(cell)) === 1;
    if (near) void trySwap(sel, cell); else { fx.tap(); setSel(cell); }
  };
  const onDown = (e: React.PointerEvent) => {
    const cell = cellAt(e.clientX, e.clientY);
    if (cell == null) return;
    touch.current = { x: e.clientX, y: e.clientY, cell, moved: false };
    (e.target as Element).setPointerCapture?.(e.pointerId);
  };
  const onMove = (e: React.PointerEvent) => {
    const t = touch.current;
    if (!t || t.moved || mode) return;
    const dx = e.clientX - t.x, dy = e.clientY - t.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 16) return;
    t.moved = true;
    const r = rowOf(t.cell), c = colOf(t.cell);
    const [r2, c2] = Math.abs(dx) > Math.abs(dy) ? [r, c + Math.sign(dx)] : [r + Math.sign(dy), c];
    if (r2 >= 0 && r2 < N && c2 >= 0 && c2 < N) void trySwap(t.cell, key(r2, c2));
  };
  const onUp = () => {
    const t = touch.current;
    touch.current = null;
    if (t && !t.moved) tapCell(t.cell);
  };

  /* ── render ── */
  const left = leftRef.current;
  const score = scoreRef.current;
  const top = lv.stars[2] * 1.1;
  const tiles = Array.from(B().tiles.values());
  const cream: number[] = [];
  B().cream.forEach((row, r) => row.forEach((on, c) => { if (on) cream.push(key(r, c)); }));
  const thick = (k: number) => B().cream[rowOf(k)][colOf(k)] > 1;

  return (
    <>
      <div className="m3-hud">
        <button className="m3-back" onClick={() => { fx.tap(); if (moved.current && !end) setLeaving(true); else onExit(); }} aria-label="К карте">
          <svg width="22" height="22" viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
        <div className="m3-moves" key={movesRef.current}><b>{movesRef.current}</b><span>ходов</span></div>
        <div className="m3-goals">
          {lv.goals.map((g, i) => (
            <div key={g.k} className={`m3-goal${left[i] <= 0 ? " ok" : ""}`}>
              <GoalIcon k={g.k} />
              {left[i] <= 0 ? <i>✓</i> : <b key={left[i]}>{left[i]}</b>}
            </div>
          ))}
        </div>
      </div>
      {flameShown && <div className="m3-flame-pop"><MiniFlame size={18} /> +{FLAME_MOVES} хода от огонька</div>}

      <div className="m3-bar">
        <i style={{ width: `${Math.min(100, (score / top) * 100)}%` }} />
        {lv.stars.map((s, i) => <span key={i} style={{ left: `${(s / top) * 100}%` }}><Star on={score >= s} size={18} /></span>)}
        <b>{score.toLocaleString("ru-RU")}</b>
      </div>

      <div
        className={`m3-board${shuffling ? " shuf" : ""}${mode ? " aim" : ""}`}
        ref={boardEl}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={() => { touch.current = null; }}
      >
        <div className="m3-in">
          {Array.from({ length: N * N }, (_, k) => ((rowOf(k) + colOf(k)) % 2 ? <i key={k} className="m3-cell" style={{ left: `${colOf(k) * 12.5}%`, top: `${rowOf(k) * 12.5}%` }} /> : null))}
          {cream.map((k) => <span key={`c${k}`} className={`m3-cream${thick(k) ? " two" : ""}`} style={{ left: `${colOf(k) * 12.5}%`, top: `${rowOf(k) * 12.5}%` }} />)}
          {tiles.map((t) => {
            const y = t.from ?? t.r;
            const k = key(t.r, t.c);
            const cls = `m3-t${B().cream[t.r][t.c] ? " cr" : ""}${B().cream[t.r][t.c] > 1 ? " cr2" : ""}${t.sp ? ` s-${t.sp}` : ""}${t.pop != null ? " pop" : ""}${t.born ? " born" : ""}${sel === k ? " sel" : ""}${hint.includes(k) ? " hint" : ""}`;
            return (
              <div
                key={t.id}
                className={cls}
                style={{
                  transform: `translate(${t.c * 100}%, ${y * 100}%)`,
                  transition: t.from != null ? "none" : t.fall ? `transform ${fallMs(t.fall)}ms cubic-bezier(.45,.05,.55,1.15)` : "transform 180ms ease",
                  ["--plate" as string]: t.sp === "bomb" ? "#fff" : PLATES[t.kind],
                  ["--d" as string]: `${t.pop ?? 0}ms`,
                }}
              >
                <i className="m3-plate" />
                {t.sp === "bomb" ? <b className="m3-bomb" /> : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={`/site/app/igra/${KINDS[t.kind]}.webp?v=2`} alt="" draggable={false} />
                )}
                {(t.sp === "h" || t.sp === "v") && <em className="m3-arrow">{t.sp === "h" ? "↔" : "↕"}</em>}
              </div>
            );
          })}
          {fly.map((f) => {
            if (f.t === "crumb") return <i key={f.id} className="m3-crumb" style={{ left: `${f.x}%`, top: `${f.y}%`, background: f.color, ["--dx" as string]: `${f.dx}px`, ["--dy" as string]: `${f.dy}px` }} />;
            if (f.t === "beam") return <i key={f.id} className={`m3-beam ${f.dir}`} style={f.dir === "h" ? { top: `${f.at * 12.5}%` } : { left: `${f.at * 12.5}%` }} />;
            if (f.t === "boom") return <i key={f.id} className="m3-boom" style={{ left: `${f.x}%`, top: `${f.y}%` }} />;
            if (f.t === "pts") return <b key={f.id} className="m3-pts" style={{ left: `${f.x}%`, top: `${f.y}%` }}>{f.text}</b>;
            return null;
          })}
        </div>
        {fly.filter((f) => f.t === "word").slice(-1).map((f) => <b key={f.id} className="m3-word">{(f as { text: string }).text}</b>)}
      </div>

      <div className="m3-boosts">
        {BOOSTERS.map((b) => {
          const has = open.includes(b.card);
          const spent = used.includes(b.id);
          return (
            <button
              key={b.id}
              className={`m3-boost${mode === b.id ? " on" : ""}${!has || spent ? " off" : ""}`}
              disabled={!has || spent || !!end}
              onClick={() => { fx.tap(); setSel(null); setMode((m) => (m === b.id ? null : b.id)); }}
            >
              <Art name={b.card} size={40} />
              <b>{b.name}</b>
              <span>{!has ? "Открой карточку" : spent ? "Использован" : b.does}</span>
            </button>
          );
        })}
      </div>
      {mode && <p className="m3-aim-note">{mode === "baguette" ? "Выбери ряд" : mode === "napoleon" ? "Выбери, где взорвать" : "Выбери фишку"}</p>}

      {leaving && (
        <OnTop>
          <div className="m3-dim" onClick={() => setLeaving(false)}>
            <div className="m3-sheet" onClick={(e) => e.stopPropagation()}>
              <b className="m3-sheet-title">Выйти из уровня?</b>
              <p className="m3-sheet-note">Потратится 1 жизнь</p>
              <button className="gd-btn" onClick={() => { fx.tap(); setLeaving(false); }}>Играть дальше</button>
              <button className="gd-link" onClick={() => { onLose(); onExit(); }}>Выйти</button>
            </div>
          </div>
        </OnTop>
      )}

      {end && (
        <OnTop>
        <div className={`gd-over ${end.win ? "card" : "m3-lose"}`}>
          <div className="gd-over-body">
            {end.win ? <Mascot size={210} mood="joy" /> : <Mascot size={190} mood="worry" />}
            <h2>{end.win ? `Уровень ${index + 1} пройден!` : left.reduce((a, b) => a + Math.max(0, b), 0) <= 4 ? "Чуть-чуть не хватило!" : "Ходы закончились"}</h2>
            {end.win && <div className="m3-end-stars">{[0, 1, 2].map((s) => <Star key={s} on={s < end.stars} size={54} />)}</div>}
            <p>{end.win ? `Очки: ${score.toLocaleString("ru-RU")}` : `Осталось собрать: ${lv.goals.map((g, i) => (left[i] > 0 ? `${g.k === CREAM ? "крем" : KIND_NAMES[g.k]} — ${left[i]}` : null)).filter(Boolean).join(", ")}`}</p>
          </div>
          {end.win ? (
            <button className="gd-btn white" onClick={() => onExit(index + 1 < LEVELS.length ? index + 1 : undefined)}>Дальше</button>
          ) : tries > 0 ? (
            <button className="gd-btn white" onClick={() => onExit(index)}>Ещё раз<small>жизней: {tries}</small></button>
          ) : (
            <button className="gd-btn white" onClick={() => { onExit(); onBuy(); }}>Покупка в магазине<small>демо: +2 жизни</small></button>
          )}
          <button className="m3-end-map" onClick={() => onExit()}>На карту</button>
        </div>
        </OnTop>
      )}
    </>
  );
}

function addTile(b: Board, kind: number, r: number, c: number, sp: Sp): Tile {
  const t: Tile = { id: b.next++, kind, sp, r, c };
  b.tiles.set(t.id, t);
  b.grid[r][c] = t.id;
  return t;
}

/** A starting board with no ready-made lines and at least one move. */
function makeBoard(lv: Level): Board {
  for (;;) {
    const b: Board = { tiles: new Map(), grid: Array.from({ length: N }, () => Array<number | null>(N).fill(null)), cream: [], next: 1 };
    b.cream = Array.from({ length: N }, (_, r) => Array.from({ length: N }, (_, c) => lv.cream?.(r, c) ?? 0));
    const kinds: number[][] = Array.from({ length: N }, () => Array(N).fill(0));
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        let k: number;
        do { k = rnd(KINDS.length); } while (
          (c >= 2 && kinds[r][c - 1] === k && kinds[r][c - 2] === k) || (r >= 2 && kinds[r - 1][c] === k && kinds[r - 2][c] === k)
        );
        kinds[r][c] = k;
        addTile(b, k, r, c, null);
      }
    }
    // at least one move: some cell whose swap with a neighbour makes three
    const kindOf = (r: number, c: number) => (r < 0 || r >= N || c < 0 || c >= N ? -9 : kinds[r][c]);
    const line = (r: number, c: number, k: number) => {
      let h = 1, v = 1;
      for (let x = c - 1; kindOf(r, x) === k; x--) h++;
      for (let x = c + 1; kindOf(r, x) === k; x++) h++;
      for (let y = r - 1; kindOf(y, c) === k; y--) v++;
      for (let y = r + 1; kindOf(y, c) === k; y++) v++;
      return h >= 3 || v >= 3;
    };
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) for (const [dr, dc] of [[0, 1], [1, 0]]) {
      const r2 = r + dr, c2 = c + dc;
      if (r2 >= N || c2 >= N) continue;
      const a = kinds[r][c], z = kinds[r2][c2];
      kinds[r][c] = z; kinds[r2][c2] = a;
      const ok = line(r, c, z) || line(r2, c2, a);
      kinds[r][c] = a; kinds[r2][c2] = z;
      if (ok) return b;
    }
  }
}
