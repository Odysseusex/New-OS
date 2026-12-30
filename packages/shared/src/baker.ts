import type { Unit } from "./catalog";
import { WriteOffReason } from "./inventory";
import type { ProductType } from "./catalog";
import type { ProductionReleasePreviewDto } from "./production";
import { Role } from "./roles";

// «Накладные пекарей»: the bakers type the day's delivery notes on their phones instead of on paper.
// A note is a DRAFT — it moves no stock and no money. The operator's «Провести день» turns the day's
// notes into the documents that already exist: «Выпуск за день», «Перемещение» to own points and a
// sale on account to each wholesale customer.

export enum BakerNoteKind {
  // Goods handed to a point or a wholesale customer.
  DELIVERY = "DELIVERY",
  // «Холодильник на завтра»: what stayed at the workshop in the evening.
  FRIDGE = "FRIDGE",
}

export enum BakerNoteStatus {
  SENT = "SENT",
  // Being turned into a document right now.
  POSTING = "POSTING",
  POSTED = "POSTED",
  CANCELLED = "CANCELLED",
}

export const BAKER_NOTE_STATUS_LABELS_RU: Record<BakerNoteStatus, string> = {
  [BakerNoteStatus.SENT]: "Отправлена",
  [BakerNoteStatus.POSTING]: "Проводится",
  [BakerNoteStatus.POSTED]: "Проведена",
  [BakerNoteStatus.CANCELLED]: "Отменена",
};

// Who writes a note (the bakers; the others so a note can be typed in for them).
export const BAKER_NOTE_ROLES: Role[] = [Role.OWNER, Role.ADMIN, Role.PRODUCTION_MANAGER, Role.PRODUCTION_STAFF, Role.OPERATOR, Role.ASSISTANT];
// Who sees every baker's notes, corrects them and presses «Провести день».
export const BAKER_DAY_ROLES: Role[] = [Role.OWNER, Role.ADMIN, Role.PRODUCTION_MANAGER, Role.OPERATOR, Role.ASSISTANT];
// Who may read and print every note of a day without changing anything (the door laptop).
export const BAKER_PRINT_ROLES: Role[] = [...BAKER_DAY_ROLES, Role.DISPATCHER];
// «Печать на ноутбуке выдачи»: notes sent from a phone or a computer to the door laptop's printer.
export const PRINT_JOB_MAX_NOTES = 100;
// A request nobody printed within this time is dropped (yesterday's request must not come out tomorrow morning).
export const PRINT_JOB_TTL_MINUTES = 120;

export interface CreatePrintJobRequestDto {
  noteIds: string[];
  pack: boolean;
}

export interface PrintJobStatusDto {
  id: string;
  createdAt: string;
  claimedAt: string | null;
  // When the door laptop last asked for work (null = not since the server started).
  laptopSeenAt: string | null;
}

export interface PendingPrintJobDto {
  id: string;
  pack: boolean;
  createdByName: string;
  createdAt: string;
  notes: BakerNoteDto[];
}

// Who signs in on a baker's phone with a PIN.
export const BAKER_PHONE_ROLES: Role[] = [Role.PRODUCTION_STAFF, Role.PRODUCTION_MANAGER];

export const BAKER_NOTE_MAX_LINES = 150;

export type BakerRecipientKind = "location" | "customer";

export interface BakerRecipientDto {
  kind: BakerRecipientKind;
  id: string;
  name: string;
  // An own WAREHOUSE point — the freezer the confectioners fill ahead of the holidays (owner, 16.12.2026).
  storage?: boolean;
}

export interface BakerNoteLineDto {
  productId: string;
  productName: string;
  unit: Unit;
  quantity: number;
  unitPrice: number;
  subtotal: number;
}

