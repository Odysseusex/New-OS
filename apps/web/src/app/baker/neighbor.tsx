"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import clsx from "clsx";
import { ArrowLeft, Banknote, CheckCircle2, History, Search, Smartphone, X } from "lucide-react";
import type { BakerCatalogDto, NeighborSalePayment, NeighborSalesDayDto } from "@bakery-os/shared";
import { BakerHistoryKind, DEFECT_SALE_PERCENT, NEIGHBOR_SALE_PAYMENT_LABELS_RU, UNIT_LABELS_RU, bakerRecipientKey, bakerSearchMatches, markdownPrice, parseBakerQuantity } from "@bakery-os/shared";
import { api, ApiError } from "@/lib/api";
import { formatMoney, formatQuantity } from "@/lib/format";
import { BakerHistory } from "./history";

const NO_PRICES = "Цены не загрузились. Проверьте интернет.";

type Line = { productId: string; qty: string };
const timeLabel = (iso: string) => new Date(iso).toLocaleTimeString("ru-RU", { timeZone: "Asia/Almaty", hour: "2-digit", minute: "2-digit" });
const newId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

// The price lists a baker may charge: the base price, or a point's list. Points sharing one list
// («Цены: как на точке …») are one button.
function priceChoices(catalog: BakerCatalogDto) {
  const seen = new Map<string, { id: string; names: string[] }>();
  for (const r of catalog.recipients) {
    if (r.kind !== "location") continue;
    const list = catalog.prices[bakerRecipientKey("location", r.id)];
    if (!list || Object.keys(list).length === 0) continue;
    const key = JSON.stringify(Object.entries(list).sort());
    const found = seen.get(key);
    if (found) found.names.push(r.name);
    else seen.set(key, { id: r.id, names: [r.name] });
  }
  const lists = Array.from(seen.values());
  return lists.map((l) => ({ id: l.id, label: lists.length === 1 ? "Цена точки" : `Как на «${l.names[0]}»${l.names.length > 1 ? ` и ещё ${l.names.length - 1}` : ""}` }));
}

