// Loyalty programme, stage 1: a retail customer identified by phone, plus the
// record of their consent. No points yet (stage 2 waits for the owner's
// decisions on redemption share, expiry, exclusions and accounting).

export enum LoyaltyMemberStatus {
  ACTIVE = "ACTIVE",
  WITHDRAWN = "WITHDRAWN",
  MERGED = "MERGED",
}

export const LOYALTY_MEMBER_STATUS_LABELS_RU: Record<LoyaltyMemberStatus, string> = {
  [LoyaltyMemberStatus.ACTIVE]: "Участник",
  [LoyaltyMemberStatus.WITHDRAWN]: "Согласие отозвано",
  [LoyaltyMemberStatus.MERGED]: "Объединён",
};

export enum LoyaltyConsentPurpose {
  PERSONAL_DATA = "PERSONAL_DATA",
  MARKETING = "MARKETING",
}

export const LOYALTY_CONSENT_PURPOSE_LABELS_RU: Record<LoyaltyConsentPurpose, string> = {
  [LoyaltyConsentPurpose.PERSONAL_DATA]: "Обработка персональных данных",
  [LoyaltyConsentPurpose.MARKETING]: "Рекламные рассылки",
};

export enum LoyaltyConsentChannel {
  WHATSAPP = "WHATSAPP",
  TELEGRAM = "TELEGRAM",
  SMS = "SMS",
}

export const LOYALTY_CONSENT_CHANNELS: LoyaltyConsentChannel[] = [
  LoyaltyConsentChannel.WHATSAPP,
  LoyaltyConsentChannel.TELEGRAM,
  LoyaltyConsentChannel.SMS,
];

export const LOYALTY_CONSENT_CHANNEL_LABELS_RU: Record<LoyaltyConsentChannel, string> = {
  [LoyaltyConsentChannel.WHATSAPP]: "WhatsApp",
  [LoyaltyConsentChannel.TELEGRAM]: "Telegram",
  [LoyaltyConsentChannel.SMS]: "SMS",
};

export enum LoyaltyConsentSource {
  AT_TILL = "AT_TILL",
  PAPER_FORM = "PAPER_FORM",
  IMPORT = "IMPORT",
  OTHER = "OTHER",
  TELEGRAM_BOT = "TELEGRAM_BOT",
  // The customer wrote СТОП / СТАРТ to our WhatsApp number (or blocked marketing there).
  WHATSAPP = "WHATSAPP",
  // The customer signed up / signed in to the customer app themselves.
  CUSTOMER_APP = "CUSTOMER_APP",
}

export const LOYALTY_CONSENT_SOURCE_LABELS_RU: Record<LoyaltyConsentSource, string> = {
  [LoyaltyConsentSource.AT_TILL]: "На кассе",
  [LoyaltyConsentSource.PAPER_FORM]: "Письменная анкета",
  [LoyaltyConsentSource.IMPORT]: "Импорт",
  [LoyaltyConsentSource.OTHER]: "Другое",
  [LoyaltyConsentSource.TELEGRAM_BOT]: "Telegram-бот",
  [LoyaltyConsentSource.WHATSAPP]: "WhatsApp",
  [LoyaltyConsentSource.CUSTOMER_APP]: "Приложение клиента",
};

// ── Kazakhstan phone numbers ────────────────────────────────────────────────
// One canonical form, "+77XXXXXXXXX", so «8 701 123-45-67», «+7 (701) 1234567»
// and «7011234567» are the same customer and the unique index catches the
// duplicate. Kazakhstan shares country code +7 with Russia; its numbers are the
// ones whose 10-digit national part starts with 7 (Russian ones start with 3, 4,
// 8 or 9), so anything else is refused rather than stored as a near-miss.
export function normalizeKzPhone(raw: string | null | undefined): string | null {
  if (!raw) return null;
  if (/[^\d\s()+\-.]/.test(raw.trim())) return null;
  let digits = raw.replace(/\D/g, "");
  if (digits.length === 11 && (digits.startsWith("7") || digits.startsWith("8"))) digits = digits.slice(1);
  if (digits.length !== 10 || !digits.startsWith("7")) return null;
  return `+7${digits}`;
}

// "+77011234567" → "+7 701 123 45 67". Anything not in canonical form is shown as is.
export function formatKzPhone(phone: string): string {
  const m = /^\+7(\d{3})(\d{3})(\d{2})(\d{2})$/.exec(phone);
  return m ? `+7 ${m[1]} ${m[2]} ${m[3]} ${m[4]}` : phone;
}

export const KZ_PHONE_INVALID_MESSAGE = "Укажите казахстанский номер, например +7 701 123 45 67";

