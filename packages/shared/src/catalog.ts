export enum Unit {
  PCS = "PCS",
  KG = "KG",
  G = "G",
  L = "L",
  ML = "ML",
}

export const UNIT_LABELS_RU: Record<Unit, string> = {
  [Unit.PCS]: "шт",
  [Unit.KG]: "кг",
  [Unit.G]: "г",
  [Unit.L]: "л",
  [Unit.ML]: "мл",
};

// Every unit belongs to exactly one measurement family. Only units in the
// same family can be converted into each other — this is what a quantity
// input's unit toggle is allowed to offer, and what convertUnitQuantity
// will accept.
type UnitFamily = "MASS" | "VOLUME" | "COUNT";

const UNIT_FAMILY: Record<Unit, UnitFamily> = {
  [Unit.KG]: "MASS",
  [Unit.G]: "MASS",
  [Unit.L]: "VOLUME",
  [Unit.ML]: "VOLUME",
  [Unit.PCS]: "COUNT",
};

// How many of this unit make up one "reference" unit of its family (gram
// for mass, millilitre for volume). Used only to convert within a family.
const UNIT_TO_FAMILY_REFERENCE: Record<Unit, number> = {
  [Unit.KG]: 1000,
  [Unit.G]: 1,
  [Unit.L]: 1000,
  [Unit.ML]: 1,
  [Unit.PCS]: 1,
};

// The other unit in the same family, for a quantity input's unit toggle.
// PCS has no alternate — there's nothing smaller/larger to enter it in.
export const UNIT_ALTERNATE: Partial<Record<Unit, Unit>> = {
  [Unit.KG]: Unit.G,
  [Unit.G]: Unit.KG,
  [Unit.L]: Unit.ML,
  [Unit.ML]: Unit.L,
};

// Units the user may pick when typing a quantity meant for `baseUnit` —
// always includes baseUnit itself, plus its family alternate if any.
export function getCompatibleUnits(baseUnit: Unit): Unit[] {
  const alternate = UNIT_ALTERNATE[baseUnit];
  return alternate ? [baseUnit, alternate] : [baseUnit];
}

// Converts a quantity between two units of the same family (e.g. g <-> kg).
// Throws for cross-family conversion (e.g. kg -> pcs) — the UI never offers
// that choice, so hitting this means a caller bug, not bad user input.
export function convertUnitQuantity(value: number, fromUnit: Unit, toUnit: Unit): number {
  if (fromUnit === toUnit) return value;
  if (UNIT_FAMILY[fromUnit] !== UNIT_FAMILY[toUnit]) {
    throw new Error(`Cannot convert ${fromUnit} to ${toUnit} — different measurement families`);
  }
  const inReference = value * UNIT_TO_FAMILY_REFERENCE[fromUnit];
  const converted = inReference / UNIT_TO_FAMILY_REFERENCE[toUnit];
  // Round away binary floating-point noise (e.g. 4.75 * 1000 / 1000).
  return Math.round(converted * 1e6) / 1e6;
}

// RAW_MATERIAL: can be used as a recipe ingredient.
// FINISHED_GOOD: can be the output of a recipe, sold, or invoiced.
// PACKAGING: a stock item (bought, counted, written off) that is neither a
//            recipe ingredient nor sold on its own.
// SEMI_FINISHED: has its own recipe and is an ingredient of other recipes (cream,
//            crumbs, dough); never sold, never bought, no stock of its own.
// Purely functional — separate from Category, which is just for browsing. A
// category belongs to exactly one type (see CategoryDto.type).
export enum ProductType {
  RAW_MATERIAL = "RAW_MATERIAL",
  PACKAGING = "PACKAGING",
  FINISHED_GOOD = "FINISHED_GOOD",
  SEMI_FINISHED = "SEMI_FINISHED",
}

export const PRODUCT_TYPE_LABELS_RU: Record<ProductType, string> = {
  [ProductType.RAW_MATERIAL]: "Сырьё",
  [ProductType.PACKAGING]: "Упаковка",
  [ProductType.FINISHED_GOOD]: "Готовая продукция",
  [ProductType.SEMI_FINISHED]: "Полуфабрикат",
};