export interface BakerNoteDto {
  id: string;
  number: number;
  kind: BakerNoteKind;
  status: BakerNoteStatus;
  // The Almaty day it belongs to, YYYY-MM-DD.
  day: string;
  sourceLocationId: string;
  sourceLocationName: string;
  // null for «Холодильник на завтра».
  recipient: BakerRecipientDto | null;
  lines: BakerNoteLineDto[];
  total: number;
  comment: string | null;
  createdById: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
  postedAt: string | null;
  postedByName: string | null;
  // The document it became: «Перемещение № 12», «Чек № 345».
  document: string | null;
  // Why the last «Провести день» could not post it.
  postError: string | null;
  // May the asking user still change it.
  editable: boolean;
  // The last time it was printed (null = never), how many times, and whether its lines changed since.
  printedAt: string | null;
  printedByName: string | null;
  printCount: number;
  changedSincePrint: boolean;
  // «Рейс N» it went with (null = not sent with a trip yet).
  tripNumber: number | null;
  // When its lines last changed: the automatic posting waits its delay from here.
  contentChangedAt: string;
  // The automatic posting tried and could not (see postError); «Провести день» will take it.
  autoPostFailed: boolean;
  // A posted delivery note the asking user may still correct (a document for the difference is made).
  // Only meaningful while «Проводить накладные сразу» is on (BakerDayDto / BakerCatalogDto.autoPost).
  correctable: boolean;
  // Every document it became, oldest first, and the corrections made after posting.
  documents: BakerNoteDocumentDto[];
  revisions: BakerNoteRevisionDto[];
}

export type BakerNoteDocumentKind = "TRANSFER" | "TRANSFER_BACK" | "SALE" | "SALE_RETURN";

export interface BakerNoteDocumentDto {
  kind: BakerNoteDocumentKind;
  label: string;
  at: string;
}

export interface BakerNoteRevisionDto {
  at: string;
  byName: string;
  changes: { productId: string; productName: string; before: number; after: number }[];
}

// «Проводить накладные пекарей сразу».
export interface BakerAutoPostSettingsDto {
  autoPost: boolean;
  delayMinutes: number;
}
export const BAKER_AUTO_POST_MAX_DELAY = 180;
export const BAKER_AUTO_POST_ROLES: Role[] = [Role.OWNER, Role.ADMIN];

export interface MarkNotesPrintedRequestDto {
  noteIds: string[];
}

export interface SaveBakerNoteRequestDto {
  kind: BakerNoteKind;
  sourceLocationId?: string;
  // DELIVERY: exactly one of the two.
  customerId?: string;
  locationId?: string;
  // Prices are never sent: the server takes the point's price, the customer's agreed price or the base one.
  lines: { productId: string; quantity: number }[];
  comment?: string;
}

// Everything the phone screen needs, in one request.
export interface BakerCatalogDto {
  day: string;
  sourceLocationId: string;
  sourceLocationName: string;
  // Other workshops the user may write for (more than one only for org-wide roles).
  sources: { id: string; name: string }[];
  recipients: BakerRecipientDto[];
  products: { id: string; name: string; sku: string | null; unit: Unit; price: number }[];
  // recipient key «location:<id>» / «customer:<id>» → productId → price, where it differs from the base one.
  prices: Record<string, Record<string, number>>;
  // May the user see every baker's notes (operator) or only their own.
  seesAll: boolean;
  // Participants who pay suppliers with their own money («Как оплатили» on a supplier intake).
  personalAccounts: { id: string; name: string }[];
  // «Проводить накладные сразу»: a sent note posts itself after the delay; a posted one can be corrected.
  autoPost: boolean;
  autoPostDelayMinutes: number;
  // Notes created before this moment wait for «Провести день» as before (null = off).
  autoPostSince: string | null;
}

export interface BakerDayDto {
  day: string;
  sourceLocationId: string;
  sourceLocationName: string;
  sources: { id: string; name: string }[];
  notes: BakerNoteDto[];
  fridge: BakerNoteDto | null;
  // Other days that still have notes nobody posted (for whoever posts the day).
  pendingDays: { day: string; count: number }[];
  autoPost: boolean;
  autoPostDelayMinutes: number;
  // Notes created before this moment wait for «Провести день» as before (null = off).
  autoPostSince: string | null;
}

export interface BakerDayOutputLineDto {
  productId: string;
  productName: string;
  unit: Unit;
  // In the notes still to be posted.
  shipped: number;
  // «Холодильник на завтра».
  fridge: number;
  // Taken by other products of this output from the workshop's shelf (a whole cake cut into the halves
  // being made); baked on top of what is shipped and left.
  forRecipes: number;
  // On the workshop's books right now (what stayed from yesterday).
  onHand: number;
  // shipped + forRecipes + fridge − onHand, never below zero.
  output: number;
  // By the books there is more than was shipped and left: nothing is baked, the rest stays on the books.
  surplus: number;
  hasRecipe: boolean;
}

