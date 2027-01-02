"use client";

import { useEffect, useState } from "react";
import { Bell, BellRing } from "lucide-react";
import { enablePush, pushState, syncPush, type PushState } from "./push";

// «Включить уведомления» and where they stand on this phone. `quiet` = only while they can be switched on.
export function PushOffer({ quiet = false }: { quiet?: boolean }) {
  const [push, setPush] = useState<PushState | null>(null);
  useEffect(() => {
    void syncPush();
    pushState().then(setPush);
  }, []);
  if (push === "off") {
    return (
      <button
        type="button"
        onClick={() => enablePush().then(setPush).catch(() => undefined)}
        className="mb-4 flex h-14 w-full items-center justify-center gap-2 rounded-2xl border border-accent bg-surface text-base font-semibold text-accent"
      >
        <Bell className="h-5 w-5" strokeWidth={1.75} />
        Включить уведомления
      </button>
    );
  }
  if (quiet) return null;
  if (push === "on") {
    return (
      <p className="mb-4 flex items-center gap-2 text-base text-green-700">
        <BellRing className="h-5 w-5" strokeWidth={1.75} />
        Уведомления включены
      </p>
    );
  }
  if (push === "blocked") return <p className="mb-4 text-base text-muted">Уведомления запрещены в настройках телефона</p>;
  if (push === "needs-install") return <p className="mb-4 text-base text-muted">Уведомления придут, когда «Накладные» добавлены на экран телефона</p>;
  return null;
}