// The order types are shown in, everywhere a list is grouped by type.
export const PRODUCT_TYPE_ORDER: ProductType[] = [
  ProductType.RAW_MATERIAL,
  ProductType.PACKAGING,
  ProductType.SEMI_FINISHED,
  ProductType.FINISHED_GOOD,
];

export interface CategoryDto {
  id: string;
  name: string;
  // Position in every list of categories, lowest first. Null means the
  // category has not been placed and goes after all the placed ones, by name
  // — so a catalogue nobody has ordered reads exactly as it always did.
  sortOrder: number | null;
  isActive: boolean;
  // Products filed directly under this category (not counting subcategories).
  productCount: number;
  // The product type it holds. Null only for a category that predates types and
  // could not be typed from its products — usable by any type until set.
  type: ProductType | null;
  // Null for a top-level category; the parent's id for a subcategory.
  parentId: string | null;
  // Products under this category AND its subcategories.
  totalProductCount: number;
}

export interface CreateCategoryRequestDto {
  name: string;
  // Required for a top-level category; a subcategory takes its parent's.
  type?: ProductType;
  // Set to make a subcategory.
  parentId?: string | null;
  // Null clears the position and sends the category back to the unplaced
  // group; omitted leaves whatever is stored alone.
  sortOrder?: number | null;
}

export interface UpdateCategoryRequestDto {
  name: string;
  sortOrder?: number | null;
  // Only a category with no type yet can be given one (and only when everything
  // in it already is of that type).
  type?: ProductType;
  // Omitted leaves the parent alone; null makes it top-level; an id moves it
  // under that category.
  parentId?: string | null;
}

// One category of the standard catalogue, and what adding it would do — the
// same shape for the preview and for the result. The catalogue is categories
// only: subcategories are created where a classification actually needs them.
export interface StandardCatalogBranchDto {
  type: ProductType;
  category: string;
  // «created» — a new category; «reused» — a category of this type already
  // exists under this name (matched ignoring case and a trailing «…») and is
  // kept as it is; «skipped» — a category with that name exists but of another
  // type, with no type, or archived, so it was left alone.
  categoryStatus: "created" | "reused" | "skipped";
  // The existing category's own spelling, when it differs from the catalogue's.
  existingName: string | null;
}

export interface StandardCatalogResultDto {
  applied: boolean;
  categoriesCreated: number;
  branches: StandardCatalogBranchDto[];
}

export interface ProductDto {
  id: string;
  name: string;
  sku: string;
  // The barcode printed on the packaging, read by a scanner at the till.
  // Null for own fresh production, which has none — see Product.barcode.
  barcode: string | null;
  // NTIN from Kazakhstan's National Catalogue of Goods (НКТ). Required on
  // every fiscal receipt line by law since
  // 01.01.2026, so a product without one cannot be legally rung up once
  // fiscalisation is switched on.
  ntin: string | null;
  unit: Unit;
  type: ProductType;
  categoryId: string | null;
  categoryName: string | null;
  price: number;
  isActive: boolean;
  // False for resources with no physical stock to track (e.g. tap water) —
  // see inventory.ts / InventoryService for what this suppresses. Selling
  // such a product also skips the stock check entirely.
  trackInventory: boolean;
  // Moving weighted average cost: of a stocked semi-finished product's batches, or
  // of a raw material's priced receipts (null until its first one); null otherwise.
  averageUnitCost: number | null;
  // The till's «Произвольная сумма» line: the cashier types the amount and
  // it becomes the line's unitPrice, so `price` (always 0) means nothing
  // here. At most one per organization — the POS hides it from the product
  // grid and offers it as its own button instead.
  isOpenPrice: boolean;
  // «Торт на заказ»: the line a custom cake order is rung up on at the till, at the ORDER's price (never listed).
  isCustomOrder: boolean;
  // Pins this product as its own one-tap button on the POS screen, ahead of
  // the category grid — for small incidentals (e.g. Пакет) a cashier needs
  // without hunting through categories/search.
  isPosQuickItem: boolean;
  // «Пересчитывать раз в неделю»: the phones' «Пересчёт» asks for it only on the organization's weekly day.
  countWeekly: boolean;
  // «Не оплачивается баллами»: bonus points never pay for it.
  loyaltyExcluded: boolean;
  // Goods taken «под реализацию» — somebody else's stock on our shelf. Both
  // fields are set together: the supplier we owe, and how much per unit sold.
  // Null on our own goods.
  consignmentSupplierId: string | null;
  consignmentSupplierName: string | null;
  consignmentPrice: number | null;
  // The one point of sale such goods may be on (null = any point).
  consignmentLocationId: string | null;
  consignmentLocationName: string | null;
  // What this product costs at the point of sale the list was requested for
  // (`GET /products?locationId=…`). Equal to `price` unless that location has
  // its own price, and always equal to `price` when no location was asked
  // for. The till reads THIS, never `price` — `price` is the organization's
  // default, which at this business is the wholesale one.
  effectivePrice: number;
  // Low-stock threshold: StockLevelDto.isLow is true once quantity drops to
  // or below this. 0 (the default) means "alert only when fully out" —
  // fine for finished goods made to order, but raw materials usually want
  // a real number so purchasing gets a heads-up before they run out.
  minQuantity: number;
  // Set when the product has a photo: its last change (ms), used to address the
  // cached picture `GET /products/:id/photo?v=…`. Null = no photo.
  photoVersion?: number | null;
  // Made at the moment it is sold when the shelf has none (half a cake cut from a whole one).
  makeOnSale: boolean;
  // What it is cut from, when its техкарта is the plain «1 whole → N parts»; null otherwise.
  cutFrom: ProductCutLinkDto | null;
}

