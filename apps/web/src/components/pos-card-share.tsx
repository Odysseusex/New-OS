"use client";

import { useEffect, useState } from "react";
import type { TillCardShareDto } from "@bakery-os/shared";
import { api } from "@/lib/api";

// «Бонусная карта сегодня» at the top of the till's check (owner, 08.12.2026): how many of today's checks at this point
// went through the bonus programme, against the goal. Counts only — no money. Re-read after every sale and every two
// minutes while the screen is visible (a hidden tab asks nothing — the free database sleeps).
const REFRESH_MS = 120_000;

const pct = (withCard: number, checks: number) => (checks > 0 ? Math.round((withCard / checks) * 100) : 0);

export function PosCardShare({ locationId, reloadKey }: { locationId: string; reloadKey: unknown }) {
  const [data, setData] = useState<TillCardShareDto | null>(null);

  useEffect(() => {
    if (!locationId) return;
    let alive = true;
    const load = () => {
      if (document.visibilityState !== "visible") return;
      api.sales
        .tillCardShare(locationId)
        .then((d) => alive && setData(d))
        .catch(() => undefined);
    };
    load();
    const timer = window.setInterval(load, REFRESH_MS);
    document.addEventListener("visibilitychange", load);
    return () => {
      alive = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", load);
    };
  }, [locationId, reloadKey]);

  if (!data) return null;
  const { today, yesterday, goalPercent } = data;
  const share = pct(today.withCard, today.checks);
  const reached = today.checks > 0 && share >= goalPercent;
  const tone = reached ? "good" : share >= goalPercent - 20 ? "close" : "low";
  const fill = { good: "#3f9b6b", close: "#d79a3a", low: "#c8644f" }[tone];
  const soft = { good: "#e9f5ee", close: "#fbf1e1", low: "#f9e9e5" }[tone];
  // How many of the next checks must carry a card to reach the goal (all of them, at the current count).
  const toGoal = reached ? 0 : Math.max(1, Math.ceil((goalPercent * today.checks - 100 * today.withCard) / (100 - goalPercent)));

  return (
    <div className="border-b border-border px-5 py-3" style={{ background: soft }}>
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-xs font-semibold text-foreground">Чеки с бонусной картой</span>
        <span className="text-xl font-bold leading-none tabular-nums" style={{ color: fill }}>
          {today.checks > 0 ? `${share}%` : "—"}
        </span>
      </div>
      <div className="relative mt-2 h-2.5 overflow-hidden rounded-full bg-white/80">
        <div className="h-full rounded-full transition-[width] duration-700" style={{ width: `${share}%`, background: fill }} />
        <div className="absolute inset-y-0 w-0.5" style={{ left: `${goalPercent}%`, backgroundColor: "rgba(31,23,18,0.55)" }} />
      </div>
      <div className="mt-1.5 flex items-center justify-between gap-3 text-[11px] text-muted tabular-nums">
        <span>
          {today.withCard} из {today.checks} · цель {goalPercent}%
        </span>
        <span className="font-medium" style={{ color: reached ? fill : undefined }}>
          {today.checks === 0
            ? yesterday.checks > 0
              ? `вчера ${pct(yesterday.withCard, yesterday.checks)}%`
              : ""
            : reached
              ? "Цель дня выполнена!"
              : `до цели: ещё ${toGoal} с картой`}
        </span>
      </div>
    </div>
  );
}
