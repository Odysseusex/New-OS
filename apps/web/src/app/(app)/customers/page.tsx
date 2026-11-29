"use client";

import { useCallback, useEffect, useState } from "react";
import clsx from "clsx";
import { ReferenceExcelButton } from "@/components/reference-excel";
import { Plus, Wallet } from "lucide-react";
import type { CustomerDto } from "@bakery-os/shared";
import {
  CUSTOMER_MANAGE_ROLES,
  HARD_DELETE_ROLES,
  LOYALTY_ADMIN_ROLES,
  LOYALTY_MANAGE_ROLES,
  LOYALTY_TILL_ROLES,
  PAYMENT_RECORD_ROLES,
} from "@bakery-os/shared";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { formatMoney } from "@/lib/format";
import { NewCustomerModal } from "@/components/new-customer-modal";
import { CustomerDetailModal } from "@/components/customer-detail-modal";
import {
  ArchivedBadge,
  ArchivedToggle,
  RowActions,
} from "@/components/row-actions";
import { LoyaltyTab } from "@/components/loyalty-tab";
import { LoyaltyAnalyticsTab } from "@/components/loyalty-analytics-tab";
import { LoyaltyRegistrationsTab } from "@/components/loyalty-registrations-tab";
import { GameConfigTab } from "@/components/game-config-tab";

