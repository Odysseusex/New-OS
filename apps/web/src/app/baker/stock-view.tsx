"use client";

import { useMemo, useRef, useState } from "react";
import { ArrowLeft, PackageOpen } from "lucide-react";
import type { BakerStockDto, BakerStockItemDto } from "@bakery-os/shared";
import { UNIT_LABELS_RU, Unit, bakerSearchMatches, parseBakerQuantity } from "@bakery-os/shared";
import { api, ApiError } from "@/lib/api";
import { formatQuantity } from "@/lib/format";

const newId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

function Header({ title, subtitle, onBack }: { title: string; subtitle: string; onBack: () => void }) {
  return (
    <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-border bg-background px-3 py-3">
      <button type="button" onClick={onBack} aria-label="Назад" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-border bg-surface text-foreground">
        <ArrowLeft className="h-6 w-6" strokeWidth={1.75} />
      </button>
      <div className="min-w-0">
        <h1 className="truncate text-xl font-semibold text-foreground">{title}</h1>
        <p className="truncate text-base text-muted">{subtitle}</p>
      </div>
    </header>
  );
}

const byCategory = (items: BakerStockItemDto[]) => {
  const groups = new Map<string, BakerStockItemDto[]>();
  for (const item of items) {
    const key = item.categoryName ?? "Без категории";
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  return Array.from(groups.entries());
};
const piecesOf = (items: BakerStockItemDto[]) => items.filter((i) => i.unit === Unit.PCS).reduce((s, i) => s + i.quantity, 0);

// «Сейчас в холодильнике» / «Морозильник» (owner, 16.12.2026): what lies there by the books right now, whatever the
// day — the fridge sheet belongs to its evening, the stock stays. Read-only; a storage point offers «Достать в цех».
export function StockView({ stock, title, onBack, onTake }: { stock: BakerStockDto; title: string; onBack: () => void; onTake?: () => void }) {
  return (
    <main className="mx-auto w-full max-w-xl pb-32">
      <Header title={title} subtitle={`${stock.locationName} · по учёту сейчас`} onBack={onBack} />
      <div className="px-4 pt-4">
        <div className="mb-5 flex items-baseline justify-between rounded-2xl border border-border bg-surface px-4 py-4 shadow-card">
          <span className="text-lg font-semibold text-foreground">Всего</span>
          <span className="text-2xl font-semibold text-foreground">
            {formatQuantity(stock.pieces)} шт
            <span className="ml-2 text-base font-normal text-muted">· позиций {stock.items.length}</span>
          </span>
        </div>
        {stock.items.length === 0 && <p className="py-10 text-center text-lg text-muted">Пусто</p>}
        {byCategory(stock.items).map(([name, items]) => (
          <section key={name} className="mb-5">
            <h2 className="mb-2 flex justify-between text-base font-semibold text-muted">
              <span>{name}</span>
              {piecesOf(items) > 0 && <span>{formatQuantity(piecesOf(items))} шт</span>}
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
      {onTake && stock.items.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-background px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
          <button type="button" onClick={onTake} className="mx-auto flex h-16 w-full max-w-xl items-center justify-center gap-3 rounded-2xl bg-accent text-xl font-semibold text-accent-foreground shadow-card active:opacity-90">
            <PackageOpen className="h-6 w-6" strokeWidth={1.75} />
            Достать в цех
          </button>
        </div>
      )}
    </main>
  );
}

// «Достать из морозильника» (owner, 16.12.2026): what is taken out moves to the workshop's books (an ordinary transfer),
// so the note to the shop afterwards does not bake these cakes again.
export function StorageTake({
  stock,
  sourceLocationId,
  onBack,
  onDone,
  onExpired,
}: {
  stock: BakerStockDto;
  sourceLocationId: string;
  onBack: () => void;
  onDone: (text: string) => void;
  onExpired: () => void;
}) {
  const [qty, setQty] = useState<Record<string, string>>({});
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const clientId = useRef(newId());

  const shown = useMemo(() => stock.items.filter((i) => bakerSearchMatches(query, i.productName)), [stock, query]);
  const filled = stock.items.filter((i) => parseBakerQuantity(qty[i.productId]) > 0);
  const over = filled.find((i) => parseBakerQuantity(qty[i.productId]) > i.quantity + 1e-9);
  const pieces = filled.filter((i) => i.unit === Unit.PCS).reduce((s, i) => s + parseBakerQuantity(qty[i.productId]), 0);

  async function submit() {
    setError(null);
    if (filled.length === 0) return setError("Укажите, сколько достали");
    if (over) return setError(`«${over.productName}»: по учёту только ${formatQuantity(over.quantity)} ${UNIT_LABELS_RU[over.unit]}`);
    setBusy(true);
    try {
      const done = await api.baker.storageTake({
        sourceLocationId,
        storageLocationId: stock.locationId,
        clientId: clientId.current,
        lines: filled.map((i) => ({ productId: i.productId, quantity: parseBakerQuantity(qty[i.productId]) })),
      });
      onDone(`Достали из «${done.storageName}» в цех: ${done.pieces > 0 ? `${formatQuantity(done.pieces)} шт` : `позиций ${done.lines.length}`} (перемещение № ${done.number})`);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) onExpired();
      else if (err instanceof ApiError) {
        clientId.current = newId();
        setError(err.message);
      } else setError("Нет связи. Проверьте интернет и нажмите ещё раз — дважды не запишется.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto w-full max-w-xl pb-36">
      <Header title="Достать в цех" subtitle={`Из «${stock.locationName}»`} onBack={onBack} />
      <div className="px-4 pt-4">
        {stock.items.length > 8 && (
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Найти товар" className="mb-4 h-14 w-full rounded-2xl border border-border bg-surface px-4 text-lg text-foreground outline-none focus:border-accent" />
        )}
        {byCategory(shown).map(([name, items]) => (
          <section key={name} className="mb-5">
            <h2 className="mb-2 text-base font-semibold text-muted">{name}</h2>
            <ul className="overflow-hidden rounded-2xl border border-border bg-surface">
              {items.map((i) => {
                const value = qty[i.productId] ?? "";
                const tooMuch = parseBakerQuantity(value) > i.quantity + 1e-9;
                return (
                  <li key={i.productId} className="flex items-center gap-3 border-b border-border px-4 py-3 last:border-b-0">
                    <span className="min-w-0 flex-1">
                      <span className="block text-lg leading-snug text-foreground">{i.productName}</span>
                      <span className={tooMuch ? "block text-sm text-red-700" : "block text-sm text-muted"}>
                        есть {formatQuantity(i.quantity)} {UNIT_LABELS_RU[i.unit]}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setQty((q) => ({ ...q, [i.productId]: formatQuantity(i.quantity) }))}
                      className="h-12 shrink-0 rounded-xl border border-border px-3 text-base text-muted active:bg-surface-muted"
                    >
                      Все
                    </button>
                    <input
                      value={value}
                      onChange={(e) => setQty((q) => ({ ...q, [i.productId]: e.target.value }))}
                      inputMode="decimal"
                      placeholder="0"
                      aria-label={`Сколько достали: ${i.productName}`}
                      className={`h-12 w-20 shrink-0 rounded-xl border bg-background px-3 text-center text-lg font-semibold text-foreground outline-none focus:border-accent ${tooMuch ? "border-red-400" : "border-border"}`}
                    />
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
        {shown.length === 0 && <p className="py-8 text-center text-base text-muted">Ничего не найдено</p>}
      </div>
      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-background px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
        <div className="mx-auto max-w-xl">
          {error && <div className="mb-3 rounded-2xl bg-red-50 px-4 py-3 text-base text-red-700">{error}</div>}
          <button
            type="button"
            disabled={busy || filled.length === 0}
            onClick={submit}
            className="flex h-16 w-full items-center justify-center gap-3 rounded-2xl bg-accent text-xl font-semibold text-accent-foreground shadow-card active:opacity-90 disabled:opacity-50"
          >
            <PackageOpen className="h-6 w-6" strokeWidth={1.75} />
            {busy ? "Переносим…" : filled.length === 0 ? "Укажите количество" : `Достать${pieces > 0 ? `: ${formatQuantity(pieces)} шт` : ""}`}
          </button>
        </div>
      </div>
    </main>
  );
}
