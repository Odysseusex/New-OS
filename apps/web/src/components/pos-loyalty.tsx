"use client";

import { useCallback, useEffect, useState } from "react";
import { Cake, QrCode, ScanLine, Smartphone, UserRound, X } from "lucide-react";
import type { LoyaltyFamilyMemberDto, LoyaltyMemberDto } from "@bakery-os/shared";
import { formatKzPhone, LOYALTY_TIER_LABELS_RU, KZ_PHONE_INVALID_MESSAGE, LoyaltyMemberStatus, normalizeKzPhone } from "@bakery-os/shared";
import { api, ApiError } from "@/lib/api";
import { formatMoneyPrecise, formatPoints } from "@/lib/format";
import { LoyaltyFamilySection } from "@/components/loyalty-family-section";
import { Modal } from "@/components/modal";
import { NumberKeypadModal, PhoneKeypadModal } from "@/components/numeric-keypad";
import { LoyaltyRegisterModal } from "@/components/loyalty-register-modal";

// The loyalty member on the current order: scanned from the customer app's card
// (the till's scan field) or found by phone, then optionally
// paying part of the check with points. The discount itself is worked out by
// the till page with the same shared function the server uses.
export function PosLoyaltyBlock({
  member,
  onMemberChange,
  onCard,
  pointsToRedeem,
  onPointsChange,
  cap,
  discount,
  withoutPoints,
  allowRegister = false,
  onCamera,
}: {
  // On a phone the card is read by its camera.
  onCamera?: () => void;
  member: LoyaltyMemberDto | null;
  onMemberChange: (member: LoyaltyMemberDto | null) => void;
  // The app's card scanned while the phone pad was open.
  onCard: (payload: string) => void;
  pointsToRedeem: number;
  onPointsChange: (points: number) => void;
  // The owner's switch: cashiers may register a new customer by phone.
  allowRegister?: boolean;
  cap: number;
  discount: number;
  // Names of the lines on the check that points do not pay for.
  withoutPoints: string[];
}) {
  const [open, setOpen] = useState(false);
  // The ten digits after «+7», typed on the till's own pad.
  const [phone, setPhone] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [pointsPad, setPointsPad] = useState(false);
  const [birthdaysOpen, setBirthdaysOpen] = useState(false);
  const [registerPhone, setRegisterPhone] = useState<string | null>(null);

  function attach(found: LoyaltyMemberDto) {
    if (found.status !== LoyaltyMemberStatus.ACTIVE) {
      setError("Клиент не участвует в программе: нет согласия на обработку персональных данных");
      return;
    }
    onMemberChange(found);
    setOpen(false);
    setPhone("");
    setNotFound(null);
    setError(null);
  }

  async function find() {
    setError(null);
    setNotFound(null);
    const full = `+7${phone}`;
    if (!normalizeKzPhone(full)) {
      setError(KZ_PHONE_INVALID_MESSAGE);
      return;
    }
    setBusy(true);
    try {
      const result = await api.loyalty.lookup(full);
      if (result.member) attach(result.member);
      else setNotFound(result.phone);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Не удалось найти клиента");
    } finally {
      setBusy(false);
    }
  }

  function setPoints(value: number) {
    onPointsChange(Math.max(0, Math.min(value, cap)));
  }

  if (member) {
    const windows = (
      <>
        {pointsPad && (
          <NumberKeypadModal
            title="Списать баллов"
            initial={pointsToRedeem}
            max={Math.floor(cap)}
            unit="баллов"
            onClose={() => setPointsPad(false)}
            onDone={(value) => {
              setPoints(value);
              setPointsPad(false);
            }}
          />
        )}
        {birthdaysOpen && <PosBirthdaysModal memberId={member.id} onClose={() => setBirthdaysOpen(false)} />}
      </>
    );
    // The phone keeps the room for the check: one line, the points behind one button.
    if (onCamera) {
      return (
        <div className="rounded-2xl border border-border py-1.5 pl-3 pr-1">
          <div className="flex items-center gap-1">
            <div className="min-w-0 flex-1">
              <p className="truncate text-base font-semibold leading-tight text-foreground">{member.name ?? formatKzPhone(member.phone)}</p>
              <p className="truncate text-sm leading-tight text-muted">
                {member.tier && `${LOYALTY_TIER_LABELS_RU[member.tier.tier]} · `}
                {formatPoints(member.pointsBalance)} б.
                {member.pointsPending && ` + ${formatPoints(member.pointsPending.points)} с ${new Date(member.pointsPending.from).toLocaleDateString("ru-RU", { timeZone: "Asia/Almaty", day: "2-digit", month: "2-digit" })}`}
                {member.hasApp === false && " · без приложения"}
              </p>
            </div>
            {member.pointsBalance > 0 && (
              <button
                type="button"
                onClick={() => setPointsPad(true)}
                disabled={cap <= 0}
                className={`h-11 shrink-0 rounded-xl px-3 text-sm font-semibold disabled:opacity-40 ${discount > 0 ? "bg-accent text-accent-foreground" : "border border-accent text-foreground"}`}
              >
                {discount > 0 ? `−${formatMoneyPrecise(discount)}` : "Списать баллы"}
              </button>
            )}
            <button type="button" onClick={() => setBirthdaysOpen(true)} aria-label="Дни рождения" className="flex h-11 w-9 shrink-0 items-center justify-center text-muted">
              <Cake className="h-5 w-5" strokeWidth={1.75} />
            </button>
            <button
              type="button"
              onClick={() => {
                onMemberChange(null);
                onPointsChange(0);
              }}
              aria-label="Убрать клиента"
              className="flex h-11 w-9 shrink-0 items-center justify-center text-muted"
            >
              <X className="h-5 w-5" strokeWidth={1.75} />
            </button>
          </div>
          {member.pointsBalance > 0 && withoutPoints.length > 0 && (discount > 0 || cap <= 0) && (
            <p className="truncate pb-0.5 pr-2 text-xs text-muted">Без оплаты баллами: {Array.from(new Set(withoutPoints)).join(", ")}</p>
          )}
          {windows}
        </div>
      );
    }
    return (
      <div className="rounded-xl border border-border px-3 py-2">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-foreground">
              {formatKzPhone(member.phone)}
              {member.name ? ` · ${member.name}` : ""}
            </p>
            {member.hasApp === false && (
              <span className="mt-0.5 inline-flex items-center gap-1 rounded-md bg-amber-100 px-1.5 py-0.5 text-xs font-medium text-amber-900">
                <Smartphone className="h-3 w-3" strokeWidth={2} />
                Без приложения
              </span>
            )}
            <p className="text-xs text-muted">
              {member.tier && `${LOYALTY_TIER_LABELS_RU[member.tier.tier]} ${member.tier.percent}% · `}
              Баллов: {formatPoints(member.pointsBalance)}
              {member.pointsPending &&
                ` · ещё ${formatPoints(member.pointsPending.points)} с ${new Date(member.pointsPending.from).toLocaleDateString("ru-RU", { timeZone: "Asia/Almaty", day: "2-digit", month: "2-digit" })}`}
            </p>
          </div>
          <button
            onClick={() => setBirthdaysOpen(true)}
            aria-label="Дни рождения"
            title="Дни рождения"
            className="ml-auto shrink-0 text-muted transition hover:text-accent"
          >
            <Cake className="h-4 w-4" strokeWidth={1.75} />
          </button>
          <button
            onClick={() => {
              onMemberChange(null);
              onPointsChange(0);
            }}
            aria-label="Убрать клиента"
            className="shrink-0 text-muted transition hover:text-red-600"
          >
            <X className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>
        {member.pointsBalance > 0 && (
          <div className="mt-2 flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPointsPad(true)}
              disabled={cap <= 0}
              className="min-w-0 flex-1 rounded-xl border border-border bg-surface px-3 py-1.5 text-left text-sm transition hover:bg-surface-muted disabled:opacity-40"
            >
              {pointsToRedeem > 0 ? (
                <span className="font-medium text-foreground">Списать {formatPoints(pointsToRedeem)}</span>
              ) : (
                <span className="text-muted">Списать баллов</span>
              )}
            </button>
            <button
              onClick={() => setPoints(cap)}
              disabled={cap <= 0}
              className="shrink-0 rounded-xl border border-border px-3 py-1.5 text-sm font-medium text-foreground transition hover:bg-surface-muted disabled:opacity-40"
            >
              Макс. {formatPoints(cap)}
            </button>
          </div>
        )}
        {discount > 0 && <p className="mt-1.5 text-xs font-medium text-accent">Оплата баллами: −{formatMoneyPrecise(discount)}</p>}
        {member.pointsBalance > 0 && withoutPoints.length > 0 && (
          <p className="mt-1.5 text-xs text-muted">Без оплаты баллами: {Array.from(new Set(withoutPoints)).join(", ")}</p>
        )}
        {windows}
      </div>
    );
  }

  return (
    <div className={onCamera ? "grid grid-cols-2 gap-2" : undefined}>
      {onCamera ? (
        <button
          type="button"
          onClick={onCamera}
          className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-accent px-2 text-sm font-semibold text-foreground active:bg-surface-muted"
        >
          <QrCode className="h-4 w-4 text-accent" strokeWidth={2} />
          QR клиента
        </button>
      ) : (
      <div className="flex items-center gap-2 rounded-xl border border-dashed border-border px-3 py-2 text-sm text-muted">
        <ScanLine className="h-4 w-4 shrink-0" strokeWidth={1.75} />
        <span className="min-w-0 flex-1">Сканируйте QR-код из приложения клиента</span>
      </div>
      )}
      <button
        onClick={() => {
          setPhone("");
          setError(null);
          setNotFound(null);
          setOpen(true);
        }}
        className={`flex w-full items-center justify-center gap-1.5 rounded-xl border border-border px-2 text-sm font-medium text-foreground transition hover:bg-surface-muted ${onCamera ? "h-11" : "mt-2 py-2"}`}
      >
        <UserRound className="h-4 w-4" strokeWidth={1.75} />
        {onCamera ? "По номеру" : "Найти по номеру"}
      </button>
      {open && (
        <PhoneKeypadModal
          title="Телефон клиента"
          digits={phone}
          onDigitsChange={(next) => {
            setPhone(next);
            setError(null);
            setNotFound(null);
          }}
          onSubmit={find}
          onCard={(payload) => {
            setOpen(false);
            onCard(payload);
          }}
          onClose={() => setOpen(false)}
          submitLabel="Найти клиента"
          busy={busy}
          error={error}
        >
          {notFound && (
            <div className="mt-3 rounded-2xl bg-surface-muted px-4 py-3 text-center">
              <p className="text-sm font-medium text-foreground">Номер {formatKzPhone(notFound)} не зарегистрирован</p>
              {allowRegister ? (
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    setRegisterPhone(notFound);
                  }}
                  className="mt-2 h-11 w-full rounded-xl border border-accent text-base font-semibold text-accent transition hover:bg-accent/10"
                >
                  Зарегистрировать
                </button>
              ) : (
                <>
                  <p className="mt-1 text-sm text-muted">Клиент регистрируется сам в приложении Ar Amir: QR-код на экране покупателя.</p>
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="mt-2 h-11 w-full rounded-xl border border-accent text-base font-semibold text-accent transition hover:bg-accent/10"
                  >
                    Понятно
                  </button>
                </>
              )}
            </div>
          )}
        </PhoneKeypadModal>
      )}
      {registerPhone !== null && (
        <LoyaltyRegisterModal
          initialPhone={registerPhone}
          keypad
          onClose={() => setRegisterPhone(null)}
          onSaved={(saved) => {
            setRegisterPhone(null);
            attach(saved);
          }}
        />
      )}
    </div>
  );
}

// The cashier can add birthdays (the holder and family) while the customer is at
// the counter; removing them is done in Клиенты.
function PosBirthdaysModal({ memberId, onClose }: { memberId: string; onClose: () => void }) {
  const [family, setFamily] = useState<LoyaltyFamilyMemberDto[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    api.loyalty
      .findOne(memberId)
      .then((m) => setFamily(m.family))
      .catch((err) => setError(err instanceof ApiError ? err.message : "Не удалось загрузить клиента"));
  }, [memberId]);
  useEffect(load, [load]);
  return (
    <Modal title="Дни рождения" onClose={onClose}>
      {error && <p className="text-sm text-red-700">{error}</p>}
      {!family && !error && <p className="text-sm text-muted">Загрузка…</p>}
      {family && <LoyaltyFamilySection memberId={memberId} family={family} editable canRemove={false} onChanged={load} keypad />}
    </Modal>
  );
}