export interface BakerDayPreviewDto {
  day: string;
  sourceLocationId: string;
  sourceLocationName: string;
  output: BakerDayOutputLineDto[];
  // Raw materials for the output; null when nothing is to be baked or the release cannot be planned.
  release: ProductionReleasePreviewDto | null;
  documents: { noteId: string; number: number; recipient: BakerRecipientDto; lines: number; total: number }[];
  fridgeMissing: boolean;
  // What stops the posting altogether.
  blockers: string[];
  warnings: string[];
  // Sent back with «Провести»: if anything changed since the preview the posting is refused.
  signature: string;
}

export interface BakerDayPostRequestDto {
  day: string;
  sourceLocationId: string;
  signature: string;
}

export interface BakerDayPostResultDto {
  released: { batches: number; totalCost: number } | null;
  notes: { noteId: string; number: number; recipientName: string; ok: boolean; message: string }[];
  day: BakerDayDto;
}

export const bakerRecipientKey = (kind: BakerRecipientKind, id: string) => `${kind}:${id}`;

// «сло» finds every «…слойка»: each typed word must occur somewhere in the name or the SKU, «ё» = «е».
export function bakerSearchMatches(query: string, name: string, sku?: string | null): boolean {
  const norm = (s: string) => s.toLowerCase().replace(/ё/g, "е");
  const hay = norm(`${name} ${sku ?? ""}`);
  return norm(query)
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => hay.includes(word));
}

// What the phone reads a typed quantity as: «12», «1,5»; anything else is 0.
export function parseBakerQuantity(value: string | undefined): number {
  const n = Number((value ?? "").trim().replace(",", "."));
  return Number.isFinite(n) && n > 0 ? Math.round(n * 1000) / 1000 : 0;
}

// The same formula the server uses for «Провести день».
// A product that is wanted (shipped or left in the fridge) also covers a MINUS on the workshop's books:
// a transfer to a point never goes below zero, so baking only «wanted − 0» left the shelf short and the
// note was refused (note №21, 06.12.2026: plain croissants at −18, taken as fillings without a release,
// so 14 were baked, the shelf stood at −4 and the transfer of 14 failed). A product nobody wants leaves
// its minus alone — nothing is baked for it.
export function bakerDayOutput(shipped: number, fridge: number, onHand: number): { output: number; surplus: number } {
  const wanted = shipped + fridge;
  const need = Math.round((wanted - (wanted > 0 ? onHand : Math.max(onHand, 0))) * 1000) / 1000;
  return need >= 0 ? { output: need, surplus: 0 } : { output: 0, surplus: -need };
}

// ── «Приход от поставщика» ──
// A baker photographs the supplier's накладная instead of sending it to WhatsApp. An intake is a DRAFT:
// it moves no stock and no money. Whoever enters the goods (the operator, or «Помощник» through the
// API) does the ordinary приёмка / заказ поставщику and then marks the intake «Проведён» — or
// «Отклонён» with a reason.

export enum SupplierIntakeStatus {
  // Created, photos still being sent from the phone: nobody but its author sees it.
  UPLOADING = "UPLOADING",
  SENT = "SENT",
  POSTED = "POSTED",
  REJECTED = "REJECTED",
}

export const SUPPLIER_INTAKE_STATUS_LABELS_RU: Record<SupplierIntakeStatus, string> = {
  [SupplierIntakeStatus.UPLOADING]: "Отправляется",
  [SupplierIntakeStatus.SENT]: "Отправлен",
  [SupplierIntakeStatus.POSTED]: "Проведён",
  [SupplierIntakeStatus.REJECTED]: "Отклонён",
};

export enum SupplierIntakePayment {
  CASH = "CASH",
  KASPI = "KASPI",
  BCC = "BCC",
  CREDIT = "CREDIT",
  // Out of a participant's own pocket: which one is `paymentAccountId` (a personal account).
  PERSONAL = "PERSONAL",
}

