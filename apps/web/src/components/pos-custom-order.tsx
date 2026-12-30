"use client";

import { useEffect, useMemo, useState } from "react";
import clsx from "clsx";
import { CakeSlice, ClipboardList, Gift } from "lucide-react";
import type { TillCustomOrderDto, TillCustomOrderRequestDto } from "@bakery-os/shared";
import { api, ApiError } from "@/lib/api";
import { formatMoney } from "@/lib/format";
import { zonedDateKey } from "@/lib/reporting-period";
import { serverNow } from "@/lib/server-clock";
import { Modal } from "@/components/modal";
import { AmountField, PhoneField } from "@/components/numeric-keypad";
import { TextField } from "@/components/text-keypad";

// «Заказ торта» on the till (owner, 02.12.2026): a cake made to the customer's wish (their photo, an inscription)
// cannot be a catalogue product. The cashier writes the order down; it is paid in full on its own check, at the
// agreed price, and the order is created together with that sale.

const WEEKDAYS = ["вс", "пн", "вт", "ср", "чт", "пт", "сб"];
const MONTHS = ["янв", "фев", "мар", "апр", "мая", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];
const TIMES = Array.from({ length: 27 }, (_, i) => {
  const minutes = 8 * 60 + i * 30;
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
});
const DAY = 86_400_000;

// The next three weeks as Almaty dates, today first.
function nextDays(count: number): { key: string; label: string; sub: string }[] {
  const today = zonedDateKey();
  const base = new Date(`${today}T12:00:00+05:00`).getTime();
  return Array.from({ length: count }, (_, i) => {
    const key = zonedDateKey(new Date(base + i * DAY));
    const [, m, d] = key.split("-").map(Number);
    const weekday = new Date(`${key}T12:00:00+05:00`).getUTCDay();
    const label = i === 0 ? "Сегодня" : i === 1 ? "Завтра" : `${WEEKDAYS[weekday]}, ${d} ${MONTHS[m - 1]}`;
    return { key, label, sub: i < 2 ? `${d} ${MONTHS[m - 1]}` : "" };
  });
}

// «пт, 4 дек · 15:30» for an order's due time (Almaty).
export function formatDue(iso: string): string {
  const at = new Date(iso);
  const key = zonedDateKey(at);
  const [, m, d] = key.split("-").map(Number);
  const time = new Intl.DateTimeFormat("ru-RU", { timeZone: "Asia/Almaty", hour: "2-digit", minute: "2-digit" }).format(at);
  const today = zonedDateKey();
  const tomorrow = zonedDateKey(new Date(serverNow().getTime() + DAY));
  const day = key === today ? "сегодня" : key === tomorrow ? "завтра" : `${WEEKDAYS[new Date(`${key}T12:00:00+05:00`).getUTCDay()]}, ${d} ${MONTHS[m - 1]}`;
  return `${day} · ${time}`;
}

const fieldClass = "w-full";

