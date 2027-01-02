import { playRoom, type Road } from "@/components/game/demo-state";
import { power } from "./m3/progress";

// The one door for everything playing brings. Stars of the two old games are counted where they are won (m3/game.tsx, as before); what the
// town adds to a win stands in town/catalog.ts (PAY). Ears of ANY game go through `earn`, and a button promises exactly what it returns.

/** What `n` played ears are worth on this road now: never more than playing may cover, never more than is missing. */
export const earn = (road: Road, n: number) => Math.min(Math.max(0, Math.round(n)), playRoom(road));
/** Playing has covered its part of this gift: work adds flowers to its plinth, the rest is bought. */
export const isFull = (road: Road) => playRoom(road) === 0;
/** Ears of one piece of work at this level; twice as many while the oven is hot. */
export const winEars = (road: Road, level: number, hot: boolean) => earn(road, power(level) * (hot ? 2 : 1));
