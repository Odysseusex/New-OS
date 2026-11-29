"use client";

import { useEffect, useMemo, useState } from "react";
import { Plus, Trash2, X } from "lucide-react";
import { GAME_MAX_CARDS_PER_SET, GAME_MAX_SETS, GameConfigSetDto, ProductDto, ProductType } from "@bakery-os/shared";
import { api, ApiError } from "@/lib/api";
import { Art, GAME_PICTURES } from "@/components/game/parts";

// Клиенты → «Игра»: which products are cards of the customer app's game, in which sets, and the
// gift for a whole set. Saving replaces the whole list; a customer's cards are read from their
// checks, so nothing is lost by changing it.

type Draft = { name: string; giftProductId: string | null; cards: { name: string; picture: string | null; productIds: string[] }[] };

// The list agreed with the owner (29.11.2026): a card = the best sellers, found by name.
const AGREED: { name: string; gift: string; cards: [string, string, (n: string) => boolean][] }[] = [
  { name: "Хлеб", gift: "багет", cards: [
    ["Патыр", "patyr", (n) => n.includes("патыр")],
    ["Деревенский", "village", (n) => n.includes("деревенск")],
    ["Керемет", "keremet", (n) => n === "керемет"],
    ["Багет", "baguette", (n) => n.includes("багет")],
    ["Бородинский", "borodinsky", (n) => n.includes("бородинск")],
  ] },
  { name: "Выпечка", gift: "булочка с маком", cards: [
    ["Пирожок", "pirozhok", (n) => n.startsWith("пирожки с")],
    ["Самса", "samsa", (n) => n.startsWith("самса")],
    ["Ватрушка с вишней", "vatrushka", (n) => n.includes("ватрушка с вишн")],
    ["Булочка с орехами", "nut-bun", (n) => n.includes("булочка с орех")],
    ["Булочка с маком", "bun", (n) => n.includes("булочка с маком")],
    ["Плюшка", "plushka", (n) => n === "плюшка"],
  ] },
  { name: "Торты", gift: "фрамбини порционный", cards: [
    ["Фрамбини", "frambini", (n) => n.startsWith("фрамбини")],
    ["Банан в шоколаде", "banana", (n) => n.startsWith("банан в шоколаде")],
    ["Наполеон", "napoleon", (n) => n.startsWith("наполеон")],
    ["Испанский чизкейк", "cheesecake", (n) => n.startsWith("испанский чизкейк")],
    ["Норвежский торт", "norwegian", (n) => n.startsWith("норвежский")],
    ["Медовый", "medovik", (n) => n.startsWith("медовый")],
  ] },
];
const norm = (s: string) => s.toLowerCase().replace(/ё/g, "е").replace(/[«»"]/g, "").replace(/\s+/g, " ").trim();

export function GameConfigTab({ canSave }: { canSave: boolean }) {
  const [products, setProducts] = useState<ProductDto[]>([]);
  const [sets, setSets] = useState<Draft[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    Promise.all([api.game.config(), api.products.list()])
      .then(([config, list]) => {
        setProducts(list.filter((p) => p.type === ProductType.FINISHED_GOOD && !p.consignmentSupplierId).sort((a, b) => a.name.localeCompare(b.name, "ru")));
        setSets(config.map(toDraft));
      })
      .catch((e) => setError(e instanceof ApiError ? e.message : "Не удалось загрузить настройку игры"));
  }, []);

  const nameOf = useMemo(() => new Map(products.map((p) => [p.id, p.name])), [products]);
  const taken = useMemo(() => new Set((sets ?? []).flatMap((s) => s.cards.flatMap((c) => c.productIds))), [sets]);
  const change = (next: Draft[]) => { setSets(next); setDirty(true); setSaved(false); };
  const patchSet = (i: number, patch: Partial<Draft>) => change(sets!.map((s, k) => (k === i ? { ...s, ...patch } : s)));
  const patchCard = (i: number, j: number, patch: Partial<Draft["cards"][number]>) => patchSet(i, { cards: sets![i].cards.map((c, k) => (k === j ? { ...c, ...patch } : c)) });

  const fillAgreed = () => {
    if (sets?.length && !window.confirm("Заменить текущий список согласованным?")) return;
    change(AGREED.map((set) => {
      const cards = set.cards.map(([name, picture, match]) => ({ name, picture, productIds: products.filter((p) => match(norm(p.name))).map((p) => p.id) }));
      const gift = products.find((p) => norm(p.name).includes(set.gift));
      return { name: set.name, giftProductId: gift?.id ?? null, cards };
    }));
  };

  const save = async () => {
    if (!sets) return;
    setBusy(true); setError(null);
    try {
      setSets((await api.game.save(sets)).map(toDraft));
      setDirty(false); setSaved(true);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Не удалось сохранить");
    } finally {
      setBusy(false);
    }
  };

  if (!sets) return <p className="text-sm text-muted">{error ?? "Загрузка…"}</p>;
  const empty = sets.flatMap((s) => s.cards).filter((c) => !c.productIds.length).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {canSave && <button onClick={fillAgreed} className="rounded-xl border border-border px-3.5 py-2 text-sm font-medium text-foreground hover:bg-surface-muted">Заполнить по списку</button>}
        {canSave && sets.length < GAME_MAX_SETS && (
          <button onClick={() => change([...sets, { name: "", giftProductId: null, cards: [] }])} className="flex items-center gap-1.5 rounded-xl border border-border px-3.5 py-2 text-sm font-medium text-foreground hover:bg-surface-muted">
            <Plus className="h-4 w-4" strokeWidth={1.75} />Набор
          </button>
        )}
        <a href="/game-preview" target="_blank" rel="noreferrer" className="rounded-xl border border-border px-3.5 py-2 text-sm font-medium text-foreground hover:bg-surface-muted">Предпросмотр</a>
        {canSave && (
          <button onClick={save} disabled={busy || !dirty} className="ml-auto rounded-xl bg-accent px-4 py-2 text-sm font-medium text-accent-foreground transition hover:opacity-90 disabled:opacity-50">
            {busy ? "Сохранение…" : "Сохранить"}
          </button>
        )}
      </div>
      {error && <p className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}
      {saved && <p className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-700">Сохранено.</p>}
      {empty > 0 && <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">Карточек без товара: {empty}. Выберите товар или удалите карточку.</p>}
      {sets.length === 0 && <p className="rounded-2xl bg-surface p-6 text-sm text-muted shadow-card">Карточки не выбраны — у клиентов раздела «Игра» нет.</p>}

      {sets.map((set, i) => (
        <div key={i} className="rounded-2xl bg-surface p-4 shadow-card sm:p-5">
          <div className="mb-4 flex flex-wrap items-end gap-3">
            <label className="min-w-[10rem] flex-1 text-xs text-muted">Набор
              <input value={set.name} disabled={!canSave} onChange={(e) => patchSet(i, { name: e.target.value })} maxLength={40} className="mt-1 w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm text-foreground" />
            </label>
            <label className="min-w-[12rem] flex-1 text-xs text-muted">Подарок за набор
              <select value={set.giftProductId ?? ""} disabled={!canSave} onChange={(e) => patchSet(i, { giftProductId: e.target.value || null })} className="mt-1 w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm text-foreground">
                <option value="">Без подарка</option>
                {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </label>
            {canSave && (
              <button onClick={() => window.confirm(`Удалить набор «${set.name || "без названия"}»?`) && change(sets.filter((_, k) => k !== i))} className="rounded-xl border border-border p-2 text-muted hover:text-rose-600" title="Удалить набор">
                <Trash2 className="h-4 w-4" strokeWidth={1.75} />
              </button>
            )}
          </div>

          <div className="space-y-3">
            {set.cards.map((card, j) => (
              <div key={j} className="flex flex-wrap items-start gap-3 rounded-xl border border-border p-3">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-surface-muted"><Art name={card.picture ?? "gift"} size={48} /></div>
                <div className="min-w-[9rem] flex-1 space-y-2">
                  <input value={card.name} disabled={!canSave} onChange={(e) => patchCard(i, j, { name: e.target.value })} maxLength={40} placeholder="Название карточки" className="w-full rounded-lg border border-border bg-surface px-2.5 py-1.5 text-sm text-foreground" />
                  <select value={card.picture ?? ""} disabled={!canSave} onChange={(e) => patchCard(i, j, { picture: e.target.value || null })} className="w-full rounded-lg border border-border bg-surface px-2.5 py-1.5 text-sm text-foreground">
                    <option value="">Без картинки</option>
                    {GAME_PICTURES.map((name) => <option key={name} value={name}>{PICTURE_LABELS[name] ?? name}</option>)}
                  </select>
                </div>
                <div className="min-w-[14rem] flex-[2]">
                  <div className="flex flex-wrap gap-1.5">
                    {card.productIds.map((id) => (
                      <span key={id} className="flex items-center gap-1 rounded-lg bg-surface-muted px-2 py-1 text-xs text-foreground">
                        {nameOf.get(id) ?? "Товар удалён"}
                        {canSave && <button onClick={() => patchCard(i, j, { productIds: card.productIds.filter((x) => x !== id) })} title="Убрать"><X className="h-3 w-3" /></button>}
                      </span>
                    ))}
                  </div>
                  {canSave && (
                    <select value="" onChange={(e) => e.target.value && patchCard(i, j, { productIds: [...card.productIds, e.target.value] })} className="mt-2 w-full rounded-lg border border-border bg-surface px-2.5 py-1.5 text-sm text-muted">
                      <option value="">Добавить товар…</option>
                      {products.filter((p) => !taken.has(p.id)).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </select>
                  )}
                </div>
                {canSave && (
                  <button onClick={() => patchSet(i, { cards: set.cards.filter((_, k) => k !== j) })} className="p-1.5 text-muted hover:text-rose-600" title="Удалить карточку">
                    <Trash2 className="h-4 w-4" strokeWidth={1.75} />
                  </button>
                )}
              </div>
            ))}
          </div>
          {canSave && set.cards.length < GAME_MAX_CARDS_PER_SET && (
            <button onClick={() => patchSet(i, { cards: [...set.cards, { name: "", picture: null, productIds: [] }] })} className="mt-3 flex items-center gap-1.5 text-sm font-medium text-accent">
              <Plus className="h-4 w-4" strokeWidth={1.75} />Карточка
            </button>
          )}
        </div>
      ))}
    </div>
  );
}

const toDraft = (s: GameConfigSetDto): Draft => ({ name: s.name, giftProductId: s.giftProductId, cards: s.cards.map((c) => ({ name: c.name, picture: c.picture, productIds: c.productIds })) });

const PICTURE_LABELS: Record<string, string> = {
  patyr: "Патыр", village: "Деревенский хлеб", keremet: "Керемет", baguette: "Багет", borodinsky: "Бородинский", pirozhok: "Пирожок", samsa: "Самса",
  vatrushka: "Ватрушка", "nut-bun": "Булочка с орехами", bun: "Булочка с маком", plushka: "Плюшка", frambini: "Фрамбини", banana: "Банан в шоколаде",
  napoleon: "Наполеон", cheesecake: "Чизкейк", norwegian: "Норвежский торт", medovik: "Медовый", croissant: "Круассан",
};
