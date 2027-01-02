// The contract of the bakers' town: every part of it is written against these types.
export type Id = string;
/** i * SIZE + j */
export type Cell = number;
export const SIZE = 40;
/** A tile in css px at zoom 1: true isometric, 30 degrees. */
export const TW = 64;
export const TH = TW * 0.57735;

export type Crate = "milk" | "butter" | "cream" | "curd" | "egg" | "berries" | "rye" | "sugar" | "nuts" | "choc" | "banana";
export type Yard = "mill" | "farm" | "garden" | "station";
export type Rule = "birthday" | "dairy" | "cat" | "new";
export type Family = "bread" | "bun" | "puff" | "cake" | "dessert";
export type Show = "ring" | "cut" | "strew" | "press" | "pull" | "pour" | "swirl" | "tap" | "smooth";
export interface Good {
  id: Id;
  name: string;
  lvl: number;
  family: Family;
  /** What takes a place in the van. */
  crates: Crate[];
  /** What is read on the card: name and amount (0 = a pinch, no number). */
  recipe: [string, number][];
  pays: number;
  show: Show;
}

export type Size = 1 | 2 | 3 | 4;
export type Group = "work" | "public" | "home" | "decor" | "monument" | "plinth";
export interface Kind {
  id: Id;
  name: string;
  size: Size;
  group: Group;
  /** The level it comes with or opens at. */
  lvl?: number;
  /** Lunches the builders need. */
  lunches?: number;
  /** Price in tiles. */
  price?: number;
  /** Comes finished, under a bow. */
  ready?: 1;
  /** The bakery's paved yard of 2 x 4 in front of it. */
  forecourt?: 1;
  /** Lettering or a one-sided shape: never mirrored. */
  flipLess?: 1;
  /** Never moved by the player. */
  fixed?: 1;
}

export interface Thing {
  id: number;
  kind: Id;
  /** The cell nearest the back (smallest i, smallest j) of its square. */
  i: number;
  j: number;
  flip?: 1;
  /** Index in Town.homes. */
  home?: number;
  /** A monument's product and date. */
  good?: Id;
  date?: string;
  grown?: number;
}
export interface Home {
  look: 0 | 1 | 2 | 3 | 4;
  roof: 0 | 1 | 2;
  /** Which of the twelve townspeople lives here. */
  who: number;
  likes: Id[];
  storey: 0 | 1 | 2;
  garden: 0 | 1 | 2 | 3;
  pleased: number;
  /** Left after the family's birthday. */
  garland?: 1;
}
/** What the builders work at. `fed` and `need` are quarters of a lunch. */
export interface Site {
  kind: "building" | "plot" | "storey";
  ref: Id | number;
  fed: number;
  need: number;
  i?: number;
  j?: number;
  flip?: 1;
}
export interface Guest {
  /** Index in Town.homes; -1 = came by train (a small town has visitors). */
  home: number;
  who: number;
  dream: Id;
  or?: Id;
  /** A decoration brought for the town. */
  holds?: Id;
  candle?: 1;
  got?: Id;
}
export interface Wave {
  guests: Guest[];
  places: number;
  rule?: Rule;
}
export type Phase = "morning" | "counter" | "road" | "bake" | "serve" | "evening";
export interface Day {
  n: number;
  /** The crates of the morning: one may be taken to the door. */
  offer: Crate[];
  door: Crate | null;
  wave: 0 | 1 | 2;
  waves: Wave[];
  /** 0 not yet, 1 gold, 2 behind a cloud. */
  suns: (0 | 1 | 2)[];
  chosen: Id[];
  /** Crates of an earlier trip of the same wave: they lie in the bakery and cost no place. */
  brought?: Crate[];
  /** False once the trailer has been needed in this wave. */
  first: boolean;
  hint: boolean;
  cowsFed: boolean; /** What was made by hand today. */ hands?: Id[];
  phase: Phase;
}
export type Game = "town" | "m3" | "tower";
export interface Town {
  v: 1;
  seed: string;
  born: string;
  things: Thing[];
  box: Thing[];
  nextId: number;
  /** 1 earth, 2 stone, 3 tile with our ornament. */
  roads: Record<Cell, 1 | 2 | 3>;
  /** Plots of 4 x 4 the player has opened (index = row * 10 + column). */
  plots: number[];
  homes: Home[];
  season: { from: number; homes: number[] };
  site: Site | null;
  /** Quarters of a lunch lying on the builders' table. */
  lunches: number;
  /** Kinds waiting under a bow. */
  waiting: Id[];
  tokens: number;
  yards: Record<Yard, 0 | 1 | 2 | 3 | 4 | 5>;
  day: Day | null;
  days: number;
  goods: Record<Id, { made: number; clean: number; first?: number[]; last?: number[] }>;
  runs: Record<number, { now: number; best: number }>;
  /** One real calendar day. `work` = quarters of a piece of work. */
  today: { key: string; work: number; taken: number; won: Partial<Record<Game, number>>; held: boolean; feast: boolean; big: boolean; helper?: boolean; shop?: boolean };
  lamps: Game[];
  /** Products sent by the other games or the shop: they please a guest after the van is back. */
  helps: { from: Game | "shop"; good: Id | "any"; left: number }[];
  next: 0 | 1 | 2 | null;
  nextFrom?: string;
  /** The home with the cake in its window (`next` = 2). */
  nextHome?: number;
  gift: { monuments: string[]; flowers: number };
  griffin: "auto" | "on" | "off";
  /** Tiles lying in the box at the door since the last visit. */
  doorBox?: number;
  /** The level whose news the town has already had. */
  level?: number;
  /** Things brought by guests so far, and things begun for the next visit so far. */
  given?: number;
  begun?: number;
  /** The home whose birthday the next evening is. */
  party?: number;
  /** Things the player has put down with their own hand. */
  placed: number;
  seen: number;
  taught: Record<string, number>;
}
/** What a finished piece of work of any game gives. */
export interface Pay {
  stars: number;
  ears: number;
  quarters: number;
  tokens: number;
  opened: Id[];
  /** Three suns: a helper for «Три в ряд». */
  helper?: "pin" | "rocket" | "bomb";
}

/** One packed picture. ax, ay = the bottom corner of its plot inside the picture, in its own pixels; density = its pixels to a css px at zoom 1. */
export interface Sprite {
  file: string;
  w: number;
  h: number;
  ax: number;
  ay: number;
  size: Size;
  density: number;
  /** A cell of a sheet; absent = the whole file. */
  x?: number;
  y?: number;
  /** Lit windows, the same size as the picture (white where glass is). */
  glow?: string;
  /** Roof on a mask, tinted by code. */
  roof?: string;
  /** One bit a pixel at quarter size, base64. */
  mask?: string;
  /** Named points in its pixels: chimney, hub of the sails, door. */
  at?: Record<string, [number, number]>;
  /** Drawn flat from the front: after turning it about its anchor, x' = a x + c y, y' = b x + d y for [a, b, c, d] (the mill's sails). */
  skew?: [number, number, number, number];
}
export type Art = Record<string, Sprite>;