export function CustomOrderModal({
  initial,
  onClose,
  onDone,
}: {
  initial: TillCustomOrderRequestDto | null;
  onClose: () => void;
  onDone: (order: TillCustomOrderRequestDto) => void;
}) {
  const days = useMemo(() => nextDays(21), []);
  const initialKey = initial ? zonedDateKey(new Date(initial.dueAt)) : "";
  const initialTime = initial
    ? new Intl.DateTimeFormat("ru-RU", { timeZone: "Asia/Almaty", hour: "2-digit", minute: "2-digit" }).format(new Date(initial.dueAt))
    : "";
  const [customerName, setCustomerName] = useState(initial?.customerName ?? "");
  const [phone, setPhone] = useState(initial?.phone ?? "");
  const [title, setTitle] = useState(initial?.title ?? "");
  const [details, setDetails] = useState(initial?.details ?? "");
  const [weight, setWeight] = useState(initial?.weightKg ? String(initial.weightKg) : "");
  const [price, setPrice] = useState(initial ? String(initial.price) : "");
  const [day, setDay] = useState(initialKey);
  const [time, setTime] = useState(initialTime);
  const [error, setError] = useState<string | null>(null);

  function submit() {
    const priceValue = Number(price.replace(",", "."));
    const weightValue = weight ? Number(weight.replace(",", ".")) : null;
    if (!customerName.trim()) return setError("Укажите имя заказчика");
    if (!title.trim()) return setError("Напишите, какой торт заказали");
    if (!day || !time) return setError("Выберите, когда заберут заказ");
    if (!(priceValue > 0)) return setError("Укажите цену заказа");
    onDone({
      customerName: customerName.trim(),
      phone: phone || null,
      title: title.trim(),
      details: details.trim() || null,
      weightKg: weightValue && weightValue > 0 ? weightValue : null,
      dueAt: `${day}T${time}:00+05:00`,
      price: Math.round(priceValue * 100) / 100,
    });
  }

  return (
    <Modal title="Заказ торта" onClose={onClose} width="max-w-2xl">
      <div className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <Label text="Имя заказчика">
            <TextField value={customerName} onChange={setCustomerName} title="Имя заказчика" maxLength={120} className={fieldClass} />
          </Label>
          <Label text="Телефон">
            <PhoneField value={phone} onChange={setPhone} title="Телефон заказчика" className={fieldClass} />
          </Label>
        </div>
        <Label text="Какой торт">
          <TextField
            value={title}
            onChange={setTitle}
            title="Какой торт"
            placeholder="Например: шоколадный, надпись «С днём рождения, Айша!»"
            maxLength={300}
            withDigits
            className={fieldClass}
          />
        </Label>
        <Label text="Комментарий">
          <TextField
            value={details}
            onChange={setDetails}
            title="Комментарий к заказу"
            placeholder="Фото прислали в WhatsApp, цвет крема…"
            maxLength={2000}
            withDigits
            className={fieldClass}
          />
        </Label>
        <div className="grid gap-3 sm:grid-cols-2">
          <Label text="Вес">
            <AmountField value={weight} onChange={setWeight} title="Вес торта" unit="кг" decimal placeholder="не обязательно" className={fieldClass} />
          </Label>
          <Label text="Цена">
            <AmountField value={price} onChange={setPrice} title="Цена заказа" unit="₸" className={fieldClass} />
          </Label>
        </div>

        <div>
          <p className="mb-1.5 text-sm font-medium text-foreground">Когда заберут</p>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {days.map((d) => (
              <button
                key={d.key}
                type="button"
                onClick={() => setDay(d.key)}
                className={clsx(
                  "shrink-0 rounded-xl border px-3 py-2 text-left text-sm font-medium transition",
                  day === d.key ? "border-accent bg-accent text-accent-foreground" : "border-border text-foreground hover:bg-surface-muted",
                )}
              >
                {d.label}
                {d.sub && <span className={clsx("block text-xs", day === d.key ? "" : "text-muted")}>{d.sub}</span>}
              </button>
            ))}
          </div>
          <div className="mt-2 grid grid-cols-6 gap-1.5 sm:grid-cols-9">
            {TIMES.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTime(t)}
                className={clsx(
                  "rounded-lg border py-1.5 text-sm font-medium transition",
                  time === t ? "border-accent bg-accent text-accent-foreground" : "border-border text-foreground hover:bg-surface-muted",
                )}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        {error && <p className="text-sm text-red-600">{error}</p>}

        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-xl border border-border px-4 py-3 text-sm font-medium text-foreground hover:bg-surface-muted">
            Отмена
          </button>
          <button
            type="button"
            data-submit
            onClick={submit}
            className="rounded-xl bg-accent px-5 py-3 text-sm font-semibold text-accent-foreground transition hover:opacity-90"
          >
            В чек{price && Number(price.replace(",", ".")) > 0 ? ` · ${formatMoney(Number(price.replace(",", ".")))}` : ""}
          </button>
        </div>
      </div>
    </Modal>
  );
}

function Label({ text, children }: { text: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="mb-1 text-sm font-medium text-foreground">{text}</p>
      {children}
    </div>
  );
}

