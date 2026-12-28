import type { BalanceTreatment, CashActivity, PnlTreatment } from "./financial-classification";
import type { CashSection } from "./financial-events";
import { PaymentStatus } from "./customers";
import { ProductType, Unit } from "./catalog";
import type { CostBasis } from "./costing";
import { CompensationType } from "./hr";

// How a sale was settled — decides which CashAccount a receipt lands in
// (CASH -> the selling location's till, CARD/TRANSFER -> the organization's
// default bank account).
export enum PaymentMethod {
  CASH = "CASH",
  CARD = "CARD",
  TRANSFER = "TRANSFER",
  // Paid with a gift certificate: no money comes in now, it came in when the certificate was bought.
  CERTIFICATE = "CERTIFICATE",
  // Only ever on a Sale as a whole, never on an individual payment: the sale
  // was split across methods, and SaleDto.payments carries the breakdown.
  MIXED = "MIXED",
}

// What a person may pick as the way a sale was paid. MIXED describes a split; CERTIFICATE needs the
// certificate itself, scanned at the till.
export const PICKABLE_PAYMENT_METHODS: PaymentMethod[] = [PaymentMethod.CASH, PaymentMethod.CARD, PaymentMethod.TRANSFER];

export const PAYMENT_METHOD_LABELS_RU: Record<PaymentMethod, string> = {
  [PaymentMethod.CASH]: "Наличные",
  [PaymentMethod.CARD]: "Карта",
  [PaymentMethod.TRANSFER]: "Перевод",
  [PaymentMethod.CERTIFICATE]: "Подарочный сертификат",
  [PaymentMethod.MIXED]: "Смешанная",
};

// ── Cash accounts (bank accounts + cash registers — one entity, two
// subtypes, same pattern as Location.type/Product.type elsewhere) ─────

export enum CashAccountType {
  BANK = "BANK",
  CASH = "CASH",
  // «Личные средства участника»: not the business's money. A participant pays a supplier or an expense
  // out of their own pocket (the balance goes below zero = the business owes them) and is paid back by
  // an ordinary transfer from a bank account or a till. Never part of «Денежные средства».
  PERSONAL = "PERSONAL",
  // The one clearing account behind gift certificates, made by the system and shown nowhere: below zero
  // = certificates sold and not yet used. Not the business's money and not chosen by anyone.
  CERTIFICATES = "CERTIFICATES",
}

export const CASH_ACCOUNT_TYPE_LABELS_RU: Record<CashAccountType, string> = {
  [CashAccountType.BANK]: "Банковский счёт",
  [CashAccountType.CASH]: "Касса",
  [CashAccountType.PERSONAL]: "Личные средства участника",
  [CashAccountType.CERTIFICATES]: "Подарочные сертификаты",
};

export const isPersonalAccount = (account: { type: string }): boolean => account.type === CashAccountType.PERSONAL;

// Accounts that hold none of the business's money: left out of every sum of balances.
export const NOT_BUSINESS_MONEY: CashAccountType[] = [CashAccountType.PERSONAL, CashAccountType.CERTIFICATES];

// What the business owes a participant (and, below zero, what the participant holds of the business's
// money), read off the personal account: the account's balance with the sign turned.
export interface PartnerDebtDto {
  accountId: string;
  name: string;
  // > 0: the business owes the participant; < 0: the participant owes the business.
  owed: number;
}

// «Амир (личные)» → «Амир»: the short name shown on a button.
export const partnerShortName = (accountName: string): string => accountName.replace(/\s*\((?:личн|персон)[^)]*\)\s*$/i, "").trim() || accountName;

export interface CashAccountDto {
  id: string;
  name: string;
  type: CashAccountType;
  locationId: string | null;
  locationName: string | null;
  isDefault: boolean;
  currentBalance: number;
  isActive: boolean;
}

export interface CreateCashAccountRequestDto {
  name: string;
  type: CashAccountType;
  locationId?: string;
  isDefault?: boolean;
  openingBalance?: number;
}

export interface UpdateCashAccountRequestDto {
  name: string;
}

// ── Finance categories — user-managed income/expense catalog, replaces
// the old hardcoded ExpenseCategory enum (same pattern as product Category
// and RecipeStageType: adding one is a user action, not a code deploy) ──

export enum FinanceCategoryKind {
  INCOME = "INCOME",
  EXPENSE = "EXPENSE",
}

export const FINANCE_CATEGORY_KIND_LABELS_RU: Record<FinanceCategoryKind, string> = {
  [FinanceCategoryKind.INCOME]: "Доход",
  [FinanceCategoryKind.EXPENSE]: "Расход",
};

