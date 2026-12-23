"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import clsx from "clsx";
import { ArrowLeft, CheckCircle2, ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import type { BakerCatalogDto, BakerSalaryInfoDto, BakerWriteOffProductDto, BakerWriteOffsDayDto } from "@bakery-os/shared";
import { BAKER_WRITE_OFF_REASONS, BAKER_WRITE_OFF_REASON_LABELS_RU, PRODUCT_TYPE_LABELS_RU, ProductType, UNIT_LABELS_RU, WriteOffReason, bakerSearchMatches, normalizeSalaryName, parseBakerQuantity } from "@bakery-os/shared";
import { api, ApiError } from "@/lib/api";
import { formatMoney, formatQuantity } from "@/lib/format";

type Line = { productId: string; qty: string };
const timeLabel = (iso: string) => new Date(iso).toLocaleTimeString("ru-RU", { timeZone: "Asia/Almaty", hour: "2-digit", minute: "2-digit" });
const dayLabel = (key: string) => {
  const [y, m, d] = key.split("-");
  return `${d}.${m}.${y}`;
};
// A day key moved by whole days (keys are Almaty dates, so plain UTC arithmetic is exact).
const shiftDay = (key: string, by: number) => {
  const d = new Date(`${key}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + by);
  return d.toISOString().slice(0, 10);
};
const newId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

// «Списание» from the bakers' phone: spoiled / defective goods written off at the workshop. With `salary`:
// «Под зарплату» — goods an employee takes against their salary; who took them (first name + surname, names used
// before are offered) is typed until employees are in the program; the sum is at the shop's price.
export function BakerWriteOff({ catalog, salary = false, onBack, onDone, onExpired }: { catalog: BakerCatalogDto; salary?: boolean; onBack: () => void; onDone: (text: string) => void; onExpired: () => void }) {
  // «Списание» offers every stocked product of the workshop (raw materials too); «Под зарплату» only the bakers' goods.
  const [all, setAll] = useState<BakerWriteOffProductDto[] | null>(null);
  const [salaryInfo, setSalaryInfo] = useState<BakerSalaryInfoDto | null>(null);
  const prices = useMemo(
    () => (salary && salaryInfo ? new Map(Object.entries(salaryInfo.prices)) : new Map(catalog.products.map((p) => [p.id, p.price]))),
    [catalog, salary, salaryInfo],
  );
  const products = useMemo(
    () =>
      salary || !all
        ? catalog.products.map((p) => ({ id: p.id, name: p.name, sku: p.sku, unit: p.unit, type: ProductType.FINISHED_GOOD, onHand: null as number | null, fromRecipe: false }))
        : all.map((p) => ({ ...p, onHand: p.fromRecipe ? null : (p.onHand as number | null), fromRecipe: p.fromRecipe === true })),
    [salary, all, catalog],
  );
  const productById = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const [reason, setReason] = useState<WriteOffReason | null>(salary ? WriteOffReason.SALARY : null);
  const [comment, setComment] = useState("");
  const [lines, setLines] = useState<Line[]>([]);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [day, setDay] = useState<BakerWriteOffsDayDto | null>(null);
  // Earlier days (owner, 22.12.2026): null = today; a baker sees their own, the day roles everyone's.
  const [listDay, setListDay] = useState<string | null>(null);
  const [today, setToday] = useState<string | null>(null);
  const [dayError, setDayError] = useState<string | null>(null);
  const clientId = useRef(newId());
  const qtyRefs = useRef(new Map<string, HTMLInputElement>());

  useEffect(() => {
    let live = true;
    setDayError(null);
    api.baker
      .writeOffs(listDay ?? undefined, catalog.sourceLocationId)
      .then((d) => {
        if (!live) return;
        setDay(d);
        if (!listDay) setToday(d.day);
      })
      .catch((err) => live && (setDay(null), setDayError(err instanceof ApiError ? err.message : "Не удалось загрузить — проверьте интернет")));
    return () => {
      live = false;
    };
  }, [catalog.sourceLocationId, listDay]);

  useEffect(() => {
    if (!salary) return;
    api.baker
      .salaryInfo()
      .then(setSalaryInfo)
      .catch(() => undefined);
  }, [salary]);

  useEffect(() => {
    if (salary) return;
    api.baker
      .writeOffProducts(catalog.sourceLocationId)
      .then(setAll)
      .catch(() => undefined);
  }, [salary, catalog.sourceLocationId]);

  const matches = useMemo(() => (query.trim() ? products.filter((p) => bakerSearchMatches(query, p.name, p.sku)).slice(0, 30) : []), [query, products]);
  const filled = lines.filter((l) => parseBakerQuantity(l.qty) > 0);
  const total = filled.reduce((s, l) => s + Math.round(parseBakerQuantity(l.qty) * (prices.get(l.productId) ?? 0) * 100) / 100, 0);
  const shown = (day?.writeOffs ?? []).filter((w) => (w.reason === WriteOffReason.SALARY) === salary);
  const salaryName = salary ? normalizeSalaryName(comment) : null;
  // Names used before: matching every typed word, or the latest ones while nothing is typed.
  const nameHints = useMemo(() => {
    if (!salary || !salaryInfo) return [];
    const words = comment.toLocaleLowerCase("ru").split(/\s+/).filter(Boolean);
    const hits = salaryInfo.names.filter((n) => words.every((w) => n.toLocaleLowerCase("ru").includes(w)));
    return hits.filter((n) => n !== salaryName).slice(0, 6);
  }, [salary, salaryInfo, comment, salaryName]);

  function add(productId: string) {
    setQuery("");
    setLines((cur) => (cur.some((l) => l.productId === productId) ? cur : [...cur, { productId, qty: "" }]));
    window.setTimeout(() => qtyRefs.current.get(productId)?.focus(), 50);
  }

  async function save() {
    setError(null);
    if (filled.length === 0) return setError("Добавьте товар и количество");
    if (!reason) return setError("Выберите причину");
    if (reason === WriteOffReason.OTHER && !comment.trim()) return setError("Напишите, почему списываете");
    if (salary && !salaryName) return setError("Впишите имя и фамилию сотрудника");
    setBusy(true);
    try {
      await api.baker.writeOff({
        sourceLocationId: catalog.sourceLocationId,
        reason,
        comment: (salaryName ?? comment.trim()) || undefined,
        clientId: clientId.current,
        lines: filled.map((l) => ({ productId: l.productId, quantity: parseBakerQuantity(l.qty) })),
      });
      clientId.current = newId();
      onDone(salary ? `Под зарплату записано: ${salaryName}, ${formatMoney(total)}` : `Списание записано: позиций ${filled.length}, ${BAKER_WRITE_OFF_REASON_LABELS_RU[reason]?.toLowerCase()}`);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) onExpired();
      else if (err instanceof ApiError) {
        clientId.current = newId();
        setError(err.message);
      } else setError("Нет связи. Проверьте интернет и нажмите «Списать» ещё раз — дважды не запишется.");
    } finally {
      setBusy(false);
    }
  }

  const chip = (active: boolean) =>
    clsx("flex h-14 items-center justify-center rounded-2xl border px-4 text-base font-semibold", active ? "border-accent bg-accent text-accent-foreground" : "border-border bg-surface text-foreground");

  return (
    <main className="mx-auto flex min-h-screen min-h-[100dvh] w-full max-w-xl flex-col">
      <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-border bg-background px-3 py-3">
        <button type="button" onClick={onBack} aria-label="Назад" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-border bg-surface text-foreground">
          <ArrowLeft className="h-6 w-6" strokeWidth={1.75} />
        </button>
        <div className="min-w-0">
          <h1 className="truncate text-xl font-semibold text-foreground">{salary ? "Под зарплату" : "Списание"}</h1>
          <p className="truncate text-base text-muted">{catalog.sourceLocationName}</p>
        </div>
      </header>

      <div className="flex-1 px-4 pb-36 pt-4">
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
                  <span className="min-w-0 flex-1">
                    <span className="block text-lg leading-snug text-foreground">{p.name}</span>
                    {p.fromRecipe ? (
                      <span className="block text-sm text-muted">Полуфабрикат · спишется сырьё по техкарте</span>
                    ) : (
                      p.onHand !== null && (
                        <span className="block text-sm text-muted">
                          {p.type !== ProductType.FINISHED_GOOD ? `${PRODUCT_TYPE_LABELS_RU[p.type]} · ` : ""}в цехе {formatQuantity(p.onHand)} {UNIT_LABELS_RU[p.unit]}
                        </span>
                      )
                    )}
                  </span>
                  {lines.some((l) => l.productId === p.id) && <CheckCircle2 className="h-5 w-5 shrink-0 text-green-600" strokeWidth={1.75} />}
                </button>
              ))
            )}
          </div>
        )}

        {lines.length === 0 && !query.trim() ? (
          <p className="py-6 text-center text-base text-muted">Найдите товар по названию и укажите количество</p>
        ) : (
          <ul className="space-y-2">
            {lines.map((l) => {
              const p = productById.get(l.productId);
              return (
                <li key={l.productId} className="flex items-center gap-3 rounded-2xl border border-border bg-surface px-4 py-3">
                  <span className="min-w-0 flex-1">
                    <span className="block text-lg font-medium leading-snug text-foreground">{p?.name}</span>
                    {salary ? (
                      prices.has(l.productId) && <span className="block text-sm text-muted">по {formatMoney(prices.get(l.productId) ?? 0)}</span>
                    ) : p?.fromRecipe ? (
                      <span className="block text-sm text-muted">спишется сырьё по техкарте</span>
                    ) : (
                      p &&
                      p.onHand !== null && (
                        <span className="block text-sm text-muted">
                          в цехе {formatQuantity(p.onHand)} {UNIT_LABELS_RU[p.unit]}
                        </span>
                      )
                    )}
                  </span>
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
                    className="h-14 w-24 rounded-xl border border-border bg-surface text-center text-2xl font-semibold text-foreground outline-none focus:border-accent"
                  />
                  <span className="w-8 text-base text-muted">{p ? UNIT_LABELS_RU[p.unit] : ""}</span>
                  <button type="button" onClick={() => setLines((cur) => cur.filter((x) => x.productId !== l.productId))} aria-label="Убрать" className="-mr-2 flex h-11 w-11 shrink-0 items-center justify-center text-muted">
                    <X className="h-6 w-6" strokeWidth={1.75} />
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        {salary && lines.length > 0 && salaryInfo?.priceLocationName && <p className="mt-2 text-sm text-muted">Цены: {salaryInfo.priceLocationName}</p>}
        {salary ? (
          <p className="mb-2 mt-6 text-base font-medium text-foreground">Кто взял</p>
        ) : (
          <>
            <p className="mb-2 mt-6 text-base font-medium text-foreground">Причина</p>
            <div className="mb-3 grid grid-cols-2 gap-2">
              {BAKER_WRITE_OFF_REASONS.map((r) => (
                <button key={r} type="button" onClick={() => setReason(r)} className={chip(reason === r)}>
                  {BAKER_WRITE_OFF_REASON_LABELS_RU[r]}
                </button>
              ))}
            </div>
          </>
        )}
        <input
          value={comment}
          onChange={(e) => setComment(e.target.value.slice(0, 200))}
          placeholder={salary ? "Имя и фамилия" : reason === WriteOffReason.OTHER ? "Почему списываете" : "Комментарий (необязательно)"}
          autoComplete="off"
          autoCapitalize={salary ? "words" : undefined}
          className="mb-3 h-14 w-full rounded-2xl border border-border bg-surface px-4 text-lg text-foreground outline-none focus:border-accent"
        />
        {nameHints.length > 0 && (
          <div className="-mt-1 mb-3 flex flex-wrap gap-2">
            {nameHints.map((n) => (
              <button key={n} type="button" onClick={() => setComment(n)} className="h-11 rounded-full border border-border bg-surface px-4 text-base text-foreground active:bg-surface-muted">
                {n}
              </button>
            ))}
          </div>
        )}
        {error && <p className="mb-3 rounded-2xl bg-red-50 px-4 py-3 text-base text-red-700">{error}</p>}

        {today && (
          <section className="mt-3 rounded-2xl border border-border bg-surface px-4 py-3">
            <h2 className="mb-2 text-lg font-semibold text-foreground">
              {salary ? "Под зарплату" : "Списано"} {listDay ? `за ${dayLabel(listDay)}` : "сегодня"}
            </h2>
            <div className="mb-2 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setListDay(shiftDay(listDay ?? today, -1))}
                aria-label="Предыдущий день"
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-border bg-surface text-foreground active:bg-surface-muted"
              >
                <ChevronLeft className="h-6 w-6" strokeWidth={1.75} />
              </button>
              <input
                type="date"
                value={listDay ?? today}
                max={today}
                onChange={(e) => {
                  const v = e.target.value;
                  if (v) setListDay(v >= today ? null : v);
                }}
                aria-label="День"
                className="h-12 min-w-0 flex-1 rounded-2xl border border-border bg-surface px-3 text-center text-lg text-foreground"
              />
              <button
                type="button"
                disabled={!listDay}
                onClick={() => listDay && setListDay(shiftDay(listDay, 1) >= today ? null : shiftDay(listDay, 1))}
                aria-label="Следующий день"
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-border bg-surface text-foreground active:bg-surface-muted disabled:opacity-30"
              >
                <ChevronRight className="h-6 w-6" strokeWidth={1.75} />
              </button>
            </div>
            {dayError ? (
              <p className="py-2 text-base text-red-700">{dayError}</p>
            ) : shown.length === 0 ? (
              <p className="py-2 text-base text-muted">{day ? "Ничего не записано" : "Загрузка…"}</p>
            ) : (
              <>
                <ul className="divide-y divide-border">
                  {shown.map((w) => (
                    <li key={w.key} className="py-2 text-base">
                      <p className="flex justify-between gap-3 text-foreground">
                        <span>
                          {timeLabel(w.at)} · {salary ? w.comment : `${BAKER_WRITE_OFF_REASON_LABELS_RU[w.reason] ?? "Списание"}${w.comment ? ` · ${w.comment}` : ""}`}
                        </span>
                        {salary && <span className="shrink-0 font-semibold">{formatMoney(w.total)}</span>}
                      </p>
                      <p className="text-sm text-muted">
                        {w.lines.map((l) => `${l.productName} ${formatQuantity(l.quantity)} ${UNIT_LABELS_RU[l.unit]}`).join(", ")}
                        {catalog.seesAll ? ` · ${w.createdByName}` : ""}
                      </p>
                    </li>
                  ))}
                </ul>
                {salary && shown.length > 1 && (
                  <p className="flex justify-between border-t border-border pt-2 text-base font-semibold text-foreground">
                    <span>Итого</span>
                    <span>{formatMoney(shown.reduce((sum, w) => Math.round((sum + w.total) * 100) / 100, 0))}</span>
                  </p>
                )}
              </>
            )}
          </section>
        )}
      </div>

      <footer className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-surface px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
        <div className="mx-auto flex w-full max-w-xl items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-base text-muted">Позиций: {filled.length}</p>
            {salary && <p className="truncate text-2xl font-semibold text-foreground">{formatMoney(total)}</p>}
          </div>
          <button type="button" onClick={save} disabled={busy} className="h-16 shrink-0 rounded-2xl bg-accent px-8 text-xl font-semibold text-accent-foreground disabled:opacity-40">
            {busy ? "Записываем…" : salary ? "Записать" : "Списать"}
          </button>
        </div>
      </footer>
    </main>
  );
}