// «Продажа соседу»: the workshop sells to the people around it, paid on the spot. The price is the
// program's; the sale is recorded at once (what the workshop lacks is baked on paper first).
// `defect` = «Продажа брака»: the same screen with one price, half of the shop's.
export function NeighborSale({ catalog, defect = false, onBack, onDone, onExpired }: { catalog: BakerCatalogDto; defect?: boolean; onBack: () => void; onDone: (text: string) => void; onExpired: () => void }) {
  const productById = useMemo(() => new Map(catalog.products.map((p) => [p.id, p])), [catalog]);
  const choices = useMemo(() => priceChoices(catalog), [catalog]);
  const [priceId, setPriceId] = useState<string | null>(null);
  const [payment, setPayment] = useState<NeighborSalePayment | null>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [day, setDay] = useState<NeighborSalesDayDto | null>(null);
  // The shop's full prices, for «Продажа брака» only.
  const [shopPrices, setShopPrices] = useState<Record<string, number> | null>(null);
  // Earlier days, laid over this screen: what is typed here stays.
  const [history, setHistory] = useState(false);
  // One id per sale being made: pressing again after a lost answer makes no second sale.
  const clientId = useRef(newId());
  const qtyRefs = useRef(new Map<string, HTMLInputElement>());

  useEffect(() => {
    api.baker
      .neighborSales(undefined, catalog.sourceLocationId, defect)
      .then(setDay)
      .catch(() => undefined);
  }, [catalog.sourceLocationId, defect]);

  const loadPrices = useCallback(() => {
    if (!defect) return;
    setError(null);
    api.baker
      .salaryInfo()
      .then((info) => setShopPrices(info.prices))
      .catch(() => setError(NO_PRICES));
  }, [defect]);
  useEffect(loadPrices, [loadPrices]);

  const special = priceId ? catalog.prices[bakerRecipientKey("location", priceId)] : undefined;
  const fullPriceOf = (productId: string) => (defect ? shopPrices : special)?.[productId] ?? productById.get(productId)?.price ?? 0;
  const priceOf = (productId: string) => (defect ? markdownPrice(fullPriceOf(productId), DEFECT_SALE_PERCENT) : fullPriceOf(productId));
  const matches = useMemo(() => (query.trim() ? catalog.products.filter((p) => bakerSearchMatches(query, p.name, p.sku)).slice(0, 30) : []), [query, catalog]);
  const filled = lines.filter((l) => parseBakerQuantity(l.qty) > 0);
  const total = filled.reduce((s, l) => s + Math.round(parseBakerQuantity(l.qty) * priceOf(l.productId) * 100) / 100, 0);

  function add(productId: string) {
    setQuery("");
    setLines((cur) => (cur.some((l) => l.productId === productId) ? cur : [...cur, { productId, qty: "" }]));
    window.setTimeout(() => qtyRefs.current.get(productId)?.focus(), 50);
  }

  async function sell() {
    setError(null);
    if (filled.length === 0) return setError("Добавьте товар и количество");
    if (!payment) return setError("Выберите, как заплатили: наличные или Kaspi");
    setBusy(true);
    try {
      const sale = await api.baker.sellToNeighbor({
        sourceLocationId: catalog.sourceLocationId,
        priceLocationId: priceId,
        defect,
        payment,
        clientId: clientId.current,
        lines: filled.map((l) => ({ productId: l.productId, quantity: parseBakerQuantity(l.qty) })),
      });
      clientId.current = newId();
      onDone(`${defect ? "Продажа брака" : "Продажа соседу"} записана: ${formatMoney(sale.total)}, ${sale.payment === "CASH" ? "наличные" : "Kaspi"}`);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) onExpired();
      // A refusal is final for this content; anything else may be resent with the same id.
      else if (err instanceof ApiError) {
        clientId.current = newId();
        setError(err.message);
      } else setError("Нет связи. Проверьте интернет и нажмите «Продать» ещё раз — дважды не запишется.");
    } finally {
      setBusy(false);
    }
  }

  if (history) return <BakerHistory catalog={catalog} kind={defect ? BakerHistoryKind.DEFECT : BakerHistoryKind.NEIGHBOR} onBack={() => setHistory(false)} onExpired={onExpired} />;

  // A spoiled loaf shows what it cost and what is paid for it.
  const priceText = (productId: string) =>
    defect ? (
      shopPrices ? (
        <>
          <s className="mr-1.5 opacity-70">{formatMoney(fullPriceOf(productId))}</s>
          <span className="font-semibold text-foreground">{formatMoney(priceOf(productId))}</span>
        </>
      ) : (
        "…"
      )
    ) : (
      formatMoney(priceOf(productId))
    );
  const chip = (active: boolean) =>
    clsx("flex h-14 flex-1 items-center justify-center gap-2 rounded-2xl border px-3 text-base font-semibold", active ? "border-accent bg-accent text-accent-foreground" : "border-border bg-surface text-foreground");

  return (
    <main className="mx-auto flex min-h-screen min-h-[100dvh] w-full max-w-xl flex-col">
      <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-border bg-background px-3 py-3">
        <button type="button" onClick={onBack} aria-label="Назад" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-border bg-surface text-foreground">
          <ArrowLeft className="h-6 w-6" strokeWidth={1.75} />
        </button>
        <div className="min-w-0">
          <h1 className="truncate text-xl font-semibold text-foreground">{defect ? "Продажа брака" : "Продажа соседу"}</h1>
          <p className="truncate text-base text-muted">{defect ? `−${DEFECT_SALE_PERCENT}% · оплата сразу` : `${catalog.sourceLocationName} · оплата сразу`}</p>
        </div>
        <button type="button" onClick={() => setHistory(true)} className="ml-auto flex h-12 shrink-0 items-center gap-2 rounded-2xl border border-border bg-surface px-3 text-base font-medium text-foreground active:bg-surface-muted">
          <History className="h-5 w-5" strokeWidth={1.75} />
          История
        </button>
      </header>

      <div className="flex-1 px-4 pb-44 pt-4">
        {!defect && (
          <>
            <p className="mb-2 text-base font-medium text-foreground">Цена</p>
            <div className="mb-4 flex flex-wrap gap-2">
              <button type="button" onClick={() => setPriceId(null)} className={chip(priceId === null)}>
                Базовая
              </button>
              {choices.map((c) => (
                <button key={c.id} type="button" onClick={() => setPriceId(c.id)} className={chip(priceId === c.id)}>
                  {c.label}
                </button>
              ))}
            </div>
          </>
        )}

        <div className="relative mb-3">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-6 w-6 -translate-y-1/2 text-muted" strokeWidth={1.75} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Найти товар"
            enterKeyHint="search"
            autoComplete="off"
            className="h-14 w-full rounded-2xl border border-border bg-surface pl-12 pr-12 text-lg text-foreground outline-none focus:border-accent"
          />
          {query && (
            <button type="button" onClick={() => setQuery("")} aria-label="Очистить" className="absolute right-1 top-1/2 flex h-12 w-12 -translate-y-1/2 items-center justify-center text-muted">
              <X className="h-6 w-6" strokeWidth={1.75} />
            </button>
          )}
        </div>
        {query.trim() && (
          <div className="mb-4 overflow-hidden rounded-2xl border border-border bg-surface">
            {matches.length === 0 ? (
              <p className="px-4 py-4 text-base text-muted">Такого товара нет в программе</p>
            ) : (
              matches.map((p) => (
                <button key={p.id} type="button" onClick={() => add(p.id)} className="flex min-h-[3.5rem] w-full items-center gap-3 border-b border-border px-4 py-2 text-left last:border-b-0 active:bg-surface-muted">
                  <span className="flex-1 text-lg text-foreground">{p.name}</span>
                  <span className="shrink-0 text-base text-muted">{priceText(p.id)}</span>
                  {lines.some((l) => l.productId === p.id) && <CheckCircle2 className="h-5 w-5 shrink-0 text-green-600" strokeWidth={1.75} />}
                </button>
              ))
            )}
          </div>
        )}

        {error && <p className="mb-3 rounded-2xl bg-red-50 px-4 py-3 text-base text-red-700">{error}</p>}
        {error === NO_PRICES && (
          <button type="button" onClick={loadPrices} className="mb-3 h-12 w-full rounded-2xl border border-accent text-base font-semibold text-accent">
            Повторить
          </button>
        )}

        {lines.length === 0 && !query.trim() ? (
          <p className="py-6 text-center text-base text-muted">Найдите товар по названию и укажите количество</p>
        ) : (
          <ul className="space-y-2">
            {lines.map((l) => {
              const p = productById.get(l.productId);
              const q = parseBakerQuantity(l.qty);
              const price = priceOf(l.productId);
              return (
                <li key={l.productId} className="rounded-2xl border border-border bg-surface px-4 py-3">
                  <div className="mb-2 flex items-start gap-2">
                    <span className="flex-1 text-lg font-medium leading-snug text-foreground">{p?.name}</span>
                    <button type="button" onClick={() => setLines((cur) => cur.filter((x) => x.productId !== l.productId))} aria-label="Убрать" className="-mr-2 -mt-1 flex h-11 w-11 shrink-0 items-center justify-center text-muted">
                      <X className="h-6 w-6" strokeWidth={1.75} />
                    </button>
                  </div>
                  <div className="flex items-center gap-3">
                    <input
                      ref={(el) => {
                        if (el) qtyRefs.current.set(l.productId, el);
                        else qtyRefs.current.delete(l.productId);
                      }}
                      value={l.qty}
                      onChange={(e) => {
                        const v = e.target.value.replace(/[^\d.,]/g, "");
                        setLines((cur) => cur.map((x) => (x.productId === l.productId ? { ...x, qty: v } : x)));
                      }}
                      onFocus={(e) => e.target.select()}
                      inputMode="decimal"
                      enterKeyHint="done"
                      placeholder="0"
                      aria-label={`Количество: ${p?.name ?? ""}`}
                      className="h-14 w-28 rounded-xl border border-border bg-surface text-center text-2xl font-semibold text-foreground outline-none focus:border-accent"
                    />
                    <span className="text-base text-muted">{p ? UNIT_LABELS_RU[p.unit] : ""}</span>
                    <span className="ml-auto text-right">
                      <span className="block text-base text-muted">× {priceText(l.productId)}</span>
                      <span className="block text-lg font-semibold text-foreground">{formatMoney(Math.round(q * price * 100) / 100)}</span>
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        <p className="mb-2 mt-6 text-base font-medium text-foreground">Как заплатили</p>
        <div className="mb-6 flex gap-2">
          <button type="button" onClick={() => setPayment("CASH")} className={chip(payment === "CASH")}>
            <Banknote className="h-6 w-6" strokeWidth={1.75} />
            Наличные
          </button>
          <button type="button" onClick={() => setPayment("KASPI")} className={chip(payment === "KASPI")}>
            <Smartphone className="h-6 w-6" strokeWidth={1.75} />
            Kaspi
          </button>
        </div>

        {day && day.sales.length > 0 && (
          <section className="rounded-2xl border border-border bg-surface px-4 py-3">
            <h2 className="mb-1 text-lg font-semibold text-foreground">{defect ? "Сегодня продано брака" : "Сегодня продано соседям"}</h2>
            <p className="mb-2 text-base text-muted">
              {formatMoney(day.total)} · наличные {formatMoney(day.cash)} · Kaspi {formatMoney(day.kaspi)}
            </p>
            <ul className="divide-y divide-border">
              {day.sales.map((s) => (
                <li key={s.id} className="py-2 text-base">
                  <div className="flex justify-between gap-3">
                    <span className="text-foreground">
                      {timeLabel(s.at)} · {NEIGHBOR_SALE_PAYMENT_LABELS_RU[s.payment]}
                    </span>
                    <span className="font-semibold text-foreground">{formatMoney(s.total)}</span>
                  </div>
                  <p className="text-sm text-muted">
                    {s.lines.map((l) => `${l.productName} ${formatQuantity(l.quantity)}`).join(", ")}
                    {` · ${s.createdByName}`}
                  </p>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      <footer className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-surface px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
        <div className="mx-auto flex w-full max-w-xl items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-base text-muted">Позиций: {filled.length}</p>
            <p className="truncate text-2xl font-semibold text-foreground">{formatMoney(total)}</p>
          </div>
          <button type="button" onClick={sell} disabled={busy || (defect && !shopPrices)} className="h-16 shrink-0 rounded-2xl bg-accent px-8 text-xl font-semibold text-accent-foreground disabled:opacity-40">
            {busy ? "Записываем…" : "Продать"}
          </button>
        </div>
      </footer>
    </main>
  );
}