// How an expense category behaves as sales volume changes — the input to
// break-even/contribution-margin analysis. UNCLASSIFIED is a first-class,
// always-visible state (not silently inferred as either): a new category
// starts here and stays here until someone deliberately classifies it, and
// break-even reporting must say so honestly rather than guess.
export enum CostBehavior {
  FIXED = "FIXED",
  VARIABLE = "VARIABLE",
  UNCLASSIFIED = "UNCLASSIFIED",
}

export const COST_BEHAVIOR_LABELS_RU: Record<CostBehavior, string> = {
  [CostBehavior.FIXED]: "Постоянные",
  [CostBehavior.VARIABLE]: "Переменные",
  [CostBehavior.UNCLASSIFIED]: "Не классифицированы",
};

export interface FinanceCategoryDto {
  id: string;
  name: string;
  code?: string | null;
  kind: FinanceCategoryKind;
  isActive: boolean;
  costBehavior: CostBehavior;
  pnlTreatment: PnlTreatment;
  cashActivity: CashActivity;
  balanceTreatment: BalanceTreatment;
  // «Оплата труда»: unpaid amounts show in the balance as «Задолженность по оплате труда».
  payroll: boolean;
}

export interface CreateFinanceCategoryRequestDto {
  name: string;
  kind: FinanceCategoryKind;
  costBehavior?: CostBehavior;
  // The article's code («2.1.3»); empty = none.
  code?: string;
  payroll?: boolean;
}

export interface UpdateFinanceCategoryRequestDto {
  name: string;
  // Absent = unchanged; empty string = remove the code.
  code?: string;
  // Absent = unchanged.
  payroll?: boolean;
}

export interface SetFinanceCategoryCostBehaviorRequestDto {
  costBehavior: CostBehavior;
}

// ── Cash movements — the single append-only money ledger, the direct
// counterpart of StockMovement. Never edited/deleted; corrections are a new
// ADJUSTMENT row referencing the one it corrects. ──────────────────────

export enum CashMovementType {
  OPENING_BALANCE = "OPENING_BALANCE",
  SALE_RECEIPT = "SALE_RECEIPT",
  SALE_REFUND = "SALE_REFUND",
  CUSTOMER_PAYMENT = "CUSTOMER_PAYMENT",
  SUPPLIER_PAYMENT = "SUPPLIER_PAYMENT",
  EXPENSE_PAYMENT = "EXPENSE_PAYMENT",
  TRANSFER_IN = "TRANSFER_IN",
  TRANSFER_OUT = "TRANSFER_OUT",
  CASH_DEPOSIT = "CASH_DEPOSIT",
  CASH_WITHDRAWAL = "CASH_WITHDRAWAL",
  OTHER_INCOME = "OTHER_INCOME",
  OTHER_EXPENSE = "OTHER_EXPENSE",
  ADJUSTMENT = "ADJUSTMENT",
}

export const CASH_MOVEMENT_TYPE_LABELS_RU: Record<CashMovementType, string> = {
  [CashMovementType.OPENING_BALANCE]: "Начальный остаток",
  [CashMovementType.SALE_RECEIPT]: "Оплата от покупателя",
  [CashMovementType.SALE_REFUND]: "Возврат покупателю",
  [CashMovementType.CUSTOMER_PAYMENT]: "Погашение долга клиентом",
  [CashMovementType.SUPPLIER_PAYMENT]: "Оплата поставщику",
  [CashMovementType.EXPENSE_PAYMENT]: "Оплата расхода",
  [CashMovementType.TRANSFER_IN]: "Перевод (зачисление)",
  [CashMovementType.TRANSFER_OUT]: "Перевод (списание)",
  [CashMovementType.CASH_DEPOSIT]: "Пополнение кассы",
  [CashMovementType.CASH_WITHDRAWAL]: "Снятие наличных",
  [CashMovementType.OTHER_INCOME]: "Прочий доход",
  [CashMovementType.OTHER_EXPENSE]: "Прочий расход",
  [CashMovementType.ADJUSTMENT]: "Корректировка",
};

// Types where money flows INTO the account — used to render +/- and to sum
// "today's inflow/outflow". ADJUSTMENT is excluded: its direction is carried
// by the sign of `amount` itself, not by type (mirrors how
// StockMovement.quantity works for its own ADJUSTMENT type).
export const CASH_MOVEMENT_INFLOW_TYPES: CashMovementType[] = [
  CashMovementType.OPENING_BALANCE,
  CashMovementType.SALE_RECEIPT,
  CashMovementType.CUSTOMER_PAYMENT,
  CashMovementType.TRANSFER_IN,
  CashMovementType.CASH_DEPOSIT,
  CashMovementType.OTHER_INCOME,
];

