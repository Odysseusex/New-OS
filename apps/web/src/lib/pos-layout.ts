import { useCallback, useEffect, useState } from "react";

// «Чек на весь экран» on the till (owner, 29.12.2026: cashiers find goods through the search, never in the product
// grid). Chosen per monoblock and kept in its browser; below 1024 px (a phone) the till always keeps its usual look.
const KEY = "pos_wide_check";
const MIN_WIDTH = "(min-width: 1024px)";

export function useWideCheck(): { wide: boolean; setWide: (on: boolean) => void } {
  const [on, setOn] = useState(false);
  const [fits, setFits] = useState(false);
  useEffect(() => {
    try {
      setOn(localStorage.getItem(KEY) === "1");
    } catch {
      // Storage blocked: the usual look.
    }
    const media = window.matchMedia(MIN_WIDTH);
    const update = () => setFits(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  const setWide = useCallback((next: boolean) => {
    setOn(next);
    try {
      if (next) localStorage.setItem(KEY, "1");
      else localStorage.removeItem(KEY);
    } catch {
      // Storage blocked: the choice holds until the page is reloaded.
    }
  }, []);
  return { wide: on && fits, setWide };
}
