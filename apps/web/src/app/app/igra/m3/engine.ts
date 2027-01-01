// «Три в ряд», the rules. A real-time board, not a turn-based one: pieces fall with their own speed, land one by one and
// match the moment they stand, and the player may move any piece that stands still while the rest of the board is still
// falling. No drawing here: the engine only moves numbers and reports what happened (`emit`), so the same code runs on the
// phone (view.ts draws it) and in tools/m3-balance.js, which plays every level a few hundred times without a screen.

import { ICE, CRATE, CHOCO, JAM, KINDS, type Level } from "./levels";

export const TICK = 1 / 60;
export type Power = "rocketH" | "rocketV" | "bomb" | "plane" | "donut";
export interface Piece {
  id: number;
  kind: number;
  pow: Power | null;
  r: number;
  c: number;
  /** Where it is drawn, in cells. */
  x: number;
  y: number;
  vy: number;
  state: "idle" | "fall" | "swap" | "back" | "gone";
  /** Seconds since the state began. */
  t: number;
  /** Seconds since it last landed (the view squashes it). */
  land: number;
  /** Seconds since it was born as a power-up. */
  born: number;
  /** Ticks it has stood still: a match waits a moment so that a whole column can land. */
  rest: number;
  /** Do not match or move before this time. */
  hold: number;
  sx: number;
  sy: number;
}
export interface Cell {
  on: boolean;
  jam: number;
  ice: number;
  crate: number;
  choco: number;
}
export type GoalKey = number;
export type Ev =
  | { t: "pop"; r: number; c: number; kind: number; x: number; y: number }
  | { t: "goal"; index: number; r: number; c: number; key: GoalKey }
  | { t: "made"; r: number; c: number; pow: Power; from: [number, number][] }
  | { t: "rocket"; r: number; c: number; dir: "h" | "v" }
  | { t: "bomb"; r: number; c: number; radius: number }
  | { t: "plane"; r: number; c: number; tr: number; tc: number; time: number; carry: Power | null }
  | { t: "zap"; r: number; c: number; targets: [number, number][] }
  | { t: "crate"; r: number; c: number; left: number }
  | { t: "choco"; r: number; c: number; left: number }
  | { t: "ice"; r: number; c: number; left: number }
  | { t: "jam"; r: number; c: number; left: number }
  | { t: "grow"; r: number; c: number }
  | { t: "swap" }
  | { t: "nope" }
  | { t: "land"; n: number }
  | { t: "match"; chain: number; size: number }
  | { t: "shuffle" }
  | { t: "moves"; n: number }
  | { t: "wave"; r: number; c: number };

const G = 62; // cells / s²
/** What a move left at the end is worth, beside what its rocket sweeps away. */
const FINALE_MOVE = 1000;
const VMAX = 23;
const SWAP = 0.15;
const ROCKET_STEP = 0.034;
export const isBlock = (cell: Cell) => cell.crate > 0 || cell.choco > 0;

export class Board {
  rows: number;
  cols: number;
  cells: Cell[][];
  at: (Piece | null)[][];
  goals: { key: number; left: number }[];
  moves: number;
  score = 0;
  time = 0;
  chain = 0;
  /** The player's swaps are accepted. */
  open = true;
  private next = 1;
  private tasks: { at: number; run: () => void }[] = [];
  /** Power-ups at work: nothing falls until they are done, so a blast is seen on a still board. */
  private busy = 0;
  /** The finale: no new power-ups. */
  private calm = false;
  private moveDirty = false;
  private chocoHit = false;
  private lastSwap: [number, number][] = [];
  private claimed = new Set<string>();
  private landed = 0;

  constructor(
    public level: Level,
    extraMoves: number,
    public emit: (e: Ev) => void,
    private rnd: () => number = Math.random,
  ) {
    const map = level.map;
    this.rows = map.length;
    this.cols = map[0].length;
    this.moves = level.moves + extraMoves;
    this.cells = map.map((row, r) =>
      Array.from(row, (ch, c) => {
        const jam = level.jam?.[r]?.[c];
        return {
          on: ch !== " ",
          jam: jam && jam !== "." && jam !== " " ? Number(jam) : 0,
          ice: ch === "i" ? 1 : ch === "I" ? 2 : 0,
          crate: ch === "x" ? 1 : ch === "X" ? 2 : 0,
          choco: ch === "o" ? 1 : ch === "O" ? 2 : 0,
        };
      }),
    );
    this.goals = level.goals.map((g) => ({ key: g.k, left: g.n || this.count(g.k) }));
    this.at = this.cells.map((row) => row.map(() => null));
    do this.fill();
    while (this.runs(true).length || !this.findMove());
  }

