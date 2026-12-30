"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { Banknote, CheckCircle2, CreditCard, Gift, Printer, ReceiptText, ScanLine, Send } from "lucide-react";
import {
  GIFT_CERTIFICATE_CANCEL_ROLES,
  GIFT_CERTIFICATE_GIFT_ROLES,
  GIFT_CERTIFICATE_MAX,
  GIFT_CERTIFICATE_MIN,
  GIFT_CERTIFICATE_PAYMENT_LABELS_RU,
  GIFT_CERTIFICATE_VIEW_ROLES,
  GiftCertificatePayment,
  GiftCertificateStatus,
  parseCertificateBarcode,
  TILL_ROLES,
  type GiftCertificateDto,
  type IssueGiftCertificateRequestDto,
} from "@bakery-os/shared";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { formatMoney } from "@/lib/format";
import { certificateDay, certificateFileName, certificatePng, printCertificate, type CertificateFace } from "@/lib/gift-certificate-image";
import { printCertificateSlip } from "@/lib/gift-certificate-slip";
import { Modal } from "@/components/modal";
import { AmountField } from "@/components/numeric-keypad";
import { TextField } from "@/components/text-keypad";
import { WaybillShareModal } from "@/components/waybill-share-modal";

const PRESETS = [5000, 10_000, 20_000, 50_000];
const faceOf = (c: GiftCertificateDto): CertificateFace => ({ number: c.number, code: c.code ?? "", amount: c.amount, recipient: c.recipient, expiresAt: c.expiresAt, madeAt: c.preparedAt ?? c.issuedAt });
const newClientId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
const message = (err: unknown, fallback: string) => (err instanceof ApiError ? err.message : fallback);

// The certificate just made (or opened again): the picture, print, WhatsApp.
export function CertificateReady({ certificates }: { certificates: GiftCertificateDto[] }) {
  return (
    <div className="space-y-6">
      {certificates.map((c) => (
        <ReadyOne key={c.id} certificate={c} />
      ))}
    </div>
  );
}

function ReadyOne({ certificate }: { certificate: GiftCertificateDto }) {
  const [pictures, setPictures] = useState<{ card: string; slip: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);

  // Both printed forms are drawn before the press: a browser opens a print window only inside the press.
  useEffect(() => {
    let alive = true;
    const urls: string[] = [];
    const draw = async (form: "card" | "slip") => {
      const url = URL.createObjectURL(await certificatePng(faceOf(certificate), form));
      urls.push(url);
      return url;
    };
    Promise.all([draw("card"), draw("slip")])
      .then(([card, slip]) => alive && setPictures({ card, slip }))
      .catch(() => alive && setError("Не удалось нарисовать сертификат"));
    return () => {
      alive = false;
      // The print window may still be reading the picture.
      window.setTimeout(() => urls.forEach((u) => URL.revokeObjectURL(u)), 60_000);
    };
  }, [certificate]);

  const print = (form: "card" | "slip") => {
    if (pictures && !printCertificate(pictures[form], form)) setError("Браузер заблокировал окно печати — разрешите всплывающие окна для этого сайта");
  };
  const button = "flex items-center justify-center gap-2 rounded-xl border border-border px-3 py-3 text-sm font-semibold text-foreground transition hover:bg-surface-muted disabled:opacity-40";
  return (
    <div>
      <div className="mb-4 overflow-hidden rounded-2xl border border-border bg-surface-muted" style={{ aspectRatio: "2480 / 1160" }}>
        {pictures && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={pictures.card} alt={`Подарочный сертификат № ${certificate.number}`} className="h-full w-full" />
        )}
      </div>
      <div className="grid gap-2 sm:grid-cols-3">
        <button type="button" disabled={!pictures} onClick={() => print("card")} className={clsx(button, "!border-accent bg-accent !text-accent-foreground hover:!bg-accent hover:opacity-90")}>
          <Printer className="h-4 w-4" /> Печать на А4
        </button>
        <button type="button" disabled={!pictures} onClick={() => print("slip")} className={button}>
          <ReceiptText className="h-4 w-4" /> На чековой ленте
        </button>
        <button type="button" onClick={() => setSharing(true)} className={button}>
          <Send className="h-4 w-4" /> В WhatsApp
        </button>
      </div>
      {error && <p className="mt-3 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
      {sharing && (
        <WaybillShareModal
          onClose={() => setSharing(false)}
          make={async () => [
            {
              key: certificate.id,
              alt: `Подарочный сертификат № ${certificate.number}`,
              blob: await certificatePng(faceOf(certificate), "phone"),
              name: certificateFileName(faceOf(certificate)),
            },
          ]}
        />
      )}
    </div>
  );
}

