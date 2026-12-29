"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import clsx from "clsx";
import { ArrowLeft, ChevronDown, ChevronLeft, ChevronRight, Image as ImageIcon, Search, Send, X } from "lucide-react";
import type { BakerCatalogDto, BakerHistoryDto, BakerHistoryEntryDto, SupplierIntakeDto } from "@bakery-os/shared";
import { BAKER_HISTORY_KIND_LABELS_RU, BakerHistoryKind, UNIT_LABELS_RU, bakerSearchMatches } from "@bakery-os/shared";
import { api, ApiError } from "@/lib/api";
import { formatMoney, formatQuantity } from "@/lib/format";
import { bakerNoteWaybill } from "@/lib/waybill";
import { WaybillShareModal } from "@/components/waybill-share-modal";
import { IntakeView } from "./intake";

const KINDS = Object.values(BakerHistoryKind);
const TONE = { good: "bg-green-50 text-green-700", wait: "bg-amber-50 text-amber-700", bad: "bg-red-50 text-red-700" };
const round2 = (n: number) => Math.round(n * 100) / 100;
const timeLabel = (iso: string) => new Date(iso).toLocaleTimeString("ru-RU", { timeZone: "Asia/Almaty", hour: "2-digit", minute: "2-digit" });
// Keys are Almaty dates, so plain UTC arithmetic is exact.
const shiftDay = (key: string, by: number) => {
  const d = new Date(`${key}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + by);
  return d.toISOString().slice(0, 10);
};
const dayTitle = (key: string, today: string) => {
  const text = new Date(`${key}T00:00:00Z`).toLocaleDateString("ru-RU", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" });
  return key === today ? `Сегодня, ${text}` : key === shiftDay(today, -1) ? `Вчера, ${text}` : text[0].toLocaleUpperCase("ru") + text.slice(1);
};

// «История» (owner, 29.12.2026): the bakers look an earlier day up themselves — was it rung up to the neighbours,
// who took what against the salary, what went out. Everyone's entries at the workshop with their author; read-only.
export function BakerHistory({ catalog, kind: initialKind = null, onBack, onExpired }: { catalog: BakerCatalogDto; kind?: BakerHistoryKind | null; onBack: () => void; onExpired: () => void }) {
  const today = catalog.day;
  const [week, setWeek] = useState(false);
  // The day looked at, or the last day of the week looked at. Opens on yesterday: that is what they ask about.
  const [day, setDay] = useState(shiftDay(today, -1));
  const [kind, setKind] = useState<BakerHistoryKind | null>(initialKind);
  const [mineOnly, setMineOnly] = useState(false);
  const [query, setQuery] = useState("");
  const [data, setData] = useState<BakerHistoryDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [intake, setIntake] = useState<SupplierIntakeDto | null>(null);
  const [sharing, setSharing] = useState<string | null>(null);

  const from = week ? shiftDay(day, -6) : day;
  const expired = useRef(onExpired);
  expired.current = onExpired;
  useEffect(() => {
    let live = true;
    setData(null);
    setError(null);
    setOpen(null);
    api.baker
      .history(from, day, catalog.sourceLocationId)
      .then((d) => live && setData(d))
      .catch((err) => {
        if (!live) return;
        if (err instanceof ApiError && err.status === 401) expired.current();
        else setError(err instanceof ApiError ? err.message : "Нет связи. Проверьте интернет.");
      });
    return () => {
      live = false;
    };
  }, [from, day, catalog.sourceLocationId, attempt]);

  // Searched by product, recipient, the person who took the goods or the one who recorded it.
  const found = useMemo(
    () => (data?.entries ?? []).filter((e) => (!mineOnly || e.mine) && (!query.trim() || bakerSearchMatches(query, [e.title, e.byName, e.comment ?? "", ...e.lines.map((l) => l.productName)].join(" ")))),
    [data, mineOnly, query],
  );
  const shown = kind ? found.filter((e) => e.kind === kind) : found;
  const days = Array.from(new Set(shown.map((e) => e.day)));
  const sum = (list: BakerHistoryEntryDto[]) => round2(list.reduce((s, e) => s + (e.total ?? 0), 0));

  async function openIntake(id: string) {
    setBusy(id);
    setActionError(null);
    try {
      setIntake(await api.baker.intake(id));
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) onExpired();
      else setActionError(err instanceof ApiError ? err.message : "Не удалось открыть");
    } finally {
      setBusy(null);
    }
  }

  // The list stays mounted underneath, so «Назад» returns to the same day, filter and place.
  if (intake) return <IntakeView intake={intake} onBack={() => setIntake(null)} />;

  const pick = (active: boolean) =>
    clsx("h-12 flex-1 rounded-2xl border px-2 text-base font-semibold", active ? "border-accent bg-accent text-accent-foreground" : "border-border bg-surface text-foreground active:bg-surface-muted");
  const chip = (active: boolean) =>
    clsx("flex h-10 shrink-0 items-center gap-1.5 rounded-full border px-3 text-base font-medium", active ? "border-accent bg-accent text-accent-foreground" : "border-border bg-surface text-foreground active:bg-surface-muted");
  const arrow = "flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-border bg-surface text-foreground active:bg-surface-muted disabled:opacity-30";
  const move = (by: number) => setDay((d) => (shiftDay(d, by) > today ? today : shiftDay(d, by)));

  return (
    <main className="mx-auto min-h-screen min-h-[100dvh] w-full max-w-xl pb-10">
      <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-border bg-background px-3 py-3">
        <button type="button" onClick={onBack} aria-label="Назад" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-border bg-surface text-foreground">
          <ArrowLeft className="h-6 w-6" strokeWidth={1.75} />
        </button>
        <div className="min-w-0">
          <h1 className="truncate text-xl font-semibold text-foreground">История</h1>
          <p className="truncate text-base text-muted">{catalog.sourceLocationName}</p>
        </div>
      </header>

      <div className="px-4 pt-4">
        <div className="mb-2 flex gap-2">
          <button type="button" onClick={() => (setWeek(false), setDay(today))} className={pick(!week && day === today)}>
            Сегодня
          </button>
          <button type="button" onClick={() => (setWeek(false), setDay(shiftDay(today, -1)))} className={pick(!week && day === shiftDay(today, -1))}>
            Вчера
          </button>
          <button type="button" onClick={() => (setWeek(true), setDay(today))} className={pick(week)}>
            Неделя
          </button>
        </div>
        <div className="mb-3 flex items-center gap-2">
          <button type="button" onClick={() => move(week ? -7 : -1)} aria-label={week ? "Предыдущая неделя" : "Предыдущий день"} className={arrow}>
            <ChevronLeft className="h-6 w-6" strokeWidth={1.75} />
          </button>
          {week ? (
            <p className="flex h-12 min-w-0 flex-1 items-center justify-center rounded-2xl border border-border bg-surface text-lg text-foreground">
              {from.slice(8)}.{from.slice(5, 7)} – {day.slice(8)}.{day.slice(5, 7)}
            </p>
          ) : (
            <input
              type="date"
              value={day}
              max={today}
              onChange={(e) => e.target.value && setDay(e.target.value > today ? today : e.target.value)}
              aria-label="День"
              className="h-12 min-w-0 flex-1 rounded-2xl border border-border bg-surface px-3 text-center text-lg text-foreground"
            />
          )}
          <button type="button" disabled={day >= today} onClick={() => move(week ? 7 : 1)} aria-label={week ? "Следующая неделя" : "Следующий день"} className={arrow}>
            <ChevronRight className="h-6 w-6" strokeWidth={1.75} />
          </button>
        </div>

        <div className="relative mb-3">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-6 w-6 -translate-y-1/2 text-muted" strokeWidth={1.75} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Товар, имя, точка"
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

        <div className="mb-4 flex flex-wrap gap-2">
          <button type="button" onClick={() => setKind(null)} className={chip(kind === null)}>
            Всё
          </button>
          {KINDS.map((k) => {
            const count = found.filter((e) => e.kind === k).length;
            // An empty kind is left out, except the one being looked at.
            if (count === 0 && kind !== k) return null;
            return (
              <button key={k} type="button" onClick={() => setKind(kind === k ? null : k)} className={chip(kind === k)}>
                {BAKER_HISTORY_KIND_LABELS_RU[k]}
                {data && <span className="opacity-70">{count}</span>}
              </button>
            );
          })}
          <button type="button" onClick={() => setMineOnly((v) => !v)} aria-pressed={mineOnly} className={chip(mineOnly)}>
            Только мои
          </button>
        </div>

        {actionError && <p className="mb-3 rounded-2xl bg-red-50 px-4 py-3 text-base text-red-700">{actionError}</p>}
        {error ? (
          <div className="rounded-2xl bg-red-50 px-4 py-4 text-center">
            <p className="mb-3 text-base text-red-700">{error}</p>
            <button type="button" onClick={() => setAttempt((n) => n + 1)} className="h-12 rounded-2xl bg-accent px-6 text-base font-semibold text-accent-foreground">
              Повторить
            </button>
          </div>
        ) : !data ? (
          <p className="py-10 text-center text-base text-muted">Загрузка…</p>
        ) : shown.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border px-4 py-8 text-center">
            <p className="text-base text-muted">{kind ? `«${BAKER_HISTORY_KIND_LABELS_RU[kind]}»: ` : ""}{query.trim() ? "не найдено" : "записей нет"}</p>
            {!week && (
              <button type="button" onClick={() => setWeek(true)} className="mt-4 h-12 rounded-2xl border border-accent px-5 text-base font-semibold text-accent">
                Посмотреть за неделю
              </button>
            )}
          </div>
        ) : (
          <>
            {(kind === BakerHistoryKind.NEIGHBOR || kind === BakerHistoryKind.DEFECT || kind === BakerHistoryKind.SALARY) && (
              <div className="mb-4 flex items-baseline justify-between gap-3 rounded-2xl border border-border bg-surface px-4 py-3 shadow-card">
                <span className="text-base text-muted">
                  {kind !== BakerHistoryKind.SALARY
                    ? `Наличные ${formatMoney(sum(shown.filter((e) => e.payment === "CASH")))} · Kaspi ${formatMoney(sum(shown.filter((e) => e.payment !== "CASH")))}`
                    : "Итого"}
                </span>
                <span className="shrink-0 text-xl font-semibold text-foreground">{formatMoney(sum(shown))}</span>
              </div>
            )}
            {days.map((d) => (
              <section key={d} className="mb-5">
                <h2 className="mb-2 text-base font-semibold text-muted">{dayTitle(d, today)}</h2>
                <ul className="space-y-2">
                  {shown
                    .filter((e) => e.day === d)
                    .map((e) => (
                      <li key={e.key} className="overflow-hidden rounded-2xl border border-border bg-surface">
                        <button type="button" onClick={() => setOpen(open === e.key ? null : e.key)} aria-expanded={open === e.key} className="flex w-full items-start gap-2 px-4 py-3 text-left active:bg-surface-muted">
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm text-muted">
                              {timeLabel(e.at)}
                              {kind === null && ` · ${BAKER_HISTORY_KIND_LABELS_RU[e.kind]}`} · {e.mine ? "вы" : e.byName}
                            </span>
                            <span className="mt-0.5 flex items-baseline justify-between gap-3">
                              <span className="min-w-0 text-lg font-semibold leading-snug text-foreground">{e.title}</span>
                              {e.total !== null && <span className="shrink-0 text-lg font-semibold text-foreground">{formatMoney(e.total)}</span>}
                            </span>
                            {open !== e.key && e.lines.length > 0 && (
                              <span className="mt-0.5 line-clamp-2 block text-base text-muted">
                                {e.lines.map((l) => `${l.productName} ${formatQuantity(l.quantity)}`).join(", ")}
                              </span>
                            )}
                            {(e.comment || e.kind === BakerHistoryKind.INTAKE) && (
                              <span className="mt-0.5 block text-base text-muted">{[e.kind === BakerHistoryKind.INTAKE ? e.payment : null, e.comment].filter(Boolean).join(" · ")}</span>
                            )}
                            {e.status && <span className={clsx("mt-1.5 inline-block rounded-full px-3 py-1 text-sm font-medium", TONE[e.status.tone])}>{e.status.text}</span>}
                          </span>
                          <ChevronDown className={clsx("mt-1 h-5 w-5 shrink-0 text-muted transition-transform", open === e.key && "rotate-180")} strokeWidth={1.75} />
                        </button>
                        {open === e.key && <Details entry={e} mayOpen={e.mine || catalog.seesAll} busy={busy === e.documentId} onIntake={openIntake} onShare={setSharing} />}
                      </li>
                    ))}
                </ul>
              </section>
            ))}
          </>
        )}
      </div>
      {sharing && <WaybillShareModal load={async () => [bakerNoteWaybill(await api.baker.note(sharing))]} onClose={() => setSharing(null)} />}
    </main>
  );
}

function Details({ entry, mayOpen, busy, onIntake, onShare }: { entry: BakerHistoryEntryDto; mayOpen: boolean; busy: boolean; onIntake: (id: string) => void; onShare: (id: string) => void }) {
  const button = "mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-accent text-base font-semibold text-accent disabled:opacity-50";
  return (
    <div className="border-t border-border px-4 pb-4 pt-2">
      {entry.lines.length > 0 && (
        <ul className="divide-y divide-border">
          {entry.lines.map((l, i) => (
            <li key={i} className="flex items-baseline justify-between gap-3 py-2 text-base">
              <span className="min-w-0 flex-1 text-foreground">{l.productName}</span>
              <span className="shrink-0 text-right text-foreground">
                {formatQuantity(l.quantity)} {UNIT_LABELS_RU[l.unit]}
                {l.unitPrice !== null && <span className="block text-sm text-muted">× {formatMoney(l.unitPrice)} = {formatMoney(round2(l.quantity * l.unitPrice))}</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
      {entry.kind === BakerHistoryKind.INTAKE &&
        (mayOpen && entry.documentId ? (
          <button type="button" disabled={busy} onClick={() => onIntake(entry.documentId!)} className={button}>
            <ImageIcon className="h-5 w-5" strokeWidth={1.75} />
            {busy ? "Открываем…" : "Фото и что занесли"}
          </button>
        ) : (
          <p className="py-2 text-base text-muted">Фото открывает тот, кто их отправил: {entry.byName}</p>
        ))}
      {entry.kind === BakerHistoryKind.NOTE && mayOpen && entry.documentId && (
        <button type="button" onClick={() => onShare(entry.documentId!)} className={button}>
          <Send className="h-5 w-5" strokeWidth={1.75} />
          Отправить в WhatsApp
        </button>
      )}
    </div>
  );
}
