"use client";

import { useEffect, useRef } from "react";

// The phone's own «Back» goes one step up inside the game: it closes the sheet or asks about the level, and only from the
// bakery itself does it leave. One spare entry in the browser's history is kept while something is open; a Back uses it up.
const layers: { current: () => void }[] = [];
const spare = () => !!(window.history.state as { arGame?: boolean } | null)?.arGame;
let was = false, listening = false;

const arm = () => {
  was = true;
  if (!spare()) window.history.pushState({ arGame: true }, "");
};
const onPop = () => {
  const from = was;
  was = spare();
  if (was || !from || !window.location.pathname.startsWith("/app/igra")) return;
  const top = layers[layers.length - 1];
  // nothing is open: the spare entry was left from a sheet closed by its own button, and this Back is meant for the page
  if (!top) return window.history.back();
  arm();
  top.current();
};
/** While mounted, «Back» calls `close` instead of leaving the page. */
export function useBack(close: () => void) {
  const ref = useRef(close);
  ref.current = close;
  useEffect(() => {
    if (!listening) {
      listening = true;
      window.addEventListener("popstate", onPop);
    }
    layers.push(ref);
    arm();
    return () => { layers.splice(layers.indexOf(ref), 1); };
  }, []);
}
