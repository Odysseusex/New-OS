"use client";

import { useCallback, useEffect, useState } from "react";
import clsx from "clsx";
import { ChevronDown, ChevronLeft, ChevronRight, FileSpreadsheet, Printer, RefreshCw, Send } from "lucide-react";
import type { ShelfCountReportDto, ShelfCountReportLineDto, ShelfCountReportPointDto } from "@bakery-os/shared";
import { ShelfCountStatus, UNIT_LABELS_RU } from "@bakery-os/shared";
import { api, ApiError } from "@/lib/api";
import { formatQuantity } from "@/lib/format";
import { zonedDateKey } from "@/lib/reporting-period";
import { countFileName, renderCountPng } from "@/lib/count-image";
import { downloadTable, withExportTarget } from "@/lib/export-table";
import { WaybillShareModal, type SharePicture } from "@/components/waybill-share-modal";

const dayLabel = (key: string) => key.split("-").reverse().join(".");
const timeLabel = (iso: string) => new Date(iso).toLocaleTimeString("ru-RU", { timeZone: "Asia/Almaty", hour: "2-digit", minute: "2-digit" });
const shiftDay = (key: string, by: number) => {
  const d = new Date(`${key}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + by);
  return d.toISOString().slice(0, 10);
};

type ReportRow = { kind: "group"; text: string; absent: boolean } | { kind: "line"; line: ShelfCountReportLineDto };

// What is on the shelf first (by category), then everything that is not, under one heading (owner, 30.11.2026).
export function inStockFirst(lines: ShelfCountReportLineDto[]): ReportRow[] {
  const rows: ReportRow[] = [];
  let group: string | null | undefined;
  for (const line of lines.filter((l) => l.quantity > 0)) {
    if (line.categoryName !== group || rows.length === 0) {
      group = line.categoryName;
      rows.push({ kind: "group", text: line.categoryName ?? "Без категории", absent: false });
    }
    rows.push({ kind: "line", line });
  }
  const absent = lines.filter((l) => l.quantity <= 0);
  if (absent.length > 0) {
    rows.push({ kind: "group", text: `Нет на полке · ${absent.length}`, absent: true });
    absent.forEach((line) => rows.push({ kind: "line", line }));
  }
  return rows;
}

function statusLine(p: ShelfCountReportPointDto): string {
  if (p.status === ShelfCountStatus.SENT) return `Прислан${p.sentAt ? ` в ${timeLabel(p.sentAt)}` : ""} · есть ${p.lines.filter((l) => l.quantity > 0).length} из ${p.lines.length}`;
  if (p.status === ShelfCountStatus.OPEN) return `Ещё считают · посчитано ${p.countedProducts}`;
  return "Ещё не присылали";
}

// «Пересчёты»: what the points' phones sent on a day — on the bakers' phone (big, `phone`) and on
// Склад → «Пересчёты» (with Excel / PDF). Only counted quantities, never a figure of the books.
export function ShelfCountReport({ phone = false, onExpired }: { phone?: boolean; onExpired?: () => void }) {
  const today = zonedDateKey();
  const [day, setDay] = useState(today);
  const [report, setReport] = useState<ShelfCountReportDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [sharing, setSharing] = useState<ShelfCountReportPointDto[] | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setReport(await api.count.report(day));
    } catch (err) {
      if (err instanceof ApiError && err.status === 401 && onExpired) onExpired();
      else setError(err instanceof ApiError ? err.message : "Не удалось загрузить пересчёты");
    } finally {
      setLoading(false);
    }
  }, [day, onExpired]);
  useEffect(() => {
    setReport(null);
    void load();
  }, [load]);

  const sent = (report?.points ?? []).filter((p) => p.status === ShelfCountStatus.SENT);
  const toggle = (id: string) =>
    setOpen((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const pictures = (points: ShelfCountReportPointDto[]) => async (): Promise<SharePicture[]> => {
    const out: SharePicture[] = [];
    for (const p of points) out.push({ key: p.locationId, alt: `Пересчёт: ${p.locationName}`, blob: await renderCountPng(p, day), name: countFileName(p, day) });
    return out;
  };

  const exportTable = (points: ShelfCountReportPointDto[]) =>
    downloadTable(
      `Пересчёт ${dayLabel(day)}`,
      ["Точка", "Категория", "Товар", "Количество", "Ед."],
      points.flatMap((p) => p.lines.map((l) => [p.locationName, l.categoryName ?? "", l.productName, { v: l.quantity, fmt: "int" as const }, UNIT_LABELS_RU[l.unit]])),
      { sheetName: "Пересчёт", titleLines: [`Пересчёт остатков на точках — ${dayLabel(day)}`] },
    );

  const big = phone;
  const btn = clsx(
    "flex items-center justify-center gap-2 rounded-2xl border border-border bg-surface font-medium text-foreground active:bg-surface-muted disabled:opacity-40",
    big ? "h-12 px-4 text-base" : "h-10 px-3 text-sm",
  );

  return (
    <div>
      <div className="mb-3 flex items-center gap-2">
        <button type="button" onClick={() => setDay(shiftDay(day, -1))} aria-label="Предыдущий день" className={clsx(btn, big ? "w-12 px-0" : "w-10 px-0")}>
          <ChevronLeft className="h-5 w-5" strokeWidth={1.75} />
        </button>
        <input
          type="date"
          value={day}
          max={today}
          onChange={(e) => e.target.value && setDay(e.target.value > today ? today : e.target.value)}
          aria-label="День"
          className={clsx("min-w-0 flex-1 rounded-2xl border border-border bg-surface px-3 text-center text-foreground", big ? "h-12 text-lg" : "h-10 text-sm")}
        />
        <button type="button" disabled={day >= today} onClick={() => setDay(shiftDay(day, 1))} aria-label="Следующий день" className={clsx(btn, big ? "w-12 px-0" : "w-10 px-0")}>
          <ChevronRight className="h-5 w-5" strokeWidth={1.75} />
        </button>
        <button type="button" onClick={() => void load()} aria-label="Обновить" className={clsx(btn, big ? "w-12 px-0" : "w-10 px-0")}>
          <RefreshCw className={clsx("h-5 w-5", loading && "animate-spin")} strokeWidth={1.75} />
        </button>
      </div>

      {sent.length > 0 && (
        <div className="mb-4 flex flex-wrap gap-2">
          <button type="button" onClick={() => setSharing(sent)} className={clsx(btn, "flex-1 border-accent text-accent")}>
            <Send className="h-5 w-5" strokeWidth={1.75} />
            {sent.length > 1 ? `Все в WhatsApp (${sent.length})` : "Отправить в WhatsApp"}
          </button>
          {!phone && (
            <>
              <button type="button" onClick={() => void exportTable(sent)} className={btn}>
                <FileSpreadsheet className="h-4 w-4" strokeWidth={1.75} />
                Excel
              </button>
              <button type="button" onClick={() => withExportTarget("pdf", () => exportTable(sent))} className={btn}>
                <Printer className="h-4 w-4" strokeWidth={1.75} />
                PDF
              </button>
            </>
          )}
        </div>
      )}

      {error && <p className="mb-3 rounded-2xl bg-red-50 px-4 py-3 text-base text-red-700">{error}</p>}
      {!report && !error && <p className="py-8 text-center text-base text-muted">Загрузка…</p>}
      {report && report.points.length === 0 && <p className="py-8 text-center text-base text-muted">Точек продаж нет</p>}

      <ul className="space-y-2">
        {report?.points.map((p) => {
          const isSent = p.status === ShelfCountStatus.SENT;
          const expanded = open.has(p.locationId);
          return (
            <li key={p.locationId} className={clsx("overflow-hidden rounded-2xl border bg-surface", isSent ? "border-green-200" : "border-border")}>
              <button
                type="button"
                disabled={!isSent}
                onClick={() => toggle(p.locationId)}
                className="flex min-h-[4rem] w-full items-center gap-3 px-4 py-3 text-left active:bg-surface-muted disabled:active:bg-surface"
              >
                <span className="min-w-0 flex-1">
                  <span className={clsx("block font-semibold leading-snug text-foreground", big ? "text-lg" : "text-base")}>{p.locationName}</span>
                  <span className={clsx("block", big ? "text-base" : "text-sm", isSent ? "text-green-700" : "text-muted")}>{statusLine(p)}</span>
                </span>
                {isSent && <ChevronDown className={clsx("h-6 w-6 shrink-0 text-muted transition-transform", expanded && "rotate-180")} strokeWidth={1.75} />}
              </button>
              {isSent && expanded && (
                <div className="border-t border-border px-4 pb-4 pt-2">
                  <table className="w-full" data-wide>
                    <tbody>
                      {inStockFirst(p.lines).map((row, i) =>
                        row.kind === "group" ? (
                          <tr key={`g${i}`}>
                            <td colSpan={2} className={clsx("pb-1 pt-3 text-xs font-semibold uppercase tracking-wide", row.absent ? "text-red-700" : "text-muted")}>
                              {row.text}
                            </td>
                          </tr>
                        ) : (
                          <tr key={row.line.productId} className="border-b border-border last:border-b-0">
                            <td className={clsx("py-2 pr-3", big ? "text-base" : "text-sm", row.line.quantity > 0 ? "text-foreground" : "text-muted")}>{row.line.productName}</td>
                            <td className={clsx("whitespace-nowrap py-2 text-right font-semibold", big ? "text-base" : "text-sm", row.line.quantity > 0 ? "text-foreground" : "text-muted")}>
                              {row.line.quantity > 0 ? `${formatQuantity(row.line.quantity)} ${UNIT_LABELS_RU[row.line.unit]}` : "нет"}
                            </td>
                          </tr>
                        ),
                      )}
                    </tbody>
                  </table>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button type="button" onClick={() => setSharing([p])} className={clsx(btn, "flex-1 border-accent text-accent")}>
                      <Send className="h-5 w-5" strokeWidth={1.75} />В WhatsApp
                    </button>
                    {!phone && (
                      <button type="button" onClick={() => void exportTable([p])} className={btn}>
                        <FileSpreadsheet className="h-4 w-4" strokeWidth={1.75} />
                        Excel
                      </button>
                    )}
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {sharing && <WaybillShareModal make={pictures(sharing)} onClose={() => setSharing(null)} />}
    </div>
  );
}