type Terminal = IssueGiftCertificateRequestDto["terminalPayment"];
interface PayStep {
  total: number;
  busy: boolean;
  onClose: () => void;
}

// «Сертификаты»: selling a paper prepared ahead (scan it, take the money), making a new one of any sum
// (not for the till's own staff), and the ones already issued. `cash` / `card` are the till's own payment
// windows; without them (Продажи) only a gift can be made here.
export function GiftCertificatesModal({
  locationId,
  paper: scanned,
  onClose,
  onNeedPin,
  cash,
  card,
}: {
  locationId?: string;
  // A prepared one the till has just scanned.
  paper?: GiftCertificateDto | null;
  onClose: () => void;
  // The point's shared login: the cashier's PIN comes before any money.
  onNeedPin?: () => void;
  cash?: (step: PayStep & { onPaid: () => void }) => React.ReactNode;
  card?: (step: PayStep & { onPaid: (terminal?: Terminal) => void }) => React.ReactNode;
}) {
  const { user } = useAuth();
  const canGift = !!user && GIFT_CERTIFICATE_GIFT_ROLES.includes(user.role);
  const canIssue = (!!cash || canGift) && !!user && !TILL_ROLES.includes(user.role);
  const seesAll = !!user && GIFT_CERTIFICATE_VIEW_ROLES.includes(user.role);
  const tabs = [...(cash ? (["sell"] as const) : []), ...(canIssue ? (["new"] as const) : []), "list" as const];
  const [tab, setTab] = useState<"sell" | "new" | "list">(cash ? "sell" : "list");
  const [paper, setPaper] = useState<GiftCertificateDto | null>(scanned ?? null);
  const [sold, setSold] = useState<GiftCertificateDto | null>(null);
  const [amount, setAmount] = useState("");
  const [recipient, setRecipient] = useState("");
  const [paying, setPaying] = useState<"cash" | "card" | null>(null);
  const [made, setMade] = useState<GiftCertificateDto | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // What was sent and refused: the money may already be taken, so the same request goes again.
  const [unfinished, setUnfinished] = useState<{ again: () => void; terminal: boolean } | null>(null);

  const selling = tab === "sell";
  const sum = selling ? (paper?.amount ?? 0) : Number(amount);
  const valid = Number.isInteger(sum) && sum >= GIFT_CERTIFICATE_MIN && sum <= GIFT_CERTIFICATE_MAX;

  async function issue(dto: IssueGiftCertificateRequestDto) {
    setBusy(true);
    setError(null);
    try {
      setMade(await api.giftCertificates.issue(dto));
      setUnfinished(null);
      setAmount("");
      setRecipient("");
    } catch (err) {
      setError(message(err, "Не удалось выпустить сертификат"));
      if (dto.payment !== GiftCertificatePayment.GIFT) setUnfinished({ again: () => issue(dto), terminal: !!dto.terminalPayment });
    } finally {
      setBusy(false);
      setPaying(null);
    }
  }
  async function sell(code: string, payment: GiftCertificatePayment, terminalPayment?: Terminal) {
    setBusy(true);
    setError(null);
    try {
      const done = await api.giftCertificates.sell({ code, payment, locationId, ...(terminalPayment ? { terminalPayment } : {}) });
      setSold(done);
      // By itself, so that no buyer leaves without it.
      if (done.paid) printCertificateSlip(done);
      setUnfinished(null);
      setPaper(null);
    } catch (err) {
      setError(message(err, "Не удалось провести продажу сертификата"));
      if (payment !== GiftCertificatePayment.GIFT) setUnfinished({ again: () => sell(code, payment, terminalPayment), terminal: !!terminalPayment });
    } finally {
      setBusy(false);
      setPaying(null);
    }
  }
  const settle = (payment: GiftCertificatePayment, terminal?: Terminal) =>
    selling ? paper?.code && sell(paper.code, payment, terminal) : issue(draft(payment, terminal));
  const draft = (payment: GiftCertificatePayment, terminalPayment?: Terminal): IssueGiftCertificateRequestDto => ({
    amount: sum,
    payment,
    locationId,
    recipient: recipient.trim() || undefined,
    clientId: newClientId(),
    ...(terminalPayment ? { terminalPayment } : {}),
  });
  const pay = (mode: "cash" | "card") => (onNeedPin ? onNeedPin() : setPaying(mode));

  if (made) {
    return (
      <Modal title={`Сертификат № ${made.number} на ${formatMoney(made.amount)}`} onClose={onClose} width="max-w-2xl">
        <CertificateReady certificates={[made]} />
      </Modal>
    );
  }

  const big = "flex items-center justify-center gap-2 rounded-xl px-4 py-3.5 text-base font-semibold transition hover:opacity-90 disabled:opacity-40";
  return (
    <>
      <Modal title="Подарочный сертификат" onClose={unfinished ? () => {} : onClose} width="max-w-2xl">
        {tabs.length > 1 && (
          <div className="mb-4 flex gap-1 rounded-xl bg-surface-muted p-1">
            {tabs.map((t) => (
              <button
                key={t}
                type="button"
                disabled={!!unfinished}
                onClick={() => {
                  setTab(t);
                  setError(null);
                }}
                className={clsx("flex-1 rounded-lg py-2 text-sm font-medium transition", tab === t ? "bg-surface text-foreground shadow-sm" : "text-muted hover:text-foreground")}
              >
                {t === "sell" ? "Продать" : t === "new" ? "Новый" : seesAll ? "Все сертификаты" : "Проданные сегодня"}
              </button>
            ))}
          </div>
        )}
        {tab === "list" ? (
          <CertificateList onOpen={setMade} />
        ) : (
          <div className="space-y-4">
            {selling ? (
              <PaperToSell
                paper={paper}
                sold={sold}
                locked={!!unfinished}
                onPaper={(c) => {
                  setPaper(c);
                  setSold(null);
                  setError(null);
                }}
              />
            ) : (
              <>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {PRESETS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    disabled={!!unfinished}
                    onClick={() => setAmount(String(p))}
                    className={clsx("rounded-xl border px-3 py-3 text-base font-semibold transition", sum === p ? "border-accent bg-accent text-accent-foreground" : "border-border text-foreground hover:bg-surface-muted")}
                  >
                    {formatMoney(p)}
                  </button>
                ))}
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <p className="mb-1.5 text-sm font-medium text-foreground">Сумма</p>
                  <AmountField value={amount} onChange={setAmount} title="Сумма сертификата" unit="₸" max={GIFT_CERTIFICATE_MAX} placeholder="Другая сумма" />
                </div>
                <div>
                  <p className="mb-1.5 text-sm font-medium text-foreground">Кому</p>
                  <TextField value={recipient} onChange={setRecipient} title="Кому подарок" maxLength={80} placeholder="Не обязательно" className="!py-2.5 !text-lg" />
                </div>
              </div>
              {amount !== "" && !valid && (
                <p className="text-sm text-red-600">
                  От {formatMoney(GIFT_CERTIFICATE_MIN)} до {formatMoney(GIFT_CERTIFICATE_MAX)}, без тиын
                </p>
              )}
              </>
            )}
            {error && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
            {unfinished ? (
              <div className="rounded-xl bg-amber-50 px-4 py-3">
                <p className="text-sm font-medium text-amber-900">Деньги приняты, а сертификат {selling ? "не продан" : "не выпущен"}. Не берите оплату второй раз.</p>
                <div className="mt-2 flex gap-2">
                  <button type="button" disabled={busy} onClick={unfinished.again} className="flex-1 rounded-xl bg-accent px-4 py-2.5 text-sm font-medium text-accent-foreground disabled:opacity-40">
                    {busy ? "…" : "Повторить"}
                  </button>
                  {/* Cash can simply be handed back; a card payment cannot be forgotten. */}
                  {!unfinished.terminal && (
                    <button type="button" disabled={busy} onClick={() => setUnfinished(null)} className="rounded-xl border border-border bg-surface px-4 py-2.5 text-sm text-foreground">
                      Вернул деньги
                    </button>
                  )}
                </div>
              </div>
            ) : selling && !paper ? null : (
              <div className="grid grid-cols-2 gap-2">
                {cash && card && (
                  <>
                    <button type="button" disabled={!valid || busy} onClick={() => pay("cash")} className={clsx(big, "bg-accent text-accent-foreground")}>
                      <Banknote className="h-5 w-5" /> Наличные
                    </button>
                    <button type="button" disabled={!valid || busy} onClick={() => pay("card")} className={clsx(big, "bg-accent text-accent-foreground")}>
                      <CreditCard className="h-5 w-5" /> Карта
                    </button>
                  </>
                )}
                {canGift && (
                  <button type="button" disabled={!valid || busy} onClick={() => settle(GiftCertificatePayment.GIFT)} className={clsx(big, "col-span-2 border border-border text-foreground")}>
                    <Gift className="h-5 w-5" /> Подарок от пекарни, без оплаты
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </Modal>
      {paying === "cash" && cash?.({ total: sum, busy, onClose: () => setPaying(null), onPaid: () => settle(GiftCertificatePayment.CASH) })}
      {paying === "card" && card?.({ total: sum, busy, onClose: () => setPaying(null), onPaid: (terminal) => settle(GiftCertificatePayment.CARD, terminal) })}
    </>
  );
}

// The paper being sold: scan it, see its sum.
function PaperToSell({ paper, sold, locked, onPaper }: { paper: GiftCertificateDto | null; sold: GiftCertificateDto | null; locked: boolean; onPaper: (c: GiftCertificateDto | null) => void }) {
  const [typed, setTyped] = useState("");
  const [error, setError] = useState<string | null>(null);
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!paper) box.current?.focus();
  }, [paper, sold]);

  function read(raw: string) {
    const code = parseCertificateBarcode(raw);
    setTyped("");
    if (!code) return setError("Это не подарочный сертификат");
    setError(null);
    api.giftCertificates
      .lookup(code)
      .then((c) => (c.status === GiftCertificateStatus.PREPARED ? onPaper(c) : setError(`Сертификат № ${c.number} уже продан`)))
      .catch((err) => setError(message(err, "Не удалось проверить сертификат")));
  }

  if (paper) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-surface-muted px-5 py-4">
        <div>
          <p className="text-sm text-muted">Сертификат № {paper.number}</p>
          <p className="text-3xl font-semibold text-foreground">{formatMoney(paper.amount)}</p>
        </div>
        {!locked && (
          <button type="button" onClick={() => onPaper(null)} className="rounded-xl border border-border bg-surface px-4 py-2.5 text-sm font-medium text-foreground">
            Другой
          </button>
        )}
      </div>
    );
  }
  return (
    <div className="space-y-3">
      {sold && (
        <div className="flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-3 text-base font-semibold text-emerald-800">
          <CheckCircle2 className="h-5 w-5 shrink-0" />
          <span className="flex-1">
            Продан: № {sold.number} на {formatMoney(sold.amount)}
          </span>
          {sold.paid && (
            <button type="button" onClick={() => printCertificateSlip(sold)} className="flex items-center gap-2 rounded-xl border border-emerald-300 bg-surface px-4 py-2 text-sm font-semibold text-emerald-800">
              <Printer className="h-4 w-4" /> Чек
            </button>
          )}
        </div>
      )}
      <div className="flex items-center gap-3 rounded-2xl border-2 border-dashed border-border px-4 py-3">
        <ScanLine className="h-7 w-7 shrink-0 text-accent" />
        <input
          ref={box}
          value={typed}
          inputMode="numeric"
          onChange={(e) => {
            setTyped(e.target.value);
            // Some scanners send no Enter: thirteen right digits are a whole code.
            if (parseCertificateBarcode(e.target.value)) read(e.target.value);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && typed.trim()) {
              e.preventDefault();
              read(typed);
            }
          }}
          placeholder="Отсканируйте сертификат"
          className="w-full bg-transparent py-3 text-lg text-foreground outline-none"
        />
      </div>
      {error && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
    </div>
  );
}

