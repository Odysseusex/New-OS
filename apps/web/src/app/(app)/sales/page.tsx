"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ClipboardCheck, Coins, Gift, Package, Plus, Printer, Receipt, Send, TrendingUp, Wallet, X } from "lucide-react";
import type { CustomerDto, LocationDto, ProductDto, SaleDto, SalesReportDto, SalesSummaryDto } from "@bakery-os/shared";
import {
  ORG_WIDE_ROLES,
  PAYMENT_METHOD_LABELS_RU,
  PAYMENT_RECORD_ROLES,
  PaymentMethod,
  ProductType,
  RECONCILIATION_ROLES,
  REVENUE_VIEW_ROLES,
  SALE_CREATE_ROLES,
} from "@bakery-os/shared";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { formatDateTime, formatMoney } from "@/lib/format";
import { endOfZonedDay, startOfZonedDay, zonedDateKey, zonedDateTime } from "@/lib/reporting-period";
import { GIFT_CERTIFICATE_VIEW_ROLES } from "@bakery-os/shared";
import { GiftCertificatesModal } from "@/components/gift-certificates";
import { NewSaleModal } from "@/components/new-sale-modal";
import { SaleDetailModal } from "@/components/sale-detail-modal";
import { PaymentStatusBadge } from "@/components/payment-status-badge";
import { RecordSalePaymentModal, type SalePaymentContext } from "@/components/record-sale-payment-modal";
import { ProductSelect } from "@/components/product-select";
import { WaybillShareModal } from "@/components/waybill-share-modal";
import { printWhenReady, waybillsPrintHtml } from "@/lib/waybill";
import { saleWaybillsById } from "@/lib/sale-waybills";

const PAGE_SIZE = 50;
const packPreferred = () => {
  try {
    return localStorage.getItem("baker_print_pack") !== "0";
  } catch {
    return true;
  }
};
const pickButton = "flex items-center gap-1.5 rounded-xl border border-border px-3 py-1.5 text-sm text-foreground hover:bg-surface-muted";
const filterClass =
  "rounded-xl border border-border bg-surface px-3 py-2 text-sm text-foreground outline-none focus:border-accent focus:ring-2 focus:ring-accent/20";

