import { Unit } from "./catalog";
import { PaymentStatus } from "./customers";
import { PaymentMethod } from "./finance";
import { FiscalReceiptStatus } from "./fiscal";

// The markdowns this business uses on the till: stale goods, after 18:00 and
// again the next day, go for 50% off; 10% and 30% were added on the owner's
// request (08.12.2026). Constants rather than a setting screen — the server
// accepts exactly these, so a cashier cannot type any other discount.
export const MARKDOWN_PERCENT = 50;
export const MARKDOWN_PERCENTS = [10, 30, MARKDOWN_PERCENT] as const;

// Whole tenge: the till's keypad has no decimal key, and asking a cashier
// for 172.5 ₸ at a bread counter is not a real thing.
export function markdownPrice(fullPrice: number, percent: number = MARKDOWN_PERCENT): number {
  return Math.round((fullPrice * (100 - percent)) / 100);
}

export interface SaleItemDto {
  id: string;
  productId: string;
  productName: string;
  quantity: number;
  // What the buyer actually paid per unit — already discounted when the line
  // was marked down.
  unitPrice: number;
  // The price before the markdown; null when sold at full price. The money
  // given away is (fullUnitPrice − unitPrice) × quantity.
  fullUnitPrice: number | null;
  subtotal: number;
  // Name of the promotion that discounted this line, when fullUnitPrice was
  // lowered by a coupon rather than by the stale-goods markdown. Lets the
  // receipt/history say "по акции «Мерей — купон»" instead of the wrong
  // "уценка" label — the two must never be shown as the same thing.
  promotionName: string | null;
  // Part of the line paid with loyalty points (a discount, not a markdown).
  loyaltyDiscount: number | null;
  // The part of the price taken off by a check discount at the till (null = none).
  manualDiscount?: number | null;
  // Cost of one unit stamped at the sale; only in the check card, only for finance roles
  // (null = unknown or goods «под реализацию»).
  unitCost?: number | null;
}

export interface SaleDto {
  id: string;
  // Our own check number, per organization (null only on rows made outside the app).
  number: number | null;
  locationId: string;
  locationName: string;
  customerId: string | null;
  customerName: string | null;
  soldAt: string;
  totalAmount: number;
  amountPaid: number;
  // Returns that cancelled part of what the buyer owed (no money moved).
  creditedAmount: number;
  // totalAmount − amountPaid − creditedAmount.
  balanceDue: number;
  // "YYYY-MM-DD" the unpaid part is due; null when none was stated.
  paymentDueDate?: string | null;
  paymentStatus: PaymentStatus;
  paymentMethod: PaymentMethod;
  itemsCount: number;
  createdByName: string;
  // Only when the list was asked for one product: how much of it the check held.
  productQuantity?: number;
  // Returns made against this check (a corrected check has at least one).
  returnsCount?: number;
  // The cake order this sale pays for, if any.
  crmOrder?: { id: string; number: number; title: string } | null;
}

// What the cashier needs to see about the fiscal side of a sale: the number
// the buyer can check the receipt by, and the QR that checks it for them.
export interface SaleFiscalReceiptDto {
  status: FiscalReceiptStatus;
  // The fiscal number. Null while a receipt exists but isn't registered.
  ticketNumber: string | null;
  // Null unless the operator returned one — offline receipts often don't.
  qrCode: string | null;
  // Registered by the till without reaching the operator yet. The receipt is
  // valid, but the buyer's check will only work once it syncs.
  isOffline: boolean;
}

// One tender of a split sale. `method` is never MIXED — that value describes
// the sale, not a payment.
export interface SalePaymentDto {
  method: PaymentMethod;
  amount: number;
}

// What the Kaspi payment terminal returned for the card half of a sale.
// Null whenever no terminal was involved: cash, a card typed on the terminal
// by hand, or any sale from before the terminal was connected.
export interface SaleTerminalPaymentDto {
  // "qr", "card" or "alaqan". A refund has to go back the same way.
  method: string;
  // What a refund quotes — the order number for QR, the RRN for a card.
  transactionId: string;
  cardMask: string | null;
}

export interface SaleDetailDto extends SaleDto {
  items: SaleItemDto[];
  // A manual discount on the check and who gave or approved it.
  manualDiscountAmount: number | null;
  discountApprovedByName: string | null;
  // Present only when the card half went through the Kaspi terminal.
  terminalPayment: SaleTerminalPaymentDto | null;
  // Empty for an ordinary single-method sale — `paymentMethod` says it all
  // there. Populated only when the sale was split.
  payments: SalePaymentDto[];
  // Null when the sale was made with fiscalisation switched off — which is
  // every sale so far.
  fiscalReceipt: SaleFiscalReceiptDto | null;
  // The loyalty member attached at the till, with what this sale earned and
  // spent. Null for an anonymous sale.
  loyalty: SaleLoyaltyDto | null;
}

