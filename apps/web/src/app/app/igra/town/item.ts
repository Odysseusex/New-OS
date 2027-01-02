import { spriteOf, kind as kindOf } from "./catalog";
import { toX, toY } from "./iso";
import type { Box } from "./order";
import type { Home, Id, Site, Thing } from "./types";

/** The builders' site is carried and drawn like a thing of its own. */
export const SITE_ID = -1;

/** Something that stands on the map, as it is seen: where it is going, where it is this moment, how it is squeezed. */
export class Item implements Box {
  i0 = 0; j0 = 0; i1 = 0; j1 = 0; l = 0; r = 0; key = 0; deg = 0; out: Box[] = [];
  readonly size: number;
  /** The corner of its square this moment (may lie between cells). */
  i: number; j: number;
  /** 1 as drawn, -1 mirrored; in between while it turns. */
  turn: number;
  z = 0; sx = 1; sy = 1; lean = 0; alpha = 1; white = 0; grow = 1;
  /** The name of its picture in art.json. */
  pic: string;
  /** 0 not loaded yet, then it pops in. */
  shown = 0;
  hidden = false;
  carried = false;
  /** Runs its own small life faster for a while after a touch (ms left). */
  merry = 0;
  /** It was given something to eat: ms left. */
  eats = 0;
  /** Drawn larger while it is carried, so a small thing is seen from under a finger. */
  big = 1;
  /** Its own place in time, so neighbours never move alike. */
  readonly phase: number;
  /** Time of the next puff, hop or moo. */
  beat = 0;
  constructor(public thing: Thing, homes: Home[], public site: Site | null = null) {
    this.size = kindOf(thing.kind).size;
    this.i = thing.i; this.j = thing.j; this.turn = thing.flip ? -1 : 1;
    this.phase = ((thing.id * 7919) % 997) / 997;
    this.pic = "";
    this.dress(homes);
    this.box();
  }
  get id() { return this.thing.id; }
  get kind(): Id { return this.thing.kind; }
  dress(homes: Home[]) {
    if (this.site) {
      const q = this.site.need ? this.site.fed / this.site.need : 0;
      this.pic = `s-site-${q < 0.34 ? 1 : q < 0.76 ? 2 : 3}-${this.size}`;
      return;
    }
    this.pic = spriteOf(this.thing, homes);
  }
  box() {
    const n = this.size;
    // a hair smaller than its square: things side by side never count as overlapping while they slide
    this.i0 = this.i + 0.02; this.j0 = this.j + 0.02; this.i1 = this.i + n - 0.02; this.j1 = this.j + n - 0.02;
  }
  /** The bottom corner of its square in world px. */
  get bx() { return toX(this.i + this.size, this.j + this.size); }
  get by() { return toY(this.i + this.size, this.j + this.size); }
  /** The middle of its square. */
  get cx() { return toX(this.i + this.size / 2, this.j + this.size / 2); }
  get cy() { return toY(this.i + this.size / 2, this.j + this.size / 2); }
}
