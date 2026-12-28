"use client";

import { useCallback, useEffect, useState } from "react";
import clsx from "clsx";
import { Banknote, CreditCard, Gift, Printer, ReceiptText, Send } from "lucide-react";
import {
  GIFT_CERTIFICATE_GIFT_ROLES,
  GIFT_CERTIFICATE_MAX,
  GIFT_CERTIFICATE_MIN,
  GIFT_CERTIFICATE_PAYMENT_LABELS_RU,
  GIFT_CERTIFICATE_VIEW_ROLES,
  GiftCertificatePayment,
  GiftCertificateStatus,
  SALE_RETURN_ROLES,
  type GiftCertificateDto,
  type IssueGiftCertificateRequestDto,
} from "@bakery-os/shared";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { formatMoney } from "@/lib/format";
import { certificateDay, certificateFileName, certificatePng, printCertificate, type CertificateFace } from "@/lib/gift-certificate-image";
import { Modal } from "@/components/modal";
import { AmountField } from "@/components/numeric-keypad";
import { TextField } from "@/components/text-keypad";
import { WaybillShareModal } from "@/components/waybill-share-modal";

const PRESETS = [5000, 10_000, 20_000, 50_000];
const faceOf = (c: GiftCertificateDto): CertificateFace => ({ number: c.number, code: c.code ?? "", amount: c.amount, recipient: c.recipient, expiresAt: c.expiresAt });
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