export interface SaleLoyaltyDto {
  memberId: string;
  phone: string;
  name: string | null;
  pointsRedeemed: number;
  pointsEarned: number;
}

export interface CreateSaleItemRequestDto {
  productId: string;
  quantity: number;
  // The price actually charged, markdown already applied.
  unitPrice: number;
  // Sent only for a marked-down line: the price it would have gone for.
  // Must be greater than unitPrice — the server rejects anything else, since
  // a "discount" that raised the price is a bug, not a discount.
  fullUnitPrice?: number;
}

export interface CreateSalePaymentRequestDto {
  method: PaymentMethod;
  amount: number;
}

// Sent by the till when the card half was taken on the Kaspi terminal. The
// payment has already happened by then — the terminal is the authority on
// that — so this is the till reporting a fact, not asking for one.
export interface CreateSaleTerminalPaymentRequestDto {
  method: string;
  transactionId: string;
  cardMask?: string;
}

export interface CreateSaleRequestDto {
  locationId?: string;
  terminalPayment?: CreateSaleTerminalPaymentRequestDto;
  customerId?: string;
  amountPaid?: number;
  // A sale on credit: the day it is due, "YYYY-MM-DD" (Almaty). Omitted = the
  // customer's own deferral.
  paymentDueDate?: string;
  paymentMethod?: PaymentMethod;
  // A split payment: two or more tenders that must add up to the sale total.
  // Omit it for an ordinary sale and `paymentMethod` decides everything, as
  // before — every existing caller keeps working untouched.
  payments?: CreateSalePaymentRequestDto[];
  // A promotion coupon applied at the till. Sent once per sale — a code
  // identifies one physical paper coupon, so one sale can only ever redeem
  // one. The server looks up the promotion, applies its category rules to
  // matching lines itself (see fullUnitPrice on CreateSaleItemRequestDto),
  // and claims the coupon atomically in the same transaction as the sale.
  couponCode?: string;
  // Gift certificates scanned at the till (their barcodes). The server works out what they cover;
  // `paymentMethod` / `payments` then describe only what is left to pay.
  certificateCodes?: string[];
  // Loyalty member found by phone at the till, and how many points to pay
  // with (a discount on the check; the server re-checks balance and limit).
  loyaltyMemberId?: string;
  loyaltyPointsToRedeem?: number;
  // A discount on the whole check at the till (a percent or a sum). A cashier needs a
  // senior cashier's approval (approvalToken); a senior cashier/manager gives it directly.
  manualDiscount?: import("./till-shifts").ManualDiscountDto;
  approvalToken?: string;
  // The cake order (CRM) this sale pays for — puts it in «Заказы».
  crmOrderId?: string;
  // A custom cake order taken at the till and paid in full on this check (owner, 02.12.2026): the order is created
  // with the sale, in its transaction. The check then holds exactly one line, «Торт на заказ» × 1 at `price`.
  customOrder?: TillCustomOrderRequestDto;
  items: CreateSaleItemRequestDto[];
}

// One tender's share of what was taken today. `method` is never MIXED — a
// split sale is counted under each of its own methods, which is the whole
// point of the breakdown.
export interface SalesTakingsRowDto {
  method: PaymentMethod;
  amount: number;
}

export interface SalesSummaryDto {
  todayRevenue: number;
  todaySalesCount: number;
  // What was actually handed over today, split by tender — the figure a
  // cashier counts the drawer against. Different from todayRevenue whenever
  // a sale went out on credit; the gap is todayUnpaid.
  todayTakings: SalesTakingsRowDto[];
  // Refunds paid out today, as a positive number. Not split by tender: a
  // refund follows its original sale's method, and a mixed sale has no single
  // one to follow.
  todayRefunds: number;
  // Sold today but not paid for — the part of todayRevenue that is a debt
  // rather than money in hand.
  todayUnpaid: number;
  last7DaysRevenue: number;
  averageTicket: number;
  // Goods «под реализацию» sold in the same windows. Never part of the revenue
  // above; shown beside it on the Sales screen so the whole takings add up.
  todayConsignment: number;
  last7DaysConsignment: number;
  // Оборот: own revenue + goods «под реализацию» (everything the till rang up).
  todayTurnover: number;
  last7DaysTurnover: number;
}

export interface SalesByLocationDto {
  locationId: string;
  locationName: string;
  revenue: number;
  count: number;
}

