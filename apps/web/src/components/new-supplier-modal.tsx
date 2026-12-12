"use client";

import { useState } from "react";
import type { SupplierDto } from "@bakery-os/shared";
import { api, ApiError } from "@/lib/api";
import { Modal } from "@/components/modal";
import { CounterpartyTermsFields, termsPayload, termsValueOf } from "@/components/counterparty-terms-fields";

export function NewSupplierModal({
  supplier,
  onClose,
  onSaved,
}: {
  supplier?: SupplierDto;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(supplier?.name ?? "");
  const [phone, setPhone] = useState(supplier?.phone ?? "");
  const [email, setEmail] = useState(supplier?.email ?? "");
  const [notes, setNotes] = useState(supplier?.notes ?? "");
  const [terms, setTerms] = useState(termsValueOf(supplier));
  const [deliveryDays, setDeliveryDays] = useState(supplier?.deliveryDays != null ? String(supplier.deliveryDays) : "");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      const days = deliveryDays.trim();
      if (days !== "" && !/^\d{1,3}$/.test(days)) throw new Error("Срок поставки — целое число дней");
      const dto = {
        ...(days !== "" ? { deliveryDays: Number(days) } : supplier ? { deliveryDays: null } : {}),
        name,
        phone: phone || undefined,
        email: email || undefined,
        notes: notes || undefined,
        ...termsPayload(terms, Boolean(supplier)),
      };
      if (supplier) {
        await api.suppliers.update(supplier.id, dto);
      } else {
        await api.suppliers.create(dto);
      }
      onSaved();
    } catch (err) {
      setError(err instanceof ApiError || err instanceof Error ? err.message : "Не удалось сохранить поставщика");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Modal title={supplier ? "Редактировать поставщика" : "Новый поставщик"} onClose={onClose}>
      <form onSubmit={handleSubmit}>
        <div className="mb-4">
          <label className="mb-1.5 block text-sm font-medium text-foreground">Название</label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm text-foreground outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
          />
        </div>

        <div className="mb-4 grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-foreground">Телефон</label>
            <input
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm text-foreground outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-foreground">Email</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm text-foreground outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
            />
          </div>
        </div>

        <CounterpartyTermsFields value={terms} onChange={setTerms} />

        <div className="mb-4">
          <label className="mb-1.5 block text-sm font-medium text-foreground">
            Срок поставки, дн. <span className="text-muted">(необязательно)</span>
          </label>
          <input
            type="text"
            inputMode="numeric"
            value={deliveryDays}
            onChange={(e) => setDeliveryDays(e.target.value)}
            className="w-32 rounded-xl border border-border bg-surface px-3 py-2 text-sm text-foreground outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
          />
        </div>

        <div className="mb-5">
          <label className="mb-1.5 block text-sm font-medium text-foreground">
            Заметки <span className="text-muted">(необязательно)</span>
          </label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm text-foreground outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
          />
        </div>

        {error && (
          <div className="mb-4 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>
        )}

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full rounded-xl bg-accent px-4 py-2.5 text-sm font-medium text-accent-foreground transition hover:opacity-90 disabled:opacity-60"
        >
          {isSubmitting ? "Сохранение…" : supplier ? "Сохранить" : "Добавить поставщика"}
        </button>
      </form>
    </Modal>
  );
}