  private count(key: number) {
    let n = 0;
    for (const row of this.cells) for (const x of row) n += key === JAM ? x.jam : key === ICE ? x.ice : key === CRATE ? x.crate : key === CHOCO ? x.choco : 0;
    return n;
  }
  private fill() {
    for (let r = 0; r < this.rows; r++)
      for (let c = 0; c < this.cols; c++) {
        const cell = this.cells[r][c];
        this.at[r][c] = null;
        if (!cell.on || isBlock(cell)) continue;
        for (let i = 0; i < 12; i++) {
          this.at[r][c] = this.make(Math.floor(this.rnd() * this.level.kinds), r, c);
          if (!this.hits(r, c)) break;
        }
      }
  }
  private make(kind: number, r: number, c: number, pow: Power | null = null): Piece {
    return { id: this.next++, kind, pow, r, c, x: c, y: r, vy: 0, state: "idle", t: 0, land: 9, born: 9, rest: 9, hold: 0, sx: c, sy: r };
  }
  /** Power-ups the level begins with (wins in a row): goods in the lower half turn into them. */
  bless(list: Power[]) {
    const free = this.at.flatMap((row, r) => (r < this.rows / 2 - 1 ? [] : row)).filter((p): p is Piece => !!p && !p.pow && this.cells[p.r][p.c].ice === 0);
    for (const pow of list) {
      const p = free.splice(Math.floor(this.rnd() * free.length), 1)[0];
      if (p) { p.pow = pow; p.born = 0; }
    }
  }
  inside(r: number, c: number) {
    return r >= 0 && c >= 0 && r < this.rows && c < this.cols && this.cells[r][c].on;
  }
  get(r: number, c: number): Piece | null {
    return this.inside(r, c) ? this.at[r][c] : null;
  }
  private after(sec: number, run: () => void) {
    this.tasks.push({ at: this.time + sec, run });
  }

  /* ── what the player does ── */

  canMove(r: number, c: number) {
    const p = this.get(r, c);
    return !!p && p.state === "idle" && this.cells[r][c].ice === 0 && p.hold <= this.time;
  }
  swap(r: number, c: number, r2: number, c2: number): boolean {
    if (!this.open || this.moves <= 0 || !this.inside(r2, c2) || !this.canMove(r, c) || !this.canMove(r2, c2)) return false;
    const a = this.at[r][c]!;
    const b = this.at[r2][c2]!;
    this.place(a, r2, c2);
    this.place(b, r, c);
    const good = !!(a.pow || b.pow) || this.hits(r, c) || this.hits(r2, c2);
    for (const p of [a, b]) {
      p.sx = p.x;
      p.sy = p.y;
      p.state = good ? "swap" : "back";
      p.t = 0;
    }
    if (!good) {
      this.place(a, r, c);
      this.place(b, r2, c2);
      this.emit({ t: "nope" });
      return true;
    }
    this.emit({ t: "swap" });
    this.spend();
    this.after(SWAP, () => {
      a.state = b.state = "idle";
      a.x = a.c;
      a.y = a.r;
      b.x = b.c;
      b.y = b.r;
      a.rest = b.rest = 9;
      this.lastSwap = [[a.r, a.c], [b.r, b.c]];
      if (a.pow && b.pow) this.combine(a, b);
      else if (a.pow || b.pow) {
        const pow = a.pow ? a : b;
        const other = a.pow ? b : a;
        // the other piece may finish a line of its own at the same time
        this.settle();
        if (this.at[pow.r][pow.c] === pow) this.fire(pow, pow.pow === "donut" ? other.kind : undefined);
      }
    });
    return true;
  }
  /** A tap on a power-up sets it off where it stands. */
  tap(r: number, c: number): boolean {
    const p = this.get(r, c);
    if (!this.open || this.moves <= 0 || !p?.pow || !this.canMove(r, c)) return false;
    this.spend();
    this.fire(p);
    return true;
  }
  /** The three helpers: they cost no move. */
  help(kind: "pin" | "rocket" | "bomb", r: number, c: number): boolean {
    if (!this.open || !this.inside(r, c)) return false;
    if (kind === "pin") {
      this.busy++;
      this.after(0.18, () => {
        this.busy--;
        this.emit({ t: "wave", r, c });
        this.hit(r, c);
      });
    } else if (kind === "rocket") this.launch(r, c, "h");
    else this.blast(r, c, 2);
    return true;
  }
  private spend() {
    this.moves--;
    this.chain = 0;
    this.moveDirty = true;
    this.chocoHit = false;
    this.emit({ t: "moves", n: this.moves });
  }
  private place(p: Piece, r: number, c: number) {
    p.r = r;
    p.c = c;
    this.at[r][c] = p;
  }

  /* ── power-ups ── */