export default function CustomersPage() {
  const { user } = useAuth();
  const canManage = user ? CUSTOMER_MANAGE_ROLES.includes(user.role) : false;
  const canDelete = user ? HARD_DELETE_ROLES.includes(user.role) : false;
  const canRecordPayment = user
    ? PAYMENT_RECORD_ROLES.includes(user.role)
    : false;
  const canSeeRetail = user ? LOYALTY_TILL_ROLES.includes(user.role) : false;
  const canSeeAnalytics = user ? LOYALTY_MANAGE_ROLES.includes(user.role) : false;
  // /customers?tab=game opens the game's settings directly (the preview links here).
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("tab") === "game") setTab("game");
  }, []);
  const [tab, setTab] = useState<"wholesale" | "retail" | "analytics" | "registrations" | "game">("wholesale");

  const [customers, setCustomers] = useState<CustomerDto[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<
    CustomerDto | undefined
  >(undefined);
  const [showArchived, setShowArchived] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    api.customers
      .list(showArchived)
      .then(setCustomers)
      .catch(() => setError("Не удалось загрузить клиентов"));
  }, [showArchived]);

  useEffect(() => {
    load();
  }, [load]);

  const totalOutstanding = customers.reduce(
    (sum, c) => sum + c.outstandingBalance,
    0,
  );

  async function handleArchive(c: CustomerDto) {
    try {
      await api.customers.archive(c.id);
      load();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Не удалось заархивировать клиента",
      );
    }
  }

  async function handleRestore(c: CustomerDto) {
    try {
      await api.customers.restore(c.id);
      load();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Не удалось восстановить клиента",
      );
    }
  }

  async function handleDelete(c: CustomerDto) {
    if (!confirm(`Удалить клиента «${c.name}»? Это действие нельзя отменить.`))
      return;
    try {
      await api.customers.remove(c.id);
      load();
    } catch (err) {
      alert(
        err instanceof ApiError ? err.message : "Не удалось удалить клиента",
      );
    }
  }

  return (
    <div className="mx-auto max-w-6xl">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-foreground">Клиенты</h1>
          <p className="mt-1 text-sm text-muted">
            {tab === "wholesale"
              ? "Оптовые клиенты, история заказов и задолженности"
              : tab === "retail"
                ? "Розничные клиенты по номеру телефона и их согласия"
                : tab === "registrations"
                  ? "Новые участники бонусной программы по кассирам"
                  : tab === "game"
                    ? "Карточки и подарки игры в приложении клиента"
                  : "Аналитика участников бонусной программы"}
          </p>
        </div>
        {tab === "wholesale" && canManage && (
          <div className="flex items-center gap-2">
            <ReferenceExcelButton kind="customers" onChanged={load} />
            <button
              onClick={() => {
                setEditingCustomer(undefined);
                setIsModalOpen(true);
              }}
              className="flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-sm font-medium text-accent-foreground transition hover:opacity-90"
            >
              <Plus className="h-4 w-4" strokeWidth={1.75} />
              Новый клиент
            </button>
          </div>
        )}
      </div>

      {canSeeRetail && (
        <div className="mb-6 flex">
          <div className="flex items-center gap-1 rounded-xl bg-surface-muted p-1">
            {(
              [
                ["wholesale", "Оптовые"],
                ["retail", "Розница"],
                ...(canSeeAnalytics ? ([["analytics", "Аналитика"], ["registrations", "Регистрации"], ["game", "Игра"]] as const) : []),
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                onClick={() => setTab(key)}
                className={clsx(
                  "rounded-lg px-3.5 py-1.5 text-sm font-medium transition",
                  tab === key
                    ? "bg-surface text-foreground shadow-sm"
                    : "text-muted hover:text-foreground",
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}

      {tab === "retail" && user && <LoyaltyTab role={user.role} />}
      {tab === "registrations" && canSeeAnalytics && <LoyaltyRegistrationsTab />}
      {tab === "game" && user && canSeeAnalytics && <GameConfigTab canSave={LOYALTY_ADMIN_ROLES.includes(user.role)} />}
      {tab === "analytics" && user && canSeeAnalytics && (
        <LoyaltyAnalyticsTab canAdmin={LOYALTY_ADMIN_ROLES.includes(user.role)} />
      )}

      {tab === "wholesale" && (
        <>
          {error && (
            <div className="mb-6 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          )}

          {canManage && (
            <div className="mb-4 flex justify-end">
              <ArchivedToggle
                checked={showArchived}
                onChange={setShowArchived}
              />
            </div>
          )}

          <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-border bg-surface p-5 shadow-card">
              <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-xl bg-surface-muted text-accent">
                <Wallet className="h-4 w-4" strokeWidth={1.75} />
              </div>
              <p className="text-2xl font-semibold text-foreground">
                {customers.length}
              </p>
              <p className="mt-0.5 text-sm text-muted">Клиентов в базе</p>
            </div>
            <div className="rounded-2xl border border-border bg-surface p-5 shadow-card">
              <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-xl bg-surface-muted text-accent">
                <Wallet className="h-4 w-4" strokeWidth={1.75} />
              </div>
              <p className="text-2xl font-semibold text-foreground">
                {formatMoney(totalOutstanding)}
              </p>
              <p className="mt-0.5 text-sm text-muted">Общая задолженность</p>
            </div>
          </div>

          <div className="rounded-2xl border border-border bg-surface shadow-card">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted">
                  <th className="px-5 py-3 font-medium">Название</th>
                  <th className="px-5 py-3 font-medium">Телефон</th>
                  <th className="px-5 py-3 font-medium">Кредитный лимит</th>
                  <th className="px-5 py-3 text-right font-medium">
                    Задолженность
                  </th>
                  {canManage && (
                    <th className="px-5 py-3 font-medium">Действия</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {customers.map((c) => (
                  <tr
                    key={c.id}
                    onClick={() => setSelectedId(c.id)}
                    className={clsx(
                      "cursor-pointer transition hover:bg-surface-muted",
                      !c.isActive && "opacity-60",
                    )}
                  >
                    <td className="px-5 py-3 font-medium text-foreground">
                      <div className="flex items-center gap-2">
                        {c.name}
                        {!c.isActive && <ArchivedBadge />}
                      </div>
                    </td>
                    <td className="px-5 py-3 text-muted">{c.phone ?? "—"}</td>
                    <td className="px-5 py-3 text-muted">
                      {c.creditLimit !== null
                        ? formatMoney(c.creditLimit)
                        : "—"}
                    </td>
                    <td
                      className={`px-5 py-3 text-right font-medium ${
                        c.outstandingBalance > 0
                          ? "text-red-600"
                          : "text-foreground"
                      }`}
                    >
                      {formatMoney(c.outstandingBalance)}
                    </td>
                    {canManage && (
                      <td
                        className="px-5 py-3"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <RowActions
                          isActive={c.isActive}
                          onEdit={() => {
                            setEditingCustomer(c);
                            setIsModalOpen(true);
                          }}
                          onArchive={() => handleArchive(c)}
                          onRestore={() => handleRestore(c)}
                          onDelete={
                            canDelete ? () => handleDelete(c) : undefined
                          }
                        />
                      </td>
                    )}
                  </tr>
                ))}
                {customers.length === 0 && (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-5 py-8 text-center text-sm text-muted"
                    >
                      Клиентов пока нет
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}

      {isModalOpen && (
        <NewCustomerModal
          customer={editingCustomer}
          onClose={() => setIsModalOpen(false)}
          onSaved={() => {
            setIsModalOpen(false);
            load();
          }}
        />
      )}

      {selectedId && (
        <CustomerDetailModal
          customerId={selectedId}
          canRecordPayment={canRecordPayment}
          onClose={() => setSelectedId(null)}
          onChanged={load}
        />
      )}
    </div>
  );
}