export interface SalesByProductDto {
  productId: string;
  productName: string;
  quantity: number;
  revenue: number;
  // Of `quantity`, how many units went at the markdown price, and how much
  // money that cost. Zero for a product never marked down.
  markdownQuantity: number;
  markdownLoss: number;
}

export interface SalesReportDto {
  from: string;
  to: string;
  totalRevenue: number;
  totalCount: number;
  // Goods «под реализацию» in the period, beside (never inside) totalRevenue.
  consignmentRevenue: number;
  // Оборот: totalRevenue + consignmentRevenue, over every sale in the period
  // (a basket made only of consignment goods counts here, not in totalCount).
  turnover: number;
  turnoverCount: number;
  // Money given away on stale goods over the period, and the units it went
  // on. This is really a measure of overproduction: a product that is
  // reliably marked down is a product being baked in the wrong quantity.
  markdownLoss: number;
  markdownQuantity: number;
  // What the marked-down units actually brought in (Σ their subtotals) —
  // part of totalRevenue, shown on its own.
  markdownRevenue: number;
  byLocation: SalesByLocationDto[];
  // Top 20 by revenue.
  byProduct: SalesByProductDto[];
  // Every product sold at a markdown in the period, by revenue.
  markdownByProduct: SalesMarkdownByProductDto[];
  // Every consignment product sold in the period (outside totalRevenue).
  consignmentByProduct: SalesConsignmentByProductDto[];
}

export interface SalesMarkdownByProductDto {
  productId: string;
  productName: string;
  quantity: number;
  revenue: number;
  markdownLoss: number;
}

export interface SalesConsignmentByProductDto {
  productId: string;
  productName: string;
  supplierName: string | null;
  quantity: number;
  revenue: number;
}

// ── Demand analysis — average sales volume by product/customer ─────────
//
// "Продажа" here means the same thing SalesService.create() already means:
// a Sale row exists, full stop. Payment status never affects these
// numbers — a sale on credit still counts as sold, same as everywhere else
// in the app.
//
// avgPerDay divides by COMPLETED calendar days in [from, to], not by the
// raw span — if the period's last day is today, today is excluded from the
// denominator (but its quantity still counts in `quantity`), since an
// in-progress day would otherwise silently drag the average down. See
// SalesService.demandAnalysis for the exact rule. Null whenever there are
// zero completed days (e.g. a period consisting only of today) or zero
// matching sales — never a fabricated number.
export interface SalesDemandRowBase {
  quantity: number;
  // Distinct sales containing this row's product (or, for a byCustomer row,
  // this customer's sales matching the active product/category filter) —
  // never the count of line items, so a product appearing twice in one sale
  // still counts as one sale.
  salesCount: number;
  avgPerDay: number | null;
  avgPerSale: number | null;
  revenue: number;
}

export interface SalesDemandByProductRowDto extends SalesDemandRowBase {
  productId: string;
  productName: string;
}

export interface SalesDemandByCustomerRowDto extends SalesDemandRowBase {
  // Null = walk-in retail sales with no linked Customer ("Розница").
  customerId: string | null;
  customerName: string;
}

export interface SalesDemandSummaryDto extends SalesDemandRowBase {
  avgRevenuePerDay: number | null;
}

export interface SalesDemandAnalysisDto {
  from: string;
  to: string;
  // Denominator behind every avgPerDay figure in this response.
  completedDays: number;
  summary: SalesDemandSummaryDto;
  // Breakdown by product — meaningful whenever no single productId filter
  // is active (i.e. "Все товары" or a category rollup).
  byProduct: SalesDemandByProductRowDto[];
  // Breakdown by customer — meaningful whenever no single customerId filter
  // is active (i.e. "Все клиенты").
  byCustomer: SalesDemandByCustomerRowDto[];
}

// ---- Динамика продаж по клиенту ---------------------------------------------

// One calendar day of shipments to a single customer. Days with no sales are
// still present with zeros — a gap in the series would read as "no data" on a
// chart when it actually means "ничего не отгружали".
export interface SalesCustomerTrendPointDto {
  // Calendar date in the reporting time zone, YYYY-MM-DD.
  date: string;
  quantity: number;
  revenue: number;
  salesCount: number;
}

// Best/worst are picked among days that actually had a shipment. Including
// the zero-filled days would make "худший день" almost always a 0 — true but
// useless, and the zeros are already visible on the chart itself.
export interface SalesCustomerTrendExtremeDto {
  date: string;
  quantity: number;
  revenue: number;
}

