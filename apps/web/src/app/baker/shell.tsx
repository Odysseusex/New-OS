"use client";

import { useEffect, useState } from "react";

// Which look the bakers' screen wears (owner, 13.12.2026: trying a Notion-like and a Linear-like look beside the
// current one). `?look=notion|linear|classic` picks one on this phone and it is remembered here.
export const BAKER_LOOKS = ["classic", "notion", "linear"] as const;
type Look = (typeof BAKER_LOOKS)[number];
const LOOK_KEY = "baker_look";
const DEFAULT_LOOK: Look = "classic";

export function BakerShell({ fontClass, children }: { fontClass: string; children: React.ReactNode }) {
  const [look, setLook] = useState<Look>(DEFAULT_LOOK);
  useEffect(() => {
    const asked = new URLSearchParams(window.location.search).get("look");
    let next: Look = DEFAULT_LOOK;
    try {
      if (asked && (BAKER_LOOKS as readonly string[]).includes(asked)) localStorage.setItem(LOOK_KEY, asked);
      const kept = localStorage.getItem(LOOK_KEY);
      if (kept && (BAKER_LOOKS as readonly string[]).includes(kept)) next = kept as Look;
    } catch {
      /* no storage: the default look */
    }
    setLook(next);
  }, []);
  return (
    <div data-look={look} className={`bk ${fontClass} min-h-screen min-h-[100dvh] bg-background text-foreground`}>
      {children}
    </div>
  );
}
