"use client";

import { useEffect, useState } from "react";
import { ArrowLeft, Bell, BellRing } from "lucide-react";
import type { BakerLowStockDto, BakerLowStockItemDto } from "@bakery-os/shared";
import { UNIT_LABELS_RU } from "@bakery-os/shared";
import { formatQuantity } from "@/lib/format";
import { enablePush, pushState, syncPush, type PushState } from "./push";

// «Низкие остатки»: what is at or under its minimum at the workshop (the warehouse is the same place), raw
// materials first. The phone is told once a day per product when notifications are on.
export function LowStock({ low, onBack }: { low: BakerLowStockDto; onBack: () => void }) {
  const [push, setPush] = useState<PushState | null>(null);
  useEffect(() => {
    void syncPush();
    pushState().then(setPush);
  }, []);

  const raw = low.items.filter((i) => i.rawMaterial);
  const goods = low.items.filter((i) => !i.rawMaterial);
  const group = (title: string, items: BakerLowStockItemDto[]) =>
    items.length > 0 && (
      <section className="mb-5">
        <h2 className="mb-2 text-base font-semibold text-muted">
          {title} · {items.length}
        </h2>
        <ul className="overflow-hidden rounded-2xl border border-border bg-surface">
          {items.map((i) => (
            <li key={i.productId} className="flex items-center gap-3 border-b border-border px-4 py-3 last:border-b-0">
              <span className="min-w-0 flex-1 text-lg leading-snug text-foreground">{i.productName}</span>
              <span className="shrink-0 text-right">
                <span className={`block text-lg font-semibold ${i.quantity <= 0 ? "text-red-700" : "text-amber-700"}`}>
                  {i.quantity <= 0 ? "нет" : `${formatQuantity(i.quantity)} ${UNIT_LABELS_RU[i.unit]}`}
                </span>
                <span className="block text-sm text-muted">
                  минимум {formatQuantity(i.minQuantity)} {UNIT_LABELS_RU[i.unit]}
                </span>
              </span>
            </li>
          ))}
        </ul>
      </section>
    );

  return (
    <main className="mx-auto w-full max-w-xl pb-10">
      <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-border bg-background px-3 py-3">
        <button type="button" onClick={onBack} aria-label="Назад" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-border bg-surface text-foreground">
          <ArrowLeft className="h-6 w-6" strokeWidth={1.75} />
        </button>
        <div className="min-w-0">
          <h1 className="truncate text-xl font-semibold text-foreground">Низкие остатки</h1>
          <p className="truncate text-base text-muted">{low.locationName}</p>
        </div>
      </header>
      <div className="px-4 pt-4">
        {push === "off" && (
          <button
            type="button"
            onClick={() => enablePush().then(setPush).catch(() => undefined)}
            className="mb-4 flex h-14 w-full items-center justify-center gap-2 rounded-2xl border border-accent bg-surface text-base font-semibold text-accent"
          >
            <Bell className="h-5 w-5" strokeWidth={1.75} />
            Включить уведомления
          </button>
        )}
        {push === "on" && (
          <p className="mb-4 flex items-center gap-2 text-base text-green-700">
            <BellRing className="h-5 w-5" strokeWidth={1.75} />
            Уведомления включены
          </p>
        )}
        {push === "blocked" && <p className="mb-4 text-base text-muted">Уведомления запрещены в настройках телефона</p>}
        {push === "needs-install" && <p className="mb-4 text-base text-muted">Уведомления придут, когда «Накладные» добавлены на экран телефона</p>}

        {low.items.length === 0 ? <p className="py-10 text-center text-lg text-muted">Всё в норме</p> : null}
        {group("Сырьё и упаковка", raw)}
        {group("Готовая продукция", goods)}
      </div>
    </main>
  );
}