  private fire(p: Piece, kind?: number) {
    if (p.state === "gone" || !p.pow) return;
    const { r, c, pow } = p;
    this.remove(p);
    if (pow === "rocketH") this.launch(r, c, "h");
    else if (pow === "rocketV") this.launch(r, c, "v");
    else if (pow === "bomb") this.blast(r, c, 2);
    else if (pow === "plane") this.fly(r, c, null);
    else this.zap(r, c, kind ?? this.common(), null);
  }
  private combine(a: Piece, b: Piece) {
    const kinds = [a.pow!, b.pow!];
    const { r, c } = a;
    this.remove(a);
    this.remove(b);
    const has = (x: string) => kinds.some((k) => k.startsWith(x));
    const both = (x: string) => kinds.every((k) => k.startsWith(x));
    if (both("donut")) return this.wipe(r, c);
    if (has("donut")) return this.zap(r, c, this.common(), kinds.find((k) => k !== "donut")!);
    if (both("bomb")) return this.blast(r, c, 4);
    if (both("plane")) {
      for (let i = 0; i < 3; i++) this.fly(r, c, null, i);
      return;
    }
    if (has("plane")) return this.fly(r, c, kinds.find((k) => k !== "plane")!);
    if (has("bomb")) {
      for (let d = -1; d <= 1; d++) {
        this.launch(r + d, c, "h", 0.05 * Math.abs(d));
        this.launch(r, c + d, "v", 0.05 * Math.abs(d));
      }
      return;
    }
    this.launch(r, c, "h");
    this.launch(r, c, "v");
  }
  private launch(r: number, c: number, dir: "h" | "v", wait = 0) {
    if (r < 0 || c < 0 || r >= this.rows || c >= this.cols) return;
    this.busy++;
    this.after(wait, () => {
      this.emit({ t: "rocket", r, c, dir });
      this.hit(r, c);
      const far = dir === "h" ? Math.max(c, this.cols - 1 - c) : Math.max(r, this.rows - 1 - r);
      for (let i = 1; i <= far; i++)
        this.after(i * ROCKET_STEP, () => {
          for (const s of [-1, 1]) this.hit(dir === "h" ? r : r + s * i, dir === "h" ? c + s * i : c);
        });
      this.after(far * ROCKET_STEP + 0.1, () => this.busy--);
    });
  }
  private blast(r: number, c: number, radius: number) {
    this.busy++;
    this.after(0.07, () => {
      this.emit({ t: "bomb", r, c, radius });
      for (let d = 0; d <= radius; d++)
        this.after(d * 0.028, () => {
          for (let y = -d; y <= d; y++)
            for (let x = -d; x <= d; x++) if (Math.max(Math.abs(y), Math.abs(x)) === d) this.hit(r + y, c + x);
        });
      this.after(radius * 0.028 + 0.17, () => this.busy--);
    });
  }
  private fly(r: number, c: number, carry: Power | null, n = 0) {
    this.busy++;
    this.emit({ t: "wave", r, c });
    if (n === 0) for (const [y, x] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) this.hit(r + y, c + x);
    this.after(0.04, () => this.busy--);
    const target = this.wanted(r, c);
    if (!target) return;
    const [tr, tc] = target;
    const name = `${tr},${tc}`;
    this.claimed.add(name);
    const time = 0.5 + Math.hypot(tr - r, tc - c) * 0.045 + n * 0.09;
    this.emit({ t: "plane", r, c, tr, tc, time, carry });
    this.flying++;
    this.after(time, () => {
      this.flying--;
      this.claimed.delete(name);
      if (carry === "bomb") this.blast(tr, tc, 2);
      else if (carry) this.launch(tr, tc, carry === "rocketH" ? "h" : "v");
      else {
        this.emit({ t: "wave", r: tr, c: tc });
        this.hit(tr, tc);
      }
    });
  }
  private flying = 0;
  /** Where a plane should land: what the goals need most, never two planes at one place. */
  private wanted(r: number, c: number): [number, number] | null {
    let best: [number, number] | null = null;
    let top = -1;
    for (let y = 0; y < this.rows; y++)
      for (let x = 0; x < this.cols; x++) {
        const cell = this.cells[y][x];
        if (!cell.on || this.claimed.has(`${y},${x}`) || (y === r && x === c)) continue;
        const p = this.at[y][x];
        if (!p && !isBlock(cell)) continue;
        let v = this.rnd();
        for (const g of this.goals) {
          if (g.left <= 0) continue;
          if (g.key === CRATE && cell.crate) v += 6;
          else if (g.key === CHOCO && cell.choco) v += 6;
          else if (g.key === ICE && cell.ice) v += 6;
          else if (g.key === JAM && cell.jam && !isBlock(cell)) v += 6;
          else if (p && !p.pow && p.kind === g.key) v += 2;
        }
        if (isBlock(cell)) v += 1.5;
        if (v > top) {
          top = v;
          best = [y, x];
        }
      }
    return best;
  }
  private zap(r: number, c: number, kind: number, turn: Power | null) {
    this.busy++;
    const targets: Piece[] = [];
    for (const row of this.at) for (const p of row) if (p && p.kind === kind && !p.pow && p.state !== "gone") targets.push(p);
    targets.sort(() => this.rnd() - 0.5);
    this.emit({ t: "zap", r, c, targets: targets.map((p) => [p.r, p.c]) });
    const step = Math.min(0.05, 0.6 / Math.max(1, targets.length));
    targets.forEach((p, i) => {
      this.after(0.12 + i * step, () => {
        if (p.state === "gone") return;
        if (turn) {
          p.pow = turn === "rocketH" || turn === "rocketV" ? (this.rnd() < 0.5 ? "rocketH" : "rocketV") : turn;
          p.born = 0;
          this.emit({ t: "made", r: p.r, c: p.c, pow: p.pow, from: [] });
        }
      });
    });
    this.after(0.12 + targets.length * step + 0.22, () => {
      this.hit(r, c);
      targets.forEach((p, i) => {
        if (turn) this.after(i * 0.07, () => p.state !== "gone" && this.fire(p));
        else if (p.state !== "gone") this.hit(p.r, p.c);
      });
      this.after(turn ? targets.length * 0.07 + 0.05 : 0.12, () => this.busy--);
    });
  }
  private wipe(r: number, c: number) {
    this.busy++;
    this.emit({ t: "bomb", r, c, radius: 9 });
    const far = Math.max(r, this.rows - r) + Math.max(c, this.cols - c);
    for (let d = 0; d <= far; d++)
      this.after(0.1 + d * 0.045, () => {
        for (let y = 0; y < this.rows; y++) for (let x = 0; x < this.cols; x++) if (Math.abs(y - r) + Math.abs(x - c) === d) this.hit(y, x);
      });
    this.after(0.1 + far * 0.045 + 0.2, () => this.busy--);
  }
  private common() {
    const n = KINDS.map(() => 0);
    for (const row of this.at) for (const p of row) if (p && !p.pow) n[p.kind]++;
    return n.indexOf(Math.max(...n));
  }

