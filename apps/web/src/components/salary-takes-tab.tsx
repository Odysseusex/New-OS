"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import { ChevronDown, ChevronRight, FileDown, FileText } from "lucide-react";
import type { BakerSalaryReportDto } from "@bakery-os/shared";
import { UNIT_LABELS_RU } from "@bakery-os/shared";
import { api, ApiError } from "@/lib/api";
import { PeriodPicker } from "@/components/period-picker";
import { periodDays, periodLabel, type PeriodValue } from "@/lib/period";
import { downloadTable, withExportTarget } from "@/lib/export-table";
import { formatDateTime, formatMoney, formatQuantity } from "@/lib/format";

// Производство → «Под зарплату»: goods employees took from the bakers' phone, per person, at the shop's
// price stamped when taken — the sum to take off their salary. Accounting is not here (a write-off at cost).
export function SalaryTakesTab() {
  const [period, setPeriod] = useState<PeriodValue>("month");
  const days = useMemo(() => periodDays(period), [period]);
  const [report, setReport] = useState<BakerSalaryReportDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState<Set<string>>(new Set());

  useEffect(() => {
    let live = true;
    setLoading(true);
    setError(null);
    api.baker
      .salaryReport(days.from, days.to)
      .then((r) => live && setReport(r))
      .catch((err) => live && (setReport(null), setError(err instanceof ApiError ? err.message : "Не удалось загрузить отчёт")))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [days]);

  const toggle = (name: string) =>
    setOpen((cur) => {
      const next = new Set(cur);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });

  function exportTable() {
    if (!report) return;
    const rows: (string | number)[][] = [];
    for (const p of report.people) {
      for (const e of p.entries) rows.push([p.name, formatDateTime(e.at), e.productName, e.quantity, UNIT_LABELS_RU[e.unit], e.unitPrice, e.amount, e.locationName, e.createdByName]);
      rows.push([`Итого: ${p.name}`, "", "", "", "", "", p.total, "", ""]);
    }
    rows.push(["Итого", "", "", "", "", "", report.total, "", ""]);
    void downloadTable(`pod-zarplatu-${period}`, ["Сотрудник", "Когда", "Товар", "Кол-во", "Ед.", "Цена", "Сумма", "Где", "Записал"], rows, {
      sheetName: "Под зарплату",
      titleLines: [`Под зарплату · ${periodLabel(period)}`],
    });
  }

  const empty = !!report && report.people.length === 0;
  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <PeriodPicker value={period} onChange={setPeriod} />
        <div className="flex items-center gap-2">
          <button
            onClick={exportTable}
            disabled={!report || empty}
            className="flex items-center gap-1.5 rounded-xl border border-border bg-surface px-3 py-2 text-sm text-foreground transition hover:bg-surface-muted disabled:opacity-40"
          >
            <FileDown className="h-4 w-4" strokeWidth={1.75} />
            Excel
          </button>
          <button
            onClick={() => withExportTarget("pdf", () => exportTable())}
            disabled={!report || empty}
            className="flex items-center gap-1.5 rounded-xl border border-border bg-surface px-3 py-2 text-sm text-foreground transition hover:bg-surface-muted disabled:opacity-40"
          >
            <FileText className="h-4 w-4" strokeWidth={1.75} />
            PDF
          </button>
        </div>
      </div>

      {error && <p className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
      {loading && !report && <p className="py-10 text-center text-sm text-muted">Загрузка…</p>}
      {empty && <p className="py-10 text-center text-sm text-muted">За период никто ничего не брал под зарплату</p>}

      {report && !empty && (
        <div className="rounded-2xl bg-surface shadow-card">
          <table className="w-full text-sm" data-wide>
            <thead>
              <tr className="border-b border-border text-left text-muted">
                <th className="px-4 py-3 font-medium">Сотрудник</th>
                <th className="px-4 py-3 text-right font-medium">Позиций</th>
                <th className="px-4 py-3 text-right font-medium">Сумма</th>
              </tr>
            </thead>
            <tbody>
              {report.people.map((p) => {
                const shown = open.has(p.name);
                return (
                  <Fragment key={p.name}>
                    <tr onClick={() => toggle(p.name)} className="cursor-pointer border-b border-border hover:bg-surface-muted">
                      <td className="px-4 py-3 font-medium text-foreground">
                        <span className="flex items-center gap-2">
                          {shown ? <ChevronDown className="h-4 w-4 text-muted" strokeWidth={1.75} /> : <ChevronRight className="h-4 w-4 text-muted" strokeWidth={1.75} />}
                          {p.name}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right text-foreground">{p.entries.length}</td>
                      <td className="px-4 py-3 text-right font-semibold text-foreground">{formatMoney(p.total)}</td>
                    </tr>
                    {shown && (
                      <tr className="border-b border-border bg-surface-muted">
                        <td colSpan={3} className="px-4 py-3">
                          <table className="w-full text-sm" data-wide>
                            <thead>
                              <tr className="text-left text-muted">
                                <th className="py-1.5 pr-3 font-medium">Когда</th>
                                <th className="py-1.5 pr-3 font-medium">Товар</th>
                                <th className="py-1.5 pr-3 text-right font-medium">Кол-во</th>
                                <th className="py-1.5 pr-3 text-right font-medium">Цена</th>
                                <th className="py-1.5 pr-3 text-right font-medium">Сумма</th>
                                <th className="py-1.5 font-medium">Записал</th>
                              </tr>
                            </thead>
                            <tbody>
                              {p.entries.map((e, i) => (
                                <tr key={i} className="border-t border-border">
                                  <td className="whitespace-nowrap py-1.5 pr-3 text-muted">{formatDateTime(e.at)}</td>
                                  <td className="py-1.5 pr-3 text-foreground">{e.productName}</td>
                                  <td className="whitespace-nowrap py-1.5 pr-3 text-right text-foreground">
                                    {formatQuantity(e.quantity)} {UNIT_LABELS_RU[e.unit]}
                                  </td>
                                  <td className="whitespace-nowrap py-1.5 pr-3 text-right text-muted">{formatMoney(e.unitPrice)}</td>
                                  <td className="whitespace-nowrap py-1.5 pr-3 text-right text-foreground">{formatMoney(e.amount)}</td>
                                  <td className="py-1.5 text-muted">{e.createdByName}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
              <tr>
                <td className="px-4 py-3 font-semibold text-foreground">Итого</td>
                <td className="px-4 py-3 text-right text-foreground">{report.people.reduce((s, p) => s + p.entries.length, 0)}</td>
                <td className="px-4 py-3 text-right font-semibold text-foreground">{formatMoney(report.total)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