// ── DTOs ────────────────────────────────────────────────────────────────────

export interface LoyaltyConsentStateDto {
  personalData: boolean;
  marketing: Record<LoyaltyConsentChannel, boolean>;
}

export interface LoyaltyMemberDto {
  id: string;
  phone: string;
  name: string | null;
  note: string | null;
  status: LoyaltyMemberStatus;
  mergedIntoId: string | null;
  consents: LoyaltyConsentStateDto;
  // Points held now (expired ones excluded).
  pointsBalance: number;
  // Points already given but not usable yet (the welcome bonus waits for the next
  // day): how many and from when. Null when nothing is waiting.
  pointsPending: { points: number; from: string } | null;
  // The member's level; null when levels are off or it was not asked for (lists).
  tier: LoyaltyTierDto | null;
  // Linked to the customer Telegram bot (messages also need the TELEGRAM consent).
  telegramLinked: boolean;
  // Has signed in to the customer app; only on the till's lookup and the card (absent in lists).
  hasApp?: boolean;
  createdAt: string;
}

export interface LoyaltyConsentRecordDto {
  id: string;
  purpose: LoyaltyConsentPurpose;
  channel: LoyaltyConsentChannel | null;
  granted: boolean;
  source: LoyaltyConsentSource;
  recordedByName: string | null;
  recordedAt: string;
  note: string | null;
}

export interface LoyaltyMemberDetailDto extends LoyaltyMemberDto {
  history: LoyaltyConsentRecordDto[];
  pointsHistory: LoyaltyPointsEntryDto[];
  family: LoyaltyFamilyMemberDto[];
  // The latest WhatsApp message to this member and what became of it; null if none was sent.
  whatsappLastMessage: { status: LoyaltyMessageStatus; at: string; error: string | null } | null;
  // Records merged into this one, so their phones are still findable here.
  mergedFrom: { id: string; phone: string; name: string | null; mergedAt: string | null }[];
  // The welcome bonus can be given by hand (the first purchase was of goods not in
  // the system, so no check carried the member): its size, or null when it cannot —
  // already given, a purchase already on record, or no fixed welcome bonus set.
  welcomeBonusAvailable: number | null;
}

export interface LoyaltyLookupDto {
  phone: string;
  // The member the phone leads to — for a merged duplicate, the record it was merged into.
  member: LoyaltyMemberDto | null;
}

export interface RegisterLoyaltyMemberRequestDto {
  phone: string;
  name?: string;
  note?: string;
  personalDataConsent: boolean;
  marketingChannels?: LoyaltyConsentChannel[];
  source: LoyaltyConsentSource;
}

export interface UpdateLoyaltyMemberRequestDto {
  name?: string | null;
  note?: string | null;
}

export interface RecordLoyaltyConsentRequestDto {
  purpose: LoyaltyConsentPurpose;
  channel?: LoyaltyConsentChannel;
  granted: boolean;
  source: LoyaltyConsentSource;
  note?: string;
}

export interface MergeLoyaltyMembersRequestDto {
  // The record that stays.
  primaryId: string;
  // The duplicate folded into it.
  duplicateId: string;
  reason: string;
}

export interface LoyaltyImportRowInput {
  phone: string;
  name?: string;
  consent?: string;
  whatsapp?: string;
  telegram?: string;
  sms?: string;
  note?: string;
}

export enum LoyaltyImportRowStatus {
  NEW = "NEW",
  EXISTS = "EXISTS",
  DUPLICATE_IN_FILE = "DUPLICATE_IN_FILE",
  INVALID_PHONE = "INVALID_PHONE",
  NO_CONSENT = "NO_CONSENT",
}

export const LOYALTY_IMPORT_ROW_STATUS_LABELS_RU: Record<LoyaltyImportRowStatus, string> = {
  [LoyaltyImportRowStatus.NEW]: "Будет добавлен",
  [LoyaltyImportRowStatus.EXISTS]: "Уже есть в базе",
  [LoyaltyImportRowStatus.DUPLICATE_IN_FILE]: "Повтор в файле",
  [LoyaltyImportRowStatus.INVALID_PHONE]: "Неверный номер",
  [LoyaltyImportRowStatus.NO_CONSENT]: "Нет согласия",
};

export interface LoyaltyImportPreviewRowDto {
  line: number;
  rawPhone: string;
  phone: string | null;
  name: string | null;
  marketingChannels: LoyaltyConsentChannel[];
  status: LoyaltyImportRowStatus;
}

export interface LoyaltyImportPreviewDto {
  rows: LoyaltyImportPreviewRowDto[];
  newCount: number;
  skippedCount: number;
}