export interface CashMovementDto {
  id: string;
  accountId: string;
  accountName: string;
  type: CashMovementType;
  amount: number;
  occurredAt: string;
  reason: string | null;
  categoryId: string | null;
  categoryName: string | null;
  customerId: string | null;
  customerName: string | null;
  supplierId: string | null;
  supplierName: string | null;
  saleId: string | null;
  expenseId: string | null;
  invoiceId: string | null;
  correctsMovementId: string | null;
  createdByName: string;
}

// External money put into an account. `categoryId` says what it is (owner
// contribution, loan, other income…). Without it the movement is visible in
// the cash-flow statement as UNCLASSIFIED — never guessed.
export interface CashDepositRequestDto {
  accountId: string;
  amount: number;
  reason?: string;
  categoryId?: string;
}

export interface CashWithdrawalRequestDto {
  accountId: string;
  amount: number;
  reason?: string;
  categoryId?: string;
}

export interface CashTransferRequestDto {
  fromAccountId: string;
  toAccountId: string;
  amount: number;
  reason?: string;
}

export interface CashAdjustmentRequestDto {
  accountId: string;
  // The true, physically counted balance — the server computes the signed
  // delta itself, same convention as InventoryService.adjust().
  actualBalance: number;
  reason: string;
  // REQUIRED: what the difference is. A shortage or overage is a business
  // event with a meaning, so it needs a fully classified category (income
  // kind for an overage, expense kind for a shortage) — it is never
  // silently booked as "other result". Optional only with `ownerWithdrawal`.
  categoryId?: string;
  // A shortage booked as «Изъятие собственника» (equity, not a loss).
  ownerWithdrawal?: boolean;
}

// ── Expenses — a document with a real lifecycle, same shape as the
// supplier side of Invoice: DRAFT (editable, no obligation yet) ->
// CONFIRMED (a real payable) -> paid down via amountPaid. Confirming does
// NOT move money by itself — only recordPayment() does. ─────────────────

export enum ExpenseStatus {
  DRAFT = "DRAFT",
  CONFIRMED = "CONFIRMED",
  CANCELLED = "CANCELLED",
}

export const EXPENSE_STATUS_LABELS_RU: Record<ExpenseStatus, string> = {
  [ExpenseStatus.DRAFT]: "Черновик",
  [ExpenseStatus.CONFIRMED]: "Подтверждён",
  [ExpenseStatus.CANCELLED]: "Отменён",
};

export interface ExpenseDto {
  id: string;
  locationId: string | null;
  locationName: string | null;
  categoryId: string | null;
  categoryName: string | null;
  status: ExpenseStatus;
  amount: number;
  amountPaid: number;
  balanceDue: number;
  paymentStatus: PaymentStatus;
  description: string | null;
  incurredOn: string;
  createdByName: string;
  // The business direction it belongs to wholly; null = common (shared by the allocation base).
  directionId: string | null;
  directionName: string | null;
}

export interface CreateExpenseRequestDto {
  locationId?: string;
  categoryId?: string;
  amount: number;
  description?: string;
  incurredOn?: string;
  // Fast path (default true): the expense is created CONFIRMED and fully
  // paid in one step, exactly like today's one-shot expense log. Set false
  // to create a DRAFT instead — reviewed/confirmed and paid later.
  paidImmediately?: boolean;
  // Required when paidImmediately is true — which account the money left.
  accountId?: string;
  directionId?: string | null;
}

export interface RecordExpensePaymentRequestDto {
  accountId: string;
  amount: number;
}

export interface RecordSupplierPaymentRequestDto {
  accountId: string;
  amount: number;
}

// ── P&L ──────────────────────────────────────────────────────────────

export type FinancePeriodPreset = "today" | "7d" | "30d" | "month";

export interface ProductPnLDto {
  productId: string;
  productName: string;
  quantitySold: number;
  revenue: number;
  cogs: number;
  grossProfit: number;
  marginPercent: number | null;
  // Наценка: gross profit over cost, in percent. Null without a cost (nothing
  // to divide by) or when the cost is unknown.
  markupPercent: number | null;
  hasCostData: boolean;
}

// One row of «Финансовый результат по товарам», opened up: the same totals,
// computed the same way, plus where the cost came from and what moved it.
// Lines whose cost was NOT stamped at the sale are grouped by how the P&L
// valued them instead: today's cost («CURRENT») or nothing at all («NONE»).
// «STAMPED» = a stamped cost whose basis was not recorded (older rows).
export type ProductCostSourceKey = CostBasis | "CURRENT" | "NONE" | "STAMPED" | "COST_CORRECTION";