export const SUPPLIER_INTAKE_PAYMENT_LABELS_RU: Record<SupplierIntakePayment, string> = {
  [SupplierIntakePayment.CASH]: "Наличные",
  [SupplierIntakePayment.KASPI]: "Kaspi",
  [SupplierIntakePayment.BCC]: "BCC",
  [SupplierIntakePayment.CREDIT]: "В долг",
  [SupplierIntakePayment.PERSONAL]: "Личные средства",
};

// «Как оплатили» in words: the participant's name when it was their own money.
export const supplierIntakePaymentLabel = (payment: SupplierIntakePayment, personalAccountName?: string | null): string =>
  payment === SupplierIntakePayment.PERSONAL && personalAccountName ? personalAccountName : SUPPLIER_INTAKE_PAYMENT_LABELS_RU[payment];

export const SUPPLIER_INTAKE_MAX_PHOTOS = 8;
// «Мои приходы» on a baker's phone are read back in pages of this many (every date, newest first).
export const SUPPLIER_INTAKE_MINE_PAGE = 20;
// One photo as it travels (a JPEG data URL): the API's JSON body limit is 1 MB.
export const SUPPLIER_INTAKE_PHOTO_MAX_CHARS = 900_000;

export interface SupplierIntakePhotoDto {
  id: string;
  // Path under the API (needs the login, like every other request): GET returns the JPEG itself.
  path: string;
  bytes: number;
}

export interface SupplierIntakeDto {
  id: string;
  number: number;
  status: SupplierIntakeStatus;
  // The Almaty day it was sent, YYYY-MM-DD.
  day: string;
  locationId: string;
  locationName: string;
  payment: SupplierIntakePayment;
  // How it was paid, in words: «Наличные», «В долг», or the participant who paid — «Гауһар».
  paymentLabel: string;
  // PERSONAL: the participant's personal account the payment is to be recorded on.
  paymentAccountId: string | null;
  supplierName: string | null;
  // The total written on the supplier's paper, as the baker read it.
  total: number | null;
  comment: string | null;
  photos: SupplierIntakePhotoDto[];
  createdById: string;
  createdByName: string;
  createdAt: string;
  resolvedAt: string | null;
  resolvedByName: string | null;
  rejectReason: string | null;
  // «Заказ поставщику № 12» / what the person who entered it wrote.
  document: string | null;
  purchaseOrderId: string | null;
}

// What the bakery entered from a posted intake — the purchase order's delivered lines, read-only, so the
// baker sees for themself that their photos are in the books (owner, 15.12.2026).
export interface SupplierIntakeDocumentLineDto {
  productName: string;
  unit: string;
  quantity: number;
  unitPrice: number;
  amount: number;
}

export interface SupplierIntakeDocumentDto {
  number: number | null;
  supplierName: string;
  locationName: string;
  receivedAt: string | null;
  lines: SupplierIntakeDocumentLineDto[];
  total: number;
}

// The baker's own list, narrowed by what became of an intake.
export type SupplierIntakeMineFilter = "all" | "waiting" | "posted" | "rejected";

export interface CreateSupplierIntakeRequestDto {
  locationId: string;
  payment: SupplierIntakePayment;
  // Required with PERSONAL: one of the catalogue's `personalAccounts`.
  paymentAccountId?: string;
  supplierName?: string;
  total?: number;
  comment?: string;
}

// «Проведён»: name the document it became — a purchase order by id, and/or a line of text
// (e.g. «Приёмка 25.11, 6 позиций»). «Отклонён»: the reason the baker will read.
export interface ResolveSupplierIntakeRequestDto {
  status: SupplierIntakeStatus.POSTED | SupplierIntakeStatus.REJECTED;
  purchaseOrderId?: string;
  document?: string;
  reason?: string;
}

// ── «Рейс» ──
// Every baker presses «Рейс готов» when the driver is loaded; the others get a notification. When the last
// one has pressed, the day's new notes (never printed, or changed since) go to the door laptop's printer.
export enum BakerTripStatus {
  WAITING = "WAITING",
  LAUNCHED = "LAUNCHED",
  CANCELLED = "CANCELLED",
}

// Who may launch a waiting trip without the bakers who have not pressed.
export const BAKER_TRIP_FORCE_ROLES: Role[] = [Role.OWNER, Role.ADMIN, Role.PRODUCTION_MANAGER, Role.OPERATOR];