export interface LoyaltyImportResultDto {
  created: number;
  skipped: number;
}

export interface LoyaltyMemberListDto {
  items: LoyaltyMemberDto[];
  // How many match in total; `items` is capped (LOYALTY_LIST_LIMIT).
  total: number;
}

export const LOYALTY_LIST_LIMIT = 200;

// ── Points (stage 2) ────────────────────────────────────────────────────────
// 1 point = 1 ₸. Spending points is a discount on the check («способ Б»): it
// lowers the price of the lines it pays for, exactly like a coupon, so revenue,
// the P&L discounts line, returns and fiscal receipts need no special case.
// These functions are shared so the till shows exactly the total the server
// will record (the Kaspi terminal is charged that amount).

export interface LoyaltySettingsDto {
  enabled: boolean;
  firstPurchaseEarnPercent: number;
  // Fixed welcome bonus (₸ = points) for the first purchase, INSTEAD of the
  // first-purchase percent when > 0; 0 = the percent applies.
  welcomeBonusPoints: number;
  // Usable from the start of this many days after the purchase (Almaty); 0 = at once.
  welcomeBonusDelayDays: number;
  // Usable for this many days from then.
  welcomeBonusDays: number;
  earnPercent: number;
  maxRedeemPercent: number;
  pointsLifetimeMonths: number;
  // Gift in points on every birthday on a card; 0 = no gift.
  birthdayBonusPoints: number;
  birthdayBonusDays: number;
  // Which automatic messages go to WhatsApp (each one is paid to Meta).
  whatsappSaleNotices: boolean;
  whatsappExpiryNotices: boolean;
  whatsappBirthdayNotices: boolean;
  // Customer app: offer sign-in by a WhatsApp message (needs the webhook set in Meta).
  clubWhatsappLogin: boolean;
  // Cashiers may register a new customer by phone at the till (owner switches it).
  tillRegistration: boolean;
  // Levels: the earn percent grows with the member's own spend over the last
  // `tierWindowDays` days. Off = everyone earns `earnPercent`.
  tiersEnabled: boolean;
  tierWindowDays: number;
  // A level, once reached, is kept at least this many days.
  tierHoldDays: number;
  silverThreshold: number;
  silverPercent: number;
  goldThreshold: number;
  goldPercent: number;
  platinumThreshold: number;
  platinumPercent: number;
}

export type UpdateLoyaltySettingsRequestDto = Partial<LoyaltySettingsDto>;

export const DEFAULT_LOYALTY_SETTINGS: LoyaltySettingsDto = {
  enabled: false,
  firstPurchaseEarnPercent: 5,
  welcomeBonusPoints: 0,
  welcomeBonusDelayDays: 1,
  welcomeBonusDays: 10,
  earnPercent: 1,
  maxRedeemPercent: 30,
  pointsLifetimeMonths: 12,
  birthdayBonusPoints: 0,
  birthdayBonusDays: 14,
  whatsappSaleNotices: false,
  whatsappExpiryNotices: true,
  whatsappBirthdayNotices: true,
  clubWhatsappLogin: false,
  tillRegistration: false,
  tiersEnabled: false,
  tierWindowDays: 90,
  tierHoldDays: 30,
  silverThreshold: 30000,
  silverPercent: 3,
  goldThreshold: 75000,
  goldPercent: 4,
  platinumThreshold: 150000,
  platinumPercent: 5,
};

// ── levels ──────────────────────────────────────────────────────────────────

export enum LoyaltyTier {
  BASE = "BASE",
  SILVER = "SILVER",
  GOLD = "GOLD",
  PLATINUM = "PLATINUM",
}

// BASE is the level everyone starts on (it earns `earnPercent`), shown as «Бронза».
export const LOYALTY_TIER_LABELS_RU: Record<LoyaltyTier, string> = {
  [LoyaltyTier.BASE]: "Бронза",
  [LoyaltyTier.SILVER]: "Серебро",
  [LoyaltyTier.GOLD]: "Золото",
  [LoyaltyTier.PLATINUM]: "Платина",
};

const TIER_ORDER = [LoyaltyTier.BASE, LoyaltyTier.SILVER, LoyaltyTier.GOLD, LoyaltyTier.PLATINUM];
const TIER_RANK: Record<LoyaltyTier, number> = { [LoyaltyTier.BASE]: 0, [LoyaltyTier.SILVER]: 1, [LoyaltyTier.GOLD]: 2, [LoyaltyTier.PLATINUM]: 3 };