export const PRODUCT_COST_SOURCE_LABELS_RU: Record<"CURRENT" | "NONE" | "STAMPED" | "COST_CORRECTION", string> = {
  CURRENT: "Текущая себестоимость (не зафиксирована при продаже)",
  NONE: "Себестоимость неизвестна",
  STAMPED: "Зафиксирована при продаже",
  COST_CORRECTION: "Корректировка себестоимости при закрытии месяца",
};

export interface ProductCostSourceDto {
  source: ProductCostSourceKey;
  quantity: number;
  cogs: number;
}

export interface ProductUnitCostRowDto {
  // null = no cost known for these lines.
  unitCost: number | null;
  quantity: number;
  firstAt: string;
  lastAt: string;
}

export interface ProductPriceRowDto {
  unitPrice: number;
  // Price before a markdown / coupon / points, null when sold at full price.
  fullUnitPrice: number | null;
  quantity: number;
  revenue: number;
}

export interface ProductLocationRowDto {
  locationId: string;
  locationName: string;
  quantity: number;
  revenue: number;
  cogs: number;
  hasCostData: boolean;
}

export interface ProductPnLDetailDto extends ProductPnLDto {
  from: string;
  to: string;
  productType: ProductType;
  unit: Unit;
  // Sales before returns, and the returns themselves.
  salesQuantity: number;
  salesRevenue: number;
  returnsQuantity: number;
  returnsRevenue: number;
  returnsCogs: number;
  discounts: number;
  averagePrice: number | null;
  averageUnitCost: number | null;
  // What one unit costs if it were sold now — null when unknown.
  currentUnitCost: number | null;
  currentCostBasis: CostBasis | null;
  costSources: ProductCostSourceDto[];
  unitCosts: ProductUnitCostRowDto[];
  prices: ProductPriceRowDto[];
  byLocation: ProductLocationRowDto[];
}

// Whether the bottom line is final. It is PRELIMINARY for as long as anything
// that belongs above it is not configured (income tax policy, …) — the number
// is then honest but incomplete, and says so instead of looking final.
export enum NetProfitStatus {
  COMPLETE = "COMPLETE",
  PRELIMINARY = "PRELIMINARY",
}

export const NET_PROFIT_STATUS_LABELS_RU: Record<NetProfitStatus, string> = {
  [NetProfitStatus.COMPLETE]: "Итоговая",
  [NetProfitStatus.PRELIMINARY]: "Предварительная",
};

// What a P&L (or the net-profit line) still lacks. Codes, so the UI decides
// the wording and a report can be checked mechanically.
export enum NotConfiguredItem {
  INCOME_TAX = "INCOME_TAX",
  DEPRECIATION_POLICY = "DEPRECIATION_POLICY",
  CARD_COMMISSIONS = "CARD_COMMISSIONS",
}

export const NOT_CONFIGURED_ITEM_LABELS_RU: Record<NotConfiguredItem, string> = {
  [NotConfiguredItem.INCOME_TAX]: "Налог на прибыль не настроен",
  [NotConfiguredItem.DEPRECIATION_POLICY]: "Амортизация: метод не утверждён у части основных средств",
  [NotConfiguredItem.CARD_COMMISSIONS]: "Комиссии эквайринга не учитываются",
};

export enum InventoryLossKind {
  WRITE_OFF = "WRITE_OFF",
  STOCKTAKE = "STOCKTAKE",
  ADJUSTMENT = "ADJUSTMENT",
  // The month-end cost correction's part that belongs to losses (written-off
  // and counted stock valued again at the average it really had).
  COST_CORRECTION = "COST_CORRECTION",
}

export const INVENTORY_LOSS_KIND_LABELS_RU: Record<InventoryLossKind, string> = {
  [InventoryLossKind.WRITE_OFF]: "Списания",
  [InventoryLossKind.STOCKTAKE]: "Недостачи и излишки по инвентаризации",
  [InventoryLossKind.ADJUSTMENT]: "Ручные корректировки остатков",
  [InventoryLossKind.COST_CORRECTION]: "Корректировка себестоимости при закрытии месяца",
};

export interface InventoryLossLineDto {
  kind: InventoryLossKind;
  label: string;
  // Positive = a loss; negative = a net surplus (gain).
  amount: number;
  count: number;
}

// How the cost behind COGS / losses was obtained.
export interface CostCoverageDto {
  // Lines valued from a snapshot taken when the event happened.
  snapshotLines: number;
  // Lines with no snapshot (older than snapshots) valued at TODAY's cost —
  // these can still move when prices change.
  fallbackLines: number;
  // Lines with no known cost at all — excluded from cost, never counted as zero.
  unknownLines: number;
}

