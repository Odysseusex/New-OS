"use client";

import { useEffect, useState } from "react";
import { Role, WEEKDAY_NAMES_RU, type ShelfCountSettingsDto } from "@bakery-os/shared";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";

// «Пересчитывать раз в неделю» (owner, 10.12.2026): products marked so in their card are asked for by the
// phones' «Пересчёт» only on this day of the week.
export function WeeklyCountCard() {
  const { user } = useAuth();
  const canEdit = user?.role === Role.OWNER || user?.role === Role.ADMIN;
  const [settings, setSettings] = useState<ShelfCountSettingsDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.count
      .settings()
      .then(setSettings)
      .catch((err) => setError(err instanceof ApiError ? err.message : "Не удалось загрузить настройку"));
  }, []);

  async function change(weekday: number) {
    setSaving(true);
    setError(null);
    try {
      setSettings(await api.count.updateSettings({ weeklyCountWeekday: weekday }));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Не удалось сохранить");
    } finally {
      setSaving(false);
    }
  }

  if (!settings) return error ? <p className="mb-4 text-sm text-red-600">{error}</p> : null;
  const names = settings.weeklyProducts.map((p) => p.name);
  return (
    <div className="mb-5 rounded-2xl border border-border bg-surface p-4 shadow-card">
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-sm font-medium text-foreground">Пересчёт раз в неделю</span>
        <select
          value={settings.weeklyCountWeekday}
          disabled={!canEdit || saving}
          onChange={(e) => void change(Number(e.target.value))}
          className="rounded-lg border border-border bg-surface px-3 py-1.5 text-sm text-foreground disabled:opacity-70"
        >
          {[1, 2, 3, 4, 5, 6, 7].map((d) => (
            <option key={d} value={d}>
              {WEEKDAY_NAMES_RU[d]}
            </option>
          ))}
        </select>
        <span className="text-sm text-muted">Товаров: {names.length}</span>
      </div>
      {names.length > 0 && <p className="mt-2 text-xs text-muted">{names.join(", ")}</p>}
      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
    </div>
  );
}