type TierSettings = Pick<
  LoyaltySettingsDto,
  "earnPercent" | "silverThreshold" | "silverPercent" | "goldThreshold" | "goldPercent" | "platinumThreshold" | "platinumPercent"
>;

export function loyaltyTierThreshold(tier: LoyaltyTier, s: TierSettings): number {
  return tier === LoyaltyTier.PLATINUM ? s.platinumThreshold : tier === LoyaltyTier.GOLD ? s.goldThreshold : tier === LoyaltyTier.SILVER ? s.silverThreshold : 0;
}

// The level a spend over the window earns by itself.
export function loyaltyTierBySpend(spend: number, s: TierSettings): LoyaltyTier {
  if (spend >= s.platinumThreshold) return LoyaltyTier.PLATINUM;
  if (spend >= s.goldThreshold) return LoyaltyTier.GOLD;
  if (spend >= s.silverThreshold) return LoyaltyTier.SILVER;
  return LoyaltyTier.BASE;
}

export function loyaltyTierPercent(tier: LoyaltyTier, s: TierSettings): number {
  return tier === LoyaltyTier.PLATINUM ? s.platinumPercent : tier === LoyaltyTier.GOLD ? s.goldPercent : tier === LoyaltyTier.SILVER ? s.silverPercent : s.earnPercent;
}

// The level a member holds now: a higher one earned by spend is taken at once and
// held for `holdDays`; a lower one only replaces the held level once the hold is over.
export function resolveLoyaltyTier(input: {
  earned: LoyaltyTier;
  stored: LoyaltyTier;
  heldUntil: Date | null;
  now: Date;
  holdDays: number;
}): { tier: LoyaltyTier; heldUntil: Date | null } {
  const { earned, stored, heldUntil, now } = input;
  if (TIER_RANK[earned] > TIER_RANK[stored]) {
    return { tier: earned, heldUntil: earned === LoyaltyTier.BASE ? null : new Date(now.getTime() + input.holdDays * 86_400_000) };
  }
  if (TIER_RANK[earned] < TIER_RANK[stored] && (!heldUntil || heldUntil.getTime() <= now.getTime())) {
    return { tier: earned, heldUntil: null };
  }
  return { tier: stored, heldUntil };
}

export interface LoyaltyTierDto {
  tier: LoyaltyTier;
  // What this member earns on a purchase now.
  percent: number;
  // Own spend (returns taken off) over the window, ₸.
  spend: number;
  windowDays: number;
  // The next level and how much is left to it; null on the top level.
  next: { tier: LoyaltyTier; percent: number; threshold: number; remaining: number } | null;
  // Spend is below the held level: it is kept until this moment.
  heldUntil: string | null;
}

export function loyaltyTierDto(input: { tier: LoyaltyTier; heldUntil: Date | null; spend: number; settings: LoyaltySettingsDto }): LoyaltyTierDto {
  const { tier, spend, settings: s } = input;
  const round = (v: number) => Math.round(v * 100) / 100;
  const nextTier = TIER_ORDER[TIER_RANK[tier] + 1] ?? null;
  const threshold = nextTier ? loyaltyTierThreshold(nextTier, s) : 0;
  const below = TIER_RANK[loyaltyTierBySpend(spend, s)] < TIER_RANK[tier];
  return {
    tier,
    percent: loyaltyTierPercent(tier, s),
    spend: round(spend),
    windowDays: s.tierWindowDays,
    next: nextTier ? { tier: nextTier, percent: loyaltyTierPercent(nextTier, s), threshold, remaining: round(Math.max(0, threshold - spend)) } : null,
    heldUntil: below && input.heldUntil ? input.heldUntil.toISOString() : null,
  };
}

export enum LoyaltyPointsEntryType {
  EARN = "EARN",
  REDEEM = "REDEEM",
  EARN_REVERSAL = "EARN_REVERSAL",
  REDEEM_REFUND = "REDEEM_REFUND",
  EXPIRE = "EXPIRE",
  ADJUSTMENT = "ADJUSTMENT",
  MERGE_IN = "MERGE_IN",
  MERGE_OUT = "MERGE_OUT",
  BIRTHDAY = "BIRTHDAY",
  GIFT = "GIFT",
}