  /* ── hitting things ── */

  /** A power-up reaches a cell: whatever is there takes one blow; another power-up there goes off itself. */
  private hit(r: number, c: number) {
    if (!this.inside(r, c)) return;
    const cell = this.cells[r][c];
    if (isBlock(cell)) return this.crack(r, c);
    const p = this.at[r][c];
    if (cell.ice > 0) return this.melt(r, c);
    if (p && p.state !== "gone") {
      if (p.pow) return this.fire(p);
      this.pop(p);
    }
    this.clean(r, c);
  }
  private crack(r: number, c: number) {
    const cell = this.cells[r][c];
    if (cell.crate > 0) {
      cell.crate--;
      this.emit({ t: "crate", r, c, left: cell.crate });
      this.want(CRATE, r, c);
      this.score += 100;
    } else if (cell.choco > 0) {
      cell.choco--;
      this.chocoHit = true;
      this.emit({ t: "choco", r, c, left: cell.choco });
      this.want(CHOCO, r, c);
      this.score += 100;
    }
  }
  private melt(r: number, c: number) {
    const cell = this.cells[r][c];
    cell.ice--;
    this.emit({ t: "ice", r, c, left: cell.ice });
    this.want(ICE, r, c);
    this.score += 80;
  }
  private clean(r: number, c: number) {
    const cell = this.cells[r][c];
    if (cell.jam <= 0) return;
    cell.jam--;
    this.emit({ t: "jam", r, c, left: cell.jam });
    this.want(JAM, r, c);
    this.score += 80;
  }
  private want(key: number, r: number, c: number) {
    const i = this.goals.findIndex((g) => g.key === key);
    if (i < 0 || this.goals[i].left <= 0) return;
    this.goals[i].left--;
    this.emit({ t: "goal", index: i, r, c, key });
  }
  private pop(p: Piece) {
    const { r, c } = p;
    this.remove(p);
    this.score += 60;
    this.emit({ t: "pop", r, c, kind: p.kind, x: p.x, y: p.y });
    this.want(p.kind, r, c);
  }
  private remove(p: Piece) {
    p.state = "gone";
    if (this.at[p.r][p.c] === p) this.at[p.r][p.c] = null;
  }

  /* ── matches ── */

