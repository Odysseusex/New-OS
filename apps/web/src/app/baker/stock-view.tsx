"use client";

import { ArrowLeft } from "lucide-react";
import type { BakerStockDto, BakerStockItemDto } from "@bakery-os/shared";
import { UNIT_LABELS_RU, Unit } from "@bakery-os/shared";
import { formatQuantity } from "@/lib/format";

// «Сейчас в холодильнике» / «Морозильник» (owner, 16.12.2026): what lies there by the books right now, whatever the
// day — the fridge sheet belongs to its evening, the stock stays. Read-only.
export function StockView({ stock, title, onBack }: { stock: BakerStockDto; title: string; onBack: () => void }) {
  const groups = new Map<string, BakerStockItemDto[]>();
  for (const item of stock.items) {
    const key = item.categoryName ?? "Без категории";
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  const pieces = (items: BakerStockItemDto[]) => items.filter((i) => i.unit === Unit.PCS).reduce((s, i) => s + i.quantity, 0);

  return (
    <main className="mx-auto w-full max-w-xl pb-10">
      <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-border bg-background px-3 py-3">
        <button type="button" onClick={onBack} aria-label="Назад" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-border bg-surface text-foreground">
          <ArrowLeft className="h-6 w-6" strokeWidth={1.75} />
        </button>
        <div className="min-w-0">
          <h1 className="truncate text-xl font-semibold text-foreground">{title}</h1>
          <p className="truncate text-base text-muted">{stock.locationName} · по учёту сейчас</p>
        </div>
      </header>
      <div className="px-4 pt-4">
        <div className="mb-5 flex items-baseline justify-between rounded-2xl border border-border bg-surface px-4 py-4 shadow-card">
          <span className="text-lg font-semibold text-foreground">Всего</span>
          <span className="text-2xl font-semibold text-foreground">
            {formatQuantity(stock.pieces)} шт
            <span className="ml-2 text-base font-normal text-muted">· позиций {stock.items.length}</span>
          </span>
        </div>
        {stock.items.length === 0 && <p className="py-10 text-center text-lg text-muted">Пусто</p>}
        {Array.from(groups.entries()).map(([name, items]) => (
          <section key={name} className="mb-5">
            <h2 className="mb-2 flex justify-between text-base font-semibold text-muted">
              <span>{name}</span>
              {pieces(items) > 0 && <span>{formatQuantity(pieces(items))} шт</span>}
            </h2>
            <ul className="overflow-hidden rounded-2xl border border-border bg-surface">
              {items.map((i) => (
                <li key={i.productId} className="flex items-center gap-3 border-b border-border px-4 py-3 last:border-b-0">
                  <span className="min-w-0 flex-1 text-lg leading-snug text-foreground">{i.productName}</span>
                  <span className="shrink-0 text-lg font-semibold text-foreground">
                    {formatQuantity(i.quantity)} {UNIT_LABELS_RU[i.unit]}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </main>
  );
}