// The immediately preceding window of the same length. deltaPct is null when
// the previous window has no baseline to divide by (see deltaPct()).
export interface SalesCustomerTrendComparisonDto {
  from: string;
  to: string;
  quantity: number;
  revenue: number;
  quantityDeltaPct: number | null;
  revenueDeltaPct: number | null;
}

export interface SalesCustomerTrendDto {
  customerId: string;
  customerName: string;
  from: string;
  to: string;
  // IANA zone the calendar days are bucketed by — the server runs in UTC, so
  // without this the day boundaries would not match the owner's own day.
  timeZone: string;
  points: SalesCustomerTrendPointDto[];
  totalQuantity: number;
  totalRevenue: number;
  salesCount: number;
  // Denominator behind both averages: days in the range, excluding today when
  // the range reaches it (same rule as SalesService.demandAnalysis).
  completedDays: number;
  avgQuantityPerDay: number | null;
  avgRevenuePerDay: number | null;
  bestDay: SalesCustomerTrendExtremeDto | null;
  worstDay: SalesCustomerTrendExtremeDto | null;
  // Distinct units across everything shipped in the range. More than one
  // means totalQuantity adds up different units (шт + кг) and the "Шт."
  // metric must be shown with a warning — revenue is always sound.
  units: Unit[];
  previous: SalesCustomerTrendComparisonDto;
}

export interface SaleReturnItemDto {
  id: string;
  productId: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  subtotal: number;
}

export interface SaleReturnDto {
  id: string;
  saleId: string;
  locationId: string;
  locationName: string;
  returnedAt: string;
  totalAmount: number;
  // The part of totalAmount that reduced the buyer's debt on the sale…
  creditedAmount: number;
  // …and the part paid back in money.
  refundedAmount: number;
  reason: string | null;
  // False when the goods were written off instead of going back on the shelf.
  restocked: boolean;
  createdByName: string;
  items: SaleReturnItemDto[];
  fiscalReceipt: SaleFiscalReceiptDto | null;
  // The part paid with a gift certificate comes back as a new one, not as money. Only in the answer to
  // making the return: the till prints it right then.
  certificates?: import("./gift-certificates").GiftCertificateDto[];
}

export interface CreateSaleReturnItemRequestDto {
  productId: string;
  quantity: number;
}

export interface CreateSaleReturnRequestDto {
  // Only the lines actually coming back, with their own quantities — a buyer
  // returning one loaf out of three is the normal case.
  items: CreateSaleReturnItemRequestDto[];
  reason?: string;
  restocked?: boolean;
  // A cashier's return carries a senior cashier's approval.
  approvalToken?: string;
}

// ── Product profitability and ABC analysis ────────────────────────────
//
// What the sales report never answered: which products actually EARN. It
// reports revenue per product, and revenue is not profit — a cake with the
// biggest turnover can be the one carrying the thinnest margin.
//
// Cost comes from the same place P&L takes it: the product's техкарта
// (recipe) first, weighted-average actual purchase price second. A product
// with neither is reported with hasCostData=false and left OUT of every
// total rather than being guessed at, exactly as the P&L does — a made-up
// cost would quietly poison the margin of the whole period.
export interface ProductProfitabilityRowDto {
  productId: string;
  productName: string;
  // Группа товаров (top-level category at the time of sale); null = none.
  categoryName?: string | null;
  quantity: number;
  revenue: number;
  // Себестоимость проданного: unit cost × quantity sold.
  cost: number;
  // Маржинальная прибыль — revenue minus the cost of what was sold.
  margin: number;
  // Маржинальность, % of revenue. Null when revenue is zero (undefined
  // ratio), which happens for a product given away at a 100% markdown.
  marginPercent: number | null;
  // Наценка, % — margin over cost. Null when the cost is zero or unknown.
  markupPercent: number | null;
  // Share of the period's total revenue and total margin, in percent. The
  // two differ, and the gap between them is the point of this whole report.
  revenueShare: number;
  marginShare: number;
  // ABC class by contribution to MARGIN, not revenue: A = the products
  // making the first 80% of the money, B = the next 15%, C = the last 5%.
  // Ranked on margin because ranking on revenue is what hides a
  // high-turnover, low-margin product in class A. The product that carries
  // the running total past 80% is itself still an A.
  abcClass: "A" | "B" | "C" | null;
  // False when the product has no recipe and no purchase history. Its
  // revenue is still shown, but cost/margin are zero and it is excluded
  // from the totals and from ABC ranking.
  hasCostData: boolean;
  // Of `quantity`, how many units went at the markdown price. A product
  // reliably marked down is being baked in the wrong quantity, and that
  // shows up here as margin lost rather than only as units.
  markdownQuantity: number;
  markdownLoss: number;
}