export const LOYALTY_POINTS_ENTRY_TYPE_LABELS_RU: Record<LoyaltyPointsEntryType, string> = {
  [LoyaltyPointsEntryType.EARN]: "Начислено за покупку",
  [LoyaltyPointsEntryType.REDEEM]: "Оплата баллами",
  [LoyaltyPointsEntryType.EARN_REVERSAL]: "Возврат товара: начисление отменено",
  [LoyaltyPointsEntryType.REDEEM_REFUND]: "Возврат товара: баллы возвращены",
  [LoyaltyPointsEntryType.EXPIRE]: "Сгорели",
  [LoyaltyPointsEntryType.ADJUSTMENT]: "Ручная корректировка",
  [LoyaltyPointsEntryType.MERGE_IN]: "Перенесены при объединении",
  [LoyaltyPointsEntryType.MERGE_OUT]: "Перенесены в основную запись",
  [LoyaltyPointsEntryType.BIRTHDAY]: "Подарок на день рождения",
  [LoyaltyPointsEntryType.GIFT]: "Подарок",
};

export interface LoyaltyPointsEntryDto {
  id: string;
  type: LoyaltyPointsEntryType;
  points: number;
  expiresAt: string | null;
  // Set when the points cannot be spent before this moment (welcome bonus).
  availableAt: string | null;
  saleId: string | null;
  ratePercent: number | null;
  reason: string | null;
  createdByName: string | null;
  createdAt: string;
}

// The reason on a welcome bonus given by hand (no sale behind it).
export const MANUAL_WELCOME_BONUS_REASON = "Бонус за первую покупку (активирован вручную)";

export interface ActivateWelcomeBonusRequestDto {
  // A cashier needs a senior cashier's PIN (till approval WELCOME_BONUS).
  approvalToken?: string;
}

export interface AdjustLoyaltyPointsRequestDto {
  points: number;
  reason: string;
}

export interface LoyaltySummaryDto {
  // Points customers hold right now (not expired), in ₸.
  pointsOutstanding: number;
  membersWithPoints: number;
  pointsEarned: number;
  // Скидки баллами: points spent on purchases in the period, net of refunds.
  pointsRedeemed: number;
  pointsExpired: number;
}

export interface LoyaltyCartLine {
  quantity: number;
  unitPrice: number;
  // Set on a marked-down or coupon line: such a line neither takes points nor earns them.
  fullUnitPrice?: number | null;
  // Goods «под реализацию» are the supplier's money: they earn no points and take no check discount. Points DO pay
  // for them (owner, 24.12.2026): the supplier is then owed what the customer actually paid.
  consignment: boolean;
  // «Не оплачивается баллами» (Product.loyaltyExcluded): always sold at its own price as far as points go.
  pointsExcluded?: boolean;
}

export interface PointsDiscountLine {
  index: number;
  fullUnitPrice: number;
  unitPrice: number;
  subtotal: number;
  discount: number;
}

const tiyn = (value: number) => Math.round(value * 100);
const milli = (quantity: number) => Math.round(quantity * 1000);
const lineTiyn = (quantity: number, unitPriceTiyn: number) => Math.round((milli(quantity) * unitPriceTiyn) / 1000);

const atFullPrice = (line: LoyaltyCartLine) => line.fullUnitPrice === undefined || line.fullUnitPrice === null;

export function isPointsRedeemableLine(line: LoyaltyCartLine): boolean {
  return !line.pointsExcluded && atFullPrice(line);
}

// Lines a senior cashier's «Скидка на чек» may lower: our own goods at their normal price.
export function isCheckDiscountableLine(line: LoyaltyCartLine): boolean {
  return !line.consignment && atFullPrice(line);
}

// Lines that earn: our own goods at their normal price, including a line part-paid
// by points (it earns on the money part only — its subtotal is already net).
export function isPointsEarningLine(line: LoyaltyCartLine & { loyaltyDiscount?: number | null }): boolean {
  if (line.consignment) return false;
  return line.fullUnitPrice === undefined || line.fullUnitPrice === null || (line.loyaltyDiscount ?? 0) > 0;
}

export function floorToTiyn(value: number): number {
  return Math.floor(value * 100 + 1e-6) / 100;
}

// The most points this cart can take: the share limit of its redeemable goods,
// and never more than the customer holds.
export function loyaltyRedeemCap(lines: LoyaltyCartLine[], maxRedeemPercent: number, balance: number): number {
  const base = lines.filter(isPointsRedeemableLine).reduce((sum, l) => sum + lineTiyn(l.quantity, tiyn(l.unitPrice)), 0);
  const cap = Math.floor((base * maxRedeemPercent) / 100 + 1e-6);
  return Math.max(0, Math.min(cap, Math.floor(balance * 100 + 1e-6))) / 100;
}

export function loyaltyEarnPoints(base: number, ratePercent: number): number {
  return Math.max(0, Math.floor((tiyn(base) * ratePercent) / 100 + 1e-6) / 100);
}