export interface BakerTripDto {
  id: string;
  number: number;
  status: BakerTripStatus;
  day: string;
  createdAt: string;
  launchedAt: string | null;
  forcedByName: string | null;
  noteCount: number;
  confirmed: { userId: string; userName: string; at: string }[];
  // Bakers who still have to press (only while waiting).
  missing: { userId: string; userName: string }[];
}

export interface BakerTripStateDto {
  waiting: BakerTripDto | null;
  // Today's last launched trip.
  last: BakerTripDto | null;
  // Notes of the day the next trip would print.
  newNotes: number;
  youConfirmed: boolean;
  // May this user press «Рейс готов» (a baker) / «Запустить рейс сейчас».
  canConfirm: boolean;
  canForce: boolean;
  laptopSeenAt: string | null;
}

export interface BakerTripActionResultDto {
  state: BakerTripStateDto;
  // The trip just launched by this press.
  launched: BakerTripDto | null;
}

export interface StaffPushSubscribeRequestDto {
  endpoint: string;
  p256dh: string;
  auth: string;
}

// ── «Продажа соседу» (owner, 29.11.2026) ──
// The workshop in the yard sells to its neighbours (people from the buildings around), paid on the
// spot. A baker rings it up on the phone: products and quantities; the price is the program's — the
// base one or a point's price list — never typed. It is an ordinary retail sale at the workshop.
export type NeighborSalePayment = "CASH" | "KASPI";

export const NEIGHBOR_SALE_PAYMENT_LABELS_RU: Record<NeighborSalePayment, string> = {
  CASH: "Наличные",
  KASPI: "Kaspi",
};

// Who may ring up a neighbour's sale: the bakers and the people who run their day.
export const NEIGHBOR_SALE_ROLES: Role[] = [...new Set([...BAKER_PHONE_ROLES, Role.OWNER, Role.ADMIN])];

export const NEIGHBOR_SALE_MAX_LINES = 60;

// «Продажа брака» (owner, 29.12.2026): the bakers buy what they have spoiled at half the shop's price. The
// same retail sale as a neighbour's, with the till's own 50 % markdown on every line.
export const DEFECT_SALE_PERCENT = 50;

export interface CreateNeighborSaleRequestDto {
  sourceLocationId?: string;
  // A STORE point whose price list to charge; null / absent = the product's base price.
  priceLocationId?: string | null;
  // «Продажа брака»: spoiled goods at DEFECT_SALE_PERCENT off the shop's price; priceLocationId is not read.
  defect?: boolean;
  payment: NeighborSalePayment;
  // Same id sent again after a lost answer = the same sale, never a second one.
  clientId: string;
  lines: { productId: string; quantity: number }[];
}

export interface NeighborSaleDto {
  id: string;
  number: number | null;
  at: string;
  payment: NeighborSalePayment;
  // Every line marked down = «Продажа брака».
  defect: boolean;
  total: number;
  createdByName: string;
  lines: { productId: string; productName: string; unit: Unit; quantity: number; unitPrice: number; subtotal: number }[];
}

export interface NeighborSalesDayDto {
  day: string;
  sales: NeighborSaleDto[];
  cash: number;
  kaspi: number;
  total: number;
}

// ── «Списание» from the bakers' phone (owner, 30.11.2026) ──
// A baker writes off spoiled / defective goods at the workshop. An ordinary Склад → «Списание»
// document made as the baker; what the workshop's books do not hold yet is released first.
export const BAKER_WRITE_OFF_ROLES: Role[] = NEIGHBOR_SALE_ROLES;

// The reasons a baker picks from (a subset of the manual ones, most frequent first).
export const BAKER_WRITE_OFF_REASONS: WriteOffReason[] = [
  WriteOffReason.PRODUCTION_DEFECT,
  WriteOffReason.EXPIRED,
  WriteOffReason.DAMAGED,
  WriteOffReason.TASTING,
  WriteOffReason.OTHER,
];