// The open orders, nearest first: what to bake, who comes when; «Выдан» when the customer takes the cake.
export function TillOrdersModal({ onClose }: { onClose: () => void }) {
  const [orders, setOrders] = useState<TillCustomOrderDto[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  function load() {
    setError(null);
    api.sales
      .tillOrders()
      .then(setOrders)
      .catch((err) => setError(err instanceof ApiError ? err.message : "Не удалось загрузить заказы"));
  }
  useEffect(load, []);

  async function handOver(id: string) {
    setBusy(id);
    setError(null);
    try {
      await api.sales.handOverOrder(id);
      setOrders((list) => list?.filter((o) => o.id !== id) ?? null);
      setConfirm(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Не удалось отметить заказ");
    } finally {
      setBusy(null);
    }
  }

  const today = zonedDateKey();
  return (
    <Modal title="Заказы тортов" onClose={onClose} width="max-w-2xl">
      {error && <p className="mb-3 text-sm text-red-600">{error}</p>}
      {!orders && !error && <p className="py-8 text-center text-sm text-muted">Загрузка…</p>}
      {orders && orders.length === 0 && <p className="py-8 text-center text-sm text-muted">Открытых заказов нет</p>}
      {orders && orders.length > 0 && (
        <ul className="max-h-[65vh] space-y-2 overflow-y-auto">
          {orders.map((o) => {
            const late = zonedDateKey(new Date(o.dueAt)) < today;
            return (
              <li key={o.id} className="rounded-xl border border-border px-4 py-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className={clsx("text-sm font-semibold", late ? "text-red-600" : "text-accent")}>{formatDue(o.dueAt)}</p>
                    <p className="mt-0.5 text-base font-semibold text-foreground">
                      №{o.number} · {o.title}
                    </p>
                    {o.details && <p className="mt-0.5 text-sm text-foreground">{o.details}</p>}
                    <p className="mt-1 text-sm text-muted">
                      {o.customerName}
                      {o.phone ? ` · ${o.phone}` : ""}
                      {o.weightKg ? ` · ${String(o.weightKg).replace(".", ",")} кг` : ""}
                      {o.price !== null ? ` · ${formatMoney(o.price)}` : ""}
                      {` · ${o.prepaid ? "оплачен" : "не оплачен"}`}
                    </p>
                  </div>
                  {confirm === o.id ? (
                    <div className="flex shrink-0 flex-col gap-1.5">
                      <button
                        onClick={() => handOver(o.id)}
                        disabled={busy === o.id}
                        className="rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-accent-foreground disabled:opacity-50"
                      >
                        {busy === o.id ? "…" : "Да, выдан"}
                      </button>
                      <button onClick={() => setConfirm(null)} className="rounded-xl border border-border px-4 py-2 text-sm text-muted">
                        Нет
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => setConfirm(o.id)}
                      className="shrink-0 rounded-xl border border-border px-4 py-2.5 text-sm font-medium text-foreground hover:bg-surface-muted"
                    >
                      Выдан
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Modal>
  );
}

// The two buttons under the check.
export function PosCustomOrderButtons({ onNew, onList, onCertificate }: { onNew: () => void; onList: () => void; onCertificate: () => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      <button
        onClick={onNew}
        className="flex items-center gap-1 whitespace-nowrap rounded-xl border border-border px-2.5 py-2 text-sm font-medium text-foreground transition hover:bg-surface-muted"
      >
        <CakeSlice className="h-4 w-4" strokeWidth={1.75} />
        Заказ торта
      </button>
      <button
        onClick={onList}
        className="flex items-center gap-1 whitespace-nowrap rounded-xl border border-border px-2.5 py-2 text-sm font-medium text-foreground transition hover:bg-surface-muted"
      >
        <ClipboardList className="h-4 w-4" strokeWidth={1.75} />
        Заказы
      </button>
      <button
        onClick={onCertificate}
        className="flex items-center gap-1 whitespace-nowrap rounded-xl border border-border px-2.5 py-2 text-sm font-medium text-foreground transition hover:bg-surface-muted"
      >
        <Gift className="h-4 w-4" strokeWidth={1.75} />
        Сертификат
      </button>
    </div>
  );
}