export default function SalesPage() {
  const { user } = useAuth();
  const isOrgWide = user ? ORG_WIDE_ROLES.includes(user.role) : false;
  const canCreateSale = user ? SALE_CREATE_ROLES.includes(user.role) : false;
  const canRecordPayment = user ? PAYMENT_RECORD_ROLES.includes(user.role) : false;
  const canSeeCertificates = user ? GIFT_CERTIFICATE_VIEW_ROLES.includes(user.role) : false;
  const canReconcile = user ? RECONCILIATION_ROLES.includes(user.role) : false;
  // The operator works with the checks, not with the totals (REVENUE_VIEW_ROLES).
  const canSeeTotals = user ? REVENUE_VIEW_ROLES.includes(user.role) : false;

  const [locations, setLocations] = useState<LocationDto[]>([]);
  const [products, setProducts] = useState<ProductDto[]>([]);
  const [customers, setCustomers] = useState<CustomerDto[]>([]);
  const [summary, setSummary] = useState<SalesSummaryDto | null>(null);
  const [sales, setSales] = useState<SaleDto[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [locationFilter, setLocationFilter] = useState<string>("");
  // Empty means unrestricted — the list behaves exactly as it always has.
  // Filled in, it's a single Almaty calendar day; fromTime/toTime narrow it
  // further within that day ("продажи до 18:00"). Time inputs are only
  // offered once a date is picked — a time-of-day cutoff with no day to
  // anchor it to isn't a question this list can answer.
  const [dateFilter, setDateFilter] = useState("");
  const [fromTime, setFromTime] = useState("");
  const [toTime, setToTime] = useState("");
  // Finding one check among thousands: what was on it, who rang it, how it was
  // paid, roughly how much. «Сверка дня» links here with day, point and product.
  const [productFilter, setProductFilter] = useState("");
  const [cashierFilter, setCashierFilter] = useState("");
  const [methodFilter, setMethodFilter] = useState("");
  const [minTotal, setMinTotal] = useState("");
  const [maxTotal, setMaxTotal] = useState("");
  const [numberFilter, setNumberFilter] = useState("");
  const [cashiers, setCashiers] = useState<{ id: string; name: string }[]>([]);
  const search = useMemo(
    () => ({
      number: numberFilter.trim() || undefined,
      cashierId: cashierFilter || undefined,
      paymentMethod: methodFilter || undefined,
      minTotal: minTotal.trim() || undefined,
      maxTotal: maxTotal.trim() || undefined,
    }),
    [numberFilter, cashierFilter, methodFilter, minTotal, maxTotal],
  );
  const hasSearch = Boolean(numberFilter.trim() || productFilter || cashierFilter || methodFilter || minTotal.trim() || maxTotal.trim());
  const [periodSummary, setPeriodSummary] = useState<SalesReportDto | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [certificatesOpen, setCertificatesOpen] = useState(false);
  const [selectedSaleId, setSelectedSaleId] = useState<string | null>(null);
  // Накладные to wholesale customers ticked in the list, to send or print together.
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [sharingIds, setSharingIds] = useState<string[] | null>(null);
  const [payingSale, setPayingSale] = useState<SalePaymentContext | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Both bounds of the filter, or null when the date is unset. fromTime/
  // toTime default to the day's own boundaries rather than to nothing, so a
  // date with no time typed in still means "the whole day" and not "from the
  // dawn of time" — the day is what fully replaces the unrestricted default.
  const filterRange = useMemo(() => {
    if (!dateFilter) return null;
    return {
      from: fromTime ? zonedDateTime(dateFilter, fromTime) : startOfZonedDay(dateFilter),
      to: toTime ? zonedDateTime(dateFilter, toTime) : endOfZonedDay(dateFilter),
    };
  }, [dateFilter, fromTime, toTime]);

  const load = useCallback(() => {
    const fromIso = filterRange?.from.toISOString();
    const toIso = filterRange?.to.toISOString();
    Promise.all([
      canSeeTotals ? api.sales.summary(locationFilter || undefined) : Promise.resolve(null),
      api.sales.list(locationFilter || undefined, PAGE_SIZE, undefined, fromIso, toIso, productFilter || undefined, search),
      filterRange && canSeeTotals
        ? api.sales.report(fromIso!, toIso!, locationFilter || undefined)
        : Promise.resolve(null),
    ])
      .then(([s, list, period]) => {
        setSummary(s);
        setSales(list);
        setPeriodSummary(period);
        // A full page might mean there's more, or might just mean the list
        // ends exactly on a page boundary — either way, "Показать ещё" is
        // the correct next click; a short page is the only reliable "done".
        setHasMore(list.length === PAGE_SIZE);
      })
      .catch(() => setError("Не удалось загрузить продажи"));
  }, [locationFilter, filterRange, canSeeTotals, productFilter, search]);

  function loadMore() {
    setIsLoadingMore(true);
    api.sales
      .list(locationFilter || undefined, PAGE_SIZE, sales.length, filterRange?.from.toISOString(), filterRange?.to.toISOString(), productFilter || undefined, search)
      .then((next) => {
        setSales((prev) => [...prev, ...next]);
        setHasMore(next.length === PAGE_SIZE);
      })
      .catch(() => setError("Не удалось загрузить продажи"))
      .finally(() => setIsLoadingMore(false));
  }

  function resetDateFilter() {
    setDateFilter("");
    setFromTime("");
    setToTime("");
  }

  function resetSearch() {
    setProductFilter("");
    setCashierFilter("");
    setMethodFilter("");
    setMinTotal("");
    setMaxTotal("");
    setNumberFilter("");
  }

  // A link from «Сверка дня» (?date=…&locationId=…&productId=…) opens the
  // checks of that day, point and product.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const date = params.get("date");
    if (date && /^\d{4}-\d{2}-\d{2}$/.test(date)) setDateFilter(date);
    const location = params.get("locationId");
    if (location) setLocationFilter(location);
    const product = params.get("productId");
    if (product) setProductFilter(product);
  }, []);

  useEffect(() => {
    api.sales.cashiers(locationFilter || undefined).then(setCashiers).catch(() => setCashiers([]));
  }, [locationFilter]);

  useEffect(() => {
    api.locations.list().then(setLocations).catch(() => {});
    // A sale moves finished goods out to a customer — raw materials are only
    // ever consumed via recipes, never sold directly, so they don't belong
    // in this list.
    api.products
      .list()
      .then((all) => setProducts(all.filter((p) => p.type === ProductType.FINISHED_GOOD)))
      .catch(() => {});
    if (canCreateSale) {
      api.customers.list().then(setCustomers).catch(() => {});
    }
  }, [canCreateSale]);

  useEffect(() => {
    load();
  }, [load]);

  // Only what is still in the list counts (a filter may have taken a ticked row away).
  const pickedIds = sales.filter((s) => picked.has(s.id)).map((s) => s.id);
  function printPicked() {
    // The window opens inside the click; the checks' lines are loaded after it.
    const win = window.open("", "_blank");
    if (!win) return window.alert("Браузер заблокировал окно печати — разрешите всплывающие окна для этого сайта");
    win.document.write("<p style='font-family:sans-serif'>Готовим накладные…</p>");
    saleWaybillsById(pickedIds)
      .then((list) => {
        win.document.open();
        // «Несколько на листе» as chosen on «Накладные пекарей» (on unless switched off there).
        win.document.write(waybillsPrintHtml(list, packPreferred()));
        win.document.close();
        printWhenReady(win);
      })
      .catch(() => {
        win.close();
        setError("Не удалось подготовить накладные к печати");
      });
  }

  return (
    <div className="mx-auto max-w-6xl">
      <div className="mb-8 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-foreground">Продажи</h1>
          <p className="mt-1 text-sm text-muted">Выручка и транзакции по сети</p>
        </div>
        <div className="flex items-center gap-3">
          {isOrgWide && (
            <select
              value={locationFilter}
              onChange={(e) => setLocationFilter(e.target.value)}
              className="rounded-xl border border-border bg-surface px-3 py-2 text-sm text-foreground outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
            >
              <option value="">Вся сеть</option>
              {locations.map((loc) => (
                <option key={loc.id} value={loc.id}>
                  {loc.name}
                </option>
              ))}
            </select>
          )}
          {canReconcile && (
            <Link
              href={`/sales/reconciliation${locationFilter ? `?locationId=${locationFilter}` : ""}`}
              className="flex items-center gap-1.5 rounded-xl border border-border bg-surface px-3.5 py-2 text-sm font-medium text-foreground transition hover:bg-surface-muted"
            >
              <ClipboardCheck className="h-4 w-4" strokeWidth={1.75} />
              Сверка дня
            </Link>
          )}
          {canReconcile && (
            <Link
              href="/sales/shifts"
              className="flex items-center gap-1.5 rounded-xl border border-border bg-surface px-3.5 py-2 text-sm font-medium text-foreground transition hover:bg-surface-muted"
            >
              Смены
            </Link>
          )}
          {canSeeCertificates && (
            <button
              onClick={() => setCertificatesOpen(true)}
              className="flex items-center gap-1.5 rounded-xl border border-border bg-surface px-3.5 py-2 text-sm font-medium text-foreground transition hover:bg-surface-muted"
            >
              <Gift className="h-4 w-4" strokeWidth={1.75} />
              Сертификаты
            </button>
          )}
          {canCreateSale && (
            <button
              onClick={() => setIsModalOpen(true)}
              className="flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-sm font-medium text-accent-foreground transition hover:opacity-90"
            >
              <Plus className="h-4 w-4" strokeWidth={1.75} />
              Новая продажа
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="mb-6 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
      )}

      {canSeeTotals && (
      <div className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard icon={Wallet} label="Выручка сегодня" value={formatMoney(summary?.todayRevenue ?? 0)} />
        <StatCard icon={Package} label="Под реализацию сегодня" value={formatMoney(summary?.todayConsignment ?? 0)} />
        <StatCard icon={Coins} label="Оборот сегодня" value={formatMoney(summary?.todayTurnover ?? 0)} />
        <StatCard icon={Receipt} label="Средний чек" value={formatMoney(summary?.averageTicket ?? 0)} />
        <StatCard icon={TrendingUp} label="Выручка за 7 дней" value={formatMoney(summary?.last7DaysRevenue ?? 0)} />
        <StatCard icon={Package} label="Под реализацию за 7 дней" value={formatMoney(summary?.last7DaysConsignment ?? 0)} />
        <StatCard icon={Coins} label="Оборот за 7 дней" value={formatMoney(summary?.last7DaysTurnover ?? 0)} />
      </div>
      )}

      <div className="rounded-2xl border border-border bg-surface shadow-card">
        <div className="border-b border-border px-5 py-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-foreground">
              {dateFilter ? "Продажи за период" : "Последние продажи"}
            </h2>
          </div>
          <div className="mt-3 flex flex-wrap items-end gap-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-muted">Дата</label>
              <input
                type="date"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                className="rounded-xl border border-border bg-surface px-3 py-2 text-sm text-foreground outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
              />
            </div>
            {!dateFilter && (
              <button
                type="button"
                onClick={() => setDateFilter(zonedDateKey())}
                className="rounded-xl border border-border px-3 py-2 text-sm font-medium text-foreground transition hover:bg-surface-muted"
              >
                Сегодня
              </button>
            )}
            {dateFilter && (
              <>
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted">С</label>
                  <input
                    type="time"
                    value={fromTime}
                    onChange={(e) => setFromTime(e.target.value)}
                    className="rounded-xl border border-border bg-surface px-3 py-2 text-sm text-foreground outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted">До</label>
                  <input
                    type="time"
                    value={toTime}
                    onChange={(e) => setToTime(e.target.value)}
                    className="rounded-xl border border-border bg-surface px-3 py-2 text-sm text-foreground outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
                  />
                </div>
                <button
                  type="button"
                  onClick={resetDateFilter}
                  className="flex items-center gap-1 rounded-xl border border-border px-3 py-2 text-sm font-medium text-muted transition hover:bg-surface-muted hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5" strokeWidth={1.75} />
                  Сбросить
                </button>
              </>
            )}
          </div>
          <div className="mt-2 flex flex-wrap items-end gap-2">
            <div className="w-64">
              <label className="mb-1 block text-xs font-medium text-muted">Товар в чеке</label>
              <ProductSelect products={products} value={productFilter} onChange={setProductFilter} placeholder="Любой товар" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted">Кассир</label>
              <select value={cashierFilter} onChange={(e) => setCashierFilter(e.target.value)} className={filterClass}>
                <option value="">Все</option>
                {cashiers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted">№ чека</label>
              <input inputMode="numeric" value={numberFilter} onChange={(e) => setNumberFilter(e.target.value.replace(/\D/g, ""))} className={`w-24 ${filterClass}`} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted">Оплата</label>
              <select value={methodFilter} onChange={(e) => setMethodFilter(e.target.value)} className={filterClass}>
                <option value="">Любая</option>
                {Object.values(PaymentMethod).map((m) => (
                  <option key={m} value={m}>
                    {PAYMENT_METHOD_LABELS_RU[m]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted">Сумма от</label>
              <input inputMode="decimal" value={minTotal} onChange={(e) => setMinTotal(e.target.value)} className={`w-28 ${filterClass}`} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted">до</label>
              <input inputMode="decimal" value={maxTotal} onChange={(e) => setMaxTotal(e.target.value)} className={`w-28 ${filterClass}`} />
            </div>
            {hasSearch && (
              <button
                type="button"
                onClick={resetSearch}
                className="flex items-center gap-1 rounded-xl border border-border px-3 py-2 text-sm font-medium text-muted transition hover:bg-surface-muted hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" strokeWidth={1.75} />
                Сбросить
              </button>
            )}
          </div>
          {periodSummary && (
            <p className="mt-3 text-sm text-foreground">
              {periodSummary.totalCount === 0
                ? periodSummary.turnoverCount > 0
                  ? "Своих продаж за этот период нет"
                  : "Продаж за этот период нет"
                : `${periodSummary.totalCount} продаж(и) на сумму ${formatMoney(periodSummary.totalRevenue)}`}
              {periodSummary.consignmentRevenue > 0 && (
                <>
                  {" "}
                  · Под реализацию: {formatMoney(periodSummary.consignmentRevenue)} · Оборот: {formatMoney(periodSummary.turnover)} (
                  {periodSummary.turnoverCount} чеков)
                </>
              )}
              {isOrgWide && !locationFilter && periodSummary.byLocation.length > 0 && (
                <span className="text-muted">
                  {" "}
                  — {periodSummary.byLocation.map((l) => `${l.locationName}: ${formatMoney(l.revenue)}`).join(", ")}
                </span>
              )}
            </p>
          )}
        </div>
        {pickedIds.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 border-b border-border px-5 py-3">
            <span className="text-sm text-foreground">Выбрано накладных: {pickedIds.length}</span>
            <button type="button" onClick={() => setSharingIds(pickedIds)} className={pickButton}>
              <Send className="h-4 w-4" strokeWidth={1.75} />
              Отправить в WhatsApp
            </button>
            <button type="button" onClick={printPicked} className={pickButton}>
              <Printer className="h-4 w-4" strokeWidth={1.75} />
              Печать
            </button>
            <button type="button" onClick={() => setPicked(new Set())} className={pickButton}>
              Снять выбор
            </button>
          </div>
        )}
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted">
              <th className="px-5 py-3 font-medium">Время</th>
              {isOrgWide && <th className="px-5 py-3 font-medium">Точка</th>}
              <th className="px-5 py-3 font-medium">Клиент</th>
              <th className="px-5 py-3 font-medium">Товаров</th>
              <th className="px-5 py-3 font-medium">Кассир</th>
              <th className="px-5 py-3 text-right font-medium">Сумма</th>
              <th className="px-5 py-3 font-medium">Оплата</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {sales.map((sale) => (
              <tr
                key={sale.id}
                onClick={() => setSelectedSaleId(sale.id)}
                className="cursor-pointer transition hover:bg-surface-muted"
              >
                <td className="px-5 py-3 text-foreground">
                  <div className="flex items-center gap-3">
                    {sale.customerId && (
                      <input
                        type="checkbox"
                        aria-label={`Выбрать накладную${sale.number ? ` № ${sale.number}` : ""}`}
                        checked={picked.has(sale.id)}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) =>
                          setPicked((cur) => {
                            const next = new Set(cur);
                            if (e.target.checked) next.add(sale.id);
                            else next.delete(sale.id);
                            return next;
                          })
                        }
                        className="h-4 w-4 shrink-0 rounded border-border accent-accent"
                      />
                    )}
                    <div>
                      {sale.number && <div className="font-medium">№{sale.number}</div>}
                      {formatDateTime(sale.soldAt)}
                    </div>
                  </div>
                </td>
                {isOrgWide && <td className="px-5 py-3 text-muted">{sale.locationName}</td>}
                <td className="px-5 py-3 text-muted">{sale.customerName ?? "Розница"}</td>
                <td className="px-5 py-3 text-muted">
                  {sale.itemsCount}
                  {productFilter && sale.productQuantity !== undefined && (
                    <span className="ml-1 text-xs text-foreground">(этого товара: {sale.productQuantity})</span>
                  )}
                </td>
                <td className="px-5 py-3 text-muted">{sale.createdByName}</td>
                <td className="px-5 py-3 text-right font-medium text-foreground">
                  {formatMoney(sale.totalAmount)}
                  {(sale.returnsCount ?? 0) > 0 && <div className="text-xs font-normal text-amber-700">был возврат</div>}
                </td>
                <td className="px-5 py-3">
                  <PaymentStatusBadge
                    status={sale.paymentStatus}
                    amountPaid={sale.amountPaid}
                    totalAmount={sale.totalAmount}
                    onClick={
                      canRecordPayment && sale.balanceDue > 0
                        ? () =>
                            setPayingSale({
                              id: sale.id,
                              customerName: sale.customerName,
                              totalAmount: sale.totalAmount,
                              amountPaid: sale.amountPaid,
                              balanceDue: sale.balanceDue,
                            })
                        : undefined
                    }
                  />
                </td>
              </tr>
            ))}
            {sales.length === 0 && (
              <tr>
                <td colSpan={7} className="px-5 py-8 text-center text-sm text-muted">
                  Продаж пока нет
                </td>
              </tr>
            )}
          </tbody>
        </table>
        {hasMore && (
          <div className="border-t border-border px-5 py-4 text-center">
            <button
              onClick={loadMore}
              disabled={isLoadingMore}
              className="rounded-xl border border-border px-4 py-2 text-sm font-medium text-foreground transition hover:bg-surface-muted disabled:opacity-60"
            >
              {isLoadingMore ? "Загрузка…" : "Показать ещё"}
            </button>
          </div>
        )}
      </div>

      {certificatesOpen && <GiftCertificatesModal onClose={() => setCertificatesOpen(false)} />}
      {isModalOpen && (
        <NewSaleModal
          locations={locations}
          products={products}
          customers={customers}
          fixedLocationId={isOrgWide ? null : (user?.locationId ?? null)}
          onClose={() => setIsModalOpen(false)}
          onCreated={() => {
            setIsModalOpen(false);
            load();
          }}
        />
      )}

      {sharingIds && <WaybillShareModal load={() => saleWaybillsById(sharingIds)} onClose={() => setSharingIds(null)} />}

      {selectedSaleId && (
        <SaleDetailModal
          saleId={selectedSaleId}
          canRecordPayment={canRecordPayment}
          onClose={() => setSelectedSaleId(null)}
          onPaid={load}
        />
      )}

      {payingSale && (
        <RecordSalePaymentModal
          sale={payingSale}
          onClose={() => setPayingSale(null)}
          onPaid={load}
        />
      )}
    </div>
  );
}

function StatCard({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Wallet;
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-2xl border border-border bg-surface p-5 shadow-card">
      <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-xl bg-surface-muted text-accent">
        <Icon className="h-4 w-4" strokeWidth={1.75} />
      </div>
      <p className="text-2xl font-semibold text-foreground">{value}</p>
      <p className="mt-0.5 text-sm text-muted">{label}</p>
    </div>
  );
}
