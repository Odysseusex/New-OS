"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import clsx from "clsx";
import {
  Banknote,
  Camera,
  CheckCircle2,
  ChevronDown,
  CreditCard,
  Gift,
  History,
  Minus,
  MoreHorizontal,
  PauseCircle,
  Plus,
  Printer,
  Search,
  Split,
  Trash2,
  UserRound,
  X,
  type LucideIcon,
} from "lucide-react";
import type { ProductDto } from "@bakery-os/shared";
import { isWeighedUnit } from "@bakery-os/shared";
import { formatMoney, formatQuantity } from "@/lib/format";
import { useVisibleArea } from "@/lib/pos-layout";
import { Modal } from "@/components/modal";

// The till on a phone (owner, 31.12.2026): goods are found by typing or with the camera — no categories, no product
// grid. One screen, nothing scrolls but the check: search on top, the check, the customer, and the money under the
// thumb. It only draws; every rule of the till stays in the page, shared with the monoblock's two layouts.

export interface PhoneLine {
  key: string;
  name: string;
  quantity: number;
  unit: string;
  weighed: boolean;
  unitPrice: number;
  // The price before a markdown or a coupon, null at full price.
  fullPrice: number | null;
  markdown: number | null;
  coupon: string | null;
  // «Торт на заказ»: one piece, no markdown; the text under the name opens the order.
  order: string | null;
}

export type PhonePayMode = "cash" | "card" | "mixed" | "certificate";

const noFocusLoss = (e: React.MouseEvent) => e.preventDefault();