// Spreads `points` over the redeemable lines in proportion to their value, as a
// lower unit price on each (whole тиын). Weighed goods cannot always absorb an
// exact amount, so the result may fall a few тиын short of what was asked —
// `total` is what is actually discounted and what is charged in points.
export function distributePointsDiscount(
  lines: LoyaltyCartLine[],
  points: number,
  takes: (line: LoyaltyCartLine) => boolean = isPointsRedeemableLine,
): { lines: PointsDiscountLine[]; total: number } {
  const eligible = lines
    .map((line, index) => ({ line, index, unit: tiyn(line.unitPrice), q: milli(line.quantity) }))
    .filter((e) => takes(e.line) && e.q > 0 && e.unit > 0)
    .map((e) => ({ ...e, sub: lineTiyn(e.line.quantity, e.unit), delta: 0 }));
  const base = eligible.reduce((sum, e) => sum + e.sub, 0);
  const target = Math.min(Math.max(0, tiyn(points)), base);
  if (target === 0 || eligible.length === 0) return { lines: [], total: 0 };

  // Largest-remainder shares in тиын.
  const shares = eligible.map((e) => {
    const exact = (target * e.sub) / base;
    return { floor: Math.floor(exact), rest: exact - Math.floor(exact) };
  });
  let left = target - shares.reduce((sum, s) => sum + s.floor, 0);
  [...shares.keys()].sort((a, b) => shares[b].rest - shares[a].rest).forEach((k) => {
    if (left > 0) {
      shares[k].floor += 1;
      left -= 1;
    }
  });

  const discountOf = (e: (typeof eligible)[number]) => e.sub - lineTiyn(e.line.quantity, e.unit - e.delta);
  eligible.forEach((e, k) => {
    e.delta = Math.min(e.unit, Math.floor((shares[k].floor * 1000) / e.q));
    while (e.delta > 0 && discountOf(e) > shares[k].floor) e.delta -= 1;
  });
  // What weighed lines could not absorb goes, if possible, onto the others.
  let shortfall = target - eligible.reduce((sum, e) => sum + discountOf(e), 0);
  for (const e of [...eligible].sort((a, b) => a.q - b.q)) {
    if (shortfall <= 0) break;
    const before = discountOf(e);
    e.delta = Math.min(e.unit, e.delta + Math.floor((shortfall * 1000) / e.q));
    while (e.delta > 0 && discountOf(e) - before > shortfall) e.delta -= 1;
    shortfall -= discountOf(e) - before;
  }

  const out = eligible
    .filter((e) => e.delta > 0)
    .map((e) => {
      const unitPrice = e.unit - e.delta;
      const subtotal = lineTiyn(e.line.quantity, unitPrice);
      return { index: e.index, fullUnitPrice: e.unit / 100, unitPrice: unitPrice / 100, subtotal: subtotal / 100, discount: (e.sub - subtotal) / 100 };
    });
  return { lines: out, total: out.reduce((sum, l) => sum + tiyn(l.discount), 0) / 100 };
}

// ── Customer analytics (stage 4) ─────────────────────────────────────────────
// Built from sales with an attached member only. Methods follow what leading
// platforms use (docs/CRM-LOYALTY-RESEARCH.md §13): Klaviyo's six RFM groups,
// Square's «lapsed regular» rule for the churn radar, Shopify's monthly cohorts.

export enum LoyaltySegment {
  CHAMPIONS = "CHAMPIONS",
  LOYAL = "LOYAL",
  RECENT = "RECENT",
  NEEDS_ATTENTION = "NEEDS_ATTENTION",
  AT_RISK = "AT_RISK",
  INACTIVE = "INACTIVE",
}

export const LOYALTY_SEGMENTS: LoyaltySegment[] = [
  LoyaltySegment.CHAMPIONS,
  LoyaltySegment.LOYAL,
  LoyaltySegment.RECENT,
  LoyaltySegment.NEEDS_ATTENTION,
  LoyaltySegment.AT_RISK,
  LoyaltySegment.INACTIVE,
];

export const LOYALTY_SEGMENT_LABELS_RU: Record<LoyaltySegment, string> = {
  [LoyaltySegment.CHAMPIONS]: "Чемпионы",
  [LoyaltySegment.LOYAL]: "Лояльные",
  [LoyaltySegment.RECENT]: "Новички",
  [LoyaltySegment.NEEDS_ATTENTION]: "Требуют внимания",
  [LoyaltySegment.AT_RISK]: "В зоне риска",
  [LoyaltySegment.INACTIVE]: "Уснувшие",
};

