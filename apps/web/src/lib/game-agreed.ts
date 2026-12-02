import { GameConfigSetDto, ProductDto, ProductType } from "@bakery-os/shared";

// The list agreed with the owner (29.11.2026): a card = the best sellers, found by name.
const AGREED: { name: string; gift: string; cards: [string, string, (n: string) => boolean][] }[] = [
  { name: "Хлеб", gift: "багет", cards: [
    ["Патыр", "patyr", (n) => n.includes("патыр")],
    ["Деревенский", "village", (n) => n.includes("деревенск")],
    ["Керемет", "keremet", (n) => n === "керемет"],
    ["Багет", "baguette", (n) => n.includes("багет")],
    ["Бородинский", "borodinsky", (n) => n.includes("бородинск")],
  ] },
  { name: "Выпечка", gift: "ватрушка с вишн", cards: [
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


/** The agreed cards filled with the organization's own finished goods, found by name. */
export function agreedGameSets(all: ProductDto[]): GameConfigSetDto[] {
  const products = all.filter((p) => p.type === ProductType.FINISHED_GOOD && !p.consignmentSupplierId);
  return AGREED.map((set) => ({
    name: set.name,
    giftProductId: products.find((p) => norm(p.name).includes(set.gift))?.id ?? null,
    cards: set.cards.map(([name, picture, match]) => ({ name, picture, productIds: products.filter((p) => match(norm(p.name))).map((p) => p.id) })).filter((c) => c.productIds.length),
  })).filter((s) => s.cards.length);
}
