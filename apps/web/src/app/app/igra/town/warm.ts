import { counterPictures, lightOf } from "./counter";
import { eveningPictures } from "./evening";
import { readyKitchen } from "./kitchen";
import { crateSrc, goodSrc } from "./pics";
import { ART, faceSrc, lightSrc } from "./porch";
import { preloadRoad, roadPicturesOf } from "./road";
import { preload } from "./road-art";
import { dayGoods } from "./rules";
import { servePictures } from "./serve";
import { seats, wave } from "./waves";
import type { Town } from "./types";

// The pictures of the day's scenes, fetched and unpacked before the scene opens: none of them is ever seen half drawn.

const art = (...n: string[]) => n.map((x) => `${ART}/${x}.webp?v=1`);
/** Resolves when the scene the town stands at can be drawn whole. */
export function sceneReady(t: Town): Promise<unknown> {
  const d = t.day;
  if (!d) return Promise.resolve();
  if (d.phase === "morning") return preload([lightSrc("morning"), ...art("counter", "mat", "sun-place", "farmer", "gardener", "driver", "glove"), ...d.offer.map(crateSrc), ...dayGoods(d).map((id) => goodSrc(id, 256))]);
  if (d.phase === "counter") return preload(counterPictures(d));
  if (d.phase === "road") return preload(roadPicturesOf(t));
  if (d.phase === "bake") return readyKitchen(t);
  if (d.phase === "serve") return preload([lightSrc(lightOf(d.wave)), ...art("counter", "sun", "sun-place", "tile", "box-1", "box-2", "box-3", "glove"), ...wave(d).guests.flatMap((g) => [faceSrc(g.who, "glad"), faceSrc(g.who, "joy"), ...(g.got ? [] : [faceSrc(g.who, "wish")])]), ...servePictures(d)]);
  return preload(eveningPictures(d));
}
/** What comes after it: called once a scene stands. */
export function warmNext(t: Town): void {
  const d = t.day;
  if (!d) return;
  const w = wave(d);
  if (d.phase === "morning") void preload(counterPictures(d));
  else if (d.phase === "counter") void preload(servePictures(d)).then(() => preloadRoad(seats(w), undefined, 0, w.rule, t.taught.road));
  else if (d.phase === "road") void readyKitchen({ ...t, day: { ...d, phase: "bake" } });
  else if (d.phase === "bake") void preload(servePictures(d));
  else if (d.phase === "serve") void preload(d.wave < 2 ? counterPictures({ ...d, wave: (d.wave + 1) as 1 | 2, chosen: [] }) : eveningPictures(d));
}
/** While the town is looked at: first the scene the day would open with, then the ones behind it. `town` has its day already. */
export async function warmDay(town: Town): Promise<void> { await sceneReady(town); warmNext(town); }