  private kindAt(r: number, c: number, all = false) {
    const p = this.get(r, c);
    if (!p || p.pow || (!all && (p.state !== "idle" || p.hold > this.time))) return -1;
    return p.kind;
  }
  /** Would the piece now recorded at this cell stand in a line or a square? */
  private hits(r: number, c: number) {
    const k = this.kindAt(r, c, true);
    if (k < 0) return false;
    const line = (dr: number, dc: number) => {
      let n = 1;
      for (const s of [-1, 1]) for (let i = 1; this.kindAt(r + dr * s * i, c + dc * s * i, true) === k; i++) n++;
      return n >= 3;
    };
    if (line(0, 1) || line(1, 0)) return true;
    for (const y of [-1, 0]) for (const x of [-1, 0]) if ([[0, 0], [0, 1], [1, 0], [1, 1]].every(([a, b]) => this.kindAt(r + y + a, c + x + b, true) === k)) return true;
    return false;
  }
  private runs(all = false): { dir: "h" | "v" | "s"; kind: number; cells: [number, number][] }[] {
    const out: { dir: "h" | "v" | "s"; kind: number; cells: [number, number][] }[] = [];
    for (let r = 0; r < this.rows; r++)
      for (let c = 0; c < this.cols; ) {
        const k = this.kindAt(r, c, all);
        let e = c + 1;
        if (k >= 0) {
          while (this.kindAt(r, e, all) === k) e++;
          if (e - c >= 3) out.push({ dir: "h", kind: k, cells: Array.from({ length: e - c }, (_, i) => [r, c + i] as [number, number]) });
        }
        c = e;
      }
    for (let c = 0; c < this.cols; c++)
      for (let r = 0; r < this.rows; ) {
        const k = this.kindAt(r, c, all);
        let e = r + 1;
        if (k >= 0) {
          while (this.kindAt(e, c, all) === k) e++;
          if (e - r >= 3) out.push({ dir: "v", kind: k, cells: Array.from({ length: e - r }, (_, i) => [r + i, c] as [number, number]) });
        }
        r = e;
      }
    for (let r = 0; r + 1 < this.rows; r++)
      for (let c = 0; c + 1 < this.cols; c++) {
        const k = this.kindAt(r, c, all);
        if (k >= 0 && this.kindAt(r, c + 1, all) === k && this.kindAt(r + 1, c, all) === k && this.kindAt(r + 1, c + 1, all) === k)
          out.push({ dir: "s", kind: k, cells: [[r, c], [r, c + 1], [r + 1, c], [r + 1, c + 1]] });
      }
    return out;
  }
  /** Finds what stands in lines now and clears it. */
  private settle(): boolean {
    const runs = this.runs();
    if (!runs.length) return false;
    // lines and squares that share a piece are one figure
    const root = runs.map((_, i) => i);
    const find = (i: number): number => (root[i] === i ? i : (root[i] = find(root[i])));
    const owner = new Map<string, number>();
    runs.forEach((run, i) => run.cells.forEach(([r, c]) => {
      const key = `${r},${c}`;
      const o = owner.get(key);
      if (o == null) owner.set(key, i);
      else root[find(i)] = find(o);
    }));
    const groups = new Map<number, typeof runs>();
    runs.forEach((run, i) => groups.set(find(i), [...(groups.get(find(i)) ?? []), run]));
    let any = false;
    for (const group of Array.from(groups.values())) {
      const cells = new Map<string, [number, number]>();
      group.forEach((g) => g.cells.forEach((x) => cells.set(x.join(), x)));
      // a column may still be coming down: give the last pieces of it a moment to stand
      const list = Array.from(cells.values());
      if (list.some(([r, c]) => this.at[r][c]!.rest < 3)) continue;
      any = true;
      this.chain++;
      const lines = group.filter((g) => g.dir !== "s");
      const longest = lines.reduce((m, g) => Math.max(m, g.cells.length), 0);
      const cross = lines.some((g) => g.dir === "h") && lines.some((g) => g.dir === "v");
      const long = lines.find((g) => g.cells.length === longest);
      const pow: Power | null =
        longest >= 5 ? "donut" : cross ? "bomb" : longest === 4 ? (long!.dir === "h" ? "rocketV" : "rocketH") : group.some((g) => g.dir === "s") ? "plane" : null;
      let spot = this.lastSwap.find(([r, c]) => cells.has(`${r},${c}`));
      if (!spot && cross) spot = list.find(([r, c]) => lines.filter((g) => g.cells.some(([y, x]) => y === r && x === c)).length > 1);
      spot ??= (long ?? group[0]).cells[Math.floor((long ?? group[0]).cells.length / 2)];
      const kind = group[0].kind;
      this.emit({ t: "match", chain: this.chain, size: list.length });
      this.score += (this.chain - 1) * 60 * list.length;
      const near = new Set<string>();
      for (const [r, c] of list) {
        const cell = this.cells[r][c];
        for (const [y, x] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (this.inside(r + y, c + x) && isBlock(this.cells[r + y][c + x])) near.add(`${r + y},${c + x}`);
        if (cell.ice > 0) {
          this.melt(r, c);
          this.at[r][c]!.rest = -8;
          continue;
        }
        this.pop(this.at[r][c]!);
        this.clean(r, c);
      }
      near.forEach((key) => {
        const [r, c] = key.split(",").map(Number);
        this.crack(r, c);
      });
      if (pow && !this.calm && this.cells[spot[0]][spot[1]].ice === 0 && !this.at[spot[0]][spot[1]]) {
        const p = this.make(kind, spot[0], spot[1], pow);
        p.born = 0;
        p.hold = this.time + 0.16;
        this.at[spot[0]][spot[1]] = p;
        this.score += 200;
        this.emit({ t: "made", r: spot[0], c: spot[1], pow, from: list });
      }
    }
    if (any) this.lastSwap = [];
    return any;
  }

  /* ── time ── */

  /** Anything still moving or about to happen? */
  get quiet() {
    return this.still && !this.tasks.length && !this.busy && !this.flying;
  }
  private still = true;

  step() {
    this.time += TICK;
    if (this.tasks.length) {
      const due = this.tasks.filter((x) => x.at <= this.time).sort((a, b) => a.at - b.at);
      if (due.length) {
        this.tasks = this.tasks.filter((x) => x.at > this.time);
        for (const x of due) x.run();
      }
    }
    let moving = false;
    if (this.busy === 0) moving = this.gravity();
    this.landed = 0;
    for (const row of this.at)
      for (const p of row) {
        if (!p) continue;
        p.t += TICK;
        p.land += TICK;
        p.born += TICK;
        if (p.state === "fall") moving = true;
        else if (p.state === "back") {
          moving = true;
          if (p.t >= SWAP * 2) {
            p.state = "idle";
            p.x = p.c;
            p.y = p.r;
          }
        } else if (p.state === "swap") moving = true;
        else p.rest++;
        if (p.rest < 4) moving = true;
      }
    if (this.landed) this.emit({ t: "land", n: this.landed });
    if (this.busy === 0 && this.settle()) moving = true;
    this.still = !moving;
    if (this.quiet && this.moveDirty) {
      this.moveDirty = false;
      this.chain = 0;
      this.grow();
    }
    if (this.quiet && this.open && !this.findMove()) this.shuffle();
  }

  /** Pieces fall through empty cells; under a crate or ice the neighbours slide in from the side. */
  private gravity(): boolean {
    let moving = false;
    const free = (r: number, c: number) => this.inside(r, c) && !isBlock(this.cells[r][c]) && !this.at[r][c];
    for (let c = 0; c < this.cols; c++)
      for (let r = this.rows - 1; r >= 0; r--) {
        if (!free(r, c)) continue;
        // straight above, looking through holes in the board
        let up = r - 1;
        while (up >= 0 && !this.cells[up][c].on) up--;
        if (up >= 0) {
          const p = this.at[up][c];
          if (p && this.loose(p) && this.cells[up][c].ice === 0 && p.y >= p.r - 0.5) {
            this.drop(p, r, c);
            moving = true;
          }
        } else {
          const below = this.lowest(c, r);
          const p = this.make(Math.floor(this.rnd() * this.level.kinds), r, c);
          p.y = Math.min(r - 1, below - 1);
          p.vy = this.above(c, r)?.vy ?? 0;
          p.state = "fall";
          this.at[r][c] = p;
          moving = true;
        }
      }
    // a cell that nothing can reach from straight above takes a piece from the upper left or right
    for (let r = 1; r < this.rows; r++)
      for (let c = 0; c < this.cols; c++) {
        if (!free(r, c) || this.fed(r, c)) continue;
        for (const s of this.rnd() < 0.5 ? [-1, 1] : [1, -1]) {
          const p = this.get(r - 1, c + s);
          if (!p || !this.loose(p) || this.cells[r - 1][c + s].ice > 0 || p.y < p.r - 0.05) continue;
          if (free(r, c + s)) continue; // it is going straight down
          this.drop(p, r, c);
          moving = true;
          break;
        }
      }
    for (const row of this.at)
      for (const p of row) {
        if (!p || p.state !== "fall") continue;
        p.vy = Math.min(VMAX, p.vy + G * TICK);
        p.y += p.vy * TICK;
        const lag = p.c - p.x;
        if (lag) p.x += Math.sign(lag) * Math.min(Math.abs(lag), Math.max(p.vy, 7) * TICK);
        if (p.y >= p.r) {
          const next = this.under(p.r, p.c);
          // (not out of a cell still under ice: what is frozen stays, or it would fall for ever)
          if (next && free(next, p.c) && this.cells[p.r][p.c].ice === 0) continue; // the next tick hands it the cell below: no stop on the way
          p.y = p.r;
          p.x = p.c;
          p.state = "idle";
          p.t = 0;
          p.land = 0;
          p.rest = 0;
          p.sx = p.vy;
          p.vy = 0;
          this.landed++;
        }
      }
    return moving;
  }
  private loose(p: Piece) {
    return (p.state === "idle" || p.state === "fall") && p.hold <= this.time;
  }
  private drop(p: Piece, r: number, c: number) {
    this.at[p.r][p.c] = null;
    if (p.state === "idle") {
      p.vy = 0;
      p.t = 0;
    }
    p.state = "fall";
    p.rest = 0;
    this.place(p, r, c);
  }
  private under(r: number, c: number) {
    let d = r + 1;
    while (d < this.rows && !this.cells[d][c].on) d++;
    return d < this.rows ? d : 0;
  }
  private above(c: number, r: number) {
    for (let d = r + 1; d < this.rows; d++) if (this.at[d][c]) return this.at[d][c];
    return null;
  }
  private lowest(c: number, r: number) {
    let y = r;
    for (let d = r + 1; d < this.rows; d++) {
      const p = this.at[d][c];
      if (p && p.state === "fall") y = Math.min(y, p.y);
      else if (p) break;
    }
    return y;
  }
  /** Will something come to this cell from straight above? */
  private fed(r: number, c: number) {
    for (let y = r - 1; y >= 0; y--) {
      const cell = this.cells[y][c];
      if (!cell.on) continue;
      if (isBlock(cell) || cell.ice > 0) return false;
      if (this.at[y][c]) return true;
    }
    return true;
  }

  private grow() {
    if (this.chocoHit || !this.level.grows) return;
    const from: [number, number][] = [];
    for (let r = 0; r < this.rows; r++)
      for (let c = 0; c < this.cols; c++)
        if (this.cells[r][c].choco)
          for (const [y, x] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const p = this.get(r + y, c + x);
            if (p && !p.pow && p.state === "idle" && !this.cells[r + y][c + x].ice) from.push([r + y, c + x]);
          }
    if (!from.length) return;
    const [r, c] = from[Math.floor(this.rnd() * from.length)];
    this.remove(this.at[r][c]!);
    this.cells[r][c].choco = 1;
    const goal = this.goals.find((g) => g.key === CHOCO);
    if (goal) goal.left++;
    this.emit({ t: "grow", r, c });
  }

  /* ── hints, shuffle, the end ── */

  /** Every move that does something, with what it is worth (for the hint and the test player). */
  options(): { a: [number, number]; b: [number, number]; value: number; tap?: boolean }[] {
    const out: { a: [number, number]; b: [number, number]; value: number; tap?: boolean }[] = [];
    const need = (r: number, c: number) => {
      let v = 1;
      const p = this.at[r][c];
      const cell = this.cells[r][c];
      for (const g of this.goals) {
        if (g.left <= 0) continue;
        if (p && !p.pow && g.key === p.kind) v += 5;
        if ((g.key === JAM && cell.jam) || (g.key === ICE && cell.ice)) v += g.left < 9 ? 18 : 8;
        for (const [y, x] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const n = this.inside(r + y, c + x) ? this.cells[r + y][c + x] : null;
          if (n && ((g.key === CRATE && n.crate) || (g.key === CHOCO && n.choco))) v += g.left < 9 ? 12 : 6;
        }
      }
      return v;
    };
    for (let r = 0; r < this.rows; r++)
      for (let c = 0; c < this.cols; c++) {
        if (!this.canMove(r, c)) continue;
        const p = this.at[r][c]!;
        if (p.pow) {
          const base = p.pow === "donut" ? 45 : p.pow === "bomb" ? 40 : p.pow === "plane" ? 22 : 24;
          out.push({ a: [r, c], b: [r, c], value: base, tap: true });
        }
        for (const [y, x] of [[0, 1], [1, 0]]) {
          if (!this.canMove(r + y, c + x)) continue;
          const q = this.at[r + y][c + x]!;
          if (p.pow && q.pow) {
            out.push({ a: [r, c], b: [r + y, c + x], value: 80 });
            continue;
          }
          if (p.pow || q.pow) {
            if (p.pow === "donut" || q.pow === "donut") out.push({ a: [r, c], b: [r + y, c + x], value: 50 });
            continue;
          }
          if (p.kind === q.kind) continue;
          this.at[r][c] = q;
          this.at[r + y][c + x] = p;
          let v = 0;
          for (const [a, b] of [[r, c], [r + y, c + x]] as [number, number][]) {
            const k = this.kindAt(a, b, true);
            const row: [number, number][] = [[a, b]];
            const col: [number, number][] = [[a, b]];
            for (const s of [-1, 1]) {
              for (let i = 1; this.kindAt(a, b + s * i, true) === k; i++) row.push([a, b + s * i]);
              for (let i = 1; this.kindAt(a + s * i, b, true) === k; i++) col.push([a + s * i, b]);
            }
            const got = [...(row.length >= 3 ? row : []), ...(col.length >= 3 ? col : [])];
            if (row.length >= 5 || col.length >= 5) v += 40;
            else if (row.length >= 3 && col.length >= 3) v += 24;
            else if (row.length === 4 || col.length === 4) v += 16;
            if (!got.length)
              for (const i of [-1, 0]) for (const j of [-1, 0]) {
                const sq: [number, number][] = [[a + i, b + j], [a + i, b + j + 1], [a + i + 1, b + j], [a + i + 1, b + j + 1]];
                if (sq.every(([m, n]) => this.kindAt(m, n, true) === k)) {
                  got.push(...sq);
                  v += 10;
                }
              }
            for (const [m, n] of got) v += need(m, n);
          }
          this.at[r][c] = p;
          this.at[r + y][c + x] = q;
          if (v > 0) out.push({ a: [r, c], b: [r + y, c + x], value: v });
        }
      }
    return out;
  }
  findMove() {
    const all = this.options();
    return all.length ? all.reduce((m, o) => (o.value > m.value ? o : m)) : null;
  }
  private shuffle() {
    this.emit({ t: "shuffle" });
    const list: Piece[] = [];
    for (const row of this.at) for (const p of row) if (p && !p.pow && this.cells[p.r][p.c].ice === 0) list.push(p);
    for (let tries = 0; tries < 80; tries++) {
      const kinds = list.map((p) => p.kind);
      for (let i = kinds.length - 1; i > 0; i--) {
        const j = Math.floor(this.rnd() * (i + 1));
        [kinds[i], kinds[j]] = [kinds[j], kinds[i]];
      }
      list.forEach((p, i) => (p.kind = kinds[i]));
      if (!this.runs(true).length && this.findMove()) break;
      if (tries === 60) list.forEach((p) => (p.kind = Math.floor(this.rnd() * this.level.kinds)));
    }
    list.forEach((p) => {
      p.born = 0;
      p.hold = this.time + 0.35;
    });
  }
  get done() {
    return this.goals.every((g) => g.left <= 0);
  }
  /** The goals are met: every move left becomes a rocket or a bomb, and all of them go off in one salvo. From here on the
   * falling pieces still match but make no new power-ups, so it ends by itself in a few seconds. False = nothing is left. */
  finale(): boolean {
    this.calm = true;
    const list: Piece[] = [];
    for (const row of this.at) for (const p of row) if (p && p.state === "idle" && this.cells[p.r][p.c].ice === 0) list.push(p);
    const ready = list.filter((p) => p.pow), plain = list.filter((p) => !p.pow);
    const n = Math.min(this.moves, 12, plain.length);
    if (!n && !ready.length) {
      this.score += this.moves * FINALE_MOVE;
      this.moves = 0;
      return false;
    }
    this.busy++;
    for (let i = 0; i < n; i++) {
      const p = plain.splice(Math.floor(this.rnd() * plain.length), 1)[0];
      ready.push(p);
      this.after(0.05 + i * 0.06, () => {
        this.moves--;
        this.score += FINALE_MOVE;
        this.emit({ t: "moves", n: this.moves });
        p.pow = this.rnd() < 0.25 ? "bomb" : this.rnd() < 0.5 ? "rocketH" : "rocketV";
        p.born = 0;
        this.emit({ t: "made", r: p.r, c: p.c, pow: p.pow, from: [] });
      });
    }
    const lit = n ? 0.35 + n * 0.06 : 0.05;
    ready.forEach((p, i) => this.after(lit + i * 0.07, () => p.state !== "gone" && this.fire(p)));
    this.after(lit, () => {
      this.busy--;
      this.score += Math.max(0, this.moves) * FINALE_MOVE;
      this.moves = 0;
      this.emit({ t: "moves", n: 0 });
    });
    return true;
  }
  /** The same finale played to its end at once, unseen: the player tapped it away. The score is what it would have been. */
  rush() {
    this.emit = () => undefined;
    this.open = false;
    for (let i = 0; i < 60 * 60; i++) if (this.quiet && !this.finale()) return;
      else this.step();
  }
}
