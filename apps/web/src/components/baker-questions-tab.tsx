"use client";

import { useCallback, useEffect, useState } from "react";
import clsx from "clsx";
import { RefreshCw } from "lucide-react";
import type { BakerQuestionDto } from "@bakery-os/shared";
import { BAKER_QUESTION_STATUS_LABELS_RU, BakerQuestionStatus, bakerQuestionLetter } from "@bakery-os/shared";
import { api, ApiError } from "@/lib/api";
import { QuestionPhoto } from "@/components/question-photo";

const timeLabel = (iso: string) => new Date(iso).toLocaleString("ru-RU", { timeZone: "Asia/Almaty", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
const TONES: Record<BakerQuestionStatus, string> = {
  [BakerQuestionStatus.DRAFT]: "bg-surface-muted text-muted",
  [BakerQuestionStatus.OPEN]: "bg-amber-50 text-amber-700",
  [BakerQuestionStatus.ANSWERED]: "bg-green-50 text-green-700",
  [BakerQuestionStatus.CLOSED]: "bg-surface-muted text-muted",
  [BakerQuestionStatus.CANCELLED]: "bg-surface-muted text-muted",
};
const FILTERS: { key: BakerQuestionStatus | ""; label: string }[] = [
  { key: "", label: "Все" },
  { key: BakerQuestionStatus.OPEN, label: "Ждут ответа" },
  { key: BakerQuestionStatus.ANSWERED, label: "Ответили" },
  { key: BakerQuestionStatus.CLOSED, label: "Разобраны" },
];

// Производство → «Вопросы»: what was asked of the workshop and what was answered. The questions themselves are
// put by «Помощник» through the API (docs/ASSISTANT.md).
export function BakerQuestionsTab() {
  const [filter, setFilter] = useState<BakerQuestionStatus | "">("");
  const [rows, setRows] = useState<BakerQuestionDto[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(
    (quiet = false) => {
      if (!quiet) setRows(null);
      return api.baker
        .questions(filter || undefined)
        .then((list) => {
          setRows(list);
          setError(null);
        })
        .catch((err) => {
          if (quiet) return;
          setRows([]);
          setError(err instanceof ApiError ? err.message : "Не удалось загрузить вопросы");
        });
    },
    [filter],
  );
  useEffect(() => {
    void load();
    const timer = window.setInterval(() => document.visibilityState === "visible" && load(true), 60_000);
    return () => window.clearInterval(timer);
  }, [load]);

  async function act(q: BakerQuestionDto, what: "close" | "cancel") {
    if (busy) return;
    if (what === "cancel" && !window.confirm(`Отменить вопрос № ${q.number}? С телефонов он пропадёт.`)) return;
    setBusy(q.id);
    try {
      if (what === "close") await api.baker.closeQuestion(q.id, { answeredAt: q.answeredAt ?? undefined });
      else await api.baker.cancelQuestion(q.id);
      setError(null);
      await load(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Не удалось сохранить");
    } finally {
      setBusy(null);
    }
  }

  const button = "flex items-center gap-1.5 rounded-xl border border-border px-3.5 py-2 text-sm text-foreground hover:bg-surface-muted disabled:opacity-50";
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1 rounded-xl bg-surface-muted p-1">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => setFilter(f.key)}
              className={clsx("rounded-lg px-3 py-1.5 text-sm", filter === f.key ? "bg-surface font-medium text-foreground shadow-card" : "text-muted hover:text-foreground")}
            >
              {f.label}
            </button>
          ))}
        </div>
        <button type="button" onClick={() => load()} className={button}>
          <RefreshCw className="h-4 w-4" strokeWidth={1.75} />
          Обновить
        </button>
      </div>
      {error && <div className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
      {rows === null && <p className="text-sm text-muted">Загрузка…</p>}
      {rows !== null && rows.length === 0 && !error && <p className="rounded-2xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted">Вопросов нет</p>}
      <div className="space-y-3">
        {(rows ?? []).map((q) => (
          <div key={q.id} className="rounded-2xl border border-border bg-surface p-4">
            <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
              <div className="min-w-0 flex-1">
                <p className="text-base font-semibold text-foreground">
                  № {q.number} · {q.title}
                </p>
                <p className="mt-0.5 text-sm text-muted">
                  {timeLabel(q.askedAt)} · кому: {q.assignees.length > 0 ? q.assignees.map((a) => a.name).join(", ") : "всем"}
                </p>
              </div>
              <span className={clsx("rounded-full px-2.5 py-0.5 text-xs font-medium", TONES[q.status])}>{BAKER_QUESTION_STATUS_LABELS_RU[q.status]}</span>
            </div>
            <div className="mt-3 flex flex-col gap-4 md:flex-row">
              {q.photos.length > 0 && (
                <div className="flex shrink-0 flex-col gap-2 md:w-64">
                  {q.photos.map((p, i) => (
                    <QuestionPhoto key={p.id} photo={p} alt={`Вопрос № ${q.number}, фото ${i + 1}`} />
                  ))}
                </div>
              )}
              <dl className="min-w-0 flex-1 space-y-3">
                {q.parts.map((p, i) => (
                  <div key={i}>
                    <dt className="text-sm text-muted">
                      {q.parts.length > 1 ? `${bakerQuestionLetter(i)}. ` : ""}
                      {p.text}
                    </dt>
                    <dd className={clsx("mt-0.5 whitespace-pre-wrap text-base", q.answerTexts ? "font-semibold text-foreground" : "text-muted")}>{q.answerTexts?.[i] ?? "—"}</dd>
                  </div>
                ))}
                {q.answeredAt && (
                  <p className="text-sm text-muted">
                    {q.answeredByName} · {timeLabel(q.answeredAt)}
                  </p>
                )}
                {q.followUp && <p className="text-sm text-amber-700">Переспросили: {q.followUp}</p>}
                {q.earlier.map((e, i) => (
                  <p key={i} className="text-sm text-muted">
                    Раньше ({e.answeredByName}, {timeLabel(e.answeredAt)}): {e.answerTexts.join(" · ")}
                  </p>
                ))}
                {q.closedAt && (
                  <p className="text-sm text-muted">
                    {BAKER_QUESTION_STATUS_LABELS_RU[q.status]}: {q.closedByName} · {timeLabel(q.closedAt)}
                    {q.closeNote ? ` · ${q.closeNote}` : ""}
                  </p>
                )}
              </dl>
            </div>
            {(q.status === BakerQuestionStatus.OPEN || q.status === BakerQuestionStatus.ANSWERED || q.status === BakerQuestionStatus.DRAFT) && (
              <div className="mt-3 flex flex-wrap justify-end gap-2">
                <button type="button" disabled={busy !== null} onClick={() => act(q, "cancel")} className={button}>
                  Отменить вопрос
                </button>
                {q.status === BakerQuestionStatus.ANSWERED && (
                  <button type="button" disabled={busy !== null} onClick={() => act(q, "close")} className="rounded-xl bg-accent px-3.5 py-2 text-sm font-medium text-accent-foreground hover:opacity-90 disabled:opacity-50">
                    Разобран
                  </button>
                )}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
