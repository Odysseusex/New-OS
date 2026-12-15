"use client";

import { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { ArrowLeft, Camera, ChevronRight, Images, Send, X } from "lucide-react";
import type { BakerCatalogDto, SupplierIntakeDocumentDto, SupplierIntakeDto, SupplierIntakeMineFilter } from "@bakery-os/shared";
import {
  SUPPLIER_INTAKE_MAX_PHOTOS,
  SUPPLIER_INTAKE_MINE_PAGE,
  SUPPLIER_INTAKE_PAYMENT_LABELS_RU,
  SupplierIntakePayment,
  SupplierIntakeStatus,
} from "@bakery-os/shared";
import { api, ApiError, fetchApiBlob } from "@/lib/api";
import { WaybillShareModal } from "@/components/waybill-share-modal";
import { formatMoney } from "@/lib/format";
import { shrinkIntakePhoto } from "@/lib/intake-photo";
import { AuthedImage } from "@/components/authed-image";

// Owner, 26.11.2026: the business pays suppliers from Kaspi only (Kaspi Gold) — no BCC, no till cash.
// Older intakes keep whatever they were sent with (the enum values stay).
// «В долг» = a debt to the SUPPLIER (owner, 12.12.2026: back after being removed on 30.11.2026); a debt to a
// participant is still their personal account. Order on screen: Kaspi, the participants, «В долг».
const PAYMENTS_BEFORE = [SupplierIntakePayment.KASPI];
const PAYMENTS_AFTER = [SupplierIntakePayment.CREDIT];
const timeLabel = (iso: string) =>
  new Date(iso).toLocaleString("ru-RU", { timeZone: "Asia/Almaty", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

type Shot = { key: string; dataUrl: string };

// «Приход от поставщика»: photograph the supplier's накладная, say where it was brought and how it was
// paid, send. It is a draft for whoever enters the goods — nothing moves here.
export function IntakeForm({
  catalog,
  onBack,
  onDone,
  onExpired,
}: {
  catalog: BakerCatalogDto;
  onBack: () => void;
  onDone: (text: string) => void;
  onExpired: () => void;
}) {
  const places = [
    { id: catalog.sourceLocationId, name: catalog.sourceLocationName },
    ...catalog.recipients.filter((r) => r.kind === "location").map((r) => ({ id: r.id, name: r.name })),
  ];
  const [shots, setShots] = useState<Shot[]>([]);
  const [locationId, setLocationId] = useState(places[0].id);
  // «Как оплатили»: one of the fixed ways, or a participant's own money (their personal account).
  const [payment, setPayment] = useState<SupplierIntakePayment | null>(null);
  const [personalId, setPersonalId] = useState<string | null>(null);
  const [supplier, setSupplier] = useState("");
  const [total, setTotal] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // An intake already created by a failed attempt, and how many of its photos reached the server:
  // «Отправить» again continues it instead of making a second one.
  const started = useRef<{ id: string; uploaded: number } | null>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);

  async function addFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    setError(null);
    setBusy("Готовим фото…");
    try {
      const room = SUPPLIER_INTAKE_MAX_PHOTOS - shots.length;
      const picked = Array.from(files).slice(0, Math.max(room, 0));
      if (picked.length < files.length) setError(`Не больше ${SUPPLIER_INTAKE_MAX_PHOTOS} фото в одном приходе`);
      const next: Shot[] = [];
      for (const file of picked) next.push({ key: `${Date.now()}-${Math.random()}`, dataUrl: await shrinkIntakePhoto(file) });
      setShots((cur) => [...cur, ...next]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Не удалось добавить фото");
    } finally {
      setBusy(null);
    }
  }

  async function send() {
    if (busy) return;
    if (shots.length === 0) return setError("Сфотографируйте накладную");
    if (!payment) return setError("Выберите, как оплатили");
    const sum = total.trim() ? Number(total.trim().replace(/\s/g, "").replace(",", ".")) : undefined;
    if (sum !== undefined && !(Number.isFinite(sum) && sum >= 0)) return setError("Проверьте итог с накладной");
    setError(null);
    try {
      if (!started.current) {
        setBusy("Отправляем…");
        const created = await api.baker.createIntake({
          locationId,
          payment,
          paymentAccountId: payment === SupplierIntakePayment.PERSONAL ? (personalId ?? undefined) : undefined,
          supplierName: supplier.trim() || undefined,
          total: sum === undefined ? undefined : Math.round(sum * 100) / 100,
        });
        started.current = { id: created.id, uploaded: 0 };
      }
      const job = started.current;
      for (let i = job.uploaded; i < shots.length; i += 1) {
        setBusy(`Фото ${i + 1} из ${shots.length}…`);
        await api.baker.addIntakePhoto(job.id, shots[i].dataUrl);
        job.uploaded = i + 1;
      }
      setBusy("Отправляем…");
      const sent = await api.baker.sendIntake(job.id);
      onDone(`Приход № ${sent.number} отправлен: ${sent.photos.length} фото, ${sent.locationName}`);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return onExpired();
      setError(err instanceof ApiError ? err.message : "Не удалось отправить. Проверьте интернет и нажмите «Отправить» ещё раз — фото сохранены.");
    } finally {
      setBusy(null);
    }
  }

  const locked = started.current !== null;
  const choice = (active: boolean) =>
    clsx("min-h-[3.5rem] rounded-2xl border px-3 py-2 text-lg font-medium", active ? "border-accent bg-accent text-accent-foreground" : "border-border bg-surface text-foreground");
  const field = "h-14 w-full rounded-2xl border border-border bg-surface px-4 text-lg text-foreground outline-none focus:border-accent";

  return (
    <main className="mx-auto flex min-h-screen min-h-[100dvh] w-full max-w-xl flex-col">
      <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-border bg-background px-3 py-3">
        <button type="button" onClick={onBack} aria-label="Назад" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-border bg-surface text-foreground">
          <ArrowLeft className="h-6 w-6" strokeWidth={1.75} />
        </button>
        <div className="min-w-0">
          <h1 className="truncate text-xl font-semibold text-foreground">Приход от поставщика</h1>
          <p className="truncate text-base text-muted">Фото накладной</p>
        </div>
      </header>

      <div className="flex-1 px-4 pb-32 pt-4">
        <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { void addFiles(e.target.files); e.target.value = ""; }} />
        <input ref={galleryRef} type="file" accept="image/*" multiple hidden onChange={(e) => { void addFiles(e.target.files); e.target.value = ""; }} />

        {shots.length > 0 && (
          <div className="mb-3 grid grid-cols-3 gap-2">
            {shots.map((s, i) => (
              <div key={s.key} className="relative overflow-hidden rounded-2xl border border-border bg-surface">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={s.dataUrl} alt={`Фото ${i + 1}`} className="aspect-[3/4] w-full object-cover" />
                {!locked && (
                  <button
                    type="button"
                    onClick={() => setShots((cur) => cur.filter((x) => x.key !== s.key))}
                    aria-label={`Убрать фото ${i + 1}`}
                    className="absolute right-1 top-1 flex h-10 w-10 items-center justify-center rounded-full bg-surface text-foreground shadow-card"
                  >
                    <X className="h-5 w-5" strokeWidth={2} />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
        {!locked && shots.length < SUPPLIER_INTAKE_MAX_PHOTOS && (
          <div className="mb-6 grid grid-cols-2 gap-2">
            <button type="button" onClick={() => cameraRef.current?.click()} disabled={!!busy} className="flex h-20 flex-col items-center justify-center gap-1 rounded-2xl bg-accent text-lg font-semibold text-accent-foreground disabled:opacity-50">
              <Camera className="h-7 w-7" strokeWidth={1.75} />
              {shots.length === 0 ? "Сфотографировать" : "Ещё страница"}
            </button>
            <button type="button" onClick={() => galleryRef.current?.click()} disabled={!!busy} className="flex h-20 flex-col items-center justify-center gap-1 rounded-2xl border border-border bg-surface text-lg font-medium text-foreground disabled:opacity-50">
              <Images className="h-7 w-7" strokeWidth={1.75} />
              Из галереи
            </button>
          </div>
        )}

        <h2 className="mb-2 text-base font-semibold text-muted">Куда привезли</h2>
        <div className="mb-5 grid grid-cols-2 gap-2">
          {places.map((p) => (
            <button key={p.id} type="button" disabled={locked} onClick={() => setLocationId(p.id)} className={choice(locationId === p.id)}>
              {p.name}
            </button>
          ))}
        </div>

        <h2 className="mb-2 text-base font-semibold text-muted">Как оплатили</h2>
        <div className="mb-5 grid grid-cols-2 gap-2">
          {PAYMENTS_BEFORE.map((p) => (
            <button
              key={p}
              type="button"
              disabled={locked}
              onClick={() => {
                setPayment(p);
                setPersonalId(null);
                setError(null);
              }}
              className={choice(payment === p)}
            >
              {SUPPLIER_INTAKE_PAYMENT_LABELS_RU[p]}
            </button>
          ))}
          {catalog.personalAccounts.map((a) => (
            <button
              key={a.id}
              type="button"
              disabled={locked}
              onClick={() => {
                setPayment(SupplierIntakePayment.PERSONAL);
                setPersonalId(a.id);
                setError(null);
              }}
              className={choice(payment === SupplierIntakePayment.PERSONAL && personalId === a.id)}
            >
              {a.name}
            </button>
          ))}
          {PAYMENTS_AFTER.map((p) => (
            <button
              key={p}
              type="button"
              disabled={locked}
              onClick={() => {
                setPayment(p);
                setPersonalId(null);
                setError(null);
              }}
              className={choice(payment === p)}
            >
              {SUPPLIER_INTAKE_PAYMENT_LABELS_RU[p]}
            </button>
          ))}
        </div>

        <h2 className="mb-2 text-base font-semibold text-muted">Если знаете</h2>
        <div className="space-y-2">
          <input value={supplier} disabled={locked} onChange={(e) => setSupplier(e.target.value)} placeholder="Поставщик" maxLength={120} className={field} />
          <input
            value={total}
            disabled={locked}
            onChange={(e) => setTotal(e.target.value.replace(/[^\d.,\s]/g, ""))}
            inputMode="decimal"
            placeholder="Итог с накладной, ₸"
            className={field}
          />
        </div>
        {error && <p className="mt-4 rounded-2xl bg-red-50 px-4 py-3 text-base text-red-700">{error}</p>}
      </div>

      <footer className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-surface px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
        <div className="mx-auto flex w-full max-w-xl items-center gap-3">
          <p className="min-w-0 flex-1 text-base text-muted">Фото: {shots.length}</p>
          <button type="button" onClick={send} disabled={!!busy} className="h-16 shrink-0 rounded-2xl bg-accent px-8 text-xl font-semibold text-accent-foreground disabled:opacity-40">
            {busy ?? "Отправить"}
          </button>
        </div>
      </footer>
    </main>
  );
}

// The baker's own intakes of the last days with what became of each; a tap opens one.
// On the home screen: the latest few, and the way to every earlier one.
export function MyIntakes({ intakes, onOpen, onAll }: { intakes: SupplierIntakeDto[]; onOpen: (intake: SupplierIntakeDto) => void; onAll: () => void }) {
  if (intakes.length === 0) return null;
  return (
    <section className="mt-6">
      <h2 className="mb-2 text-lg font-semibold text-foreground">Мои приходы</h2>
      <ul className="space-y-2">
        {intakes.slice(0, HOME_INTAKES).map((i) => (
          <li key={i.id}>
            <IntakeRow intake={i} onOpen={onOpen} />
          </li>
        ))}
      </ul>
      <button
        type="button"
        onClick={onAll}
        className="mt-2 flex h-14 w-full items-center justify-center gap-2 rounded-2xl border border-border bg-surface text-lg font-medium text-foreground active:bg-surface-muted"
      >
        Все мои приходы
        <ChevronRight className="h-5 w-5" strokeWidth={1.75} />
      </button>
    </section>
  );
}

const HOME_INTAKES = 3;

function IntakeRow({ intake: i, onOpen }: { intake: SupplierIntakeDto; onOpen: (intake: SupplierIntakeDto) => void }) {
  return (
    <button
      type="button"
      onClick={() => onOpen(i)}
      className="flex w-full items-center gap-3 rounded-2xl border border-border bg-surface px-4 py-3 text-left active:bg-surface-muted"
    >
      <span className="min-w-0 flex-1">
        <span className="block truncate text-lg font-semibold leading-snug text-foreground">{i.supplierName || `Приход № ${i.number}`}</span>
        <span className="mt-0.5 block text-base text-muted">
          № {i.number} · {timeLabel(i.createdAt)} · фото {i.photos.length} · {i.paymentLabel}
          {i.total !== null ? ` · ${formatMoney(i.total)}` : ""}
        </span>
        <span className="mt-1.5 flex">
          <IntakeStatus status={i.status} />
        </span>
        {i.status === SupplierIntakeStatus.REJECTED && i.rejectReason && <span className="mt-2 block text-base text-red-700">Причина: {i.rejectReason}</span>}
      </span>
      <ChevronRight className="h-6 w-6 shrink-0 text-muted" strokeWidth={1.75} />
    </button>
  );
}

const dayKey = (iso: string) => new Date(iso).toLocaleDateString("sv-SE", { timeZone: "Asia/Almaty" });
function dayTitle(key: string): string {
  const today = dayKey(new Date().toISOString());
  const yesterday = dayKey(new Date(Date.now() - 86_400_000).toISOString());
  if (key === today) return "Сегодня";
  if (key === yesterday) return "Вчера";
  const [y, m, d] = key.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d, 12));
  const sameYear = key.slice(0, 4) === today.slice(0, 4);
  return date.toLocaleDateString("ru-RU", { timeZone: "UTC", day: "numeric", month: "long", ...(sameYear ? {} : { year: "numeric" }), weekday: "short" });
}

const FILTERS: { key: SupplierIntakeMineFilter; label: string }[] = [
  { key: "all", label: "Все" },
  { key: "waiting", label: "Ждут" },
  { key: "posted", label: "В базе" },
  { key: "rejected", label: "Отклонены" },
];
const EMPTY: Record<SupplierIntakeMineFilter, string> = {
  all: "Приходов ещё нет",
  waiting: "Все приходы занесены в базу",
  posted: "Пока ни один приход не занесён",
  rejected: "Отклонённых приходов нет",
};
const plural = (n: number) => (n % 10 === 1 && n % 100 !== 11 ? "приход" : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? "прихода" : "приходов");

// «Мои приходы»: every intake the baker ever sent, by day, newest first, read in pages, with what became of
// each (owner, 15.12.2026: the bakers kept asking him whether a photo they sent was in the books).
export function AllIntakes({ onOpen, onBack, onExpired }: { onOpen: (intake: SupplierIntakeDto) => void; onBack: () => void; onExpired: () => void }) {
  const [filter, setFilter] = useState<SupplierIntakeMineFilter>("all");
  const [list, setList] = useState<SupplierIntakeDto[] | null>(null);
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // A page answering after the filter was changed again is dropped.
  const asked = useRef(0);

  async function load(which: SupplierIntakeMineFilter, before?: number) {
    const ticket = ++asked.current;
    setBusy(true);
    setError(null);
    try {
      const page = await api.baker.myIntakes(before, which);
      if (ticket !== asked.current) return;
      setList((prev) => (before === undefined ? page : [...(prev ?? []), ...page]));
      setMore(page.length >= SUPPLIER_INTAKE_MINE_PAGE);
    } catch (err) {
      if (ticket !== asked.current) return;
      if (err instanceof ApiError && err.status === 401) return onExpired();
      setError(err instanceof Error ? err.message : "Не удалось загрузить приходы");
    } finally {
      if (ticket === asked.current) setBusy(false);
    }
  }
  useEffect(() => {
    setList(null);
    void load(filter);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter]);

  const groups: { key: string; items: SupplierIntakeDto[] }[] = [];
  for (const i of list ?? []) {
    const key = i.day;
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.items.push(i);
    else groups.push({ key, items: [i] });
  }

  return (
    <main className="mx-auto flex min-h-screen min-h-[100dvh] w-full max-w-xl flex-col">
      <header className="sticky top-0 z-20 border-b border-border bg-background px-3 pb-3 pt-3">
        <div className="flex items-center gap-3">
          <button type="button" onClick={onBack} aria-label="Назад" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-border bg-surface text-foreground">
            <ArrowLeft className="h-6 w-6" strokeWidth={1.75} />
          </button>
          <h1 className="truncate text-xl font-semibold text-foreground">Мои приходы</h1>
        </div>
        <div className="mt-3 grid grid-cols-4 gap-1 rounded-2xl bg-surface-muted p-1">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => setFilter(f.key)}
              className={clsx(
                "h-11 rounded-xl text-base font-medium",
                filter === f.key ? "bg-surface text-foreground shadow-card" : "text-muted active:bg-surface",
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
      </header>
      <div className="flex-1 px-4 pb-10 pt-4">
        {error && <p className="mb-4 rounded-2xl bg-red-50 px-4 py-3 text-base text-red-700">{error}</p>}
        {list === null && !error && <p className="py-10 text-center text-base text-muted">Загрузка…</p>}
        {list && list.length === 0 && <p className="py-10 text-center text-base text-muted">{EMPTY[filter]}</p>}
        {groups.map((g) => (
          <section key={g.key} className="mb-5">
            <h2 className="mb-2 flex items-baseline justify-between gap-3 text-base font-semibold text-muted">
              <span className="first-letter:uppercase">{dayTitle(g.key)}</span>
              <span className="text-sm font-normal">
                {g.items.length} {plural(g.items.length)}
              </span>
            </h2>
            <ul className="space-y-2">
              {g.items.map((i) => (
                <li key={i.id}>
                  <IntakeRow intake={i} onOpen={onOpen} />
                </li>
              ))}
            </ul>
          </section>
        ))}
        {list && more && (
          <button
            type="button"
            disabled={busy}
            onClick={() => load(filter, list[list.length - 1].number)}
            className="flex h-14 w-full items-center justify-center rounded-2xl border border-border bg-surface text-lg font-medium text-foreground active:bg-surface-muted disabled:opacity-50"
          >
            {busy ? "Загрузка…" : "Показать раньше"}
          </button>
        )}
      </div>
    </main>
  );
}

// In the baker's words: the question they ask is «is it in the books yet?».
const STATUS_WORDS: Record<SupplierIntakeStatus, string> = {
  [SupplierIntakeStatus.UPLOADING]: "Не отправлен до конца",
  [SupplierIntakeStatus.SENT]: "Ждёт проведения",
  [SupplierIntakeStatus.POSTED]: "Занесён в базу",
  [SupplierIntakeStatus.REJECTED]: "Отклонён",
};

function IntakeStatus({ status }: { status: SupplierIntakeStatus }) {
  return (
    <span
      className={clsx(
        "rounded-full px-3 py-1 text-sm font-medium",
        status === SupplierIntakeStatus.POSTED ? "bg-green-50 text-green-700" : status === SupplierIntakeStatus.REJECTED ? "bg-red-50 text-red-700" : "bg-amber-50 text-amber-700",
      )}
    >
      {STATUS_WORDS[status]}
    </span>
  );
}

const quantityLabel = (n: number) => n.toLocaleString("ru-RU", { maximumFractionDigits: 3 });

// What the bakery entered from this intake: the purchase order's lines as delivered.
function EnteredDocument({ intakeId, bakerTotal }: { intakeId: string; bakerTotal: number | null }) {
  const [doc, setDoc] = useState<SupplierIntakeDocumentDto | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    api.baker
      .intakeDocument(intakeId)
      .then((r) => live && setDoc(r.document))
      .catch((err) => live && setError(err instanceof Error ? err.message : "Не удалось загрузить"));
    return () => {
      live = false;
    };
  }, [intakeId]);
  if (error) return <p className="mb-5 rounded-2xl bg-red-50 px-4 py-3 text-base text-red-700">Что занесли — не удалось загрузить: {error}</p>;
  if (doc === undefined) return <p className="mb-5 text-base text-muted">Загрузка того, что занесли…</p>;
  if (doc === null) return null;
  const differs = bakerTotal !== null && Math.abs(bakerTotal - doc.total) >= 1;
  return (
    <section className="mb-5">
      <h2 className="mb-2 text-base font-semibold text-muted">
        Что занесли{doc.number !== null ? ` · заказ поставщику № ${doc.number}` : ""}
      </h2>
      <div className="rounded-2xl border border-border bg-surface px-4">
        {doc.lines.map((line, index) => (
          <div key={index} className="border-b border-border py-2.5 last:border-0">
            <div className="flex justify-between gap-3 text-base">
              <span className="min-w-0 font-medium text-foreground">{line.productName}</span>
              <span className="shrink-0 font-medium text-foreground">{formatMoney(line.amount)}</span>
            </div>
            <div className="text-sm text-muted">
              {quantityLabel(line.quantity)} {line.unit} × {formatMoney(line.unitPrice)}
            </div>
          </div>
        ))}
        <div className="flex justify-between gap-3 border-t border-border py-3 text-lg font-semibold text-foreground">
          <span>Итого занесено</span>
          <span>{formatMoney(doc.total)}</span>
        </div>
      </div>
      <p className="mt-2 text-sm text-muted">
        {doc.supplierName} · {doc.locationName}
      </p>
      {differs && (
        <p className="mt-2 rounded-2xl bg-amber-50 px-4 py-3 text-base text-amber-700">
          На накладной вы указали {formatMoney(bakerTotal!)}, занесено {formatMoney(doc.total)}
        </p>
      )}
    </section>
  );
}

// One sent intake, read back: where, how paid, what became of it, and its photos (a tap shows one full screen).
export function IntakeView({ intake, onBack }: { intake: SupplierIntakeDto; onBack: () => void }) {
  const [zoom, setZoom] = useState<number | null>(null);
  // Which photos go to WhatsApp: all of them, or the one open full screen.
  const [sharing, setSharing] = useState<number[] | null>(null);
  const row = (label: string, value: string) => (
    <div className="flex justify-between gap-4 border-b border-border py-2.5 text-base last:border-0">
      <span className="text-muted">{label}</span>
      <span className="text-right font-medium text-foreground">{value}</span>
    </div>
  );
  return (
    <main className="mx-auto flex min-h-screen min-h-[100dvh] w-full max-w-xl flex-col">
      <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-border bg-background px-3 py-3">
        <button type="button" onClick={onBack} aria-label="Назад" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-border bg-surface text-foreground">
          <ArrowLeft className="h-6 w-6" strokeWidth={1.75} />
        </button>
        <div className="min-w-0">
          <h1 className="truncate text-xl font-semibold text-foreground">Приход № {intake.number}</h1>
          <p className="truncate text-base text-muted">{timeLabel(intake.createdAt)}</p>
        </div>
      </header>
      <div className="flex-1 px-4 pb-10 pt-4">
        <div className="mb-4 flex"><IntakeStatus status={intake.status} /></div>
        {intake.status === SupplierIntakeStatus.REJECTED && intake.rejectReason && (
          <p className="mb-4 rounded-2xl bg-red-50 px-4 py-3 text-base text-red-700">Причина: {intake.rejectReason}</p>
        )}
        {intake.status === SupplierIntakeStatus.SENT && (
          <p className="mb-4 rounded-2xl bg-amber-50 px-4 py-3 text-base text-amber-700">Фото получены, приход ещё не занесён в базу</p>
        )}
        {intake.status === SupplierIntakeStatus.POSTED && (
          <p className="mb-4 rounded-2xl bg-green-50 px-4 py-3 text-base text-green-700">
            {intake.resolvedAt ? `Занесён ${timeLabel(intake.resolvedAt)}` : "Занесён в базу"}
            {intake.document ? ` · ${intake.document}` : ""}
          </p>
        )}
        {intake.status === SupplierIntakeStatus.POSTED && <EnteredDocument intakeId={intake.id} bakerTotal={intake.total} />}
        <div className="mb-5 rounded-2xl border border-border bg-surface px-4">
          {row("Куда привезли", intake.locationName)}
          {row("Как оплатили", intake.paymentLabel)}
          {intake.supplierName && row("Поставщик", intake.supplierName)}
          {intake.total !== null && row("Итог с накладной", formatMoney(intake.total))}
        </div>
        <h2 className="mb-2 text-base font-semibold text-muted">Фото ({intake.photos.length})</h2>
        <div className="grid grid-cols-2 gap-2">
          {intake.photos.map((p, index) => (
            <AuthedImage
              key={p.id}
              path={p.path}
              alt={`Приход № ${intake.number}, фото ${index + 1}`}
              onClick={() => setZoom(index)}
              className="aspect-[3/4] w-full rounded-2xl border border-border bg-surface-muted object-cover text-muted"
            />
          ))}
        </div>
        {intake.photos.length > 0 && (
          <button
            type="button"
            onClick={() => setSharing(intake.photos.map((_, index) => index))}
            className="mt-4 flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-accent text-lg font-medium text-accent-foreground active:opacity-90"
          >
            <Send className="h-5 w-5" strokeWidth={1.75} />
            {intake.photos.length > 1 ? `Отправить фото (${intake.photos.length}) в WhatsApp` : "Отправить фото в WhatsApp"}
          </button>
        )}
      </div>
      {zoom !== null && (
        <div className="fixed inset-0 z-50 flex flex-col bg-black" role="dialog" aria-label="Фото накладной">
          <div className="flex items-center justify-between px-3 py-3 text-white">
            <span className="text-base">
              Фото {zoom + 1} из {intake.photos.length}
            </span>
            <div className="flex gap-2">
              <button type="button" onClick={() => setSharing([zoom])} aria-label="Отправить это фото" className="flex h-12 items-center gap-2 rounded-full bg-white px-4 text-base font-medium text-black">
                <Send className="h-5 w-5" strokeWidth={1.75} />
                Отправить
              </button>
              <button type="button" onClick={() => setZoom(null)} aria-label="Закрыть" className="flex h-12 w-12 items-center justify-center rounded-full bg-white text-black">
                <X className="h-6 w-6" strokeWidth={2} />
              </button>
            </div>
          </div>
          <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto">
            <AuthedImage path={intake.photos[zoom].path} alt={`Фото ${zoom + 1}`} className="max-h-full max-w-full object-contain text-white" />
          </div>
          {intake.photos.length > 1 && (
            <div className="grid grid-cols-2 gap-2 p-3">
              <button type="button" disabled={zoom === 0} onClick={() => setZoom(zoom - 1)} className="h-14 rounded-2xl bg-white text-lg font-medium text-black disabled:opacity-30">
                Назад
              </button>
              <button type="button" disabled={zoom === intake.photos.length - 1} onClick={() => setZoom(zoom + 1)} className="h-14 rounded-2xl bg-white text-lg font-medium text-black disabled:opacity-30">
                Дальше
              </button>
            </div>
          )}
        </div>
      )}
      {sharing && (
        <WaybillShareModal
          make={async () =>
            Promise.all(
              sharing.map(async (index) => {
                const photo = intake.photos[index];
                const blob = await fetchApiBlob(photo.path);
                const ext = blob.type === "image/png" ? "png" : "jpg";
                const name = intake.photos.length > 1 ? `Приход № ${intake.number}, фото ${index + 1}.${ext}` : `Приход № ${intake.number}.${ext}`;
                return { key: photo.id, alt: `Приход № ${intake.number}, фото ${index + 1}`, blob, name };
              }),
            )
          }
          onClose={() => setSharing(null)}
        />
      )}
    </main>
  );
}