// «Сертификаты»: a new one, and the ones already issued. `cash` / `card` are the till's own payment
// windows; without them (Продажи) only a gift can be made here.
export function GiftCertificatesModal({
  locationId,
  onClose,
  onNeedPin,
  cash,
  card,
}: {
  locationId?: string;
  onClose: () => void;
  // The point's shared login: the cashier's PIN comes before any money.
  onNeedPin?: () => void;
  cash?: (step: PayStep & { onPaid: () => void }) => React.ReactNode;
  card?: (step: PayStep & { onPaid: (terminal?: Terminal) => void }) => React.ReactNode;
}) {
  const { user } = useAuth();
  const canGift = !!user && GIFT_CERTIFICATE_GIFT_ROLES.includes(user.role);
  const canIssue = !!cash || canGift;
  const [tab, setTab] = useState<"new" | "list">(cash ? "new" : "list");
  const [amount, setAmount] = useState("");
  const [recipient, setRecipient] = useState("");
  const [paying, setPaying] = useState<"cash" | "card" | null>(null);
  const [made, setMade] = useState<GiftCertificateDto | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // What was sent and refused: the money may already be taken, so the same request goes again.
  const [unfinished, setUnfinished] = useState<IssueGiftCertificateRequestDto | null>(null);

  const sum = Number(amount);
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
      if (dto.payment !== GiftCertificatePayment.GIFT) setUnfinished(dto);
    } finally {
      setBusy(false);
      setPaying(null);
    }
  }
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
        {canIssue && (
          <div className="mb-4 flex gap-1 rounded-xl bg-surface-muted p-1">
            {(["new", "list"] as const).map((t) => (
              <button
                key={t}
                type="button"
                disabled={!!unfinished}
                onClick={() => setTab(t)}
                className={clsx("flex-1 rounded-lg py-2 text-sm font-medium transition", tab === t ? "bg-surface text-foreground shadow-sm" : "text-muted hover:text-foreground")}
              >
                {t === "new" ? "Новый" : "Выпущенные"}
              </button>
            ))}
          </div>
        )}
        {tab === "list" || !canIssue ? (
          <CertificateList onOpen={setMade} />
        ) : (
          <div className="space-y-4">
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
            {error && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
            {unfinished ? (
              <div className="rounded-xl bg-amber-50 px-4 py-3">
                <p className="text-sm font-medium text-amber-900">Деньги приняты, а сертификат не выпущен. Не берите оплату второй раз.</p>
                <div className="mt-2 flex gap-2">
                  <button type="button" disabled={busy} onClick={() => issue(unfinished)} className="flex-1 rounded-xl bg-accent px-4 py-2.5 text-sm font-medium text-accent-foreground disabled:opacity-40">
                    {busy ? "…" : "Выпустить ещё раз"}
                  </button>
                  {/* Cash can simply be handed back; a card payment cannot be forgotten. */}
                  {!unfinished.terminalPayment && (
                    <button type="button" disabled={busy} onClick={() => setUnfinished(null)} className="rounded-xl border border-border bg-surface px-4 py-2.5 text-sm text-foreground">
                      Вернул деньги
                    </button>
                  )}
                </div>
              </div>
            ) : (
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
                  <button type="button" disabled={!valid || busy} onClick={() => issue(draft(GiftCertificatePayment.GIFT))} className={clsx(big, "col-span-2 border border-border text-foreground")}>
                    <Gift className="h-5 w-5" /> Подарок от пекарни, без оплаты
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </Modal>
      {paying === "cash" && cash?.({ total: sum, busy, onClose: () => setPaying(null), onPaid: () => issue(draft(GiftCertificatePayment.CASH)) })}
      {paying === "card" && card?.({ total: sum, busy, onClose: () => setPaying(null), onPaid: (terminal) => issue(draft(GiftCertificatePayment.CARD, terminal)) })}
    </>
  );
}

const dayTime = (iso: string) => new Date(iso).toLocaleString("ru-RU", { timeZone: "Asia/Almaty", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

function stateOf(c: GiftCertificateDto): { label: string; className: string } {
  if (c.status === GiftCertificateStatus.USED) return { label: "Использован", className: "bg-surface-muted text-muted" };
  if (c.status === GiftCertificateStatus.CANCELLED) return { label: "Аннулирован", className: "bg-red-50 text-red-700" };
  if (c.expired) return { label: "Срок истёк", className: "bg-amber-50 text-amber-800" };
  return { label: "Действует", className: "bg-emerald-50 text-emerald-700" };
}

function CertificateList({ onOpen }: { onOpen: (c: GiftCertificateDto) => void }) {
  const { user } = useAuth();
  const seesAll = !!user && GIFT_CERTIFICATE_VIEW_ROLES.includes(user.role);
  const canCancel = !!user && SALE_RETURN_ROLES.includes(user.role);
  const [rows, setRows] = useState<GiftCertificateDto[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [active, setActive] = useState(false);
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
  const shown = active ? live : (rows ?? []);
  if (error && !rows) return <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>;
  if (!rows) return <p className="py-8 text-center text-sm text-muted">Загрузка…</p>;
  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-3 text-sm">
        <span className="text-muted">
          Не использовано: <b className="text-foreground">{live.length}</b> на <b className="text-foreground">{formatMoney(live.reduce((s, c) => s + c.amount, 0))}</b>
        </span>
        <label className="flex items-center gap-2 text-foreground">
          <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} /> Только действующие
        </label>
      </div>
      {error && <p className="mb-3 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
      {shown.length === 0 && <p className="py-8 text-center text-sm text-muted">{seesAll ? "Сертификатов нет" : "Сегодня сертификатов не выпускали"}</p>}
      <div className="divide-y divide-border">
        {shown.map((c) => {
          const state = stateOf(c);
          const usable = c.status === GiftCertificateStatus.ACTIVE;
          return (
            <div key={c.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
              <div className="min-w-0 flex-1">
                <p className="text-base font-semibold text-foreground">
                  № {c.number} · {formatMoney(c.amount)}
                  <span className={clsx("ml-2 rounded-lg px-2 py-0.5 text-xs font-medium", state.className)}>{state.label}</span>
                </p>
                <p className="mt-0.5 text-xs text-muted">
                  {[dayTime(c.issuedAt), c.locationName, c.payment ? GIFT_CERTIFICATE_PAYMENT_LABELS_RU[c.payment] : "По возврату", c.recipient, usable ? `до ${certificateDay(c.expiresAt)}` : null]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                {c.usedAt && (
                  <p className="mt-0.5 text-xs text-muted">
                    Чек № {c.usedSaleNumber} · {dayTime(c.usedAt)} · {c.usedLocationName} · {formatMoney(c.usedAmount ?? 0)}
                  </p>
                )}
                {c.cancelReason && <p className="mt-0.5 text-xs text-muted">{c.cancelReason}</p>}
              </div>
              {usable && !c.expired && (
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