export interface ProductProfitabilityDto {
  from: string;
  to: string;
  // Totals over products WITH cost data only — see hasCostData above.
  totalRevenue: number;
  totalCost: number;
  totalMargin: number;
  totalMarginPercent: number | null;
  // Revenue of products with no cost data, excluded from the totals above.
  // Surfaced rather than hidden: it says how much of the period the margin
  // figure actually covers.
  revenueWithoutCostData: number;
  productsWithoutCostData: number;
  rows: ProductProfitabilityRowDto[];
}

// ── Sales dynamics: day by day, by hour, by weekday ───────────────────
//
// Bucketed on a wall clock in Asia/Almaty, never the server's UTC — a loaf
// sold at 9pm Almaty is not tomorrow's sale.
export interface SalesDynamicsPointDto {
  // "YYYY-MM-DD" in the reporting time zone.
  date: string;
  revenue: number;
  salesCount: number;
  // Null on a day with no sales — an average of nothing is not zero.
  averageTicket: number | null;
}

export interface SalesHourBucketDto {
  // 0–23, wall clock in the reporting time zone.
  hour: number;
  revenue: number;
  salesCount: number;
}

export interface SalesWeekdayBucketDto {
  // 1 = Monday … 7 = Sunday. ISO order, so the week reads Mon→Sun as it does
  // on every Russian calendar, rather than starting on Sunday.
  weekday: number;
  revenue: number;
  salesCount: number;
  // Sales spread over however many of this weekday fell in the period, so a
  // period containing five Mondays and four Tuesdays compares fairly.
  occurrences: number;
  averageRevenue: number | null;
}

export interface SalesDynamicsDto {
  from: string;
  to: string;
  timeZone: string;
  // One point per calendar day in range, zero-filled — a gap in a time series
  // reads as "no data" when it should read as "genuinely zero".
  points: SalesDynamicsPointDto[];
  totalRevenue: number;
  totalSalesCount: number;
  averageTicket: number | null;
  // Days excluding today, since today is still in progress and would drag
  // every average down. Same rule as the demand and customer-trend reports.
  completedDays: number;
  averageRevenuePerDay: number | null;
  bestDay: SalesDynamicsPointDto | null;
  worstDay: SalesDynamicsPointDto | null;
  byHour: SalesHourBucketDto[];
  byWeekday: SalesWeekdayBucketDto[];
  // The same span immediately before this one, for a like-for-like delta.
  previous: {
    from: string;
    to: string;
    revenue: number;
    salesCount: number;
    revenueDeltaPct: number | null;
    salesCountDeltaPct: number | null;
  };
}

// How a return of `returnTotal` is settled against its sale: what the buyer
// still owes on the sale is cancelled first (no money moves), only the rest is
// paid back. The same rule runs in the return form (as a preview) and on the
// server. Money paid back never exceeds what the buyer paid.
export function splitSaleReturn(
  returnTotal: number,
  sale: { totalAmount: number; amountPaid: number; creditedAmount: number },
): { creditedAmount: number; refundedAmount: number } {
  const r2 = (n: number) => Math.round(n * 100) / 100;
  const owed = Math.max(0, r2(sale.totalAmount - sale.amountPaid - sale.creditedAmount));
  const creditedAmount = r2(Math.min(returnTotal, owed));
  return { creditedAmount, refundedAmount: r2(returnTotal - creditedAmount) };
}

// «Заказ торта» at the till: what the cashier writes down. Paid in full when it is taken.
export interface TillCustomOrderRequestDto {
  customerName: string;
  phone?: string | null;
  // What cake: the kind, the inscription, the print.
  title: string;
  details?: string | null;
  weightKg?: number | null;
  // When the customer comes for it (ISO).
  dueAt: string;
  price: number;
}

// An order as the till lists it (open ones, nearest first).
export interface TillCustomOrderDto {
  id: string;
  number: number;
  customerName: string;
  phone: string | null;
  title: string;
  details: string | null;
  weightKg: number | null;
  price: number | null;
  prepaid: boolean;
  dueAt: string;
  // Stage label (Russian), e.g. «Предоплата», «Готов к выдаче».
  stageLabel: string;
  createdByName: string | null;
  createdAt: string;
}

// The till's «Бонусная карта сегодня» meter (owner, 08.12.2026): retail checks of the point with and without a member
// attached, today and yesterday (Almaty days), against the goal share.
export const TILL_CARD_SHARE_GOAL_PERCENT = 65;
export interface TillCardShareDayDto {
  checks: number;
  withCard: number;
}
export interface TillCardShareDto {
  today: TillCardShareDayDto;
  yesterday: TillCardShareDayDto;
  goalPercent: number;
}
