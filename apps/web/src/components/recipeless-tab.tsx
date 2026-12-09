"use client";

import { useCallback, useEffect, useState } from "react";
import type { RecipelessReleaseGroupDto, RecipelessSettlePreviewDto } from "@bakery-os/shared";
import { RECIPELESS_SETTLE_ROLES, UNIT_LABELS_RU } from "@bakery-os/shared";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { Modal } from "@/components/modal";
import { formatDate, formatDateTime, formatMoney, formatQuantity } from "@/lib/format";

// Производство → «Без техкарты»: what bakers' notes released without consuming raw materials, and — once
// the техкарта exists — «Списать сырьё за прошлые выпуски» (one document dated now, owner/admin only).
export function RecipelessTab({ onCount }: { onCount?: (n: number) => void }) {
  const { user } = useAuth();
  const canSettle = user ? RECIPELESS_SETTLE_ROLES.includes(user.role) : false;
  const [groups, setGroups] = useState<RecipelessReleaseGroupDto[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [open, setOpen] = useState<RecipelessReleaseGroupDto | null>(null);

  const load = useCallback(() => {
    setError(null);
    api.recipeless
      .list()
      .then((list) => {
        setGroups(list);
        onCount?.(list.length);
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : "Не удалось загрузить список"));
  }, [onCount]);
  useEffect(load, [load]);

  return (
    <div>
      {error && <div className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
      {notice && <div className="mb-4 rounded-xl bg-green-50 px-4 py-3 text-sm text-green-700">{notice}</div>}
      <div className="rounded-2xl border border-border bg-surface shadow-card">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted">
              <th className="px-5 py-3 font-medium">Продукция</th>
              <th className="px-5 py-3 font-medium">Цех</th>
              <th className="px-5 py-3 text-right font-medium">Выпущено</th>
              <th className="px-5 py-3 font-medium">Период</th>
              <th className="px-5 py-3 font-medium">Техкарта</th>
              <th className="px-5 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {groups === null && !error && (
              <tr>
                <td colSpan={6} className="px-5 py-6 text-center text-muted">
                  Загрузка…
                </td>
              </tr>
            )}
            {groups?.length === 0 && (
              <tr>
                <td colSpan={6} className="px-5 py-6 text-center text-muted">
                  Выпусков без списания сырья нет
                </td>
              </tr>
            )}
            {groups?.map((g) => (
              <tr key={`${g.productId}:${g.locationId}`}>
                <td className="px-5 py-3 font-medium text-foreground">{g.productName}</td>
                <td className="px-5 py-3 text-muted">{g.locationName}</td>
                <td className="px-5 py-3 text-right tabular-nums">
                  {formatQuantity(g.quantity)} {UNIT_LABELS_RU[g.unit]}
                  <span className="ml-1 text-xs text-muted">({g.releases})</span>
                </td>
                <td className="px-5 py-3 text-muted">
                  {formatDate(g.firstAt) === formatDate(g.lastAt) ? formatDate(g.firstAt) : `${formatDate(g.firstAt)} — ${formatDate(g.lastAt)}`}
                </td>
                <td className="px-5 py-3">
                  {g.hasRecipe ? (
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">Есть</span>
                  ) : (
                    <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700">Нет</span>
                  )}
                </td>
                <td className="px-5 py-3 text-right">
                  <button
                    type="button"
                    onClick={() => {
                      setNotice(null);
                      setOpen(g);
                    }}
                    className="rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-foreground hover:bg-surface-muted"
                  >
                    {g.hasRecipe && canSettle ? "Списать сырьё" : "Подробнее"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {open && (
        <SettleModal
          group={open}
          canSettle={canSettle}
          onClose={() => setOpen(null)}
          onDone={(text) => {
            setOpen(null);
            setNotice(text);
            load();
          }}
        />
      )}
    </div>
  );
}

function SettleModal({
  group,
  canSettle,
  onClose,
  onDone,
}: {
  group: RecipelessReleaseGroupDto;
  canSettle: boolean;
  onClose: () => void;
  onDone: (text: string) => void;
}) {
  const [preview, setPreview] = useState<RecipelessSettlePreviewDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.recipeless
      .preview(group.productId, group.locationId)
      .then(setPreview)
      .catch((err) => setError(err instanceof ApiError ? err.message : "Не удалось рассчитать"));
  }, [group]);

  async function settle() {
    if (!preview) return;
    setBusy(true);
    setError(null);
    try {
      const result = await api.recipeless.settle({ productId: group.productId, locationId: group.locationId, signature: preview.signature });
      onDone(
        `Списано сырьё за ${result.settled} вып. «${group.productName}»${result.total !== null ? ` на ${formatMoney(result.total)}` : ""}`,
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Не удалось списать сырьё");
      setBusy(false);
    }
  }

  const blocked =
    !preview ||
    !preview.group.hasRecipe ||
    preview.materials.length === 0 ||
    preview.missing.length > 0 ||
    (preview.shortage.length > 0 && !preview.allowNegativeStock);

  return (
    <Modal title={`${group.productName} — без техкарты`} onClose={onClose} width="max-w-2xl">
      {error && <div className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
      {!preview && !error && <p className="text-sm text-muted">Загрузка…</p>}
      {preview && (
        <div className="space-y-5 text-sm">
          <div>
            <div className="mb-2 text-xs font-medium uppercase tracking-wide text-muted">Выпуски</div>
            <table className="w-full">
              <tbody className="divide-y divide-border">
                {preview.items.map((i) => (
                  <tr key={i.id}>
                    <td className="py-1.5 pr-3 text-muted">{formatDateTime(i.createdAt)}</td>
                    <td className="py-1.5 pr-3">{i.source}</td>
                    <td className="py-1.5 text-right tabular-nums">
                      {formatQuantity(i.quantity)} {UNIT_LABELS_RU[preview.group.unit]}
                    </td>
                  </tr>
                ))}
                <tr className="font-medium">
                  <td className="py-1.5 pr-3" colSpan={2}>
                    Итого
                  </td>
                  <td className="py-1.5 text-right tabular-nums">
                    {formatQuantity(preview.group.quantity)} {UNIT_LABELS_RU[preview.group.unit]}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {!preview.group.hasRecipe ? (
            <div className="rounded-xl bg-amber-50 px-4 py-3 text-amber-800">Нет действующей техкарты — сырьё спишется, когда она будет заведена.</div>
          ) : (
            <div>
              <div className="mb-2 text-xs font-medium uppercase tracking-wide text-muted">Сырьё по техкарте · {preview.group.locationName}</div>
              <table className="w-full">
                <thead>
                  <tr className="text-left text-xs text-muted">
                    <th className="py-1 pr-3 font-medium">Сырьё</th>
                    <th className="py-1 pr-3 text-right font-medium">Списать</th>
                    <th className="py-1 pr-3 text-right font-medium">На складе</th>
                    <th className="py-1 text-right font-medium">Сумма</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {preview.materials.map((m) => (
                    <tr key={m.productId}>
                      <td className="py-1.5 pr-3">{m.name}</td>
                      <td className="py-1.5 pr-3 text-right tabular-nums">
                        {formatQuantity(m.quantity)} {UNIT_LABELS_RU[m.unit]}
                      </td>
                      <td className={`py-1.5 pr-3 text-right tabular-nums ${m.onHand < m.quantity ? "text-red-600" : "text-muted"}`}>
                        {formatQuantity(m.onHand)}
                      </td>
                      <td className="py-1.5 text-right tabular-nums">{m.value === null ? "—" : formatMoney(m.value)}</td>
                    </tr>
                  ))}
                  <tr className="font-medium">
                    <td className="py-1.5 pr-3" colSpan={3}>
                      Себестоимость
                    </td>
                    <td className="py-1.5 text-right tabular-nums">{preview.total === null ? "—" : formatMoney(preview.total)}</td>
                  </tr>
                </tbody>
              </table>
              {preview.missing.length > 0 && (
                <div className="mt-3 rounded-xl bg-red-50 px-4 py-3 text-red-700">В техкарте не раскрыть: {preview.missing.join(", ")}</div>
              )}
              {preview.shortage.length > 0 && (
                <div className={`mt-3 rounded-xl px-4 py-3 ${preview.allowNegativeStock ? "bg-amber-50 text-amber-800" : "bg-red-50 text-red-700"}`}>
                  Не хватает на складе: {preview.shortage.join(", ")}
                  {preview.allowNegativeStock ? " — остаток уйдёт в минус." : "."}
                </div>
              )}
              {canSettle && <p className="mt-3 text-xs text-muted">Одно списание сегодняшним числом. Прошлые документы не меняются.</p>}
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button type="button" onClick={onClose} className="rounded-xl border border-border px-4 py-2 font-medium text-foreground hover:bg-surface-muted">
              Закрыть
            </button>
            {canSettle && preview.group.hasRecipe && (
              <button
                type="button"
                data-submit
                disabled={blocked || busy}
                onClick={settle}
                className="rounded-xl bg-accent px-4 py-2 font-medium text-accent-foreground disabled:opacity-50"
              >
                {busy ? "Списываю…" : "Списать сырьё за прошлые выпуски"}
              </button>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}
