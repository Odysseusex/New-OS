"use client";

import { useEffect, useMemo } from "react";
import { sound as player } from "./m3/sound";

// What is heard and felt in the menus and in «Башня»: the sounds are played by m3/sound.ts, the phone's touch answers here.
export type Fx = {
  /** A cake is laid; `combo` = exactly so many times in a row. */ hit: (combo: number) => void;
  /** The part that hung over falls. */ cut: () => void;
  gold: () => void; fail: () => void;
  tap: () => void; pop: () => void; tick: () => void;
  /** To another screen. */ whoosh: () => void;
  /** Something small is won. */ win: () => void;
  /** A gift, a new level. */ big: () => void;
  /** The order is done, the tower is shown whole. */ yay: () => void;
  /** The end of a level, for both games. */ end: (win: boolean, stars: number) => void;
  buzz: (p: number | number[]) => void;
};
export function useFx(hapticRef: React.RefObject<HTMLLabelElement>, sound = true): Fx {
  useEffect(() => { player.on = sound; }, [sound]);
  useEffect(() => player.use(), []);
  return useMemo(() => {
    const buzz = (p: number | number[]) => {
      try {
        if (typeof navigator.vibrate === "function" && navigator.vibrate(p)) return;
      } catch { /* not allowed here */ }
      // iPhone: a switch control gives one light system tap when toggled from a touch.
      hapticRef.current?.click();
    };
    return {
      buzz,
      hit: (combo) => { player.lay(combo); buzz(combo > 0 ? [12, 24, 14] : 10); },
      cut: () => player.play("crumb", 1, 1, 0.05),
      gold: () => player.play("made", 0.9, 1, 0.06),
      fail: () => { player.play("flop"); buzz([60, 40, 90]); },
      tap: () => { player.play("tap"); buzz(8); },
      tick: () => player.play("tick"),
      pop: () => { player.play("pop"); buzz(18); },
      whoosh: () => player.whoosh(),
      win: () => { player.tune("gain"); buzz([20, 40, 30]); },
      big: () => { player.tune("big"); buzz([30, 50, 30, 50, 60]); },
      yay: () => { player.tune("yay"); buzz([30, 50, 30, 50, 60]); },
      end: (win, stars) => { if (win) player.end(stars); else player.tune("lose", 0.08); },
    };
  }, [hapticRef]);
}
