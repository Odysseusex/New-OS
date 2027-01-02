import type { Rule, Yard } from "./types";
import { crateSrc } from "./pics";
import sizes from "./road.json";
import { vanPictures } from "./van";

// Pictures of the road and their sizes in px (road.json is written by tools/town-art/road_props.py; the country behind by road_back.py). A unit = 1/390 of a phone's width.
export const ROOT = "/site/app/igra/town/road", V = "?v=5";
export const src = (n: string) => `${ROOT}/${n}.webp${V}`;
export const SIZE = sizes as unknown as Record<string, [number, number]>;
/** What the yard grows by its first four steps (the fifth rebuilds it): name, place and width in units. The place = the middle of its foot. */
export const GROWN: Record<Yard, [string, number, number, number][]> = {
  mill: [["tulips", 168, 262, 60], ["barrel", -60, 268, 40], ["cherry", -178, 330, 96], ["wheat", 196, 300, 44]],
  farm: [["calf", -118, 12, 64], ["dog-sits", 150, 12, 50], ["hen", 96, 16, 32], ["cow-lies", -14, 10, 84]],
  garden: [["barrel", 176, 272, 42], ["hydrangea", -166, 296, 64], ["cherry", 190, 346, 104], ["lilac", 70, 268, 54]],
  station: [["tulips", 172, 268, 62], ["barrel", 66, 264, 38], ["cherry", 196, 336, 100], ["lilac", 128, 262, 56]],
};
/** Who goes along this time: another one at every ride. `x` = where it waits beside the van, `w` = its width when it runs, `rest` = how it waits. */
export const FRIENDS = [
  { runs: "dog-runs", rest: "dog-sits", x: 146, w: 96, rw: 60 },
  { runs: "swallow-flies", x: 0, w: 74 },
  { runs: "calf-runs", rest: "calf", x: -126, w: 94, rw: 66 },
] as { runs: string; rest?: string; x: number; w: number; rw?: number }[];
export const friendOf = (rides: number) => FRIENDS[rides % FRIENDS.length];
const YARD_PICTURES: Record<Yard, string[]> = {
  mill: ["mill", "sails"],
  farm: ["farm", "farmer", "farmer-glad", "bran", "trough", "churn", ...[1, 2, 3].flatMap((i) => [`cow-${i}`, `cow-${i}-half`, `cow-${i}-eats`, `cow-${i}-glad`])],
  garden: ["garden"],
  station: ["station", "engine", "wagon"],
};
/** Everything the coming ride shows. */
export function roadPictures(stops: Yard[], seats: number, trailer = 0, rule?: Rule, rides = 0): string[] {
  const r = ["far", "meadow", "lane", "near", "balloon", "bakery", "birch", "oak", "spruce", "cherry", "hydrangea", "stone", ...stops.flatMap((y) => [...YARD_PICTURES[y], `stall-${y}`])].map(src);
  r.push(...vanPictures(seats, trailer), crateSrc("flour"), crateSrc("bran"), ...["tile", "cloud"].map((n) => `/site/app/igra/town/counter/${n}.webp?v=1`));
  const f = friendOf(rides);
  r.push(src(f.runs), ...(f.rest ? [src(f.rest)] : []));
  const face: Partial<Record<Yard, number>> = { mill: 3, garden: 8, station: 7 };
  for (const y of stops) if (face[y] !== undefined) r.push(`/site/app/igra/town/faces/${face[y]}.webp?v=1`, `/site/app/igra/town/faces/${face[y]}-glad.webp?v=1`);
  if (rule === "dairy" || rule === "cat") r.push(`/site/app/igra/town/counter/${rule === "dairy" ? "can" : "cat"}.webp?v=1`);
  return r;
}
const kept = new Map<string, Promise<void>>();
/** Unpacked ones, held so that the phone does not throw them out before they are shown. */
const here = new Map<string, HTMLImageElement>();
export const loaded = (list: string[]) => list.every((u) => here.has(u));
/** Loads and unpacks; a picture that does not come is not waited for. */
export function preload(list: string[]): Promise<void> {
  return Promise.all(list.map((u) => {
    let p = kept.get(u);
    if (!p) {
      const im = new Image();
      im.src = u;
      p = (im.decode ? im.decode() : new Promise<void>((done) => { im.onload = im.onerror = () => done(); })).then(() => { here.set(u, im); }, () => { kept.delete(u); });
      kept.set(u, p);
    }
    return p;
  })).then(() => undefined);
}