const dayTime = (iso: string) => new Date(iso).toLocaleString("ru-RU", { timeZone: "Asia/Almaty", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

// How a photographed barcode would be spent: sold here and used here the same day.
const sameDay = (c: GiftCertificateDto) => !!c.usedAt && c.usedLocationName === c.locationName && dayTime(c.issuedAt).slice(0, 5) === dayTime(c.usedAt).slice(0, 5);

function stateOf(c: GiftCertificateDto): { label: string; className: string } {
  if (c.status === GiftCertificateStatus.USED) return { label: "Использован", className: "bg-surface-muted text-muted" };
  if (c.status === GiftCertificateStatus.CANCELLED) return { label: "Аннулирован", className: "bg-red-50 text-red-700" };
  if (c.expired) return { label: "Срок истёк", className: "bg-amber-50 text-amber-800" };
  if (c.status === GiftCertificateStatus.PREPARED) return { label: "Не продан", className: "bg-sky-50 text-sky-800" };
  return { label: "Действует", className: "bg-emerald-50 text-emerald-700" };
}

function CertificateList({ onOpen }: { onOpen: (c: GiftCertificateDto) => void }) {
  const { user } = useAuth();
  const seesAll = !!user && GIFT_CERTIFICATE_VIEW_ROLES.includes(user.role);
  const canCancel = !!user && GIFT_CERTIFICATE_CANCEL_ROLES.includes(user.role);
  const [rows, setRows] = useState<GiftCertificateDto[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<"all" | "active" | "prepared">("all");
  const [cancelling, setCancelling] = useState<GiftCertificateDto | null>(null);

  const load = useCallback(() => {
    api.giftCertificates
      .list()
      .then((r) => {
        setRows(r);
        setError(null);
      })
      .catch((err) => setError(message(err, "Не удалось загрузить сертификаты")));
  }, []);
  useEffect(load, [load]);

  const live = (rows ?? []).filter((c) => c.status === GiftCertificateStatus.ACTIVE);
  const unsold = (rows ?? []).filter((c) => c.status === GiftCertificateStatus.PREPARED);
  const shown = filter === "active" ? live : filter === "prepared" ? unsold : (rows ?? []);
  if (error && !rows) return <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>;
  if (!rows) return <p className="py-8 text-center text-sm text-muted">Загрузка…</p>;
  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-3 text-sm">
        <span className="text-muted">
          Не использовано: <b className="text-foreground">{live.length}</b> на <b className="text-foreground">{formatMoney(live.reduce((s, c) => s + c.amount, 0))}</b>
        </span>
        {seesAll && (
          <select value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)} className="rounded-xl border border-border bg-surface px-3 py-2 text-foreground">
            <option value="all">Все</option>
            <option value="active">Действуют ({live.length})</option>
            <option value="prepared">Не проданы ({unsold.length})</option>
          </select>
        )}
      </div>
      {error && <p className="mb-3 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
      {shown.length === 0 && <p className="py-8 text-center text-sm text-muted">{seesAll ? "Сертификатов нет" : "Сегодня сертификатов не продавали"}</p>}
      <div className="divide-y divide-border">
        {shown.map((c) => {
          const state = stateOf(c);
          const prepared = c.status === GiftCertificateStatus.PREPARED;
          const usable = c.status === GiftCertificateStatus.ACTIVE || prepared;
          return (
            <div key={c.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
              <div className="min-w-0 flex-1">
                <p className="text-base font-semibold text-foreground">
                  № {c.number} · {formatMoney(c.amount)}
                  <span className={clsx("ml-2 rounded-lg px-2 py-0.5 text-xs font-medium", state.className)}>{state.label}</span>
                </p>
                <p className="mt-0.5 text-xs text-muted">
                  {[dayTime(c.issuedAt), c.locationName, c.payment ? GIFT_CERTIFICATE_PAYMENT_LABELS_RU[c.payment] : prepared || c.preparedAt ? null : "По возврату", prepared || (c.preparedAt && !c.payment) ? null : c.issuedByName, c.recipient, usable ? `до ${certificateDay(c.expiresAt)}` : null]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                {c.usedAt && (
                  <p className="mt-0.5 text-xs text-muted">
                    Чек № {c.usedSaleNumber} · {dayTime(c.usedAt)} · {c.usedLocationName} · {formatMoney(c.usedAmount ?? 0)} · {c.usedByName}
                  </p>
                )}
                {sameDay(c) && seesAll && <p className="mt-0.5 text-xs font-medium text-amber-700">Продан и использован в один день на одной точке</p>}
                {c.cancelReason && <p className="mt-0.5 text-xs text-muted">{[c.cancelledByName, c.cancelReason].filter(Boolean).join(" · ")}</p>}
              </div>
              {!seesAll && c.status === GiftCertificateStatus.ACTIVE && c.paid && c.payment && (
                <button type="button" onClick={() => printCertificateSlip(c)} className="flex items-center gap-2 rounded-xl border border-border px-3 py-2 text-sm font-medium text-foreground hover:bg-surface-muted">
                  <Printer className="h-4 w-4" /> Чек
                </button>
              )}
              {usable && !c.expired && (seesAll || c.payment === null) && (
                <button
                  type="button"
                  onClick={() =>
                    api.giftCertificates
                      .get(c.id)
                      .then(onOpen)
                      .catch((err) => setError(message(err, "Не удалось открыть сертификат")))
                  }
                  className="rounded-xl border border-border px-3 py-2 text-sm font-medium text-foreground hover:bg-surface-muted"
                >
                  Открыть
                </button>
              )}
              {usable && canCancel && (
                <button type="button" onClick={() => setCancelling(c)} className="rounded-xl px-2 py-2 text-sm text-muted hover:text-red-600">
                  Аннулировать
                </button>
              )}
            </div>
          );
        })}
      </div>
      {cancelling && (
        <CancelModal
          certificate={cancelling}
          onClose={() => setCancelling(null)}
          onDone={() => {
            setCancelling(null);
            load();
          }}
        />
      )}
    </div>
  );
}

function CancelModal({ certificate, onClose, onDone }: { certificate: GiftCertificateDto; onClose: () => void; onDone: () => void }) {
  const [reason, setReason] = useState("");
  const [refund, setRefund] = useState(!certificate.expired);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function submit() {
    setBusy(true);
    setError(null);
    try {
      await api.giftCertificates.cancel(certificate.id, { reason: reason.trim(), refund: certificate.paid && refund });
      onDone();
    } catch (err) {
      setError(message(err, "Не удалось аннулировать"));
      setBusy(false);
    }
  }
  return (
    <Modal title={`Аннулировать сертификат № ${certificate.number}?`} onClose={onClose} width="max-w-md">
      <div className="space-y-4">
        {certificate.paid && (
          <div className="grid grid-cols-2 gap-2">
            {[true, false].map((v) => (
              <button
                key={String(v)}
                type="button"
                onClick={() => setRefund(v)}
                className={clsx("rounded-xl border px-3 py-3 text-sm font-semibold", refund === v ? "border-accent bg-accent text-accent-foreground" : "border-border text-foreground")}
              >
                {v ? `Вернуть ${formatMoney(certificate.amount)}` : "Без возврата денег"}
              </button>
            ))}
          </div>
        )}
        <div>
          <p className="mb-1.5 text-sm font-medium text-foreground">Причина</p>
          <TextField value={reason} onChange={setReason} title="Причина" maxLength={300} withDigits className="!py-2.5" />
        </div>
        {error && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
        <button type="button" data-submit disabled={busy || reason.trim().length < 5} onClick={submit} className="w-full rounded-xl bg-red-600 py-3 text-sm font-semibold text-white disabled:opacity-40">
          {busy ? "…" : "Аннулировать"}
        </button>
      </div>
    </Modal>
  );
}