export interface ProfitAndLossDto {
  from: string;
  to: string;
  // Set when this report is the frozen snapshot of a closed period.
  frozen?: import("./financial-periods").FrozenReportInfoDto;
  // Sales at price before markdowns/promotions.
  grossRevenue: number;
  // Markdowns and promotions given on those sales.
  discountsTotal: number;
  // Refunds to buyers in the period, at the price they paid.
  returnsTotal: number;
  // Gross revenue − discounts − returns.
  netRevenue: number;
  // Same number as netRevenue, kept under its original name for existing readers.
  revenue: number;
  // Cost of goods actually sold: snapshotted cost of sales, minus the cost of
  // goods that went back on the shelf. A scrapped return keeps its cost.
  cogs: number;
  grossProfit: number;
  grossMarginPercent: number | null;
  // Write-offs and stocktake/manual shortages (net of surplus), valued at the
  // cost snapshotted on each movement.
  inventoryLosses: number;
  inventoryLossLines: InventoryLossLineDto[];
  // Loss rows with no known cost — excluded, listed so the gap is visible.
  unknownCostLossItems: number;
  expensesTotal: number;
  // Included in expensesTotal because their category has no classification
  // yet — the system's long-standing treatment, shown so it is not a silent guess.
  unclassifiedExpensesTotal: number;
  // Capital purchases (and owner/loan flows booked as expenses): NOT expenses.
  capitalizedExpensesTotal: number;
  // «Операционные расходы» by article (ФОТ, аренда, коммунальные…), adding up to expensesTotal.
  // Absent on a frozen snapshot made before it existed.
  operatingExpenseLines?: { label: string; amount: number }[];
  // «Прочие доходы и расходы» by article (проценты по кредитам…): positive = income, adding up to otherResult.
  otherResultLines?: { label: string; amount: number }[];
  depreciation: number;
  // = grossProfit − inventoryLosses − expensesTotal − depreciation (EBIT); EBITDA is
  // this plus depreciation (`ebitdaOf`). NOT the
  // net profit: interest, other results and tax come after it.
  operatingProfit: number;
  // Financial and other income/expense. Zero until classified events exist.
  otherResult: number;
  profitBeforeTax: number;
  // null = income tax policy not approved / not configured (never assumed 0%).
  incomeTax: number | null;
  netProfit: number;
  netProfitStatus: NetProfitStatus;
  notConfigured: NotConfiguredItem[];
  unknownCostLineItems: number;
  // Collected for goods «под реализацию» (sales minus returns). Display only: it is in
  // no total above. Absent on a frozen snapshot made before this field existed.
  consignmentTurnover?: number;
  costCoverage: CostCoverageDto;
  costingMethod: string;
  byProduct: ProductPnLDto[];
}

// ── Break-even analysis — reuses getProfitAndLoss()'s revenue/cogs rather
// than recomputing them; the only new input is FinanceCategory.costBehavior
// applied to CONFIRMED expenses in the same period. Deliberately not a
// forecast: it answers "at this period's actual margin, what revenue would
// have covered fixed costs", nothing more. Every non-OK status means the
// number is intentionally withheld rather than shown wrong. ────────────

export enum BreakEvenStatus {
  // Enough classified data to compute a real number.
  OK = "OK",
  // No revenue in the period — contribution margin is undefined.
  NO_SALES = "NO_SALES",
  // No expense in the period has been classified FIXED yet.
  NO_FIXED_COSTS_CLASSIFIED = "NO_FIXED_COSTS_CLASSIFIED",
  // Planned mode only: nothing has been planned yet — no monthly pay rates
  // and no planned fixed costs entered.
  NO_PLANNED_FIXED_COSTS = "NO_PLANNED_FIXED_COSTS",
  // Revenue doesn't cover COGS + variable expenses — contribution margin
  // is zero or negative, so no break-even revenue exists (more sales alone
  // would never recover fixed costs at this margin).
  NEGATIVE_MARGIN = "NEGATIVE_MARGIN",
}

export const BREAK_EVEN_STATUS_LABELS_RU: Record<BreakEvenStatus, string> = {
  [BreakEvenStatus.OK]: "Рассчитано",
  [BreakEvenStatus.NO_SALES]: "Нет продаж за период",
  [BreakEvenStatus.NO_FIXED_COSTS_CLASSIFIED]: "Постоянные расходы не классифицированы",
  [BreakEvenStatus.NO_PLANNED_FIXED_COSTS]: "Плановые постоянные расходы не заданы",
  [BreakEvenStatus.NEGATIVE_MARGIN]: "Маржинальная прибыль отрицательна или нулевая",
};

export interface BreakEvenFixedCostLineDto {
  categoryId: string;
  categoryName: string;
  amount: number;
}