// Short words for the phone's big buttons.
export const BAKER_WRITE_OFF_REASON_LABELS_RU: Partial<Record<WriteOffReason, string>> = {
  [WriteOffReason.PRODUCTION_DEFECT]: "Брак",
  [WriteOffReason.EXPIRED]: "Просрочка",
  [WriteOffReason.DAMAGED]: "Повреждено",
  [WriteOffReason.TASTING]: "Дегустация",
  [WriteOffReason.SALARY]: "Под зарплату",
  [WriteOffReason.OTHER]: "Другое",
};

export interface CreateBakerWriteOffRequestDto {
  sourceLocationId?: string;
  reason: WriteOffReason;
  comment?: string;
  clientId: string;
  lines: { productId: string; quantity: number }[];
}

export interface BakerWriteOffDto {
  // One document = the movements written together (same moment, author and reason).
  key: string;
  at: string;
  reason: WriteOffReason;
  comment: string | null;
  createdByName: string;
  // «Под зарплату»: each line at the shop's price stamped when taken (old rows: the base price) — what is
  // taken off the salary.
  lines: { productId: string; productName: string; unit: Unit; quantity: number; unitPrice: number }[];
  total: number;
}

// Every product that can be written off at the workshop (owner, 03.12.2026: raw materials too) — only for «Списание»,
// never for notes or neighbours' sales. `onHand` = the workshop's books now.
export interface BakerWriteOffProductDto {
  id: string;
  name: string;
  sku: string | null;
  unit: Unit;
  type: ProductType;
  onHand: number;
  // A semi-finished product with no stock of its own (cream, dough): writing it off takes its
  // техкарта's raw materials off the workshop's books (owner, 16.12.2026).
  fromRecipe?: boolean;
}

export interface BakerWriteOffsDayDto {
  day: string;
  writeOffs: BakerWriteOffDto[];
}

// ── «Под зарплату» (owner, 20.12.2026) ──
// Until employees are in the program the person is typed — first name AND surname, so two Айгуль never mix.
// One spelling for everyone: spaces collapsed, each word with a capital letter. Null = fewer than two words.
export function normalizeSalaryName(raw: string | null | undefined): string | null {
  const words = (raw ?? "").replace(/\s+/g, " ").trim().split(" ").filter((w) => w.length > 0);
  if (words.length < 2) return null;
  return words
    .map((w) => w.split("-").map((part) => (part ? part[0].toLocaleUpperCase("ru") + part.slice(1).toLocaleLowerCase("ru") : part)).join("-"))
    .join(" ");
}

// What the phone needs for «Под зарплату»: the names already used (latest first, for suggestions) and the
// shop's price per product — goods are taken off the salary at the shop's price, not the base price.
export interface BakerSalaryInfoDto {
  priceLocationName: string | null;
  prices: Record<string, number>;
  names: string[];
}

// Report «Под зарплату» for any period: per person, what they took and when, at the price stamped then.
export const SALARY_REPORT_ROLES: Role[] = [...new Set([...BAKER_DAY_ROLES, Role.ACCOUNTANT])];

export interface BakerSalaryReportEntryDto {
  at: string;
  locationName: string;
  createdByName: string;
  productName: string;
  unit: Unit;
  quantity: number;
  unitPrice: number;
  amount: number;
}

export interface BakerSalaryReportPersonDto {
  name: string;
  total: number;
  entries: BakerSalaryReportEntryDto[];
}

export interface BakerSalaryReportDto {
  from: string;
  to: string;
  total: number;
  people: BakerSalaryReportPersonDto[];
}

// ── «Низкие остатки» on the bakers' phone (owner, 30.11.2026) ──
// Everything at the workshop (it is the warehouse too) at or under its minimum, raw materials first.
export const BAKER_LOW_STOCK_ROLES: Role[] = [...new Set([...BAKER_PHONE_ROLES, ...BAKER_DAY_ROLES])];

export interface BakerLowStockItemDto {
  productId: string;
  productName: string;
  unit: Unit;
  quantity: number;
  minQuantity: number;
  rawMaterial: boolean;
}

export interface BakerLowStockDto {
  locationId: string;
  locationName: string;
  items: BakerLowStockItemDto[];
}

// «Достать из морозильника» (owner, 16.12.2026): cakes taken out of a storage point back to the workshop — an ordinary
// transfer, so a note to a shop afterwards finds them on the workshop's books and does not bake them again.
export const BAKER_STORAGE_TAKE_MAX_LINES = 60;

