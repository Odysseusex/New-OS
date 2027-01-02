import { earsOf, earsTo, giftAt, playPart, type Road } from "@/components/game/demo-state";
import type { Thing, Town } from "./types";

// The next real gift as the town shows it: a bar of two parts, and the plinth that becomes a monument with its date.

export interface GiftBar {
  /** Where the played part ends, 0…1. */
  part: number;
  /** Filled by playing, from the left; filled by the shop, from `part`; what the shop fills of the played part, after `play`. */
  play: number; shop: number; over: number;
  have: number; need: number;
  /** The played part is full: the rest comes from the shop. */
  full: boolean;
}
export function giftBar(r: Road): GiftBar {
  const need = earsTo(r.i, r.swap), cap = playPart(r.i, r.swap), rest = need - cap, play = Math.min(r.play, cap), shop = Math.min(r.buy, rest);
  return { part: cap / need, play: play / need, shop: shop / need, over: Math.min(cap - play, Math.max(0, r.buy - rest)) / need, have: earsOf(r), need, full: play >= cap };
}
export const nextGift = (r: Road) => giftAt(r.i, r.swap);
/** The shelf's product behind a gift: a portion stands on its plinth as the whole cake it is cut from. */
export const shelfId = (id: string) => id.replace(/-(slice|half)$/, "");
/** A calendar day in Aqtobe, as it is kept on a monument, and as it is read on its brass. */
export const today = () => new Date(Date.now() + 5 * 36e5).toISOString().slice(0, 10);
export const brass = (date = "") => date.split("-").reverse().join(".");
export const plinthOf = (t: Town): Thing | undefined => t.things.find((x) => x.kind === "plinth");