// RFM codes (recency, frequency, monetary — each 1..3) per group, as Klaviyo defines them.
export const RFM_SEGMENT_CODES: Record<LoyaltySegment, string[]> = {
  [LoyaltySegment.CHAMPIONS]: ["333", "332", "323"],
  [LoyaltySegment.LOYAL]: ["321", "322", "331", "232", "233"],
  [LoyaltySegment.RECENT]: ["312", "313", "311", "222", "223"],
  [LoyaltySegment.NEEDS_ATTENTION]: ["213", "221", "123", "132", "133"],
  [LoyaltySegment.AT_RISK]: ["231", "212", "122", "131", "211"],
  [LoyaltySegment.INACTIVE]: ["111", "112", "113", "121"],
};

export interface LoyaltyChurnSettings {
  // A «regular»: at least `minVisits` purchases in the last `windowDays`…
  minVisits: number;
  windowDays: number;
  // …who has not been back for `inactiveDays`.
  inactiveDays: number;
}

export const DEFAULT_LOYALTY_CHURN_SETTINGS: LoyaltyChurnSettings = { minVisits: 3, windowDays: 60, inactiveDays: 14 };

export interface LoyaltyAnalyticsMemberRowDto {
  memberId: string;
  phone: string;
  name: string | null;
  lastVisitAt: string;
  daysSinceLastVisit: number;
  visits: number;
  spend: number;
  averageCheck: number;
  // Average gap between visits, when there are at least two.
  usualIntervalDays: number | null;
  segment: LoyaltySegment | null;
  // Linked to the customer bot with the TELEGRAM consent granted: can be messaged.
  telegramReachable: boolean;
  // WHATSAPP consent granted (the phone itself is the address).
  whatsappReachable: boolean;
}

export interface LoyaltyAnalyticsDto {
  from: string;
  to: string;
  summary: {
    activeMembers: number;
    newMembers: number;
    // Shares are fractions 0..1; null when there is nothing to divide by.
    returningShare: number | null;
    averageCheckMembers: number | null;
    averageCheckAnonymous: number | null;
    visitsPerMember: number | null;
    memberRevenueShare: number | null;
    memberRevenue: number;
    memberVisits: number;
  };
  segments: {
    // Groups are percentile-based and mean nothing on a handful of people.
    minimumMembers: number;
    membersScored: number;
    available: boolean;
    groups: { segment: LoyaltySegment; members: number; revenue: number }[];
    rows: LoyaltyAnalyticsMemberRowDto[];
  };
  churnRadar: LoyaltyChurnSettings & { rows: LoyaltyAnalyticsMemberRowDto[] };
  frequency: { label: string; members: number }[];
  weekly: { weekStart: string; newMembers: number; returningMembers: number }[];
  // retention[k] = share of the cohort that bought again in month +k+1; null for a month not reached yet.
  cohorts: { month: string; size: number; retention: (number | null)[] }[];
  topMembers: LoyaltyAnalyticsMemberRowDto[];
}

// ── Customer Telegram bot ───────────────────────────────────────────────────

export interface LoyaltyTelegramStatusDto {
  enabled: boolean;
  username: string | null;
  // Set when a token is configured but Telegram refused it — shown to the owner.
  problem: string | null;
  linkedMembers: number;
  // Linked AND consented to the Telegram channel: who a message actually reaches.
  reachableMembers: number;
}

export interface SendLoyaltyTelegramRequestDto {
  memberIds: string[];
  text: string;
}

export interface SendLoyaltyTelegramResultDto {
  sent: number;
  skipped: number;
}

// ── Birthdays (the card holder and family) ──────────────────────────────────

// The raised points limit holds from this many days before a birthday to this many after.
export const LOYALTY_BIRTHDAY_REDEEM_BEFORE_DAYS = 7;
export const LOYALTY_BIRTHDAY_REDEEM_AFTER_DAYS = 7;

export const LOYALTY_MAX_FAMILY_MEMBERS = 8;
// A date put on the card later than this before the birthday earns no gift that year.
export const LOYALTY_BIRTHDAY_NOTICE_DAYS = 30;

export interface LoyaltyFamilyMemberDto {
  id: string;
  name: string;
  relation: string | null;
  birthDay: number;
  birthMonth: number;
  birthYear: number | null;
  // The next birthday (YYYY-MM-DD) and whether it will bring a gift (30-day rule).
  nextBirthday: string;
  giftEligibleNext: boolean;
  lastGiftYear: number | null;
}

export interface SaveLoyaltyFamilyMemberRequestDto {
  name: string;
  relation?: string;
  birthDay: number;
  birthMonth: number;
  birthYear?: number | null;
}

