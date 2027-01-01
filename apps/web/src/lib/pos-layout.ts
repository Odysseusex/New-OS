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

// The till on a phone (owner, 31.12.2026: with all three tills busy the administrator rings up on her own phone) is a
// screen of its own, `components/pos-phone.tsx`. A phone = a narrow window, or a touch screen of a phone's size whatever
// the browser says: «Версия для ПК» in its menu makes the window as wide as a computer's and everything tiny.
// `zoom` > 1 only then: how many times wider the page is than the phone really is.
interface PhoneTill {
  phone: boolean;
  zoom: number;
}
function readPhone(): PhoneTill {
  if (typeof window === "undefined") return { phone: false, zoom: 1 };
  const short = Math.min(screen.width, screen.height);
  const small = window.matchMedia("(pointer: coarse)").matches && short > 0 && short < 600;
  if (!small) return { phone: window.innerWidth < 768, zoom: 1 };
  const landscape = window.matchMedia("(orientation: landscape)").matches;
  const ratio = window.innerWidth / (landscape ? Math.max(screen.width, screen.height) : short);
  return { phone: true, zoom: ratio > 1.3 ? ratio : 1 };
}

export function usePhoneTill(): PhoneTill {
  // The page is only ever drawn in the browser (the layout waits for the login), so the first look is already right.
  const [state, setState] = useState(readPhone);
  useEffect(() => {
    const update = () =>
      setState((was) => {
        const next = readPhone();
        return next.phone === was.phone && Math.abs(next.zoom - was.zoom) < 0.01 ? was : next;
      });
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);
  // The whole till is laid out in rem: a larger root size gives «Версия для ПК» its real proportions back.
  useEffect(() => {
    if (!state.phone || state.zoom === 1) return;
    const root = document.documentElement;
    const before = root.style.fontSize;
    root.style.fontSize = `${Math.round(state.zoom * 100)}%`;
    return () => {
      root.style.fontSize = before;
    };
  }, [state.phone, state.zoom]);
  return state;
}

// What of the screen the phone's keyboard leaves. `keyboard` = it is up.
export function useVisibleArea(): { top: number; height: number | null; keyboard: boolean } {
  const [area, setArea] = useState<{ top: number; height: number | null; keyboard: boolean }>({ top: 0, height: null, keyboard: false });
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    // The tallest the screen has been at this width = without the keyboard (some Androids shrink the page itself).
    let width = 0;
    let tallest = 0;
    const update = () => {
      if (vv.scale > 1.05) return;
      if (Math.abs(vv.width - width) > 1) {
        width = vv.width;
        tallest = 0;
      }
      tallest = Math.max(tallest, vv.height);
      setArea({ top: vv.offsetTop, height: vv.height, keyboard: vv.height < tallest * 0.8 });
    };
    update();
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    return () => {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
    };
  }, []);
  return area;
}