export interface BreakEvenDto {
  from: string;
  to: string;
  status: BreakEvenStatus;
  revenue: number;
  cogs: number;
  variableExpensesTotal: number;
  fixedExpensesTotal: number;
  // Expenses in the period whose category is still UNCLASSIFIED — surfaced
  // so the user knows the fixed/variable totals above are partial, not to
  // be silently folded into either side.
  unclassifiedExpensesTotal: number;
  contributionMargin: number;
  // Null only when revenue is zero (undefined ratio) — still computed (and
  // may be zero or negative) for NO_FIXED_COSTS_CLASSIFIED/NEGATIVE_MARGIN
  // so the number itself remains a useful diagnostic even when status isn't OK.
  contributionMarginPercent: number | null;
  breakEvenRevenue: number | null;
  fixedCostLines: BreakEvenFixedCostLineDto[];
}

// ── Planned fixed costs — the PLAN half of the plan/fact split ─────────
//
// A PlannedFixedCost states what a recurring cost is EXPECTED to be each
// month (rent, electricity, internet). It is never turned into an Expense
// or CashMovement — real money still moves only through Finance → Расходы.
// Planned and actual figures are reported separately and never summed.
//
// `amount` is always per-month, deliberately: every one of these costs is
// quoted monthly in practice, and a second period unit would only invite
// mismatched arithmetic.

export interface PlannedFixedCostDto {
  id: string;
  categoryId: string;
  categoryName: string;
  // Null = organization-wide ("Вся сеть").
  locationId: string | null;
  locationName: string | null;
  amount: number;
  effectiveFrom: string;
  // Null = this is the currently active planned amount.
  effectiveTo: string | null;
  createdByName: string;
  createdAt: string;
}

export interface CreatePlannedFixedCostRequestDto {
  categoryId: string;
  // Omit for an organization-wide cost.
  locationId?: string;
  amount: number;
  // Defaults to now if omitted.
  effectiveFrom?: string;
}

// Why an employee's pay rate could not be counted into the planned payroll
// total. Surfaced explicitly rather than silently dropping the person, so
// the planned figure never looks more complete than it is.
export enum PayrollExclusionReason {
  // Hourly/piece-rate: no hours or output volume is planned anywhere yet,
  // so any monthly figure would be invented rather than derived.
  NON_MONTHLY_RATE = "NON_MONTHLY_RATE",
  // Active employee who simply has no rate entered at all.
  NO_RATE_SET = "NO_RATE_SET",
}

export const PAYROLL_EXCLUSION_REASON_LABELS_RU: Record<PayrollExclusionReason, string> = {
  [PayrollExclusionReason.NON_MONTHLY_RATE]: "Не месячная ставка",
  [PayrollExclusionReason.NO_RATE_SET]: "Ставка не задана",
};

export interface PlannedPayrollExclusionDto {
  reason: PayrollExclusionReason;
  // Set only for NON_MONTHLY_RATE — which kind of rate it was.
  paymentType: CompensationType | null;
  employeeCount: number;
  // Names, so the owner can act on it instead of just seeing a count.
  employeeNames: string[];
}

// Planned monthly payroll, derived live from the currently active
// EmployeeCompensation rows of ACTIVE employees. Never stored.
export interface PlannedPayrollDto {
  // Sum of active MONTHLY rates only.
  total: number;
  includedEmployeeCount: number;
  // Everyone deliberately left out of `total`, with the reason why.
  exclusions: PlannedPayrollExclusionDto[];
}

// Planned-side break-even. Uses the SAME contribution-margin ratio the
// actual break-even computes from real sales (a ratio is scale-invariant,
// so it transfers honestly), but weighs it against PLANNED monthly fixed
// costs instead of the period's booked expenses.
//
// The answer is therefore always a MONTHLY revenue figure, regardless of
// which period is selected — pro-rating a month of rent down to a single
// day would be arithmetic that reads precise and means nothing.
export interface PlannedBreakEvenDto {
  // Period the margin ratio was measured over (not the planned costs).
  from: string;
  to: string;
  status: BreakEvenStatus;
  // Actuals, carried through purely as the margin input.
  revenue: number;
  cogs: number;
  variableExpensesTotal: number;
  contributionMargin: number;
  contributionMarginPercent: number | null;
  // The plan.
  payroll: PlannedPayrollDto;
  plannedOtherFixedTotal: number;
  // = payroll.total + plannedOtherFixedTotal
  plannedFixedTotal: number;
  plannedFixedCostLines: PlannedFixedCostDto[];
  // Monthly revenue needed to cover plannedFixedTotal at this margin.
  // Null whenever status !== OK.
  breakEvenRevenue: number | null;
}

// ── Owner dashboard — one endpoint powering the 10 at-a-glance cards ───

