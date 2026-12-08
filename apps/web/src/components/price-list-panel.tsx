"use client";

import { useEffect, useMemo, useState } from "react";
import clsx from "clsx";
import { ChevronDown, ChevronRight, Printer } from "lucide-react";
import type { PriceListDto } from "@bakery-os/shared";
import { UNIT_LABELS_RU, Unit } from "@bakery-os/shared";
import { api } from "@/lib/api";
import { waybillMoney } from "@/lib/waybill";
import { printPriceList } from "@/lib/price-list-print";

// «Прайс-лист» on the door laptop (owner, 08.12.2026): tick the groups (drinks and water by default),
// untick single products if needed, print. What is ticked is remembered on this computer.
const STORE_KEY = "price_list_pick";
const DEFAULT_GROUP = /напит|вод|сок|чай|кофе|лимонад/i;
type Pick = { groups: string[]; off: string[] };
const groupKey = (categoryId: string | null) => categoryId ?? "none";

function readPick(): Pick | null {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    return raw ? (JSON.parse(raw) as Pick) : null;
  } catch {
    return null;
  }
}
function savePick(pick: Pick) {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(pick));
  } catch {
    // Only a convenience.
  }
}

export function PriceListPanel() {
  const [locationId, setLocationId] = useState<string | undefined>(undefined);
  const [data, setData] = useState<PriceListDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [groups, setGroups] = useState<Set<string>>(new Set());
  const [off, setOff] = useState<Set<string>>(new Set());
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let alive = true;
    setError(null);
    api.baker
      .priceList(locationId)
      .then((d) => {
        if (!alive) return;
        setData(d);
        if (!ready) {
          const saved = readPick();
          const picked = saved ? saved.groups : d.groups.filter((g) => DEFAULT_GROUP.test(g.label)).map((g) => groupKey(g.categoryId));
          setGroups(new Set(picked));
          setOff(new Set(saved?.off ?? []));
          setOpen(new Set(picked));
          setReady(true);
        }
      })
      .catch((err) => alive && setError(err instanceof Error ? err.message : "Не удалось загрузить цены"));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locationId]);

  useEffect(() => {
    if (ready) savePick({ groups: Array.from(groups), off: Array.from(off) });
  }, [groups, off, ready]);

  const chosen = useMemo(
    () =>
      (data?.groups ?? [])
        .filter((g) => groups.has(groupKey(g.categoryId)))
        .map((g) => ({ ...g, products: g.products.filter((p) => !off.has(p.id)) }))
        .filter((g) => g.products.length > 0),
    [data, groups, off],
  );
  const count = chosen.reduce((n, g) => n + g.products.length, 0);

  const toggle = (set: Set<string>, key: string, update: (s: Set<string>) => void) => {
    const next = new Set(set);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    update(next);
  };

  if (error) return <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>;
  if (!data) return <p className="py-10 text-center text-sm text-muted">Загрузка…</p>;

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm text-muted">
          Цены точки
          <select
            value={data.locationId ?? ""}
            onChange={(e) => setLocationId(e.target.value)}
            className="rounded-xl border border-border bg-surface px-3 py-2 text-sm text-foreground"
          >
            {data.points.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          disabled={count === 0}
          onClick={() => printPriceList(chosen, data.locationName)}
          className="ml-auto flex items-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-medium text-accent-foreground hover:opacity-90 disabled:opacity-40"
        >
          <Printer className="h-4 w-4" strokeWidth={1.75} />
          Печать прайс-листа{count > 0 ? ` (${count})` : ""}
        </button>
      </div>
      <div className="divide-y divide-border rounded-2xl border border-border bg-surface">
        {data.groups.map((g) => {
          const key = groupKey(g.categoryId);
          const on = groups.has(key);
          const expanded = open.has(key);
          const kept = g.products.filter((p) => !off.has(p.id)).length;
          return (
            <div key={key}>
              <div className="flex items-center gap-3 px-4 py-3">
                <input type="checkbox" checked={on} onChange={() => toggle(groups, key, setGroups)} className="h-4 w-4 accent-[var(--accent)]" aria-label={g.label} />
                <button type="button" onClick={() => toggle(open, key, setOpen)} className="flex flex-1 items-center gap-2 text-left">
                  {expanded ? <ChevronDown className="h-4 w-4 text-muted" /> : <ChevronRight className="h-4 w-4 text-muted" />}
                  <span className={clsx("text-sm font-medium", on ? "text-foreground" : "text-muted")}>{g.label}</span>
                  <span className="text-sm text-muted">{on ? `${kept} из ${g.products.length}` : g.products.length}</span>
                </button>
              </div>
              {expanded && (
                <ul className="pb-2">
                  {g.products.map((p) => (
                    <li key={p.id}>
                      <label className="flex cursor-pointer items-center gap-3 py-1.5 pl-11 pr-4 text-sm hover:bg-surface-muted">
                        <input
                          type="checkbox"
                          checked={on && !off.has(p.id)}
                          disabled={!on}
                          onChange={() => toggle(off, p.id, setOff)}
                          className="h-4 w-4 accent-[var(--accent)]"
                        />
                        <span className="flex-1 text-foreground">{p.name}</span>
                        <span className="font-medium tabular-nums text-foreground">
                          {waybillMoney(p.price)} ₸{p.unit === Unit.PCS ? "" : ` за ${UNIT_LABELS_RU[p.unit]}`}
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
        {data.groups.length === 0 && <p className="px-4 py-6 text-center text-sm text-muted">Товаров нет</p>}
      </div>
    </div>
  );
}