export interface BakerStorageTakeRequestDto {
  sourceLocationId?: string;
  storageLocationId: string;
  // The phone's own id for this press: a resend within minutes returns the same transfer.
  clientId: string;
  lines: { productId: string; quantity: number }[];
}

export interface BakerStorageTakeDto {
  number: number;
  storageName: string;
  workshopName: string;
  pieces: number;
  lines: { productName: string; unit: Unit; quantity: number }[];
}

// «Сейчас в холодильнике» / «Морозильник» (owner, 16.12.2026): own finished goods on the books of the workshop or of a
// storage point right now — not tied to a day. Read-only.
export interface BakerStockItemDto {
  productId: string;
  productName: string;
  unit: Unit;
  categoryName: string | null;
  quantity: number;
}

export interface BakerStockDto {
  locationId: string;
  locationName: string;
  storage: boolean;
  items: BakerStockItemDto[];
  // Pieces in all (goods counted in pieces).
  pieces: number;
}

// «Прайс-лист» on the door laptop (owner, 08.12.2026: drinks and water printed on paper with their prices).
// The point's own prices (its price list, through «Цены: как на точке …»), grouped by category.
export interface PriceListProductDto {
  id: string;
  name: string;
  unit: Unit;
  price: number;
}
export interface PriceListGroupDto {
  // null = products without a category.
  categoryId: string | null;
  label: string;
  products: PriceListProductDto[];
}
export interface PriceListDto {
  locationId: string | null;
  locationName: string | null;
  points: { id: string; name: string }[];
  groups: PriceListGroupDto[];
}

// ── «История» on the bakers' phone (owner, 29.12.2026: «чтобы они сами смотрели») ──
// Everything recorded at the workshop on any earlier day, in one list: whether the neighbours' sale was rung
// up, who took what against the salary, which накладные went out. Every baker sees the whole workshop's
// entries with their author — «did anybody enter it yesterday?» cannot be answered from one's own alone.
// Read-only: nothing of a past day is changed from here.
export enum BakerHistoryKind {
  NOTE = "NOTE",
  NEIGHBOR = "NEIGHBOR",
  DEFECT = "DEFECT",
  SALARY = "SALARY",
  WRITE_OFF = "WRITE_OFF",
  INTAKE = "INTAKE",
  STORAGE = "STORAGE",
  FRIDGE = "FRIDGE",
}

export const BAKER_HISTORY_KIND_LABELS_RU: Record<BakerHistoryKind, string> = {
  [BakerHistoryKind.NOTE]: "Накладные",
  [BakerHistoryKind.NEIGHBOR]: "Соседям",
  [BakerHistoryKind.DEFECT]: "Продажа брака",
  [BakerHistoryKind.SALARY]: "Под зарплату",
  [BakerHistoryKind.WRITE_OFF]: "Списание",
  [BakerHistoryKind.INTAKE]: "Приходы",
  [BakerHistoryKind.STORAGE]: "Достали в цех",
  [BakerHistoryKind.FRIDGE]: "Холодильник",
};

export const BAKER_HISTORY_MAX_DAYS = 31;

export interface BakerHistoryLineDto {
  productName: string;
  unit: Unit;
  quantity: number;
  unitPrice: number | null;
}

export interface BakerHistoryEntryDto {
  key: string;
  kind: BakerHistoryKind;
  // The document behind it, for a note and an intake (opened by its author and the day roles).
  documentId: string | null;
  // The Almaty day it belongs to, YYYY-MM-DD.
  day: string;
  at: string;
  // Who it is about: the recipient, the person who took the goods, the reason, the supplier…
  title: string;
  byName: string;
  mine: boolean;
  // Money of the entry; null where there is none (a write-off, the fridge, an intake without a total).
  total: number | null;
  // How a neighbour paid / a supplier was paid, in words.
  payment: string | null;
  comment: string | null;
  status: { text: string; tone: "good" | "wait" | "bad" } | null;
  lines: BakerHistoryLineDto[];
}

export interface BakerHistoryDto {
  from: string;
  to: string;
  today: string;
  sourceLocationId: string;
  // Newest first.
  entries: BakerHistoryEntryDto[];
}