// ── Inventory valuation — stock on hand priced as an asset. RAW_MATERIAL
// uses Product.price (that IS cost for that type); FINISHED_GOOD never
// does (that's the sale price) — it goes through recipe/purchase cost,
// same resolution P&L COGS uses. See FinanceService.getInventoryValuation.

export interface InventoryValuationLineDto {
  productId: string;
  productName: string;
  locationId: string;
  locationName: string;
  unit: Unit;
  quantity: number;
  unitCost: number | null;
  value: number;
  hasCostData: boolean;
}

export interface InventoryValuationDto {
  totalValue: number;
  unknownValueLineItems: number;
  byProduct: InventoryValuationLineDto[];
}

// ── "Запуск финансового учёта" — one-time opening balance setup, run once
// per organization after adopting Finance on top of pre-existing
// stock/production/sales history. See Organization.financeInitializedAt.

export interface FinanceSetupStatusDto {
  initialized: boolean;
  initializedAt: string | null;
  initializedByName: string | null;
  // Always derived live from OPENING_BALANCE CashMovements — stable
  // forever once initialized, since accounts opened afterwards can no
  // longer use openingBalance (see CashAccountsService.create).
  cashValue: number;
  // Frozen (post-initialization) or live preview (pre-initialization) —
  // same shape either way so the wizard's review step and the permanent
  // record render identically.
  inventoryValue: number;
  inventoryUnknownValueLineItems: number;
  receivablesValue: number;
  payablesValue: number;
  totalAssets: number;
  totalLiabilities: number;
  equity: number;
}

export interface ReconcileInvoiceItemDto {
  invoiceId: string;
  amountPaid: number;
}

export interface ReconcileInvoicesRequestDto {
  items: ReconcileInvoiceItemDto[];
}

export interface FinanceDashboardDto {
  cashOnHand: number;
  bankBalance: number;
  cashRegisterBalance: number;
  todayInflow: number;
  todayOutflow: number;
  accountsReceivable: number;
  accountsPayable: number;
  // Per participant with a personal account: what the business owes them.
  partnerDebts: PartnerDebtDto[];
  grossProfit: number;
  operatingProfit: number;
  // After other results and tax. PRELIMINARY while anything is not configured.
  netProfit: number;
  netProfitStatus: NetProfitStatus;
  notConfigured: NotConfiguredItem[];
  period: { from: string; to: string };
}

// ── ДДС / Денежный поток за период ────────────────────────────────────
//
// The finance dashboard already answers "what moved today". This answers the
// month-scale question the owner actually plans against: where the money
// came from, where it went, and whether the account ended the period fuller
// or emptier than it started.
//
// Opening balance is computed from every movement BEFORE `from` rather than
// stored, so the statement reconciles against the ledger no matter which
// period is asked for: opening + inflow − outflow always equals closing.
// TRANSFER_IN/TRANSFER_OUT are kept in: at organisation level they cancel
// out, but the pair is real money leaving one account for another and
// hiding it would make a single account's own statement wrong.
export interface CashFlowLineDto {
  type: CashMovementType;
  label: string;
  amount: number;
  // How many movements make up `amount` — a single 400 000 ₸ line and forty
  // 10 000 ₸ ones are different situations.
  count: number;
}

// The same money grouped the way the owner budgets it, by expense/income
// category rather than by mechanism. Only movements that carry a category.
export interface CashFlowCategoryLineDto {
  categoryId: string | null;
  categoryName: string;
  amount: number;
  count: number;
}

export interface CashFlowSectionLineDto {
  label: string;
  inflow: number;
  outflow: number;
  count: number;
}

export interface CashFlowSectionDto {
  section: CashSection;
  inflow: number;
  outflow: number;
  net: number;
  lines: CashFlowSectionLineDto[];
}

// Ledger check of the statement: the closing balance against what the accounts
// themselves hold. Only meaningful when the period runs up to now.
export interface CashFlowReconciliationDto {
  accountsBalance: number;
  difference: number;
  reconciles: boolean;
}

// ДДС by calendar month: rows are the articles (grouped by kind of activity),
// columns the months, so a quarter or a year reads at a glance. Built from the
// same events as the period statement above, month by month — a month's
// closing is the next month's opening.
export interface CashFlowMonthDto {
  // "YYYY-MM"
  key: string;
  // The month as an Almaty-day range (the last month stops at now).
  from: string;
  to: string;
  openingBalance: number;
  // Account opening balances DATED inside this month: part of its opening, not
  // an inflow — and the reason its opening may differ from the previous
  // month's closing (the account did not exist in the books before).
  openingDeclared: number;
  closingBalance: number;
  totalInflow: number;
  totalOutflow: number;
  netFlow: number;
  // Own-account transfers net to zero across the business; shown so a month's
  // closing can be rebuilt by hand from the figures on the page.
  internalNet: number;
}