export const MONTHS_GENITIVE_RU = [
  "января", "февраля", "марта", "апреля", "мая", "июня",
  "июля", "августа", "сентября", "октября", "ноября", "декабря",
];

// 29 February in a common year is celebrated on the 28th.
export function birthdayInYear(year: number, month: number, day: number): { month: number; day: number } {
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  if (month === 2 && day === 29 && !leap) return { month: 2, day: 28 };
  return { month, day };
}

export function isValidBirthDate(month: number, day: number, year?: number | null): boolean {
  if (!Number.isInteger(month) || month < 1 || month > 12 || !Number.isInteger(day) || day < 1) return false;
  const max = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  if (day > max) return false;
  if (year === undefined || year === null) return true;
  if (!Number.isInteger(year) || year < 1900 || year > 2100) return false;
  return month !== 2 || day !== 29 || birthdayInYear(year, 2, 29).day === 29;
}

// ── WhatsApp (Meta Cloud API) ───────────────────────────────────────────────

export enum LoyaltyMessageStatus {
  SENT = "SENT",
  DELIVERED = "DELIVERED",
  READ = "READ",
  FAILED = "FAILED",
}

export const LOYALTY_MESSAGE_STATUS_LABELS_RU: Record<LoyaltyMessageStatus, string> = {
  [LoyaltyMessageStatus.SENT]: "отправлено",
  [LoyaltyMessageStatus.DELIVERED]: "доставлено",
  [LoyaltyMessageStatus.READ]: "прочитано",
  [LoyaltyMessageStatus.FAILED]: "не доставлено",
};

// APPROVED etc. are Meta's own words; MISSING = not submitted yet; UNKNOWN = could not ask Meta.
export type LoyaltyWhatsAppTemplateStatus = "APPROVED" | "PENDING" | "REJECTED" | "PAUSED" | "DISABLED" | "MISSING" | "UNKNOWN";

export const LOYALTY_WHATSAPP_TEMPLATE_STATUS_LABELS_RU: Record<LoyaltyWhatsAppTemplateStatus, string> = {
  APPROVED: "Одобрен",
  PENDING: "На проверке",
  REJECTED: "Отклонён",
  PAUSED: "Приостановлен Meta",
  DISABLED: "Отключён Meta",
  MISSING: "Не отправлен",
  UNKNOWN: "Нет ответа от Meta",
};

export interface LoyaltyWhatsAppTemplateDto {
  name: string;
  purpose: string;
  category: "UTILITY" | "MARKETING";
  text: string;
  status: LoyaltyWhatsAppTemplateStatus;
  rejectedReason: string | null;
}

export interface LoyaltyWhatsAppStatusDto {
  configured: boolean;
  // Missing settings or Meta's refusal, in words the owner can act on.
  problem: string | null;
  missingSettings: string[];
  phone: string | null;
  verifiedName: string | null;
  qualityRating: string | null;
  // For the webhook form in Meta; only for owner/admin.
  webhookUrl: string | null;
  verifyToken: string | null;
  reachableMembers: number;
  templates: LoyaltyWhatsAppTemplateDto[];
  last30Days: Record<LoyaltyMessageStatus, number>;
}

// Клиенты → «Регистрации»: who brought new bonus-programme members, per cashier and per day.
// A member registered in the app counts for the cashier of their FIRST purchase; one registered
// by number at the till counts for whoever registered them (before 14.11.2026 cashiers could).
export interface LoyaltyRegistrationCountsDto {
  total: number;
  viaApp: number;
  atTill: number;
  // Of these, how many are signed in to the app today.
  withAppNow: number;
}

export interface LoyaltyRegistrationCashierDto extends LoyaltyRegistrationCountsDto {
  // null = registered in the app, no purchase yet («Ещё без покупки»); "other" = managers / import.
  key: string;
  name: string;
}

export interface LoyaltyRegistrationDayDto extends LoyaltyRegistrationCountsDto {
  day: string; // YYYY-MM-DD, Almaty
}

// Retail checks of the period by whose card was on them: a member who joined in the
// period, one who was in the programme before it, or nobody's.
export interface LoyaltyCardChecksDto {
  total: number;
  newMembers: number;
  existing: number;
  noCard: number;
}

export interface LoyaltyRegistrationsDto {
  from: string;
  to: string;
  totals: LoyaltyRegistrationCountsDto;
  cashiers: LoyaltyRegistrationCashierDto[];
  days: LoyaltyRegistrationDayDto[];
  checks: {
    totals: LoyaltyCardChecksDto;
    cashiers: (LoyaltyCardChecksDto & { key: string; name: string })[];
    days: (LoyaltyCardChecksDto & { day: string })[];
  };
}
