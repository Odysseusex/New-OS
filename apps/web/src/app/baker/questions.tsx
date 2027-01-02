"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import clsx from "clsx";
import { ArrowLeft, Check, CheckCircle2, ChevronRight, CircleHelp, PencilLine } from "lucide-react";
import type { BakerQuestionDto } from "@bakery-os/shared";
import { BAKER_QUESTION_TEXT_MAX, BakerQuestionStatus, bakerQuestionLetter } from "@bakery-os/shared";
import { api, ApiError } from "@/lib/api";
import { QuestionPhoto } from "@/components/question-photo";
import { PushOffer } from "./push-offer";

// One part while it is being answered. `own` = the field for own words is open.
type Draft = { option: number | null; dontKnow: boolean; own: boolean; text: string };

const blank = (q: BakerQuestionDto): Draft[] => q.parts.map((p) => ({ option: null, dontKnow: false, own: p.options.length === 0, text: "" }));
const done = (d: Draft) => d.dontKnow || d.option !== null || (d.own && d.text.trim().length > 0);
const draftKey = (q: BakerQuestionDto) => `baker_question_${q.id}_${q.earlier.length}`;
const timeLabel = (iso: string) => new Date(iso).toLocaleString("ru-RU", { timeZone: "Asia/Almaty", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

function startDraft(q: BakerQuestionDto): Draft[] {
  if (q.answers) return q.answers.map((a, i) => ({ option: a.option, dontKnow: a.dontKnow, own: a.text !== null || q.parts[i].options.length === 0, text: a.text ?? "" }));
  try {
    const kept = JSON.parse(localStorage.getItem(draftKey(q)) ?? "null") as Draft[] | null;
    if (Array.isArray(kept) && kept.length === q.parts.length) return kept;
  } catch {
    // an unreadable draft is no draft
  }
  return blank(q);
}

// «Вопросы»: like a test — one question on the screen, tap an answer, send, the next one comes by itself.
export function BakerQuestions({ onBack, onExpired }: { onBack: () => void; onExpired: () => void }) {
  const [open, setOpen] = useState<BakerQuestionDto[] | null>(null);
  const [answered, setAnswered] = useState<BakerQuestionDto[]>([]);
  const [error, setError] = useState<string | null>(null);
  // What is on the screen: the next open question, the list, or one already answered.
  const [screen, setScreen] = useState<{ name: "run" } | { name: "list" } | { name: "look"; question: BakerQuestionDto }>({ name: "run" });
  const [sent, setSent] = useState(0);
  const [skipped, setSkipped] = useState<string[]>([]);

  const load = useCallback(async () => {
    try {
      const mine = await api.baker.questionsMine();
      setOpen(mine.open);
      setAnswered(mine.answered);
      setError(null);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return onExpired();
      setError(err instanceof ApiError ? err.message : "Нет связи с программой. Проверьте интернет.");
    }
  }, [onExpired]);
  useEffect(() => {
    void load();
  }, [load]);

  // Skipped ones come round again after the rest.
  const queue = useMemo(() => {
    const rows = open ?? [];
    const skippedAt = (q: BakerQuestionDto) => skipped.lastIndexOf(q.id);
    return [...rows].sort((a, b) => skippedAt(a) - skippedAt(b) || a.number - b.number);
  }, [open, skipped]);
  const current = screen.name === "run" ? queue[0] : undefined;

  const put = (fresh: BakerQuestionDto) => {
    setOpen((rows) => (rows ?? []).filter((r) => r.id !== fresh.id));
    setAnswered((rows) => [fresh, ...rows.filter((r) => r.id !== fresh.id)]);
  };

  if (open === null) {
    return (
      <main className="mx-auto w-full max-w-xl">
        <Head title="Вопросы" onBack={onBack} />
        <div className="px-4 py-10 text-center text-base text-muted">
          {error ? (
            <>
              <p className="mb-4 text-red-700">{error}</p>
              <button type="button" onClick={load} className="h-14 rounded-2xl bg-accent px-8 text-lg font-semibold text-accent-foreground">
                Обновить
              </button>
            </>
          ) : (
            "Загрузка…"
          )}
        </div>
      </main>
    );
  }

  if (current) {
    return (
      <QuestionForm
        key={current.id}
        question={current}
        position={{ at: sent + 1, of: sent + queue.length }}
        onBack={onBack}
        onList={() => setScreen({ name: "list" })}
        onSkip={queue.length > 1 ? () => setSkipped((s) => [...s, current.id]) : undefined}
        onExpired={onExpired}
        onGone={load}
        onSent={(fresh) => {
          put(fresh);
          setSent((n) => n + 1);
        }}
      />
    );
  }

  if (screen.name === "look") {
    return (
      <Answered
        question={screen.question}
        onBack={() => setScreen({ name: "list" })}
        onExpired={onExpired}
        onChanged={(fresh) => {
          put(fresh);
          setScreen({ name: "look", question: fresh });
        }}
        onGone={() => {
          void load();
          setScreen({ name: "list" });
        }}
      />
    );
  }

  // Everything answered just now.
  if (screen.name === "run" && sent > 0) {
    return (
      <main className="mx-auto flex min-h-screen min-h-[100dvh] w-full max-w-xl flex-col items-center justify-center px-6 text-center">
        <span className="mb-5 flex h-24 w-24 items-center justify-center rounded-full bg-green-50 text-green-700">
          <CheckCircle2 className="h-14 w-14" strokeWidth={1.5} />
        </span>
        <h1 className="text-2xl font-semibold text-foreground">Спасибо!</h1>
        <p className="mt-2 text-lg text-muted">Вы ответили на все вопросы</p>
        <button type="button" onClick={onBack} className="mt-8 h-16 w-full rounded-2xl bg-accent text-xl font-semibold text-accent-foreground active:opacity-90">
          На главную
        </button>
        <button type="button" onClick={() => setScreen({ name: "list" })} className="mt-3 h-14 w-full rounded-2xl border border-border bg-surface text-lg font-medium text-foreground active:bg-surface-muted">
          Мои ответы
        </button>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-xl pb-10">
      <Head title="Вопросы" onBack={onBack} />
      <div className="px-4 pt-4">
        <PushOffer quiet />
        {queue.length > 0 && (
          <section className="mb-6">
            <h2 className="mb-2 text-base font-semibold text-muted">Ждут ответа · {queue.length}</h2>
            <button type="button" onClick={() => setScreen({ name: "run" })} className="mb-3 h-16 w-full rounded-2xl bg-accent text-xl font-semibold text-accent-foreground active:opacity-90">
              Отвечать
            </button>
            <ul className="space-y-2">
              {[...queue]
                .sort((a, b) => a.number - b.number)
                .map((q) => (
                  <Row
                    key={q.id}
                    question={q}
                    onOpen={() => {
                      // This one first, the others behind it in their order.
                      setSkipped(queue.filter((o) => o.id !== q.id).sort((a, b) => a.number - b.number).map((o) => o.id));
                      setScreen({ name: "run" });
                    }}
                  />
                ))}
            </ul>
          </section>
        )}
        {answered.length > 0 && (
          <section>
            <h2 className="mb-2 text-base font-semibold text-muted">Ответы</h2>
            <ul className="space-y-2">
              {answered.map((q) => (
                <Row key={q.id} question={q} onOpen={() => setScreen({ name: "look", question: q })} />
              ))}
            </ul>
          </section>
        )}
        {queue.length === 0 && answered.length === 0 && <p className="py-10 text-center text-lg text-muted">Вопросов нет</p>}
      </div>
    </main>
  );
}

function Head({ title, subtitle, onBack, children }: { title: string; subtitle?: string; onBack: () => void; children?: React.ReactNode }) {
  return (
    <header className="sticky top-0 z-20 border-b border-border bg-background px-3 py-3">
      <div className="flex items-center gap-3">
        <button type="button" onClick={onBack} aria-label="Назад" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-border bg-surface text-foreground">
          <ArrowLeft className="h-6 w-6" strokeWidth={1.75} />
        </button>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-xl font-semibold text-foreground">{title}</h1>
          {subtitle && <p className="truncate text-base text-muted">{subtitle}</p>}
        </div>
        {children}
      </div>
    </header>
  );
}

function Row({ question: q, onOpen }: { question: BakerQuestionDto; onOpen: () => void }) {
  return (
    <li>
      <button type="button" onClick={onOpen} className="flex w-full items-center gap-3 rounded-2xl border border-border bg-surface px-4 py-3 text-left active:bg-surface-muted">
        <span className="min-w-0 flex-1">
          <span className="block text-lg font-semibold leading-snug text-foreground">{q.title}</span>
          <span className="mt-0.5 block text-base text-muted">
            {q.answerTexts ? q.answerTexts.map((t, i) => (q.parts.length > 1 ? `${bakerQuestionLetter(i)}: ${t}` : t)).join(" · ") : `№ ${q.number} · ${timeLabel(q.askedAt)}`}
          </span>
          {q.answeredAt && (
            <span className="mt-0.5 block text-sm text-muted">
              {q.answeredByName} · {timeLabel(q.answeredAt)}
            </span>
          )}
        </span>
        {q.status === BakerQuestionStatus.CLOSED && <span className="shrink-0 rounded-full bg-green-50 px-3 py-1 text-sm font-medium text-green-700">Разобран</span>}
        <ChevronRight className="h-6 w-6 shrink-0 text-muted" strokeWidth={1.75} />
      </button>
    </li>
  );
}

function Photos({ question: q }: { question: BakerQuestionDto }) {
  if (q.photos.length === 0) return null;
  return (
    <div className="mb-5 space-y-3">
      {q.photos.map((p, i) => (
        <QuestionPhoto key={p.id} photo={p} alt={`${q.title}, фото ${i + 1}`} />
      ))}
    </div>
  );
}

function Letter({ index, of }: { index: number; of: number }) {
  if (of < 2) return null;
  return <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-red-600 text-base font-bold text-white">{bakerQuestionLetter(index)}</span>;
}

function QuestionForm({
  question: q,
  position,
  onBack,
  onList,
  onSkip,
  onSent,
  onGone,
  onExpired,
}: {
  question: BakerQuestionDto;
  position: { at: number; of: number } | null;
  onBack: () => void;
  onList?: () => void;
  onSkip?: () => void;
  onSent: (fresh: BakerQuestionDto) => void;
  // Cancelled or dealt with meanwhile: the list is read again.
  onGone: () => void;
  onExpired: () => void;
}) {
  const [draft, setDraft] = useState<Draft[]>(() => startDraft(q));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [gone, setGone] = useState(false);
  const parts = useRef<(HTMLElement | null)[]>([]);
  const fields = useRef<(HTMLTextAreaElement | null)[]>([]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);
  // A locked phone or a closed app loses nothing that was tapped or typed.
  useEffect(() => {
    try {
      localStorage.setItem(draftKey(q), JSON.stringify(draft));
    } catch {
      // the answer simply is not kept
    }
  }, [draft, q]);

  const missing = draft.map((d, i) => (done(d) ? -1 : i)).filter((i) => i >= 0);
  const show = (index: number) => parts.current[index]?.scrollIntoView({ behavior: "smooth", block: "center" });

  // A tapped answer brings the next unanswered part under the thumb.
  const choose = (index: number, next: Partial<Draft>) => {
    const rows = draft.map((d, i) => (i === index ? { ...d, option: null, dontKnow: false, own: q.parts[i].options.length === 0, ...next } : d));
    setDraft(rows);
    setError(null);
    if (next.own) {
      window.setTimeout(() => {
        fields.current[index]?.focus({ preventScroll: true });
        fields.current[index]?.scrollIntoView({ behavior: "smooth", block: "center" });
      }, 30);
      return;
    }
    const following = rows.findIndex((d, i) => i > index && !done(d));
    if (following >= 0) window.setTimeout(() => show(following), 180);
  };

  async function send() {
    if (busy) return;
    if (missing.length > 0) {
      show(missing[0]);
      setError(q.parts.length > 1 ? `Ответьте ещё на: ${missing.map(bakerQuestionLetter).join(", ")}` : "Выберите ответ или напишите свой");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const fresh = await api.baker.answerQuestion(q.id, {
        answers: draft.map((d) => (d.dontKnow ? { dontKnow: true } : d.option !== null ? { option: d.option } : { text: d.text.trim() })),
      });
      try {
        localStorage.removeItem(draftKey(q));
      } catch {
        // nothing to clear
      }
      onSent(fresh);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return onExpired();
      if (err instanceof ApiError && (err.status === 404 || err.status === 409 || err.status === 403)) setGone(true);
      setError(err instanceof ApiError ? err.message : "Не отправилось: нет связи. Ответ сохранён на телефоне, нажмите ещё раз.");
      setBusy(false);
    }
  }

  const small = "flex min-h-[3rem] flex-1 items-center justify-center gap-2 rounded-xl border px-3 text-base font-medium";
  return (
    <main className="mx-auto flex min-h-screen min-h-[100dvh] w-full max-w-xl flex-col">
      <Head title={position && position.of > 1 ? `Вопрос ${position.at} из ${position.of}` : "Вопрос"} onBack={onBack}>
        {onList && (
          <button type="button" onClick={onList} className="h-12 shrink-0 rounded-2xl px-3 text-base font-medium text-muted active:bg-surface-muted">
            Все
          </button>
        )}
      </Head>
      {position && position.of > 1 && (
        <div className="flex gap-1 px-4 pt-3" aria-hidden>
          {Array.from({ length: position.of }, (_, i) => (
            <span key={i} className={clsx("h-1.5 flex-1 rounded-full", i < position.at - 1 ? "bg-green-600" : i === position.at - 1 ? "bg-accent" : "bg-surface-muted")} />
          ))}
        </div>
      )}
      <div className="flex-1 px-4 pb-6 pt-4">
        <h2 className="text-2xl font-semibold leading-tight text-foreground">{q.title}</h2>
        {q.comment && <p className="mt-1.5 text-base text-muted">{q.comment}</p>}
        {q.followUp && (
          <div className="mt-3 rounded-2xl bg-amber-50 px-4 py-3 text-base text-amber-700">
            <p className="font-semibold">Уточните: {q.followUp}</p>
            {q.earlier.slice(-1).map((e, i) => (
              <p key={i} className="mt-1 text-sm">
                Раньше ответили ({e.answeredByName}): {e.answerTexts.join(" · ")}
              </p>
            ))}
          </div>
        )}
        <div className="mt-4">
          <Photos question={q} />
        </div>
        <div className="space-y-4">
          {q.parts.map((p, index) => {
            const d = draft[index];
            return (
              <section
                key={index}
                ref={(el) => {
                  parts.current[index] = el;
                }}
                className="rounded-2xl border border-border bg-surface p-4 shadow-card"
              >
                <h3 className="mb-3 flex items-start gap-3 text-lg font-semibold leading-snug text-foreground">
                  <Letter index={index} of={q.parts.length} />
                  <span className="min-w-0 flex-1 pt-0.5">{p.text}</span>
                </h3>
                {p.options.length > 0 && (
                  <div className="space-y-2" role="radiogroup" aria-label={p.text}>
                    {p.options.map((o, i) => {
                      const on = d.option === i;
                      return (
                        <button
                          key={i}
                          type="button"
                          role="radio"
                          aria-checked={on}
                          onClick={() => choose(index, { option: i })}
                          className={clsx(
                            "flex min-h-[3.5rem] w-full items-center gap-3 rounded-xl border-2 px-3 py-2.5 text-left text-lg leading-snug",
                            on ? "border-green-600 bg-green-50 font-semibold text-green-800" : "border-transparent bg-surface-muted text-foreground active:border-border",
                          )}
                        >
                          <span className={clsx("flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2", on ? "border-green-600 bg-green-600 text-white" : "border-border bg-surface text-base text-muted")}>
                            {on ? <Check className="h-5 w-5" strokeWidth={3} /> : i + 1}
                          </span>
                          <span className="min-w-0 flex-1">{o}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
                {d.own && (
                  <textarea
                    ref={(el) => {
                      fields.current[index] = el;
                    }}
                    value={d.text}
                    onChange={(e) => setDraft(draft.map((r, i) => (i === index ? { ...r, text: e.target.value, option: null, dontKnow: false } : r)))}
                    rows={2}
                    maxLength={BAKER_QUESTION_TEXT_MAX}
                    placeholder={p.hint ?? "Напишите свой ответ"}
                    aria-label={`Свой ответ: ${p.text}`}
                    className={clsx(
                      "block w-full rounded-xl border-2 bg-surface px-3 py-3 text-lg text-foreground outline-none focus:border-accent",
                      p.options.length > 0 && "mt-2",
                      d.text.trim() && !d.dontKnow ? "border-green-600" : "border-border",
                    )}
                  />
                )}
                <div className="mt-2 flex gap-2">
                  <button
                    type="button"
                    aria-pressed={d.dontKnow}
                    onClick={() => choose(index, { dontKnow: true })}
                    className={clsx(small, d.dontKnow ? "border-amber-400 bg-amber-50 text-amber-700" : "border-border text-muted active:bg-surface-muted")}
                  >
                    <CircleHelp className="h-5 w-5" strokeWidth={1.75} />
                    Не знаю
                  </button>
                  {p.options.length > 0 && (
                    <button
                      type="button"
                      aria-pressed={d.own}
                      onClick={() => choose(index, { own: true })}
                      className={clsx(small, d.own ? "border-accent text-accent" : "border-border text-muted active:bg-surface-muted")}
                    >
                      <PencilLine className="h-5 w-5" strokeWidth={1.75} />
                      Свой ответ
                    </button>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      </div>
      <div className="sticky bottom-0 z-10 border-t border-border bg-background px-4 pt-3" style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}>
        {error && <p className="mb-2 rounded-xl bg-red-50 px-3 py-2 text-base text-red-700">{error}</p>}
        {gone ? (
          <button type="button" onClick={onGone} className="h-16 w-full rounded-2xl bg-accent text-xl font-semibold text-accent-foreground active:opacity-90">
            Дальше
          </button>
        ) : (
          <div className="flex gap-2">
            {onSkip && (
              <button type="button" disabled={busy} onClick={onSkip} className="h-16 shrink-0 rounded-2xl border border-border bg-surface px-4 text-base font-medium text-muted active:bg-surface-muted">
                Пропустить
              </button>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={send}
              className={clsx("h-16 min-w-0 flex-1 rounded-2xl text-xl font-semibold active:opacity-90 disabled:opacity-60", missing.length > 0 ? "bg-surface-muted text-muted" : "bg-accent text-accent-foreground")}
            >
              {busy ? "Отправляем…" : missing.length > 0 ? `Осталось: ${missing.length}` : "Отправить"}
            </button>
          </div>
        )}
      </div>
    </main>
  );
}

// An answer given: read back, and changed while nobody has dealt with it.
function Answered({
  question: q,
  onBack,
  onChanged,
  onGone,
  onExpired,
}: {
  question: BakerQuestionDto;
  onBack: () => void;
  onChanged: (fresh: BakerQuestionDto) => void;
  onGone: () => void;
  onExpired: () => void;
}) {
  const [editing, setEditing] = useState(false);
  if (editing) {
    return (
      <QuestionForm
        question={q}
        position={null}
        onBack={() => setEditing(false)}
        onSent={(fresh) => {
          setEditing(false);
          onChanged(fresh);
        }}
        onGone={onGone}
        onExpired={onExpired}
      />
    );
  }
  return (
    <main className="mx-auto w-full max-w-xl pb-10">
      <Head title={`Вопрос № ${q.number}`} subtitle={q.answeredAt ? `${q.answeredByName} · ${timeLabel(q.answeredAt)}` : undefined} onBack={onBack} />
      <div className="px-4 pt-4">
        <h2 className="mb-4 text-2xl font-semibold leading-tight text-foreground">{q.title}</h2>
        {q.status === BakerQuestionStatus.CLOSED && (
          <p className="mb-4 flex items-center gap-2 rounded-2xl bg-green-50 px-4 py-3 text-base text-green-700">
            <CheckCircle2 className="h-5 w-5 shrink-0" strokeWidth={1.75} />
            {q.closeNote ?? "Разобран"}
          </p>
        )}
        <Photos question={q} />
        <div className="space-y-3">
          {q.parts.map((p, i) => (
            <section key={i} className="rounded-2xl border border-border bg-surface p-4">
              <h3 className="flex items-start gap-3 text-base text-muted">
                <Letter index={i} of={q.parts.length} />
                <span className="min-w-0 flex-1 pt-1">{p.text}</span>
              </h3>
              <p className="mt-2 whitespace-pre-wrap text-lg font-semibold text-foreground">{q.answerTexts?.[i]}</p>
            </section>
          ))}
        </div>
        {q.answerable && (
          <button type="button" onClick={() => setEditing(true)} className="mt-5 flex h-14 w-full items-center justify-center gap-2 rounded-2xl border border-border bg-surface text-lg font-medium text-foreground active:bg-surface-muted">
            <PencilLine className="h-5 w-5" strokeWidth={1.75} />
            Изменить ответ
          </button>
        )}
      </div>
    </main>
  );
}