// «Нарезается из товара»: the whole product and how many of THIS product one whole gives (2 = halves).
export interface ProductCutLinkDto {
  productId: string;
  productName: string;
  parts: number;
}

export const CUT_PARTS_MIN = 2;
export const CUT_PARTS_MAX = 100;

export interface SetCutSourceRequestDto {
  // The whole product this one is cut from; null removes the link.
  sourceProductId: string | null;
  // How many of this product one whole gives; 2 when left out.
  parts?: number;
  // Replace a техкарта the product already has with another composition.
  replace?: boolean;
}

export interface CutSourceResultDto {
  makeOnSale: boolean;
  cutFrom: ProductCutLinkDto | null;
}

// One row of the «Цены по точке» screen: the organization's default price
// next to what this one point of sale charges.
// A point that charges another point's prices (one price list for several own shops).
export interface LocationPriceSourceDto {
  sourceLocationId: string | null;
  sourceLocationName: string | null;
  // Points that charge THIS point's prices.
  followers: { id: string; name: string }[];
}

export interface LocationPriceRowDto {
  productId: string;
  productName: string;
  sku: string;
  categoryName: string | null;
  // Product.price — the default, unchanged by anything on that screen.
  basePrice: number;
  // Null means "no own price here", i.e. this point charges basePrice.
  locationPrice: number | null;
}

export interface SetLocationPriceRequestDto {
  price: number;
}

export interface CreateProductRequestDto {
  name: string;
  sku?: string;
  barcode?: string;
  ntin?: string;
  unit: Unit;
  type: ProductType;
  categoryId?: string;
  price: number;
  trackInventory?: boolean;
  isPosQuickItem?: boolean;
  countWeekly?: boolean;
  loyaltyExcluded?: boolean;
  minQuantity?: number;
  consignmentSupplierId?: string | null;
  consignmentPrice?: number | null;
  consignmentLocationId?: string | null;
}

export interface UpdateProductRequestDto {
  name?: string;
  sku?: string;
  barcode?: string | null;
  ntin?: string | null;
  unit?: Unit;
  type?: ProductType;
  categoryId?: string | null;
  price?: number;
  trackInventory?: boolean;
  isPosQuickItem?: boolean;
  countWeekly?: boolean;
  loyaltyExcluded?: boolean;
  minQuantity?: number;
  // Null clears the consignment link — the product becomes our own goods
  // again. Already-recorded debt is unaffected: it lives on the sale lines.
  consignmentSupplierId?: string | null;
  consignmentPrice?: number | null;
  consignmentLocationId?: string | null;
}