export interface CashFlowMonthCellDto {
  inflow: number;
  outflow: number;
  count: number;
}

export interface CashFlowMonthlyLineDto {
  label: string;
  months: CashFlowMonthCellDto[];
  total: CashFlowMonthCellDto;
}

export interface CashFlowMonthlySectionDto {
  section: CashSection;
  months: { inflow: number; outflow: number; net: number }[];
  total: { inflow: number; outflow: number; net: number };
  lines: CashFlowMonthlyLineDto[];
}

export interface CashFlowMonthlyDto {
  months: CashFlowMonthDto[];
  sections: CashFlowMonthlySectionDto[];
  openingBalance: number;
  closingBalance: number;
}

// One money movement behind a cell of the monthly ДДС.
export interface CashFlowOperationDto {
  occurredAt: string;
  description: string;
  // What the movement came from: «Продажа», «Расход», «Оплата поставщику»…
  sourceType: string;
  sourceId: string;
  // Positive = money in, negative = money out.
  amount: number;
}

export interface CashFlowOperationsDto {
  operations: CashFlowOperationDto[];
  // More matched than are listed (the list is capped).
  truncated: boolean;
  total: number;
}

export const CASH_FLOW_MONTHS_MAX = 24;
export const CASH_FLOW_DAYS_MAX = 62;
export const CASH_FLOW_WEEKS_MAX = 53;

// The columns of the ДДС grid: calendar months, weeks (Mon–Sun) or days, in Almaty.
export type CashFlowGranularity = "month" | "week" | "day";
export const CASH_FLOW_OPERATIONS_MAX = 500;

export interface CashFlowDto {
  from: string;
  to: string;
  frozen?: import("./financial-periods").FrozenReportInfoDto;
  // Everything before the period plus opening balances dated inside it —
  // an opening position is never an inflow.
  openingBalance: number;
  openingDeclaredInPeriod: number;
  // Operating / Investing / Financing / Unclassified. Unclassified is shown,
  // never hidden and never folded into another section.
  sections: CashFlowSectionDto[];
  // Moves between own accounts: listed apart, cannot inflate inflow/outflow.
  internalTransfers: { amount: number; net: number; count: number };
  // null when `to` lies in the past (the accounts' current balances no longer apply).
  reconciliation: CashFlowReconciliationDto | null;
  closingBalance: number;
  totalInflow: number;
  totalOutflow: number;
  // closingBalance − openingBalance. Positive means the period funded
  // itself; negative means it ran on money earned earlier.
  netFlow: number;
  inflowByType: CashFlowLineDto[];
  outflowByType: CashFlowLineDto[];
  outflowByCategory: CashFlowCategoryLineDto[];
  // Movements with no category, so the by-category list is never mistaken
  // for the whole picture.
  uncategorizedOutflow: number;
}

// Финансы → Банк и касса → «Безналичная оплата на точках»: where each point's
// card / Kaspi / transfer takings land. Null = the default bank account.
export interface LocationNonCashAccountDto {
  locationId: string;
  locationName: string;
  accountId: string | null;
}

export interface SetLocationNonCashAccountRequestDto {
  accountId: string | null;
}

// Operating profit before depreciation (EBITDA): derived, so a frozen snapshot shows it too.
export function ebitdaOf(pnl: { operatingProfit: number; depreciation: number }): number {
  return Math.round((pnl.operatingProfit + pnl.depreciation) * 100) / 100;
}

// Net profit as a share of net revenue (рентабельность по чистой прибыли), null without revenue.
export function netMarginPercent(pnl: { netProfit: number; netRevenue: number }): number | null {
  return pnl.netRevenue > 0 ? (pnl.netProfit / pnl.netRevenue) * 100 : null;
}

// ── ОПиУ по точкам (ТЗ §8.2: «колонки — направления и точки, плюс Итого») ──
export interface PnlFiguresDto {
  grossRevenue: number;
  discountsTotal: number;
  returnsTotal: number;
  netRevenue: number;
  cogs: number;
  grossProfit: number;
  grossMarginPercent: number | null;
  inventoryLosses: number;
  expensesTotal: number;
  depreciation: number;
  operatingProfit: number;
  otherResult: number;
  profitBeforeTax: number;
  incomeTax: number | null;
  netProfit: number;
}

export interface PnlByLocationColumnDto {
  // null = «Не отнесено к точкам»: what the whole network's P&L has that no point's has
  // (expenses without a point, depreciation, the month-end cost correction…).
  locationId: string | null;
  locationName: string;
  figures: PnlFiguresDto;
}

export interface PnlByLocationDto {
  from: string;
  to: string;
  columns: PnlByLocationColumnDto[];
  total: PnlFiguresDto;
}