export function PhoneTill({
  place,
  cashier,
  onCashier,
  onHistory,
  onMore,
  onCamera,
  inputRef,
  query,
  onQuery,
  onSubmitQuery,
  results,
  inCheck,
  onPick,
  quick,
  lines,
  lastLineKey,
  onQuantity,
  onTypeQuantity,
  onLine,
  onOrder,
  onPark,
  onClear,
  parked,
  extras,
  extrasActive,
  customer,
  idle,
  notices,
  payNotices,
  total,
  itemCount,
  payLabel,
  onPay,
  payDisabled,
  byCertificate,
  busy,
}: {
  // The point's name, or its picker for whoever may switch it.
  place: React.ReactNode;
  cashier: string;
  onCashier: () => void;
  onHistory: () => void;
  onMore: () => void;
  onCamera: () => void;
  inputRef: React.RefObject<HTMLInputElement>;
  query: string;
  onQuery: (text: string) => void;
  onSubmitQuery: () => void;
  results: ProductDto[];
  inCheck: Map<string, number>;
  onPick: (product: ProductDto) => void;
  quick: ProductDto[];
  lines: PhoneLine[];
  lastLineKey: string | null;
  onQuantity: (key: string, quantity: number) => void;
  onTypeQuantity: (key: string) => void;
  onLine: (key: string) => void;
  onOrder: () => void;
  onPark?: () => void;
  onClear: () => void;
  parked: React.ReactNode;
  extras: React.ReactNode;
  extrasActive: boolean;
  customer: React.ReactNode;
  // In place of the check while it is empty: the sale just done, or today's share of bonus cards.
  idle: React.ReactNode;
  notices: React.ReactNode;
  payNotices: React.ReactNode;
  total: number;
  itemCount: number;
  payLabel: string;
  onPay: (mode: PhonePayMode) => void;
  payDisabled: boolean;
  byCertificate: boolean;
  busy: boolean;
}) {
  const area = useVisibleArea();
  const [focused, setFocused] = useState(false);
  const typing = focused && area.keyboard;
  const searching = query.trim() !== "";
  const [extrasOpen, setExtrasOpen] = useState(false);
  const showExtras = extrasOpen || extrasActive;
  useEffect(() => {
    if (lines.length === 0) setExtrasOpen(false);
  }, [lines.length]);

  // The line just rung up is the one looked for.
  const listRef = useRef<HTMLDivElement>(null);
  const lastQuantity = lines.find((l) => l.key === lastLineKey)?.quantity;
  useEffect(() => {
    if (!lastLineKey || searching) return;
    listRef.current?.querySelector(`[data-line="${CSS.escape(lastLineKey)}"]`)?.scrollIntoView({ block: "nearest" });
  }, [lastLineKey, lastQuantity, searching, area.height]);

  useEffect(() => {
    if (lines.length === 0) listRef.current?.scrollTo(0, 0);
  }, [lines.length]);
  const extrasRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (extrasOpen) extrasRef.current?.scrollIntoView({ block: "end", behavior: "smooth" });
  }, [extrasOpen]);

  // Outside <main>: the rules that fit the ERP's laptop pages to a phone (globals.css, `main …`) are not for this screen.
  return createPortal(
    <div
      className="fixed inset-x-0 z-30 flex touch-manipulation flex-col overflow-hidden bg-background print:hidden"
      style={area.height ? { top: area.top, height: area.height } : { top: 0, bottom: 0 }}
      data-phone-till=""
    >
      {!typing && (
        <header className="flex shrink-0 items-center gap-1 px-3 pt-2" style={{ paddingTop: "calc(0.5rem + env(safe-area-inset-top))" }}>
          <div className="min-w-0 flex-1">
            <div className="truncate text-base font-semibold leading-tight text-foreground">{place}</div>
            <button type="button" onClick={onCashier} className="flex max-w-full items-center gap-1 truncate py-1 text-sm text-muted" style={{ minHeight: 0 }}>
              <UserRound className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
              <span className="truncate">{cashier}</span>
            </button>
          </div>
          <button type="button" onClick={onHistory} className="flex h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-medium text-foreground active:bg-surface-muted">
            <History className="h-5 w-5" strokeWidth={1.75} />
            История
          </button>
          <button type="button" onClick={onMore} aria-label="Ещё" className="flex h-11 w-11 items-center justify-center rounded-xl text-foreground active:bg-surface-muted">
            <MoreHorizontal className="h-6 w-6" strokeWidth={1.75} />
          </button>
        </header>
      )}

      <div className="flex shrink-0 gap-2 px-3 py-2">
        <label className="relative flex min-w-0 flex-1 items-center">
          <Search className="pointer-events-none absolute left-3.5 h-5 w-5 text-muted" strokeWidth={2} />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => onQuery(e.target.value)}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              e.preventDefault();
              if (searching) onSubmitQuery();
              else e.currentTarget.blur();
            }}
            enterKeyHint="done"
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="Название товара"
            aria-label="Поиск товара"
            className="h-[3.25rem] w-full rounded-2xl border-2 border-border bg-surface pl-11 pr-11 text-foreground outline-none focus:border-accent"
            style={{ fontSize: "1.125rem" }}
          />
          {searching && (
            <button
              type="button"
              onMouseDown={noFocusLoss}
              onClick={() => onQuery("")}
              aria-label="Стереть"
              className="absolute right-1 flex h-11 w-10 items-center justify-center text-muted"
            >
              <X className="h-5 w-5" strokeWidth={2} />
            </button>
          )}
        </label>
        <button
          type="button"
          onClick={onCamera}
          aria-label="Сканировать камерой"
          className="flex h-[3.25rem] w-[3.25rem] shrink-0 items-center justify-center rounded-2xl bg-accent text-accent-foreground active:opacity-80"
        >
          <Camera className="h-6 w-6" strokeWidth={2} />
        </button>
      </div>

      {notices && <div className="shrink-0 space-y-2 px-3 pb-2">{notices}</div>}

      {searching ? (
        // Dragging the list puts the keyboard away, as phone apps do: more names fit.
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-3" onTouchMove={() => inputRef.current?.blur()}>
          {results.length === 0 ? (
            <p className="py-10 text-center text-base text-muted">Ничего не найдено</p>
          ) : (
            <ul className="overflow-hidden rounded-2xl border border-border bg-surface">
              {results.map((p) => {
                const already = inCheck.get(p.id);
                return (
                  <li key={p.id} className="border-b border-border last:border-b-0">
                    <button
                      type="button"
                      onMouseDown={noFocusLoss}
                      onClick={() => onPick(p)}
                      className="flex min-h-[3.75rem] w-full items-center gap-3 px-4 py-2.5 text-left active:bg-surface-muted"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block break-words text-base font-medium leading-snug text-foreground">{p.name}</span>
                        {already !== undefined && <span className="block text-sm text-accent">в чеке: {formatQuantity(already)}</span>}
                      </span>
                      <span className="shrink-0 whitespace-nowrap text-base font-semibold text-foreground">
                        {formatMoney(p.effectivePrice)}
                        {isWeighedUnit(p.unit) && <span className="text-sm font-medium text-muted"> / кг</span>}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      ) : (
        <div ref={listRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-3">
          {!typing && parked}
          {quick.length > 0 && (
            <div className="mb-2 flex flex-wrap gap-2">
              {quick.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onPick(p)}
                  className="flex h-10 items-center gap-1.5 rounded-xl border border-accent bg-surface px-3 text-sm font-semibold text-foreground active:bg-surface-muted"
                >
                  <Plus className="h-4 w-4 text-accent" strokeWidth={2.5} />
                  {p.name}
                  <span className="text-accent">{formatMoney(p.effectivePrice)}</span>
                </button>
              ))}
            </div>
          )}
          {lines.length === 0 ? (
            !typing && idle
          ) : (
            <>
              <div className="mb-1.5 flex items-center justify-between">
                <span className="pl-1 text-sm font-medium text-muted">Чек · {lines.length} поз.</span>
                {!typing && (
                  <span className="flex">
                    {onPark && (
                      <button type="button" onClick={onPark} className="flex h-10 items-center gap-1.5 px-3 text-sm font-semibold text-foreground">
                        <PauseCircle className="h-4 w-4" strokeWidth={2} />
                        Отложить
                      </button>
                    )}
                    <button type="button" onClick={onClear} className="h-10 px-2 text-sm font-medium text-muted">
                      Очистить
                    </button>
                  </span>
                )}
              </div>
              <ul className="overflow-hidden rounded-2xl border border-border bg-surface">
                {lines.map((line) => (
                  <li
                    key={line.key}
                    data-line={line.key}
                    className={clsx("border-b border-border px-3 py-2 last:border-b-0", lines.length > 1 && line.key === lastLineKey && "bg-surface-muted")}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <span className="min-w-0 break-words pt-0.5 text-base font-semibold leading-snug text-foreground">{line.name}</span>
                      <span className={clsx("shrink-0 whitespace-nowrap pt-0.5 text-base font-bold", line.fullPrice !== null ? "text-amber-800" : "text-foreground")}>
                        {formatMoney(line.unitPrice * line.quantity)}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between gap-2">
                      {line.order ? (
                        <button type="button" onClick={onOrder} className="min-w-0 py-1 text-left text-sm text-muted underline">
                          {line.order}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onLine(line.key)}
                          aria-label={`${line.name}: уценка и удаление`}
                          className="flex h-10 min-w-0 items-center gap-2 text-sm text-muted"
                        >
                          <span className="whitespace-nowrap">
                            {line.fullPrice !== null && <s className="mr-1">{formatMoney(line.fullPrice)}</s>}
                            {formatMoney(line.unitPrice)}
                          </span>
                          <span className={clsx("truncate rounded-lg border px-2 py-0.5 text-xs font-semibold", line.markdown ? "border-amber-300 bg-amber-50 text-amber-800" : "border-border")}>
                            {line.markdown ? `−${line.markdown}%` : (line.coupon ?? "%")}
                          </span>
                        </button>
                      )}
                      {line.order ? (
                        <PhoneIconButton label={`Убрать ${line.name}`} onClick={() => onQuantity(line.key, 0)}>
                          <Trash2 className="h-5 w-5" strokeWidth={1.75} />
                        </PhoneIconButton>
                      ) : line.weighed ? (
                        <span className="flex items-center gap-1">
                          <button type="button" onClick={() => onTypeQuantity(line.key)} className="h-10 rounded-xl border border-border px-3 text-base font-semibold tabular-nums text-foreground">
                            {formatQuantity(line.quantity)} кг
                          </button>
                          <PhoneIconButton label={`Убрать ${line.name}`} onClick={() => onQuantity(line.key, 0)}>
                            <Trash2 className="h-5 w-5" strokeWidth={1.75} />
                          </PhoneIconButton>
                        </span>
                      ) : (
                        <span className="flex shrink-0 items-center">
                          <PhoneIconButton label={line.quantity <= 1 ? `Убрать ${line.name}` : `Меньше ${line.name}`} onClick={() => onQuantity(line.key, line.quantity - 1)}>
                            {line.quantity <= 1 ? <Trash2 className="h-5 w-5" strokeWidth={1.75} /> : <Minus className="h-5 w-5" strokeWidth={2.25} />}
                          </PhoneIconButton>
                          <button
                            type="button"
                            onClick={() => onTypeQuantity(line.key)}
                            aria-label={`Количество ${line.name}`}
                            className="h-10 min-w-[3rem] px-1 text-center text-lg font-bold tabular-nums text-foreground"
                          >
                            {formatQuantity(line.quantity)}
                          </button>
                          <PhoneIconButton label={`Больше ${line.name}`} onClick={() => onQuantity(line.key, line.quantity + 1)}>
                            <Plus className="h-5 w-5" strokeWidth={2.25} />
                          </PhoneIconButton>
                        </span>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
              {!typing && (
                <div ref={extrasRef} className="mt-2 overflow-hidden rounded-2xl border border-border bg-surface">
                  {!extrasActive && (
                    <button
                      type="button"
                      onClick={() => setExtrasOpen((open) => !open)}
                      aria-expanded={showExtras}
                      className="flex h-12 w-full items-center justify-between px-4 text-sm font-medium text-foreground"
                    >
                      Скидка, купон, сертификат, заказ
                      <ChevronDown className={clsx("h-5 w-5 text-muted transition-transform", showExtras && "rotate-180")} strokeWidth={2} />
                    </button>
                  )}
                  {showExtras && extras}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {typing ? (
        // While the keyboard is up only the sum stays: one tap puts the keyboard away and brings the money buttons.
        lines.length > 0 &&
        !searching && (
          <div className="flex shrink-0 items-center justify-between gap-3 border-t border-border bg-surface px-4 py-2">
            <span className="text-lg font-bold text-foreground">{formatMoney(total)}</span>
            <button type="button" onClick={() => inputRef.current?.blur()} className="h-11 rounded-xl bg-accent px-6 text-base font-semibold text-accent-foreground">
              К оплате
            </button>
          </div>
        )
      ) : (
        <footer
          className="shrink-0 rounded-t-3xl border-t border-border bg-surface px-3 pt-3 shadow-card"
          style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}
        >
          {customer && <div className="mb-3">{customer}</div>}
          {payNotices}
          <div className="mb-2.5 flex items-baseline justify-between px-1">
            <span className="text-base text-muted">
              {payLabel}
              {itemCount > 0 ? ` · ${formatQuantity(itemCount)} шт` : ""}
            </span>
            <span className="text-[1.75rem] font-bold leading-none tabular-nums text-foreground">{formatMoney(total)}</span>
          </div>
          {byCertificate ? (
            <button
              type="button"
              onClick={() => onPay("certificate")}
              disabled={payDisabled}
              className="flex h-14 w-full items-center justify-center gap-1.5 rounded-2xl bg-accent text-[clamp(0.95rem,4.6vw,1.125rem)] font-semibold text-accent-foreground active:opacity-80 disabled:opacity-40"
            >
              <Gift className="h-5 w-5" strokeWidth={2} />
              {busy ? "…" : "Оплатить сертификатом"}
            </button>
          ) : (
            <div className="grid grid-cols-[1fr_1fr_4.25rem] gap-2">
              <button
                type="button"
                onClick={() => onPay("cash")}
                disabled={payDisabled}
                className="flex h-14 items-center justify-center gap-1.5 rounded-2xl bg-accent text-[clamp(0.95rem,4.6vw,1.125rem)] font-semibold text-accent-foreground active:opacity-80 disabled:opacity-40"
              >
                <Banknote className="h-5 w-5 max-[359px]:hidden" strokeWidth={2} />
                {busy ? "…" : "Наличные"}
              </button>
              <button
                type="button"
                onClick={() => onPay("card")}
                disabled={payDisabled}
                className="flex h-14 items-center justify-center gap-1.5 rounded-2xl bg-accent text-[clamp(0.95rem,4.6vw,1.125rem)] font-semibold text-accent-foreground active:opacity-80 disabled:opacity-40"
              >
                <CreditCard className="h-5 w-5 max-[359px]:hidden" strokeWidth={2} />
                {busy ? "…" : "Карта"}
              </button>
              <button
                type="button"
                onClick={() => onPay("mixed")}
                disabled={payDisabled}
                aria-label="Картой и наличными"
                className="flex h-14 flex-col items-center justify-center gap-0.5 rounded-2xl border border-border text-[0.6875rem] font-semibold leading-none text-foreground active:bg-surface-muted disabled:opacity-40"
              >
                <Split className="h-5 w-5" strokeWidth={2} />
                Частями
              </button>
            </div>
          )}
        </footer>
      )}
    </div>,
    document.body,
  );
}

function PhoneIconButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} className="flex h-10 w-11 shrink-0 items-center justify-center rounded-xl border border-border bg-surface text-foreground active:bg-surface-muted">
      {children}
    </button>
  );
}

// The sale just recorded: the change is the one number the cashier needs, until the next buyer's first product.
export function PhoneSaleDone({ total, change, points, onPrint, onNext }: { total: number; change: number; points: string | null; onPrint: () => void; onNext: () => void }) {
  return (
    <div className="rounded-3xl border border-emerald-300 bg-emerald-50 px-5 py-6 text-center text-emerald-900">
      <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600" strokeWidth={1.75} />
      <p className="mt-2 text-lg font-semibold">Продажа проведена — {formatMoney(total)}</p>
      {change > 0 && (
        <p className="mt-3">
          <span className="block text-base">Сдача</span>
          <span className="block text-4xl font-bold tabular-nums">{formatMoney(change)}</span>
        </p>
      )}
      {points && <p className="mt-2 text-base">{points}</p>}
      <div className="mt-5 flex gap-2">
        <button type="button" onClick={onPrint} className="flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl border border-emerald-300 bg-white text-base font-semibold">
          <Printer className="h-5 w-5" strokeWidth={1.75} />
          Печать
        </button>
        <button type="button" onClick={onNext} className="h-12 flex-1 rounded-2xl bg-emerald-700 text-base font-semibold text-white">
          Готово
        </button>
      </div>
    </div>
  );
}

// One line of the check: its markdown and its removal, away from the small buttons of the list.
export function PhoneLineSheet({
  line,
  percents,
  onMarkdown,
  onRemove,
  onClose,
}: {
  line: PhoneLine;
  percents: readonly number[];
  onMarkdown: (percent: number) => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  return (
    <Modal title={line.name} onClose={onClose}>
      {line.coupon ? (
        <p className="mb-4 text-base text-foreground">{line.coupon}</p>
      ) : (
        <>
          <p className="mb-2 text-sm font-medium text-muted">Уценка</p>
          <div className="mb-4 grid grid-cols-3 gap-2">
            {percents.map((percent) => (
              <button
                key={percent}
                type="button"
                onClick={() => onMarkdown(percent)}
                className={clsx(
                  "h-14 rounded-2xl border text-lg font-semibold",
                  line.markdown === percent ? "border-amber-400 bg-amber-100 text-amber-900" : "border-border text-foreground active:bg-surface-muted",
                )}
              >
                −{percent}%{line.markdown === percent ? " ✓" : ""}
              </button>
            ))}
          </div>
        </>
      )}
      <button type="button" onClick={onRemove} className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl border border-red-200 text-base font-semibold text-red-600">
        <Trash2 className="h-5 w-5" strokeWidth={1.75} />
        Убрать из чека
      </button>
    </Modal>
  );
}

export interface PhoneAction {
  label: string;
  icon: LucideIcon;
  onClick: () => void;
}

// Everything that is not needed for every buyer.
export function PhoneMoreSheet({ actions, onClose }: { actions: PhoneAction[]; onClose: () => void }) {
  return (
    <Modal title="Ещё" onClose={onClose}>
      <div className="grid grid-cols-2 gap-2">
        {actions.map(({ label, icon: Icon, onClick }) => (
          <button
            key={label}
            type="button"
            onClick={() => {
              onClose();
              onClick();
            }}
            className="flex min-h-[3.5rem] items-center gap-3 rounded-2xl border border-border px-4 py-2 text-left text-base font-medium leading-tight text-foreground active:bg-surface-muted"
          >
            <Icon className="h-5 w-5 shrink-0 text-accent" strokeWidth={1.75} />
            {label}
          </button>
        ))}
      </div>
    </Modal>
  );
}
