"use client";
// The demo's memory: kept on this phone only. Nothing here reads or writes real data.
import type { CakeSpec } from "./stage";
import { OPEN, type Top } from "./sweets";

/** Cakes to fill, one after another: layers on the stand (the first comes from the game, the rest from purchases) and what is given.
    Cost to us and how long it takes real customers: docs/GAME.md. */
export const GIFTS: { need: number; name: string; /** «Забирай …» */ take: string; pick: [string, string][] }[] = [
  { need: 3, name: "Ватрушка или булочка", take: "ватрушку или булочку", pick: [["vatrushka", "Ватрушка с вишней"], ["bun-crumb", "Булочка с посыпкой"], ["samsa-chicken", "Самса с курицей"]] },
  { need: 5, name: "Круассан на выбор", take: "круассан", pick: [["cr-pistachio", "Круассан «Фисташка»"], ["cr-nutella", "Круассан Nutella"], ["cr-custard", "Круассан с кремом"]] },
  { need: 7, name: "Половина торта", take: "половину торта", pick: [["honey-cream-half", "Половина медовика"], ["meringue-roll", "Меренговый рулет"], ["norwegian-slice", "Норвежский, 2 порции"]] },
  { need: 11, name: "Целый торт", take: "целый торт", pick: [["honey-cream", "Медовик целый"], ["honey-caramel", "Карамельный медовик"], ["raspberry-pie", "Творожно-малиновый"]] },
];
/** Floors in one game that bring the first layer of the next real cake. */
export const FIRST = 8;
export const layersFor = (sum: number) => (sum >= 6000 ? 3 : sum >= 3000 ? 2 : sum >= 1000 ? 1 : 0);

export interface State {
  v: 1; name: string; seen: boolean; real: string[]; gift: number; wait: string[]; open: string[]; tops: Partial<Record<Top, number>>; best: number; mine: CakeSpec | null; sent: boolean;
  coupons: { id: string; name: string; at: number }[]; points: number; votes: number; voted: Record<string, number>; level: number; lost: number; taught: string[];
}
export const START: State = { v: 1, name: "", seen: false, real: [], gift: 0, wait: [], open: OPEN, tops: { raspberry: 3, shard: 2, gold: 2 }, best: 0, mine: null, sent: false, coupons: [], points: 2480, votes: 1, voted: {}, level: 0, lost: 0, taught: [] };
const KEY = "ar.tort.v1";
export function load(): State { try { const s = JSON.parse(localStorage.getItem(KEY) || "null"); if (s?.v === 1) return { ...START, ...s }; } catch { /* storage refused */ } return START; }
export function save(s: State) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private window */ } }
export const plural = (n: number, a: string, b: string, c: string) => { const d = n % 10, h = n % 100; return d === 1 && h !== 11 ? a : d > 1 && d < 5 && (h < 12 || h > 14) ? b : c; };
export const giftAt = (i: number) => GIFTS[Math.min(i, GIFTS.length - 1)];
