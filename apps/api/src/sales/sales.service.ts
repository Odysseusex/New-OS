import { BadRequestException, Injectable, Logger, NotFoundException } from "@nestjs/common";
import { priceListLocationId } from "../common/price-source";
import { resolveTillApproval } from "../auth/till-pin";
import { directionIdOfSale, FINANCE_VIEW_ROLES, LoyaltyTier, isPointsRedeemableLine, manualDiscountTarget, TILL_ROLES, CRM_ORDER_STAGE_LABELS_RU, CrmOrderStage, TillCustomOrderDto, TillCardShareDto, TILL_CARD_SHARE_GOAL_PERCENT } from "@bakery-os/shared";
import { loadDirectionContext } from "../directions/direction-context";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { isDemoOrganization } from "../common/demo-guard";
import { nonCashAccountFor } from "../common/non-cash-account";
import {
  OpenCrmOrderDto,
  CashAccountType,
  CashMovementDto,
  CashMovementType,
  CostBasis,
  PAYMENT_METHOD_LABELS_RU,
  PaymentMethod,
  PaymentStatus,
  resolveCategoryRule,
  ProductProfitabilityDto,
  ProductProfitabilityRowDto,
  applyDiscountPercent,
  SaleDetailDto,
  SaleDto,
  SalesDynamicsDto,
  SalesDynamicsPointDto,
  SalesDemandAnalysisDto,
  SalesDemandByCustomerRowDto,
  SalesDemandByProductRowDto,
  SalesDemandSummaryDto,
  SalesCustomerTrendDto,
  SalesCustomerTrendPointDto,
  SalesReportDto,
  SalesSummaryDto,
  Unit,
  FiscalReceiptStatus as FiscalReceiptStatusDto,
  distributePointsDiscount,
  loyaltyRedeemCap,
  isCheckDiscountableLine,
  markdownPrice,
  MARKDOWN_PERCENTS,
  Role,
  CustomerPaymentResultDto,
  RecordCustomerPaymentRequestDto,
} from "@bakery-os/shared";
import {
  FiscalReceipt,
  FiscalReceiptStatus,
  PromotionCouponStatus as PrismaPromotionCouponStatus,
  StockMovementType,
} from "@prisma/client";
import { AuthenticatedUser } from "../auth/auth.types";
import { requireLocationScope, resolveLocationScope } from "../common/location-scope";
import { deltaPct, previousRangeOf } from "../common/period-range";
import { resolveProductUnitCosts } from "../common/product-costs";
import { inPages } from "../common/in-pages";
import { OWN_ITEMS, ownAmount } from "../common/own-sales";
import { allowsNegativeStock, decrementStock } from "../common/stock-guard";
import { CashMovementsService } from "../finance/cash-movements.service";
import { CostingService } from "../costing/costing.service";
import { assertSalePlansCovered, ProductionService } from "../production/production.service";
import { buildFiscalSaleRequest, FiscalService } from "../fiscal/fiscal.service";
import { FiscalSettings } from "../fiscal/fiscal.settings";
import { PromotionsService } from "../promotions/promotions.service";
import { CreateSaleDto } from "./dto/create-sale.dto";
import { RecordPaymentDto } from "./dto/record-payment.dto";
import { postLedgerSources } from "../ledger/event-posting";
import { recordAudit } from "../audit/audit";
import { tellCertificateNews } from "../gift-certificates/certificate-news";
import { planCertificates, spendCertificates } from "../gift-certificates/gift-certificate-core";
import { applyCustomerAdvance, customerAdvanceBalance, lockCustomer } from "./customer-advances";
import { applyCustomerPayment } from "./customer-payment";
import { LoyaltyPointsService, PreparedSaleLoyalty } from "../loyalty/loyalty-points.service";
import { CustomerBotService } from "../loyalty/customer-bot.service";
import { startOfZonedDay } from "../common/zoned-day";
import { assertConsignmentAt } from "../common/consignment-location";
import { assertPersonalTill } from "../common/shared-till";
import { dueDateFor, dueKeyOf } from "../debts/due-date";

// Calendar days in reports are the owner's days, not the server's. Render runs
// in UTC, so without this an early-morning delivery in Almaty (UTC+5) would be
// charted on the previous day. Invisible in a monthly total, obvious the moment
// the same data is plotted per day.
const REPORTING_TIME_ZONE = "Asia/Almaty";

// Money and percentages are reported to two decimals. Floating-point sums of
// tenge drift into 1234.5600000000002 otherwise, which then renders as a
// nonsense figure on a report the owner is meant to trust.
const round2 = (value: number): number => Number(value.toFixed(2));

// ISO weekday (1 = Monday … 7 = Sunday) from a "YYYY-MM-DD" key. Parsed as
// UTC because the key is already a wall-clock date in the reporting zone —
// re-interpreting it in the server's zone could shift it by a day.
function isoWeekday(dateKey: string): number {
  const [y, m, d] = dateKey.split("-").map(Number);
  const day = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return day === 0 ? 7 : day;
}

// A whole busy day at one point is a few hundred checks; this only stops a
// runaway request, it is not a page size.
const SALES_LIST_MAX = 2000;

export interface SaleListSearch {
  // The check number (exact).
  number?: number;
  cashierId?: string;
  paymentMethod?: string;
  minTotal?: number;
  maxTotal?: number;
}

const CRM_ORDER_SELECT = { select: { id: true, number: true, title: true } };
const SALE_INCLUDE = {
  location: true,
  customer: true,
  createdBy: true,
  items: true,
  crmOrder: CRM_ORDER_SELECT,
  _count: { select: { returns: true } },
};
const SALE_DETAIL_INCLUDE = {
  location: true,
  customer: true,
  createdBy: true,
  items: { include: { product: true, promotion: true } },
  // So a receipt number stays findable later, not just in the seconds after
  // payment — the buyer may come back with a question about it.
  fiscalReceipt: true,
  // Empty for an ordinary sale; the breakdown of a split one.
  payments: true,
  loyaltyMember: { select: { id: true, phone: true, name: true } },
  loyaltyPointsEntries: { select: { type: true, points: true } },
  crmOrder: CRM_ORDER_SELECT,
};

// Made once: a formatter built anew for every check cost a report over a month hundreds of megabytes.
const zonedHourFormat = new Intl.DateTimeFormat("en-GB", { timeZone: REPORTING_TIME_ZONE, hour: "2-digit", hourCycle: "h23" });
const zonedDayFormat = new Intl.DateTimeFormat("en-CA", { timeZone: REPORTING_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" });

@Injectable()
export class SalesService {
  private readonly logger = new Logger(SalesService.name);

  constructor(
    private prisma: PrismaService,
    private cashMovementsService: CashMovementsService,
    private fiscalService: FiscalService,
    private fiscalSettings: FiscalSettings,
    private promotionsService: PromotionsService,
    private costing: CostingService = new CostingService(prisma),
    private loyaltyPoints: LoyaltyPointsService = new LoyaltyPointsService(prisma),
    private customerBot?: CustomerBotService,
  ) {}

  // A half cake cut from a whole one is made by the sale itself (Product.makeOnSale). The production
  // service keeps nothing but the database handle, so it is built here rather than wired in.
  private productionService?: ProductionService;
  private get production(): ProductionService {
    return (this.productionService ??= new ProductionService(this.prisma));
  }

  // CASH sales land in the selling location's own till, auto-created the
  // first time it's needed so a cashier never has to set up accounting
  // before ringing up a sale. CARD/TRANSFER land in the point's own non-cash
  // account (Финансы → Банк и касса), else the organization's default bank
  // account; if none is configured yet, the sale still
  // succeeds — the cash ledger is additive, never a gate on selling — it
  // just doesn't gain a CashMovement for that receipt.
  private async resolveSaleAccountId(
    tx: Prisma.TransactionClient,
    organizationId: string,
    locationId: string,
    paymentMethod: PaymentMethod,
  ): Promise<string | null> {
    if (paymentMethod === PaymentMethod.CASH) {
      const existing = await tx.cashAccount.findFirst({
        where: { organizationId, locationId, type: CashAccountType.CASH },
      });
      if (existing) return existing.id;

      const location = await tx.location.findFirst({ where: { id: locationId, organizationId } });
      const created = await tx.cashAccount.create({
        data: {
          organizationId,
          name: `Касса «${location?.name ?? "точка"}»`,
          type: CashAccountType.CASH,
          locationId,
        },
      });
      return created.id;
    }

    return nonCashAccountFor(tx, organizationId, locationId);
  }

  // `from`/`to` cover both "which dates" and "which hours" in one pair of
  // instants — a cashier asking for "продажи до 18:00 сегодня в Мерей" is
  // just `from` = start of that Almaty day, `to` = that day's 18:00, same as
  // report()/dynamics() already do. Undefined means unrestricted, so every
  // existing caller of findAll() keeps working untouched.
  async findAll(
    user: AuthenticatedUser,
    requestedLocationId?: string,
    limit = 50,
    offset = 0,
    from?: Date,
    to?: Date,
    // Only checks containing this product, each with how much of it was in
    // the check — so a cashier can show «вот, я пробивала Медовик в 14:20».
    productId?: string,
    // Finding one check among thousands: who rang it, how it was paid, roughly how much.
    search: SaleListSearch = {},
  ): Promise<SaleDto[]> {
    const locationId = resolveLocationScope(user, requestedLocationId);

    const sales = await this.prisma.sale.findMany({
      where: {
        organizationId: user.organizationId,
        ...(locationId ? { locationId } : {}),
        ...(from || to ? { soldAt: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } } : {}),
        ...(productId ? { items: { some: { productId } } } : {}),
        ...(search.number !== undefined ? { number: search.number } : {}),
        ...(search.cashierId ? { createdById: search.cashierId } : {}),
        ...(search.paymentMethod ? { paymentMethod: search.paymentMethod as never } : {}),
        ...(search.minTotal !== undefined || search.maxTotal !== undefined
          ? {
              totalAmount: {
                ...(search.minTotal !== undefined ? { gte: search.minTotal } : {}),
                ...(search.maxTotal !== undefined ? { lte: search.maxTotal } : {}),
              },
            }
          : {}),
      },
      include: SALE_INCLUDE,
      orderBy: { soldAt: "desc" },
      skip: offset,
      take: Math.min(Math.max(limit, 1), SALES_LIST_MAX),
    });

    return sales.map((sale) => {
      const dto = this.toSaleDto(sale);
      if (!productId) return dto;
      const productQuantity = sale.items
        .filter((item) => item.productId === productId)
        .reduce((sum, item) => sum + item.quantity.toNumber(), 0);
      return { ...dto, productQuantity: Math.round(productQuantity * 1000) / 1000 };
    });
  }

  // Who rang checks up in this organization (or at this point): the cashier
  // filter of the sales list.
  // Open cake orders the till can take a payment for (not finished, not cancelled).
  async openCrmOrders(user: AuthenticatedUser): Promise<OpenCrmOrderDto[]> {
    const orders = await this.prisma.crmOrder.findMany({
      where: { organizationId: user.organizationId, stage: { notIn: ["DONE", "CANCELLED"] } },
      orderBy: { dueAt: "asc" },
      take: 100,
      select: { id: true, number: true, title: true, customerName: true, dueAt: true, price: true },
    });
    return orders.map((o) => ({
      id: o.id,
      number: o.number,
      title: o.title,
      customerName: o.customerName,
      dueAt: o.dueAt.toISOString(),
      price: o.price ? o.price.toNumber() : null,
    }));
  }

  // «Бонусная карта сегодня» on the till: the point's retail checks (no wholesale customer) with a member attached.
  // A user tied to a point always sees that point. Counts only — no money is shown to the till.
  async tillCardShare(user: AuthenticatedUser, requestedLocationId?: string): Promise<TillCardShareDto> {
    const locationId = user.locationId ?? requestedLocationId;
    if (!locationId) throw new BadRequestException("Не выбрана точка");
    const now = new Date();
    const today = startOfZonedDay(now);
    const yesterday = startOfZonedDay(now, 1);
    const rows = await this.prisma.sale.findMany({
      where: { organizationId: user.organizationId, locationId, customerId: null, soldAt: { gte: yesterday } },
      select: { soldAt: true, loyaltyMemberId: true },
    });
    const day = () => ({ checks: 0, withCard: 0 });
    const result: TillCardShareDto = { today: day(), yesterday: day(), goalPercent: TILL_CARD_SHARE_GOAL_PERCENT };
    for (const r of rows) {
      const slot = r.soldAt >= today ? result.today : result.yesterday;
      slot.checks += 1;
      if (r.loyaltyMemberId) slot.withCard += 1;
    }
    return result;
  }

  async tillOrders(user: AuthenticatedUser): Promise<TillCustomOrderDto[]> {
    const orders = await this.prisma.crmOrder.findMany({
      where: { organizationId: user.organizationId, stage: { notIn: ["DONE", "CANCELLED"] } },
      orderBy: [{ dueAt: "asc" }, { number: "asc" }],
      take: 200,
    });
    return orders.map((o) => ({
      id: o.id,
      number: o.number,
      customerName: o.customerName,
      phone: o.phone,
      title: o.title,
      details: o.details,
      weightKg: o.weightKg ? o.weightKg.toNumber() : null,
      price: o.price ? o.price.toNumber() : null,
      prepaid: o.prepaid,
      dueAt: o.dueAt.toISOString(),
      stageLabel: CRM_ORDER_STAGE_LABELS_RU[o.stage as CrmOrderStage],
      createdByName: o.createdByName,
      createdAt: o.createdAt.toISOString(),
    }));
  }

  // The customer took the cake: the order leaves the till's list (stage «Выдан»). Once, by a conditional update.
  async handOverOrder(user: AuthenticatedUser, id: string): Promise<{ handed: true }> {
    const order = await this.prisma.crmOrder.findFirst({ where: { id, organizationId: user.organizationId }, select: { stage: true } });
    if (!order) throw new NotFoundException("Заказ не найден");
    if (order.stage === "CANCELLED") throw new BadRequestException("Заказ отменён");
    if (order.stage === "DONE") return { handed: true };
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.crmOrder.updateMany({
        where: { id, organizationId: user.organizationId, stage: order.stage },
        data: { stage: "DONE", stageChangedAt: new Date() },
      });
      if (count === 1) await tx.crmOrderEvent.create({ data: { orderId: id, fromStage: order.stage, toStage: "DONE", byName: user.fullName } });
    });
    return { handed: true };
  }

  async cashiers(user: AuthenticatedUser, requestedLocationId?: string): Promise<{ id: string; name: string }[]> {
    const locationId = resolveLocationScope(user, requestedLocationId);
    const rows = await this.prisma.sale.groupBy({
      by: ["createdById"],
      where: { organizationId: user.organizationId, ...(locationId ? { locationId } : {}) },
    });
    const users = await this.prisma.user.findMany({ where: { id: { in: rows.map((r) => r.createdById) } }, select: { id: true, fullName: true } });
    return users.map((u) => ({ id: u.id, name: u.fullName })).sort((a, b) => a.name.localeCompare(b.name, "ru"));
  }

  async summary(user: AuthenticatedUser, requestedLocationId?: string): Promise<SalesSummaryDto> {
    const locationId = resolveLocationScope(user, requestedLocationId);
    const baseWhere = {
      organizationId: user.organizationId,
      ...(locationId ? { locationId } : {}),
    };

    const startOfToday = startOfZonedDay(new Date());
    const sevenDaysAgo = startOfZonedDay(new Date(), 7);

    const [todaySales, last7DaysSales, todayReturns] = await Promise.all([
      this.prisma.sale.findMany({
        where: { ...baseWhere, soldAt: { gte: startOfToday } },
        // The breakdown has to follow the money, and a split sale's money is
        // only in its payment rows — its own paymentMethod just says MIXED.
        include: { payments: true },
      }),
      this.prisma.sale.findMany({ where: { ...baseWhere, soldAt: { gte: sevenDaysAgo } } }),
      this.prisma.saleReturn.findMany({ where: { ...baseWhere, returnedAt: { gte: startOfToday } } }),
    ]);

    // Revenue and ticket counts are ours only; money taken (below) is everything the till received.
    const isOwnSale = (s: { totalAmount: { toNumber(): number }; consignmentAmount: { toNumber(): number } }) => ownAmount(s) > 0;
    const todayRevenue = todaySales.reduce((sum, s) => sum + ownAmount(s), 0);
    const last7DaysRevenue = last7DaysSales.reduce((sum, s) => sum + ownAmount(s), 0);
    const last7DaysOwnCount = last7DaysSales.filter(isOwnSale).length;
    const consignmentOf = (sales: { consignmentAmount: { toNumber(): number } }[]) =>
      round2(sales.reduce((sum, s) => sum + s.consignmentAmount.toNumber(), 0));
    const todayConsignment = consignmentOf(todaySales);
    const last7DaysConsignment = consignmentOf(last7DaysSales);
    const averageTicket = last7DaysOwnCount > 0 ? last7DaysRevenue / last7DaysOwnCount : 0;

    // Same rule as create(): a split sale is its payment rows, anything else
    // is its single method for whatever was actually paid. A sale on credit
    // contributes nothing here — no money changed hands — and shows up as
    // todayUnpaid instead.
    const takenByMethod = new Map<PaymentMethod, number>();
    let todayUnpaid = 0;
    for (const sale of todaySales) {
      const paid = sale.amountPaid.toNumber();
      todayUnpaid += sale.totalAmount.toNumber() - paid;
      const tenders: { method: PaymentMethod; amount: number }[] =
        sale.payments.length > 0
          ? sale.payments.map((p) => ({ method: p.method as PaymentMethod, amount: p.amount.toNumber() }))
          : [{ method: sale.paymentMethod as PaymentMethod, amount: paid }];
      for (const tender of tenders) {
        if (tender.amount <= 0 || tender.method === PaymentMethod.MIXED) continue;
        takenByMethod.set(tender.method, (takenByMethod.get(tender.method) ?? 0) + tender.amount);
      }
    }

    // Fixed order, and cash/card always present even at zero: the till's
    // summary is read at a glance, and a line that appears and disappears
    // with the day's trade is harder to read than one that stays put.
    const methodOrder = [PaymentMethod.CASH, PaymentMethod.CARD, PaymentMethod.TRANSFER, PaymentMethod.CERTIFICATE];
    const todayTakings = methodOrder
      .map((method) => ({ method, amount: takenByMethod.get(method) ?? 0 }))
      .filter((row) => row.method === PaymentMethod.CASH || row.method === PaymentMethod.CARD || row.amount > 0);

    return {
      todayRevenue,
      todaySalesCount: todaySales.filter(isOwnSale).length,
      todayTakings,
      todayRefunds: todayReturns.reduce((sum, r) => sum + ownAmount(r), 0),
      todayUnpaid,
      last7DaysRevenue,
      averageTicket,
      todayConsignment,
      last7DaysConsignment,
      todayTurnover: round2(todayRevenue + todayConsignment),
      last7DaysTurnover: round2(last7DaysRevenue + last7DaysConsignment),
    };
  }

  async report(
    user: AuthenticatedUser,
    from: Date,
    to: Date,
    requestedLocationId?: string,
  ): Promise<SalesReportDto> {
    const locationId = resolveLocationScope(user, requestedLocationId);

    const salePages = inPages((at) =>
      this.prisma.sale.findMany({
        where: {
          organizationId: user.organizationId,
          soldAt: { gte: from, lte: to },
          ...(locationId ? { locationId } : {}),
        },
        select: {
          id: true,
          locationId: true,
          totalAmount: true,
          consignmentAmount: true,
          location: { select: { name: true } },
          items: {
            select: {
              productId: true,
              quantity: true,
              unitPrice: true,
              fullUnitPrice: true,
              subtotal: true,
              promotionId: true,
              loyaltyDiscount: true,
              manualDiscount: true,
              consignmentSupplierId: true,
              product: { select: { name: true } },
            },
          },
        },
        ...at,
      }),
    );
    let ownCount = 0;
    let turnoverCount = 0;
    let consignmentTotal = 0;

    const byLocationMap = new Map<string, { locationName: string; revenue: number; count: number }>();
    const byProductMap = new Map<
      string,
      { productName: string; quantity: number; revenue: number; markdownQuantity: number; markdownLoss: number }
    >();
    let totalRevenue = 0;
    let markdownLoss = 0;
    let markdownQuantity = 0;
    let markdownRevenue = 0;
    const markdownMap = new Map<string, { productName: string; quantity: number; revenue: number; markdownLoss: number }>();
    const consignmentMap = new Map<string, { productName: string; supplierId: string; quantity: number; revenue: number }>();

    for await (const page of salePages) for (const sale of page) {
      turnoverCount += 1;
      consignmentTotal += sale.consignmentAmount.toNumber();
      // Goods «под реализацию», from every sale — a basket made only of them is
      // skipped below as not ours, but it still sold the supplier's goods.
      for (const item of sale.items) {
        if (!item.consignmentSupplierId) continue;
        const entry = consignmentMap.get(item.productId) ?? {
          productName: item.product.name,
          supplierId: item.consignmentSupplierId,
          quantity: 0,
          revenue: 0,
        };
        entry.quantity += item.quantity.toNumber();
        entry.revenue += item.subtotal.toNumber();
        consignmentMap.set(item.productId, entry);
      }

      // Consignment goods are the owner's money, not our revenue.
      const revenue = ownAmount(sale);
      if (revenue <= 0) continue;
      ownCount += 1;
      totalRevenue += revenue;

      const locationEntry = byLocationMap.get(sale.locationId) ?? {
        locationName: sale.location.name,
        revenue: 0,
        count: 0,
      };
      locationEntry.revenue += revenue;
      locationEntry.count += 1;
      byLocationMap.set(sale.locationId, locationEntry);

      for (const item of sale.items) {
        if (item.consignmentSupplierId) continue;
        const productEntry = byProductMap.get(item.productId) ?? {
          productName: item.product.name,
          quantity: 0,
          revenue: 0,
          markdownQuantity: 0,
          markdownLoss: 0,
        };
        const quantity = item.quantity.toNumber();
        productEntry.quantity += quantity;
        productEntry.revenue += item.subtotal.toNumber();

        // What the markdown cost: the gap between the price it would have
        // gone for and what was actually taken. Null fullUnitPrice means it
        // sold at full price and contributes nothing. A line discounted by a
        // Promotion (promotionId set) is excluded here on purpose — that
        // money was spent buying foot traffic, not given away on stale
        // goods, and summing it into markdownLoss would corrupt the
        // overproduction signal this figure exists to give. See
        // PromotionsService.report() for where that money IS counted.
        const full = item.fullUnitPrice?.toNumber();
        if (full !== undefined && item.promotionId === null && item.loyaltyDiscount === null && !item.manualDiscount) {
          const loss = (full - item.unitPrice.toNumber()) * quantity;
          productEntry.markdownQuantity += quantity;
          productEntry.markdownLoss += loss;
          markdownQuantity += quantity;
          markdownLoss += loss;
          markdownRevenue += item.subtotal.toNumber();
          const markdownEntry = markdownMap.get(item.productId) ?? {
            productName: item.product.name,
            quantity: 0,
            revenue: 0,
            markdownLoss: 0,
          };
          markdownEntry.quantity += quantity;
          markdownEntry.revenue += item.subtotal.toNumber();
          markdownEntry.markdownLoss += loss;
          markdownMap.set(item.productId, markdownEntry);
        }
        byProductMap.set(item.productId, productEntry);
      }
    }

    const consignmentRevenue = round2(consignmentTotal);

    const byLocation = Array.from(byLocationMap.entries())
      .map(([locationId, v]) => ({ locationId, locationName: v.locationName, revenue: v.revenue, count: v.count }))
      .sort((a, b) => b.revenue - a.revenue);

    const byProduct = Array.from(byProductMap.entries())
      .map(([productId, v]) => ({
        productId,
        productName: v.productName,
        quantity: v.quantity,
        revenue: v.revenue,
        markdownQuantity: v.markdownQuantity,
        markdownLoss: Number(v.markdownLoss.toFixed(2)),
      }))
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 20);

    const markdownByProduct = Array.from(markdownMap.entries())
      .map(([productId, v]) => ({
        productId,
        productName: v.productName,
        quantity: Math.round(v.quantity * 1000) / 1000,
        revenue: round2(v.revenue),
        markdownLoss: round2(v.markdownLoss),
      }))
      .sort((a, b) => b.revenue - a.revenue);

    const supplierIds = [...new Set([...consignmentMap.values()].map((v) => v.supplierId))];
    const supplierName = new Map(
      supplierIds.length > 0
        ? (
            await this.prisma.supplier.findMany({
              where: { organizationId: user.organizationId, id: { in: supplierIds } },
              select: { id: true, name: true },
            })
          ).map((s) => [s.id, s.name])
        : [],
    );
    const consignmentByProduct = Array.from(consignmentMap.entries())
      .map(([productId, v]) => ({
        productId,
        productName: v.productName,
        supplierName: supplierName.get(v.supplierId) ?? null,
        quantity: Math.round(v.quantity * 1000) / 1000,
        revenue: round2(v.revenue),
      }))
      .sort((a, b) => b.revenue - a.revenue);

    return {
      from: from.toISOString(),
      to: to.toISOString(),
      totalRevenue,
      totalCount: ownCount,
      consignmentRevenue,
      turnover: round2(totalRevenue + consignmentRevenue),
      turnoverCount,
      markdownLoss: Number(markdownLoss.toFixed(2)),
      markdownQuantity,
      markdownRevenue: round2(markdownRevenue),
      byLocation,
      byProduct,
      markdownByProduct,
      consignmentByProduct,
    };
  }

  // Which products actually EARN, as opposed to which merely turn over.
  //
  // Cost comes from common/product-costs, the same resolution the P&L charges
  // as COGS — a margin computed from a second notion of cost would contradict
  // the P&L for the same period with no way to tell which was wrong.
  //
  // A product with no recipe and no purchase history is reported with
  // hasCostData=false and excluded from every total and from ABC ranking. It
  // is NOT costed at zero: zero cost reads as 100% margin and would flatter
  // the whole period. The revenue it did make is reported separately so the
  // owner can see how much of the picture the margin figure actually covers.
  async productProfitability(
    user: AuthenticatedUser,
    from: Date,
    to: Date,
    requestedLocationId?: string,
    directionId?: string,
  ): Promise<ProductProfitabilityDto> {
    const locationId = resolveLocationScope(user, requestedLocationId);
    // ТЗ §8.1 «разрез: направление» — a sale's direction is read from the sale
    // itself, by the same rule as «Прибыль по направлениям».
    const directionCtx = directionId ? await loadDirectionContext(this.prisma, user.organizationId) : null;

    const itemPages = inPages(
      (at) =>
        this.prisma.saleItem.findMany({
          where: {
            ...OWN_ITEMS,
            sale: {
              organizationId: user.organizationId,
              soldAt: { gte: from, lte: to },
              ...(locationId ? { locationId } : {}),
            },
          },
          select: {
            id: true,
            productId: true,
            quantity: true,
            unitPrice: true,
            fullUnitPrice: true,
            subtotal: true,
            unitCost: true,
            consignmentUnitCost: true,
            categoryIdSnapshot: true,
            promotionId: true,
            loyaltyDiscount: true,
            manualDiscount: true,
            product: { select: { name: true, categoryId: true } },
            sale: { select: { crmOrderId: true, customerId: true, locationId: true } },
          },
          ...at,
        }),
      { size: 3000 },
    );
    const [unitCosts, categories] = await Promise.all([
      resolveProductUnitCosts(this.prisma, user.organizationId),
      this.prisma.category.findMany({ where: { organizationId: user.organizationId }, select: { id: true, name: true, parentId: true } }),
    ]);
    // The product's group (top-level category) at the time of sale, for «по группам».
    const categoryById = new Map(categories.map((c) => [c.id, c]));
    const groupOf = (categoryId: string | null): string | null => {
      const c = categoryId ? categoryById.get(categoryId) : undefined;
      if (!c) return null;
      return (c.parentId ? categoryById.get(c.parentId)?.name : null) ?? c.name;
    };

    const acc = new Map<
      string,
      {
        categoryName: string | null;
        productName: string;
        quantity: number;
        revenue: number;
        cost: number;
        hasCostData: boolean;
        markdownQuantity: number;
        markdownLoss: number;
      }
    >();

    for await (const page of itemPages) for (const item of page) {
      if (directionCtx && directionIdOfSale(item.sale, directionCtx) !== directionId) continue;
      // Same source order as the P&L: the cost stamped at the sale, then
      // consignment terms, then today's cost only for lines that predate stamps.
      const unitCost = item.unitCost?.toNumber() ?? item.consignmentUnitCost?.toNumber() ?? unitCosts.get(item.productId);
      const entry = acc.get(item.productId) ?? {
        categoryName: groupOf(item.categoryIdSnapshot ?? item.product.categoryId),
        productName: item.product.name,
        quantity: 0,
        revenue: 0,
        cost: 0,
        hasCostData: unitCost !== undefined,
        markdownQuantity: 0,
        markdownLoss: 0,
      };
      const quantity = item.quantity.toNumber();
      entry.quantity += quantity;
      entry.revenue += item.subtotal.toNumber();
      if (unitCost !== undefined) entry.cost += unitCost * quantity;

      // Same promotionId exclusion as report() above — a coupon discount is
      // not a markdown, and must not be counted as one here either.
      const full = item.fullUnitPrice?.toNumber();
      if (full !== undefined && item.promotionId === null && item.loyaltyDiscount === null && !item.manualDiscount) {
        entry.markdownQuantity += quantity;
        entry.markdownLoss += (full - item.unitPrice.toNumber()) * quantity;
      }
      acc.set(item.productId, entry);
    }

    // Totals cover only products we can actually cost — see the note above.
    let totalRevenue = 0;
    let totalCost = 0;
    let revenueWithoutCostData = 0;
    let productsWithoutCostData = 0;
    for (const entry of acc.values()) {
      if (entry.hasCostData) {
        totalRevenue += entry.revenue;
        totalCost += entry.cost;
      } else {
        revenueWithoutCostData += entry.revenue;
        productsWithoutCostData += 1;
      }
    }
    const totalMargin = totalRevenue - totalCost;

    const rows: ProductProfitabilityRowDto[] = Array.from(acc.entries())
      .map(([productId, v]) => {
        const margin = v.hasCostData ? v.revenue - v.cost : 0;
        return {
          productId,
          productName: v.productName,
          categoryName: v.categoryName,
          quantity: v.quantity,
          revenue: round2(v.revenue),
          cost: round2(v.cost),
          margin: round2(margin),
          marginPercent: v.revenue > 0 && v.hasCostData ? round2((margin / v.revenue) * 100) : null,
          markupPercent: v.cost > 0 && v.hasCostData ? round2((margin / v.cost) * 100) : null,
          revenueShare: totalRevenue > 0 && v.hasCostData ? round2((v.revenue / totalRevenue) * 100) : 0,
          // Share of margin is meaningless when the period lost money overall:
          // dividing by a negative total flips every sign and would label the
          // worst product the biggest contributor.
          marginShare: totalMargin > 0 && v.hasCostData ? round2((margin / totalMargin) * 100) : 0,
          abcClass: null,
          hasCostData: v.hasCostData,
          markdownQuantity: v.markdownQuantity,
          markdownLoss: round2(v.markdownLoss),
        };
      })
      // Ranked by margin, not revenue — putting the biggest earner first is
      // the entire point, and revenue order is what hides a high-turnover,
      // thin-margin product at the top.
      .sort((a, b) => b.margin - a.margin);

    // ABC by cumulative share of margin: A covers the first 80% of the money
    // earned, B the next 15%, C the rest. Only costable, profitable products
    // are ranked — a loss-making line has no share of the money earned, and
    // padding class C with it would move the 80/95 boundaries for everyone
    // above it.
    //
    // Classified on the cumulative share BEFORE this product, so the product
    // that carries the total past 80% is itself still an A. Testing the total
    // after adding it instead is the classic off-by-one here, and on a small
    // catalogue it is not subtle: with two profitable products the second was
    // landing in class C while earning 39% of the money.
    if (totalMargin > 0) {
      let cumulative = 0;
      for (const row of rows) {
        if (!row.hasCostData || row.margin <= 0) continue;
        row.abcClass = cumulative < 80 ? "A" : cumulative < 95 ? "B" : "C";
        cumulative += (row.margin / totalMargin) * 100;
      }
    }

    return {
      from: from.toISOString(),
      to: to.toISOString(),
      totalRevenue: round2(totalRevenue),
      totalCost: round2(totalCost),
      totalMargin: round2(totalMargin),
      totalMarginPercent: totalRevenue > 0 ? round2((totalMargin / totalRevenue) * 100) : null,
      revenueWithoutCostData: round2(revenueWithoutCostData),
      productsWithoutCostData,
      rows,
    };
  }

  // Average sales volume by product and by customer — "how much of this do
  // we sell, and to whom" for production/demand planning. Deliberately
  // reuses the same Sale/SaleItem rows report() reads (a Sale row IS a
  // completed transaction regardless of amountPaid — see the schema
  // comment on Sale.amountPaid), so payment status never moves this number.
  async demandAnalysis(
    user: AuthenticatedUser,
    from: Date,
    to: Date,
    opts: { locationId?: string; customerId?: string; categoryId?: string; productId?: string },
  ): Promise<SalesDemandAnalysisDto> {
    const locationId = resolveLocationScope(user, opts.locationId);

    if (opts.customerId) {
      const customer = await this.prisma.customer.findFirst({
        where: { id: opts.customerId, organizationId: user.organizationId },
      });
      if (!customer) {
        throw new NotFoundException("Клиент не найден");
      }
    }
    if (opts.productId) {
      const product = await this.prisma.product.findFirst({
        where: { id: opts.productId, organizationId: user.organizationId },
      });
      if (!product) {
        throw new NotFoundException("Товар не найден");
      }
    }
    // Filtering by a category means that category and everything below it.
    let categoryIds: Set<string> | null = null;
    if (opts.categoryId) {
      const category = await this.prisma.category.findFirst({
        where: { id: opts.categoryId, organizationId: user.organizationId },
      });
      if (!category) {
        throw new NotFoundException("Категория не найдена");
      }
      const children = await this.prisma.category.findMany({
        where: { organizationId: user.organizationId, parentId: category.id },
        select: { id: true },
      });
      categoryIds = new Set([category.id, ...children.map((c) => c.id)]);
    }

    const salePages = inPages((at) =>
      this.prisma.sale.findMany({
        where: {
          organizationId: user.organizationId,
          soldAt: { gte: from, lte: to },
          ...(locationId ? { locationId } : {}),
          ...(opts.customerId ? { customerId: opts.customerId } : {}),
        },
        select: {
          id: true,
          customerId: true,
          customer: { select: { name: true } },
          items: {
            select: {
              productId: true,
              quantity: true,
              subtotal: true,
              categoryIdSnapshot: true,
              consignmentSupplierId: true,
              product: { select: { name: true, categoryId: true } },
            },
          },
        },
        ...at,
      }),
    );

    type Agg = { quantity: number; revenue: number; saleIds: Set<string> };
    const byProductAgg = new Map<string, Agg & { productName: string }>();
    // Keyed by customerId, or RETAIL_KEY for walk-in sales with no linked
    // Customer — kept in the same breakdown so summary.quantity always
    // reconciles with the sum of byCustomer rows.
    const RETAIL_KEY = "__retail__";
    const byCustomerAgg = new Map<string, Agg & { customerName: string }>();
    let totalQuantity = 0;
    let totalRevenue = 0;
    // Distinct sales with at least one item matching the product/category
    // filter — never a sum of per-product sale counts, which would count a
    // multi-item order more than once.
    const overallSaleIds = new Set<string>();

    for await (const page of salePages) for (const sale of page) {
      const customerKey = sale.customerId ?? RETAIL_KEY;
      const customerName = sale.customer?.name ?? "Розница";

      for (const item of sale.items) {
        if (item.consignmentSupplierId) continue;
        if (opts.productId && item.productId !== opts.productId) continue;
        // The category the line had WHEN IT WAS SOLD; only sales that predate
        // that snapshot (null) fall back to the product's current category.
        if (categoryIds) {
          const lineCategoryId = item.categoryIdSnapshot ?? item.product.categoryId;
          if (!lineCategoryId || !categoryIds.has(lineCategoryId)) continue;
        }

        const quantity = item.quantity.toNumber();
        const revenue = item.subtotal.toNumber();

        totalQuantity += quantity;
        totalRevenue += revenue;
        overallSaleIds.add(sale.id);

        const productEntry = byProductAgg.get(item.productId) ?? {
          quantity: 0,
          revenue: 0,
          saleIds: new Set<string>(),
          productName: item.product.name,
        };
        productEntry.quantity += quantity;
        productEntry.revenue += revenue;
        productEntry.saleIds.add(sale.id);
        byProductAgg.set(item.productId, productEntry);

        const customerEntry = byCustomerAgg.get(customerKey) ?? {
          quantity: 0,
          revenue: 0,
          saleIds: new Set<string>(),
          customerName,
        };
        customerEntry.quantity += quantity;
        customerEntry.revenue += revenue;
        customerEntry.saleIds.add(sale.id);
        byCustomerAgg.set(customerKey, customerEntry);
      }
    }

    const completedDays = this.completedDaysInPeriod(from, to);
    const avgPerDay = (quantity: number) => (completedDays > 0 ? quantity / completedDays : null);
    const avgPerSale = (quantity: number, count: number) => (count > 0 ? quantity / count : null);

    const byProduct: SalesDemandByProductRowDto[] = Array.from(byProductAgg.entries())
      .map(([productId, v]) => ({
        productId,
        productName: v.productName,
        quantity: v.quantity,
        salesCount: v.saleIds.size,
        avgPerDay: avgPerDay(v.quantity),
        avgPerSale: avgPerSale(v.quantity, v.saleIds.size),
        revenue: v.revenue,
      }))
      .sort((a, b) => b.quantity - a.quantity);

    const byCustomer: SalesDemandByCustomerRowDto[] = Array.from(byCustomerAgg.entries())
      .map(([key, v]) => ({
        customerId: key === RETAIL_KEY ? null : key,
        customerName: v.customerName,
        quantity: v.quantity,
        salesCount: v.saleIds.size,
        avgPerDay: avgPerDay(v.quantity),
        avgPerSale: avgPerSale(v.quantity, v.saleIds.size),
        revenue: v.revenue,
      }))
      .sort((a, b) => b.quantity - a.quantity);

    const overallSalesCount = overallSaleIds.size;
    const summary: SalesDemandSummaryDto = {
      quantity: totalQuantity,
      salesCount: overallSalesCount,
      revenue: totalRevenue,
      avgPerDay: avgPerDay(totalQuantity),
      avgPerSale: avgPerSale(totalQuantity, overallSalesCount),
      avgRevenuePerDay: avgPerDay(totalRevenue),
    };

    return {
      from: from.toISOString(),
      to: to.toISOString(),
      completedDays,
      summary,
      byProduct,
      byCustomer,
    };
  }

  // A day counts toward the average only once it's fully over. If the
  // period's last calendar day is today, it's excluded from the
  // denominator (its quantity still counts in the totals above) so an
  // in-progress day never silently drags the average down. A period that
  // doesn't reach today is unaffected — no exclusion applied.
  private completedDaysInPeriod(from: Date, to: Date): number {
    const dateOnly = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
    const fromDate = dateOnly(from);
    const toDate = dateOnly(to);
    const totalDays = Math.floor((toDate.getTime() - fromDate.getTime()) / 86_400_000) + 1;
    const includesToday = toDate.getTime() === dateOnly(new Date()).getTime();
    return Math.max(0, includesToday ? totalDays - 1 : totalDays);
  }

  // Day-by-day volume shipped to ONE customer, for the sales-dynamics chart.
  //
  // This answers "сколько нашей продукции мы отгрузили клиенту" — it is not,
  // and cannot be, what that customer then resold to their own end buyers:
  // ArAmir OS has no visibility into a customer's own till. A Sale carries
  // both `locationId` (our point that shipped it) and `customerId` (who
  // received it), and only the latter is filtered on here.
  //
  // Money figures are shipped value (Σ SaleItem.subtotal, the same basis
  // demandAnalysis uses), NOT cash collected — an unpaid order still counts
  // the day it left us. Cash actually received lives in CashMovement.
  async customerTrend(
    user: AuthenticatedUser,
    customerId: string,
    from: Date,
    to: Date,
    opts: { locationId?: string } = {},
  ): Promise<SalesCustomerTrendDto> {
    const locationId = resolveLocationScope(user, opts.locationId);

    const customer = await this.prisma.customer.findFirst({
      where: { id: customerId, organizationId: user.organizationId },
    });
    if (!customer) {
      throw new NotFoundException("Клиент не найден");
    }

    const previous = previousRangeOf({ from, to });

    // Both windows in one round trip — they're aggregated separately below.
    const sales = await this.prisma.sale.findMany({
      where: {
        organizationId: user.organizationId,
        customerId,
        soldAt: { gte: previous.from, lte: to },
        ...(locationId ? { locationId } : {}),
      },
      include: { items: { include: { product: true } } },
    });

    const units = new Set<Unit>();
    let previousQuantity = 0;
    let previousRevenue = 0;

    // Keyed by Almaty calendar date, so a 01:00 delivery belongs to the day
    // the owner would call it — not to the previous UTC day the server is in.
    const byDate = new Map<string, { quantity: number; revenue: number; saleIds: Set<string> }>();

    for (const sale of sales) {
      const isCurrent = sale.soldAt >= from;
      const dateKey = isCurrent ? this.zonedDateKey(sale.soldAt) : null;

      for (const item of sale.items) {
        if (item.consignmentSupplierId) continue;
        const quantity = item.quantity.toNumber();
        const revenue = item.subtotal.toNumber();

        if (!isCurrent) {
          previousQuantity += quantity;
          previousRevenue += revenue;
          continue;
        }

        units.add(item.product.unit as Unit);
        const entry = byDate.get(dateKey!) ?? { quantity: 0, revenue: 0, saleIds: new Set<string>() };
        entry.quantity += quantity;
        entry.revenue += revenue;
        entry.saleIds.add(sale.id);
        byDate.set(dateKey!, entry);
      }
    }

    // Every day in the range gets a point, including the empty ones: a gap in
    // the line would read as "нет данных" when it means "не отгружали".
    const points: SalesCustomerTrendPointDto[] = this.zonedDateKeysBetween(from, to).map((date) => {
      const entry = byDate.get(date);
      return {
        date,
        quantity: entry?.quantity ?? 0,
        revenue: entry?.revenue ?? 0,
        salesCount: entry?.saleIds.size ?? 0,
      };
    });

    const totalQuantity = points.reduce((sum, p) => sum + p.quantity, 0);
    const totalRevenue = points.reduce((sum, p) => sum + p.revenue, 0);
    const salesCount = points.reduce((sum, p) => sum + p.salesCount, 0);

    // Only days that actually had a shipment compete for best/worst — with
    // the zero-filled days in the running, "худший день" would almost always
    // be some idle day at 0, which the chart already shows anyway.
    const activeDays = points.filter((p) => p.salesCount > 0);
    const sortedByQuantity = [...activeDays].sort((a, b) => a.quantity - b.quantity);
    const extreme = (p?: SalesCustomerTrendPointDto) =>
      p ? { date: p.date, quantity: p.quantity, revenue: p.revenue } : null;

    // Same "today doesn't count yet" rule as demandAnalysis, so the two cards
    // on this tab can't disagree about what an average day is.
    const todayKey = this.zonedDateKey(new Date());
    const completedDays = points.filter((p) => p.date !== todayKey).length;
    const perDay = (total: number) => (completedDays > 0 ? total / completedDays : null);

    return {
      customerId,
      customerName: customer.name,
      from: from.toISOString(),
      to: to.toISOString(),
      timeZone: REPORTING_TIME_ZONE,
      points,
      totalQuantity,
      totalRevenue,
      salesCount,
      completedDays,
      avgQuantityPerDay: perDay(totalQuantity),
      avgRevenuePerDay: perDay(totalRevenue),
      bestDay: extreme(sortedByQuantity[sortedByQuantity.length - 1]),
      worstDay: extreme(sortedByQuantity[0]),
      units: Array.from(units),
      previous: {
        from: previous.from.toISOString(),
        to: previous.to.toISOString(),
        quantity: previousQuantity,
        revenue: previousRevenue,
        quantityDeltaPct: deltaPct(totalQuantity, previousQuantity),
        revenueDeltaPct: deltaPct(totalRevenue, previousRevenue),
      },
    };
  }

  // Revenue over time for the whole business, and the two shapes hiding
  // inside it: which hours of the day and which days of the week the money
  // arrives. For a bakery those two are production decisions — when to bake
  // and how much, and which day needs a second pair of hands.
  //
  // customerTrend() answers the same "when" question for ONE named customer's
  // orders. This one is deliberately separate rather than a parameter on it:
  // that report is gated on customer access and reports quantities of goods
  // shipped, this one is the till's own takings and is open to anyone who can
  // already see the sales list.
  async dynamics(
    user: AuthenticatedUser,
    from: Date,
    to: Date,
    requestedLocationId?: string,
  ): Promise<SalesDynamicsDto> {
    const locationId = resolveLocationScope(user, requestedLocationId);
    const previous = previousRangeOf({ from, to });

    const where = (range: { from: Date; to: Date }) => ({
      organizationId: user.organizationId,
      soldAt: { gte: range.from, lte: range.to },
      ...(locationId ? { locationId } : {}),
    });

    const [sales, previousSales] = await Promise.all([
      this.prisma.sale.findMany({
        where: where({ from, to }),
        select: { soldAt: true, totalAmount: true, consignmentAmount: true },
      }),
      this.prisma.sale.findMany({
        where: where(previous),
        select: { totalAmount: true, consignmentAmount: true },
      }),
    ]);
    // A sale made only of consignment goods is not our trade at all.
    const ownSales = sales.filter((s) => ownAmount(s) > 0);

    const byDate = new Map<string, { revenue: number; salesCount: number }>();
    const byHour = new Map<number, { revenue: number; salesCount: number }>();
    const byWeekday = new Map<number, { revenue: number; salesCount: number }>();
    let totalRevenue = 0;

    for (const sale of ownSales) {
      const revenue = ownAmount(sale);
      totalRevenue += revenue;

      const dateKey = this.zonedDateKey(sale.soldAt);
      const dateEntry = byDate.get(dateKey) ?? { revenue: 0, salesCount: 0 };
      dateEntry.revenue += revenue;
      dateEntry.salesCount += 1;
      byDate.set(dateKey, dateEntry);

      const hour = this.zonedHour(sale.soldAt);
      const hourEntry = byHour.get(hour) ?? { revenue: 0, salesCount: 0 };
      hourEntry.revenue += revenue;
      hourEntry.salesCount += 1;
      byHour.set(hour, hourEntry);

      const weekday = isoWeekday(dateKey);
      const weekdayEntry = byWeekday.get(weekday) ?? { revenue: 0, salesCount: 0 };
      weekdayEntry.revenue += revenue;
      weekdayEntry.salesCount += 1;
      byWeekday.set(weekday, weekdayEntry);
    }

    const dateKeys = this.zonedDateKeysBetween(from, to);
    const points: SalesDynamicsPointDto[] = dateKeys.map((date) => {
      const entry = byDate.get(date);
      const revenue = round2(entry?.revenue ?? 0);
      const salesCount = entry?.salesCount ?? 0;
      return {
        date,
        revenue,
        salesCount,
        averageTicket: salesCount > 0 ? round2(revenue / salesCount) : null,
      };
    });

    // How many times each weekday actually fell in the period. Without this a
    // month with five Mondays makes Monday look like the best day purely
    // because there was more of it.
    const weekdayOccurrences = new Map<number, number>();
    for (const key of dateKeys) {
      const weekday = isoWeekday(key);
      weekdayOccurrences.set(weekday, (weekdayOccurrences.get(weekday) ?? 0) + 1);
    }

    // Same "today doesn't count yet" rule as demandAnalysis and customerTrend,
    // so no two reports can disagree about what an average day is.
    const todayKey = this.zonedDateKey(new Date());
    const completedDays = points.filter((p) => p.date !== todayKey).length;

    const withSales = points.filter((p) => p.salesCount > 0);
    const sortedByRevenue = [...withSales].sort((a, b) => a.revenue - b.revenue);

    const previousRevenue = previousSales.reduce((sum, s) => sum + ownAmount(s), 0);

    return {
      from: from.toISOString(),
      to: to.toISOString(),
      timeZone: REPORTING_TIME_ZONE,
      points,
      totalRevenue: round2(totalRevenue),
      totalSalesCount: ownSales.length,
      averageTicket: ownSales.length > 0 ? round2(totalRevenue / ownSales.length) : null,
      completedDays,
      averageRevenuePerDay: completedDays > 0 ? round2(totalRevenue / completedDays) : null,
      // Best/worst over days that actually had sales: a closed day is not the
      // worst trading day, it is not a trading day.
      bestDay: sortedByRevenue[sortedByRevenue.length - 1] ?? null,
      worstDay: sortedByRevenue[0] ?? null,
      byHour: Array.from({ length: 24 }, (_, hour) => {
        const entry = byHour.get(hour);
        return { hour, revenue: round2(entry?.revenue ?? 0), salesCount: entry?.salesCount ?? 0 };
      }),
      byWeekday: Array.from({ length: 7 }, (_, i) => {
        const weekday = i + 1;
        const entry = byWeekday.get(weekday);
        const revenue = round2(entry?.revenue ?? 0);
        const occurrences = weekdayOccurrences.get(weekday) ?? 0;
        return {
          weekday,
          revenue,
          salesCount: entry?.salesCount ?? 0,
          occurrences,
          averageRevenue: occurrences > 0 ? round2(revenue / occurrences) : null,
        };
      }),
      previous: {
        from: previous.from.toISOString(),
        to: previous.to.toISOString(),
        revenue: round2(previousRevenue),
        salesCount: previousSales.filter((x) => ownAmount(x) > 0).length,
        revenueDeltaPct: deltaPct(totalRevenue, previousRevenue),
        salesCountDeltaPct: deltaPct(ownSales.length, previousSales.filter((x) => ownAmount(x) > 0).length),
      },
    };
  }

  // Hour of the day on a wall clock in REPORTING_TIME_ZONE. hourCycle h23 so
  // midnight is 0 and not 24 — the default for ru/en-CA formats it as "24",
  // which would land outside the 0–23 buckets entirely.
  private zonedHour(date: Date): number {
    return Number(zonedHourFormat.format(date));
  }

  // "YYYY-MM-DD" as it reads on a wall clock in REPORTING_TIME_ZONE. en-CA
  // formats as ISO, and Intl resolves the zone's real offset rather than
  // hardcoding +5, so this stays correct if the rules ever change.
  private zonedDateKey(date: Date): string {
    return zonedDayFormat.format(date);
  }

  // Inclusive list of calendar dates between two instants. Stepping happens in
  // UTC on plain calendar dates (never on the zoned instants), so a day can be
  // neither skipped nor repeated around an offset change.
  private zonedDateKeysBetween(from: Date, to: Date): string[] {
    const parse = (key: string) => {
      const [y, m, d] = key.split("-").map(Number);
      return Date.UTC(y, m - 1, d);
    };
    const endMs = parse(this.zonedDateKey(to));
    const keys: string[] = [];
    for (let ms = parse(this.zonedDateKey(from)); ms <= endMs; ms += 86_400_000) {
      keys.push(new Date(ms).toISOString().slice(0, 10));
    }
    return keys;
  }

  async findOne(user: AuthenticatedUser, saleId: string): Promise<SaleDetailDto> {
    const sale = await this.prisma.sale.findFirst({
      where: { id: saleId, organizationId: user.organizationId },
      include: SALE_DETAIL_INCLUDE,
    });
    if (!sale) {
      throw new NotFoundException("Продажа не найдена");
    }
    resolveLocationScope(user, sale.locationId);
    const dto = this.toSaleDetailDto(sale);
    // ТЗ §5.3: the cost stamped on each line, so the check shows its margin — for finance roles only.
    if (FINANCE_VIEW_ROLES.includes(user.role)) {
      const stamp = new Map(sale.items.map((i) => [i.id, i.unitCost?.toNumber() ?? null]));
      const consignment = new Set(sale.items.filter((i) => i.consignmentSupplierId).map((i) => i.id));
      dto.items = dto.items.map((i) => ({ ...i, unitCost: consignment.has(i.id) ? null : (stamp.get(i.id) ?? null) }));
    }
    return dto;
  }

  async create(user: AuthenticatedUser, dto: CreateSaleDto): Promise<SaleDetailDto> {
    assertPersonalTill(user);
    const locationId = requireLocationScope(user, dto.locationId);

    if (dto.customerId) {
      const customer = await this.prisma.customer.findFirst({
        where: { id: dto.customerId, organizationId: user.organizationId },
      });
      if (!customer) {
        throw new NotFoundException("Клиент не найден");
      }
    }

    const productIds = dto.items.map((i) => i.productId);
    await assertConsignmentAt(this.prisma, user.organizationId, locationId, productIds);
    // «Произвольная сумма» was removed everywhere (owner, 24.11.2026): an amount with no product behind it cannot be
    // checked against the shelf. The old row stays in history, it is never sold again — by any role.
    if (await this.prisma.product.count({ where: { id: { in: productIds }, organizationId: user.organizationId, isOpenPrice: true } })) {
      throw new BadRequestException("«Произвольная сумма» отключена — пробейте товар из каталога");
    }

    // «Заказ торта» (owner, 02.12.2026): a custom cake taken at the till is paid in full on its own check, at the
    // price agreed with the customer — the order is created with the sale, below. The «Торт на заказ» line is
    // never on a check without its order, and a check with a new order holds that one line only.
    const customOrderProductId =
      (await this.prisma.product.findFirst({ where: { id: { in: productIds }, organizationId: user.organizationId, isCustomOrder: true }, select: { id: true } }))?.id ?? null;
    const customOrder = dto.customOrder ? checkTillCustomOrder(dto, customOrderProductId) : null;
    if (customOrderProductId && !customOrder) {
      throw new BadRequestException("«Торт на заказ» пробивается только через «Заказ торта» на кассе");
    }

    if (TILL_ROLES.includes(user.role)) {
      // Till shifts are off the till (owner, 23.12.2026: two or three cashiers and the baristas share one till), so a
      // sale never waits for an open shift; `assertTillShiftOpen` stays for when they come back.
      // The order's own price was checked above; every other line must be the point's.
      await this.assertTillPrices(user.organizationId, locationId, dto.items.filter((i) => i.productId !== customOrderProductId));
    }

    // --- Promotion coupon, when one was applied at the till --------------
    //
    // Resolved and validated BEFORE `items` is built, because the coupon's
    // own category rules decide the price on matching lines — unlike an
    // ordinary markdown, the client's unitPrice for those lines is not
    // trusted, precisely so a coupon's discount can never be forged from the
    // till. The coupon itself is only CLAIMED later, inside the sale's own
    // transaction (see below): a sale that fails for an unrelated reason
    // must not burn a paper coupon that cannot be reissued mid-pilot.
    const couponCode = dto.couponCode?.trim();
    let couponId: string | null = null;
    let promotionId: string | null = null;
    let discountRuleByCategory: Map<string, number> | null = null;
    if (couponCode) {
      const { coupon, promotion } = await this.promotionsService.resolveActiveCoupon(
        user.organizationId,
        locationId,
        couponCode,
      );
      couponId = coupon.id;
      promotionId = promotion.id;
      discountRuleByCategory = new Map(promotion.rules.map((r) => [r.categoryId, r.discountPercent]));
    }

    // Category + this location's own price per product — only fetched when a
    // coupon is actually in play, so an ordinary sale pays nothing extra.
    let categoryByProduct: Map<string, string | null> | null = null;
    let parentByCategory = new Map<string, string | null>();
    let priceByProduct: Map<string, number> | null = null;
    if (discountRuleByCategory) {
      const [products, overrides] = await Promise.all([
        this.prisma.product.findMany({
          where: { id: { in: productIds }, organizationId: user.organizationId },
        }),
        priceListLocationId(this.prisma, user.organizationId, locationId).then((source) =>
          this.prisma.productLocationPrice.findMany({
            where: { organizationId: user.organizationId, locationId: source, productId: { in: productIds } },
          }),
        ),
      ]);
      categoryByProduct = new Map(products.map((p) => [p.id, p.categoryId]));
      // A coupon rule on a category also covers the subcategories under it.
      const categoryIds = [...new Set(products.map((p) => p.categoryId).filter((id): id is string => !!id))];
      parentByCategory = new Map(
        (await this.prisma.category.findMany({ where: { id: { in: categoryIds } }, select: { id: true, parentId: true } })).map((c) => [c.id, c.parentId]),
      );
      const overrideByProduct = new Map(overrides.map((o) => [o.productId, o.price.toNumber()]));
      priceByProduct = new Map(products.map((p) => [p.id, overrideByProduct.get(p.id) ?? p.price.toNumber()]));
    }

    let promotionDiscountTotal = 0;
    const items: {
      productId: string;
      quantity: number;
      unitPrice: number;
      fullUnitPrice: number | null;
      subtotal: number;
      promotionId: string | null;
      loyaltyDiscount: number | null;
      manualDiscount?: number | null;
    }[] = dto.items.map((item) => {
      // A markdown that did not lower the price is not a markdown. Letting
      // one through would put a negative "loss" into the report and quietly
      // inflate the markdown figures the owner is meant to steer by.
      if (item.fullUnitPrice !== undefined && item.fullUnitPrice <= item.unitPrice) {
        throw new BadRequestException("Цена до скидки должна быть выше цены продажи");
      }

      let unitPrice = item.unitPrice;
      let fullUnitPrice = item.fullUnitPrice ?? null;
      let lineItemPromotionId: string | null = null;
      // A line the cashier already marked down by hand (fullUnitPrice sent
      // by the client) keeps that discount as-is — the two mechanisms never
      // stack, and an explicit staff choice on the till wins over the
      // coupon's own rule for that one line.
      if (discountRuleByCategory && categoryByProduct && priceByProduct && item.fullUnitPrice === undefined) {
        const categoryId = categoryByProduct.get(item.productId);
        const percent = resolveCategoryRule(discountRuleByCategory, categoryId, (id) => parentByCategory.get(id));
        if (percent !== undefined) {
          const full = priceByProduct.get(item.productId) ?? item.unitPrice;
          unitPrice = applyDiscountPercent(full, percent);
          fullUnitPrice = full;
          lineItemPromotionId = promotionId;
          promotionDiscountTotal += (full - unitPrice) * item.quantity;
        }
      }

      return {
        productId: item.productId,
        quantity: item.quantity,
        unitPrice,
        fullUnitPrice,
        subtotal: item.quantity * unitPrice,
        promotionId: lineItemPromotionId,
        loyaltyDiscount: null,
      };
    });

    // A coupon that matched nothing in the cart is not a used coupon — reject
    // before the coupon is ever claimed or a receipt punched, so nothing is
    // spent on a sale the coupon did not actually discount.
    if (couponCode && promotionDiscountTotal === 0) {
      throw new BadRequestException("В чеке нет товаров, к которым применяется эта акция — купон не использован");
    }

    // --- Loyalty points, when a member was attached at the till -----------
    //
    // Paying with points is a DISCOUNT («способ Б»): it lowers the price of the
    // lines it pays for, like a coupon, so revenue, the P&L discounts line,
    // returns and the fiscal receipt need no special case. Only our own goods
    // at their normal price take points (never a markdown, a coupon line or
    // goods «под реализацию»). The balance is checked again inside the
    // transaction, under a lock on the member.
    // A cake order this sale pays for (a prepayment or the rest): the sale
    // then counts in the «Заказы» business direction.
    if (dto.crmOrderId) {
      const order = await this.prisma.crmOrder.findFirst({
        where: { id: dto.crmOrderId, organizationId: user.organizationId },
        select: { stage: true },
      });
      if (!order) throw new BadRequestException("Заказ не найден");
      if (order.stage === "CANCELLED") throw new BadRequestException("Заказ отменён — оплату по нему принять нельзя");
    }

    // --- A discount on the whole check given at the till (ТЗ §5.4) ---------
    //
    // A percent or a sum, given by a senior cashier / manager, or by a cashier with a
    // senior cashier's PIN. Spread over our own goods at their normal price as a lower
    // unit price, like a coupon — so revenue, the P&L discounts line, returns and the
    // fiscal receipt need no special case. Never stacked with a coupon or points.
    let manualDiscount: { amount: number; approver: { id: string; fullName: string } } | null = null;
    if (dto.manualDiscount) {
      const { percent, amount } = dto.manualDiscount;
      if ((percent === undefined) === (amount === undefined)) throw new BadRequestException("Скидка — процент или сумма");
      if (percent !== undefined && !(percent > 0 && percent <= 100)) throw new BadRequestException("Процент скидки — от 0 до 100");
      if (amount !== undefined && !(amount > 0)) throw new BadRequestException("Сумма скидки должна быть больше нуля");
      if (couponCode || dto.loyaltyPointsToRedeem) throw new BadRequestException("Скидка на чек не совмещается с купоном и оплатой баллами");
      const approver = await resolveTillApproval(this.prisma, user, "DISCOUNT", dto.approvalToken);
      const flags = await this.prisma.product.findMany({
        where: { id: { in: productIds }, organizationId: user.organizationId },
        select: { id: true, consignmentSupplierId: true },
      });
      const consignment = new Map(flags.map((p) => [p.id, p.consignmentSupplierId !== null]));
      const cart = items.map((i) => ({ ...i, consignment: consignment.get(i.productId) ?? false }));
      const base = cart.filter(isCheckDiscountableLine).reduce((sum, l) => sum + l.subtotal, 0);
      const target = manualDiscountTarget(round2(base), dto.manualDiscount);
      if (target <= 0) throw new BadRequestException("В чеке нет товаров, на которые можно дать скидку");
      const spread = distributePointsDiscount(cart, target, isCheckDiscountableLine);
      for (const line of spread.lines) {
        items[line.index] = { ...items[line.index], unitPrice: line.unitPrice, fullUnitPrice: line.fullUnitPrice, subtotal: line.subtotal, manualDiscount: line.discount };
      }
      manualDiscount = { amount: spread.total, approver };
    }

    let loyalty: (PreparedSaleLoyalty & { redeem: number; consignmentById: Map<string, boolean> }) | null = null;
    if (dto.loyaltyMemberId) {
      const prepared = await this.loyaltyPoints.prepareSale(user.organizationId, dto.loyaltyMemberId);
      const flags = await this.prisma.product.findMany({
        where: { id: { in: productIds }, organizationId: user.organizationId },
        select: { id: true, consignmentSupplierId: true, loyaltyExcluded: true },
      });
      const excluded = new Set(flags.filter((p) => p.loyaltyExcluded).map((p) => p.id));
      const consignmentById = new Map(flags.map((p) => [p.id, p.consignmentSupplierId !== null]));
      loyalty = { ...prepared, redeem: 0, consignmentById };
      const requested = dto.loyaltyPointsToRedeem ?? 0;
      if (requested > 0) {
        const cart = items.map((i) => ({ ...i, consignment: consignmentById.get(i.productId) ?? false, pointsExcluded: excluded.has(i.productId) }));
        const cap = loyaltyRedeemCap(cart, prepared.redeemPercent, prepared.available);
        if (requested > cap + 1e-9) {
          throw new BadRequestException(
            `Баллами можно оплатить не больше ${cap} ₸: до ${prepared.redeemPercent}% стоимости товаров, которые оплачиваются баллами, и не больше, чем на счёте (${prepared.available})`,
          );
        }
        const discount = distributePointsDiscount(cart, requested);
        for (const line of discount.lines) {
          items[line.index] = {
            ...items[line.index],
            unitPrice: line.unitPrice,
            fullUnitPrice: line.fullUnitPrice,
            subtotal: line.subtotal,
            loyaltyDiscount: line.discount,
          };
        }
        loyalty.redeem = discount.total;
      }
    } else if (dto.loyaltyPointsToRedeem) {
      throw new BadRequestException("Чтобы оплатить баллами, укажите клиента программы");
    }
    const totalAmount = items.reduce((sum, i) => sum + i.subtotal, 0);

    // Walk-in retail sales are always settled immediately. Only a sale tied
    // to a customer account can be placed on credit (partially or fully).
    const amountPaid = dto.customerId ? Math.min(dto.amountPaid ?? 0, totalAmount) : totalAmount;
    // When the unpaid part of a sale on credit is due: as stated, else the
    // customer's deferral. Settled sales carry none.
    const paymentDueAt = dto.customerId && totalAmount - amountPaid > 0.004
      ? await dueDateFor(this.prisma, user.organizationId, { customerId: dto.customerId }, dto.paymentDueDate)
      : null;

    // Gift certificates pay first; what is left is paid like any other check. Read here, spent only
    // inside the sale's own transaction.
    const certificates = dto.certificateCodes?.length
      ? await planCertificates(this.prisma, user.organizationId, dto.certificateCodes, totalAmount)
      : null;
    if (certificates && dto.customerId) {
      throw new BadRequestException("Сертификатом оплачивают розничный чек, а не продажу оптовому клиенту");
    }
    if ([dto.paymentMethod, ...(dto.payments ?? []).map((p) => p.method)].includes(PaymentMethod.CERTIFICATE)) {
      throw new BadRequestException("Чтобы оплатить сертификатом, отсканируйте его");
    }
    const leftToPay = certificates ? round2(amountPaid - certificates.covered) : amountPaid;
    if (certificates && leftToPay <= 0 && (dto.payments || dto.terminalPayment)) {
      throw new BadRequestException("Сертификат покрывает весь чек — доплата не нужна");
    }

    // A split payment ("2 000 картой, остальное наличными"). Validated here,
    // before anything is written or any receipt is punched.
    const rest = dto.payments ?? null;
    if (rest) {
      if (rest.some((p) => p.method === PaymentMethod.MIXED)) {
        throw new BadRequestException("«Смешанная» не может быть способом отдельного платежа");
      }
      const paidBySplit = rest.reduce((sum, p) => sum + p.amount, 0);
      // Compared in whole тиын to keep floating-point noise (0.1 + 0.2) from
      // rejecting a split that is in fact exact.
      if (Math.round(paidBySplit * 100) !== Math.round(leftToPay * 100)) {
        throw new BadRequestException(
          `Сумма частей оплаты (${paidBySplit}) не совпадает с суммой к оплате (${leftToPay})`,
        );
      }
    }

    // MIXED describes the sale as a whole; the parts live in SalePayment.
    const single = dto.paymentMethod ?? PaymentMethod.CASH;
    if (certificates && !rest && leftToPay > 0 && single === PaymentMethod.MIXED) {
      throw new BadRequestException("Укажите, чем доплатили остаток чека");
    }
    const split =
      certificates && leftToPay > 0
        ? [{ method: PaymentMethod.CERTIFICATE, amount: certificates.covered }, ...(rest ?? [{ method: single, amount: leftToPay }])]
        : rest;
    const paymentMethod = split ? PaymentMethod.MIXED : certificates ? PaymentMethod.CERTIFICATE : single;

    // --- Fiscalisation, when switched on ---------------------------------
    //
    // The receipt is punched BEFORE anything is written. The alternative —
    // record the sale, then fiscalise — would mean a Sale row can exist that
    // isn't a real sale yet, and every revenue query in the app would have to
    // learn to exclude it. This way the rule stays simple: a Sale in the
    // database is a completed sale, always.
    //
    // The cost is a narrow window where a receipt is punched but the sale
    // then fails to record. That leaves a registered receipt with no saleId,
    // which needsAttention() surfaces on purpose rather than hiding.
    const soldAt = new Date();
    if (certificates && this.fiscalSettings.isEnabled()) {
      throw new BadRequestException("Оплата сертификатом через фискальную кассу ещё не настроена");
    }
    // The sandbox («Песочница») never reaches the real cash register.
    const receipt = this.fiscalSettings.isEnabled() && !(await isDemoOrganization(this.prisma, user.organizationId))
      ? await this.fiscalizeBeforeSale(user, locationId, items, totalAmount, paymentMethod, soldAt, split)
      : null;

    let tierUp: { tier: LoyaltyTier; percent: number } | null = null;
    const detail = await this.prisma.$transaction(async (tx) => {
      const products = await tx.product.findMany({
        where: { id: { in: productIds }, organizationId: user.organizationId },
      });
      if (products.length !== new Set(productIds).size) {
        throw new BadRequestException("Один или несколько товаров не найдены");
      }
      const semiFinished = products.filter((p) => p.type === "SEMI_FINISHED");
      if (semiFinished.length > 0) {
        throw new BadRequestException(`Полуфабрикат не продаётся: ${semiFinished.map((p) => p.name).join(", ")}`);
      }
      const productById = new Map(products.map((p) => [p.id, p]));

      // Half a cake cut from a whole one (Product.makeOnSale): what this point's shelf lacks is made
      // by the sale itself — the whole leaves stock, the parts arrive at its cost — BEFORE the stock
      // check and the cost stamp below, which then see the shelf as it will be. An ordinary basket
      // has no such line and costs nothing here.
      const madeLines = items.filter((item) => productById.get(item.productId)?.makeOnSale);
      const madeBatchIds = madeLines.length > 0 ? await this.production.makeForSale(tx, user, locationId, madeLines) : [];

      const stockLevels = await tx.stockLevel.findMany({
        where: { locationId, productId: { in: productIds } },
      });
      const stockByProduct = new Map(stockLevels.map((s) => [s.productId, s.quantity.toNumber()]));
      const trackedById = new Map(products.map((p) => [p.id, p.trackInventory]));
      // A product opted out of stock tracking has no StockLevel row to check
      // or decrement — selling one must not look like selling out of stock.
      // This is what lets the till's «Произвольная сумма» line work at all.
      const stockedItems = items.filter((item) => trackedById.get(item.productId));
      // Before the first stock count the organization may sell below zero (Organization.allowNegativeStock).
      const allowNegative = await allowsNegativeStock(tx, user.organizationId, locationId);

      for (const item of allowNegative ? [] : stockedItems) {
        const available = stockByProduct.get(item.productId) ?? 0;
        if (available < item.quantity) {
          const product = products.find((p) => p.id === item.productId);
          throw new BadRequestException(
            `Недостаточно товара «${product?.name ?? item.productId}» на складе точки`,
          );
        }
      }

      // What each unit cost at this moment, stamped onto the line and its
      // stock movement. P&L cost of goods reads the stamp, never today's
      // recipe price, so a later ingredient price change cannot rewrite this sale.
      const costByProduct = await this.costing.snapshotCosts(user.organizationId, productIds, tx);
      const costFieldsFor = (productId: string) => {
        const product = productById.get(productId);
        if (product?.consignmentSupplierId && product.consignmentPrice !== null) {
          return { unitCost: product.consignmentPrice.toNumber(), costBasis: CostBasis.CONSIGNMENT_TERMS };
        }
        return this.costing.fields(costByProduct.get(productId));
      };

      // Money collected for somebody else's goods — not our revenue (see Sale.consignmentAmount).
      const consignmentAmount = Number(
        items
          .reduce((sum, item) => {
            const p = productById.get(item.productId);
            return sum + (p?.consignmentSupplierId ? item.subtotal : 0);
          }, 0)
          .toFixed(2),
      );

      // The next check number of the organization; the counter row stays locked
      // until this sale commits, so two tills never get the same number.
      const { saleSequence: number } = await tx.organization.update({
        where: { id: user.organizationId },
        data: { saleSequence: { increment: 1 } },
        select: { saleSequence: true },
      });
      // A cake order taken at the till: created here, in the sale's transaction, so an order is never on the
      // board unpaid and a paid check never lacks its order. Paid in full, so it starts at «Предоплата».
      let crmOrderId = dto.crmOrderId ?? null;
      if (customOrder) {
        const last = await tx.crmOrder.findFirst({ where: { organizationId: user.organizationId }, orderBy: { number: "desc" }, select: { number: true } });
        const order = await tx.crmOrder.create({
          data: {
            organizationId: user.organizationId,
            number: (last?.number ?? 0) + 1,
            memberId: loyalty?.memberId ?? null,
            ...customOrder,
            prepaid: true,
            stage: "PREPAID",
            createdById: user.id,
            createdByName: user.fullName,
            events: { create: { fromStage: null, toStage: "PREPAID", byName: user.fullName } },
          },
          select: { id: true },
        });
        crmOrderId = order.id;
      }
      const sale = await tx.sale.create({
        data: {
          organizationId: user.organizationId,
          number,
          locationId,
          customerId: dto.customerId,
          loyaltyMemberId: loyalty?.memberId ?? null,
          crmOrderId,
          ...(manualDiscount
            ? { manualDiscountAmount: manualDiscount.amount, discountApprovedById: manualDiscount.approver.id, discountApprovedByName: manualDiscount.approver.fullName }
            : {}),
          totalAmount,
          consignmentAmount,
          amountPaid,
          paymentDueAt,
          paymentMethod,
          createdById: user.id,
          // Recorded exactly as the terminal reported it. The money has
          // already moved by the time this runs — refusing or rewriting it
          // here would only lose the reference a refund needs.
          ...(dto.terminalPayment
            ? {
                terminalMethod: dto.terminalPayment.method,
                terminalTransactionId: dto.terminalPayment.transactionId,
                terminalCardMask: dto.terminalPayment.cardMask ?? null,
              }
            : {}),
          // Consignment terms are snapshotted onto each line here, from the
          // product as it stands at this moment. Selling a unit of somebody
          // else's goods is what creates the debt to them, and the debt must
          // not move afterwards if the product's price is later edited or the
          // product reassigned to another supplier.
          items: {
            create: items.map((item) => {
              const product = productById.get(item.productId);
              const owed = product?.consignmentSupplierId
                ? {
                    consignmentSupplierId: product.consignmentSupplierId,
                    consignmentUnitCost: product.consignmentPrice,
                  }
                : {};
              // Where the product sat at this moment, so a later re-filing cannot
              // move this sale between categories in a report.
              return { ...item, ...owed, ...costFieldsFor(item.productId), categoryIdSnapshot: product?.categoryId ?? null };
            }),
          },
          ...(split
            ? {
                payments: {
                  create: split.map((p) => ({
                    organizationId: user.organizationId,
                    method: p.method,
                    amount: p.amount,
                  })),
                },
              }
            : {}),
          // Stamped explicitly only when a receipt was punched, so the sale
          // and the fiscal document carry the same moment. Otherwise the
          // column default stands, exactly as before.
          ...(receipt ? { soldAt } : {}),
        },
        include: SALE_DETAIL_INCLUDE,
      });

      if (receipt) {
        await this.fiscalService.linkSale(tx, receipt.id, sale.id);
      }
      // What this sale cut for itself now names it, so the stock history opens the check.
      if (madeBatchIds.length > 0) {
        await tx.productionBatch.updateMany({ where: { id: { in: madeBatchIds } }, data: { saleId: sale.id } });
      }

      // Spend and earn points with the sale itself: one transaction, so a failed
      // sale never costs the customer points and a sale never earns twice.
      if (manualDiscount) {
        await recordAudit(tx, {
          organizationId: user.organizationId,
          actorId: user.id,
          action: "sale.manualDiscount",
          entityType: "Sale",
          entityId: sale.id,
          after: { amount: manualDiscount.amount, request: dto.manualDiscount, approvedBy: manualDiscount.approver.fullName },
        });
      }
      let loyaltyEntries: { type: string; points: Prisma.Decimal }[] = [];
      if (loyalty) {
        const result = await this.loyaltyPoints.recordSale(tx, {
          user,
          prepared: loyalty,
          saleId: sale.id,
          soldAt: sale.soldAt,
          redeem: loyalty.redeem,
          lines: items.map((i) => ({
            productId: i.productId,
            quantity: i.quantity,
            subtotal: i.subtotal,
            fullUnitPrice: i.fullUnitPrice,
            loyaltyDiscount: i.loyaltyDiscount,
            consignment: !!productById.get(i.productId)?.consignmentSupplierId,
          })),
        });
        tierUp = result.tierUp;
        loyaltyEntries = [
          ...(result.pointsRedeemed > 0 ? [{ type: "REDEEM", points: new Prisma.Decimal(-result.pointsRedeemed) }] : []),
          ...(result.pointsEarned > 0 ? [{ type: "EARN", points: new Prisma.Decimal(result.pointsEarned) }] : []),
        ];
      }

      // Claiming the coupon is the last write before the sale is considered
      // final — a single conditional UPDATE (the same idempotent-claim idiom
      // TelegramPendingAction.claim() already uses), so two tills redeeming
      // the identical code at the same instant can never both win. Losing
      // the race rolls back this entire transaction — sale, stock and cash
      // movements included — rather than let two baskets share one paper
      // coupon. If a receipt was already punched for this attempt, it is
      // left as an orphan with no saleId; FiscalService's existing
      // needsAttention()/reconcile() is exactly the tool for that already
      // rare case.
      if (couponId) {
        const claimed = await tx.promotionCoupon.updateMany({
          where: { id: couponId, status: PrismaPromotionCouponStatus.ISSUED },
          data: {
            status: PrismaPromotionCouponStatus.REDEEMED,
            redeemedAt: soldAt,
            redeemedSaleId: sale.id,
            redeemedById: user.id,
            redeemedLocationId: locationId,
            discountTotal: promotionDiscountTotal,
          },
        });
        if (claimed.count === 0) {
          throw new BadRequestException("Купон уже использован — продажа не проведена");
        }
      }

      // One movement per tender, because a split sale genuinely puts money in
      // two different places: the cash part into the location's till, the card
      // part into the bank account. Recording it as a single movement would
      // put the whole amount wherever one method happened to route, and every
      // figure in Финансы downstream of that would be wrong.
      const tenders = split ?? [{ method: paymentMethod, amount: amountPaid }];
      if (certificates) {
        await spendCertificates(tx, this.cashMovementsService, user, certificates, { id: sale.id, number, locationName: sale.location.name });
      }
      for (const tender of tenders) {
        if (tender.amount <= 0 || tender.method === PaymentMethod.CERTIFICATE) continue;
        const accountId = await this.resolveSaleAccountId(
          tx,
          user.organizationId,
          locationId,
          tender.method,
        );
        if (accountId) {
          await this.cashMovementsService.recordMovement(tx, {
            organizationId: user.organizationId,
            accountId,
            type: CashMovementType.SALE_RECEIPT,
            amount: tender.amount,
            customerId: dto.customerId,
            saleId: sale.id,
            // Named so a split sale's two movements are tellable apart in the
            // account history rather than reading as a duplicate.
            reason: split ? `Продажа (${PAYMENT_METHOD_LABELS_RU[tender.method]})` : "Продажа",
            createdById: user.id,
          });
        } else {
          // Never blocks the sale (the till must keep selling); the missing
          // account is surfaced as a live notification to org-wide roles.
          this.logger.warn(
            `Sale ${sale.id}: ${tender.method} tender of ${tender.amount} recorded in no account — no active default BANK account`,
          );
        }
      }

      // A wholesale customer's advance (money they paid ahead) counts toward
      // the unpaid part of this sale by itself. No money moves for it now.
      let paidTotal = amountPaid;
      if (dto.customerId) {
        paidTotal = round2(
          amountPaid +
            (await applyCustomerAdvance(tx, {
              organizationId: user.organizationId,
              customerId: dto.customerId,
              saleId: sale.id,
              unpaid: round2(totalAmount - amountPaid),
              actorId: user.id,
            })),
        );
      }

      for (const item of stockedItems) {
        await decrementStock(
          tx,
          {
            organizationId: user.organizationId,
            locationId,
            productId: item.productId,
            quantity: item.quantity,
            minQuantity: productById.get(item.productId)?.minQuantity,
          },
          `Недостаточно товара «${productById.get(item.productId)?.name ?? item.productId}» на складе точки`,
          allowNegative,
        );
      }

      await tx.stockMovement.createMany({
        data: stockedItems.map((item) => ({
          organizationId: user.organizationId,
          locationId,
          productId: item.productId,
          type: StockMovementType.SALE,
          quantity: item.quantity,
          reason: "Продажа",
          saleId: sale.id,
          createdById: user.id,
          ...costFieldsFor(item.productId),
        })),
      });

      // Journalise the sale (revenue, receivable, cost of goods) with the sale
      // itself: a no-op while the general ledger is off.
      await postLedgerSources(tx, { organizationId: user.organizationId, actorId: user.id, scope: { saleIds: [sale.id] } });

      // The receipt is attached by hand rather than read back: it was linked
      // to this sale a moment ago, after `sale` was loaded, so the included
      // relation on that object is still null.
      return this.toSaleDetailDto({
        ...sale,
        amountPaid: new Prisma.Decimal(paidTotal),
        fiscalReceipt: receipt,
        loyaltyPointsEntries: loyaltyEntries,
      });
    });
    // After the commit and never awaited: a Telegram hiccup must not slow or fail the till.
    void this.customerBot?.notifySale(detail, tierUp);
    if (certificates) tellCertificateNews({ kind: "USED", organizationId: user.organizationId, usedSaleId: detail.id });
    return detail;
  }

  // Punches the fiscal receipt for a cart that has not been sold yet, and
  // returns it only if the operator registered it. Every other outcome throws
  // in Russian, before a single row of the sale is written.
  // A cashier's price is never their own to choose: the till only ever sends
  // this point's price or the fixed markdown of it — so anything else did not
  // come from the till screen, and the server must not take the client's word
  // for it (a check rung up at 0 ₸ with the cash pocketed balances perfectly in
  // «Сверка дня»). «Произвольная сумма» is refused for everyone in create().
  // Coupons and points are applied by the server afterwards, from these prices.
  // Other roles keep a free price: a wholesale sale on «Продажи» is negotiated.
  private async assertTillPrices(
    organizationId: string,
    locationId: string,
    items: { productId: string; unitPrice: number; fullUnitPrice?: number }[],
  ): Promise<void> {
    const productIds = [...new Set(items.map((i) => i.productId))];
    const [products, overrides] = await Promise.all([
      this.prisma.product.findMany({
        where: { id: { in: productIds }, organizationId },
        select: { id: true, name: true, price: true },
      }),
      priceListLocationId(this.prisma, organizationId, locationId).then((source) =>
        this.prisma.productLocationPrice.findMany({
          where: { organizationId, locationId: source, productId: { in: productIds } },
          select: { productId: true, price: true },
        }),
      ),
    ]);
    const byId = new Map(products.map((p) => [p.id, p]));
    const pointPrice = new Map(overrides.map((o) => [o.productId, o.price.toNumber()]));
    const tiyn = (n: number) => Math.round(n * 100);
    for (const item of items) {
      const product = byId.get(item.productId);
      // An unknown product is refused further on with its own message.
      if (!product) continue;
      const price = pointPrice.get(product.id) ?? product.price.toNumber();
      const ok =
        item.fullUnitPrice === undefined
          ? tiyn(item.unitPrice) === tiyn(price)
          : tiyn(item.fullUnitPrice) === tiyn(price) &&
            MARKDOWN_PERCENTS.some((percent) => tiyn(item.unitPrice) === tiyn(markdownPrice(price, percent)));
      if (!ok) {
        throw new BadRequestException(
          `Цена «${product.name}» не совпадает с ценой на этой точке (${price} ₸). Обновите страницу кассы и пробейте заново.`,
        );
      }
    }
  }

  private async fiscalizeBeforeSale(
    user: AuthenticatedUser,
    locationId: string,
    items: { productId: string; quantity: number; unitPrice: number; subtotal: number }[],
    totalAmount: number,
    paymentMethod: PaymentMethod,
    soldAt: Date,
    split: { method: PaymentMethod; amount: number }[] | null,
  ): Promise<FiscalReceipt> {
    const productIds = items.map((i) => i.productId);
    const [products, location, stockLevels] = await Promise.all([
      this.prisma.product.findMany({
        where: { id: { in: productIds }, organizationId: user.organizationId },
      }),
      this.prisma.location.findFirst({ where: { id: locationId, organizationId: user.organizationId } }),
      this.prisma.stockLevel.findMany({ where: { locationId, productId: { in: productIds } } }),
    ]);

    const productById = new Map(products.map((p) => [p.id, p]));
    if (productById.size !== new Set(productIds).size) {
      throw new BadRequestException("Один или несколько товаров не найдены");
    }
    if (!location) {
      throw new NotFoundException("Точка продаж не найдена");
    }

    // The transaction below checks stock again; this earlier check exists so
    // we never punch a legally binding receipt for goods the system says we
    // do not have. Products opted out of stock tracking are skipped — there
    // is no stock to be short of.
    const stockByProduct = new Map(stockLevels.map((s) => [s.productId, s.quantity.toNumber()]));
    const allowNegative = await allowsNegativeStock(this.prisma as unknown as Prisma.TransactionClient, user.organizationId, locationId);
    // A half the shelf lacks will be cut from a whole cake by the sale (Product.makeOnSale): count
    // what that gives and takes here too, so the receipt is refused only when the whole is missing.
    const madeLines = allowNegative ? [] : items.filter((item) => productById.get(item.productId)?.makeOnSale);
    if (madeLines.length > 0) {
      const plans = await this.production.planForSale(this.prisma, user.organizationId, locationId, madeLines);
      const missing = [...new Set(plans.flatMap((p) => p.needs.map((n) => n.productId)))].filter((id) => !stockByProduct.has(id));
      if (missing.length > 0) {
        const extra = await this.prisma.stockLevel.findMany({ where: { locationId, productId: { in: missing } } });
        for (const level of extra) stockByProduct.set(level.productId, level.quantity.toNumber());
      }
      assertSalePlansCovered(plans, stockByProduct);
    }
    for (const item of allowNegative ? [] : items) {
      if (!productById.get(item.productId)?.trackInventory) continue;
      if ((stockByProduct.get(item.productId) ?? 0) < item.quantity) {
        const name = productById.get(item.productId)?.name ?? item.productId;
        throw new BadRequestException(`Недостаточно товара «${name}» на складе точки`);
      }
    }

    const draft = buildFiscalSaleRequest({
      occurredAt: soldAt,
      paymentMethod,
      payments: split ?? undefined,
      location: { name: location.name, lat: location.lat, lng: location.lng },
      total: totalAmount,
      lines: items.map((item) => {
        const product = productById.get(item.productId)!;
        return {
          product: { name: product.name, unit: product.unit, ntin: product.ntin },
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          subtotal: item.subtotal,
        };
      }),
    });

    const prepared = await this.fiscalService.prepare(user.organizationId, draft);
    const receipt = await this.fiscalService.attempt(prepared.id);

    if (receipt.status === FiscalReceiptStatus.REGISTERED) {
      return receipt;
    }

    if (receipt.status === FiscalReceiptStatus.UNKNOWN) {
      // We genuinely do not know whether a receipt exists. Ringing the same
      // cart up again could punch a second one, so the cashier is told to
      // check rather than simply invited to retry.
      throw new BadRequestException(
        "Связь с кассой прервана — не удалось подтвердить чек. Продажа не проведена. " +
          "Не пробивайте заново: сначала проверьте раздел «Требует внимания».",
      );
    }

    throw new BadRequestException(
      `Чек не пробит: ${receipt.errorMessage ?? "касса отклонила чек"}. Продажа не проведена.`,
    );
  }

  async recordPayment(user: AuthenticatedUser, saleId: string, dto: RecordPaymentDto): Promise<SaleDetailDto> {
    const sale = await this.prisma.sale.findFirst({
      where: { id: saleId, organizationId: user.organizationId },
    });
    if (!sale) {
      throw new NotFoundException("Продажа не найдена");
    }
    resolveLocationScope(user, sale.locationId);

    const balanceDue = sale.totalAmount.toNumber() - sale.amountPaid.toNumber() - sale.creditedAmount.toNumber();
    if (dto.amount > balanceDue + 0.004) {
      throw new BadRequestException("Сумма оплаты превышает остаток задолженности");
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const accountId =
        dto.accountId ??
        (await this.resolveSaleAccountId(
          tx,
          user.organizationId,
          sale.locationId,
          sale.paymentMethod as PaymentMethod,
        ));
      if (accountId) {
        await this.cashMovementsService.recordMovement(tx, {
          organizationId: user.organizationId,
          accountId,
          type: CashMovementType.CUSTOMER_PAYMENT,
          amount: dto.amount,
          customerId: sale.customerId ?? undefined,
          saleId: sale.id,
          reason: dto.reason || "Погашение долга по продаже",
          createdById: user.id,
        });
      }
      return tx.sale.update({
        where: { id: saleId },
        data: { amountPaid: { increment: dto.amount } },
        include: SALE_DETAIL_INCLUDE,
      });
    });

    return this.toSaleDetailDto(updated);
  }

  // A payment from a wholesale customer as a whole (not against one sale): it
  // settles their unpaid sales oldest first; whatever is left stays as their
  // advance and is counted toward their next sales automatically.
  async recordCustomerPayment(user: AuthenticatedUser, dto: RecordCustomerPaymentRequestDto): Promise<CustomerPaymentResultDto> {
    return this.prisma.$transaction((tx) =>
      applyCustomerPayment(tx, this.cashMovementsService, user, { customerId: dto.customerId, accountId: dto.accountId, amount: dto.amount, note: dto.note }),
    );
  }

  // Payment history for one sale — every CashMovement tagged with this
  // saleId, i.e. the receipt taken at sale time (SALE_RECEIPT, if any) plus
  // every later CUSTOMER_PAYMENT against it. Open to any authenticated role
  // that can see the sale itself (see findOne) rather than gated behind
  // FINANCE_VIEW_ROLES, since this is sale-scoped data, not the org ledger.
  async paymentsForSale(user: AuthenticatedUser, saleId: string): Promise<CashMovementDto[]> {
    const sale = await this.prisma.sale.findFirst({
      where: { id: saleId, organizationId: user.organizationId },
    });
    if (!sale) {
      throw new NotFoundException("Продажа не найдена");
    }
    resolveLocationScope(user, sale.locationId);
    return this.cashMovementsService.findAll(user.organizationId, { saleId });
  }

  private toSaleDto = (sale: {
    id: string;
    number?: number | null;
    locationId: string;
    location: { name: string };
    customerId: string | null;
    customer: { name: string } | null;
    soldAt: Date;
    totalAmount: { toNumber: () => number };
    amountPaid: { toNumber: () => number };
    creditedAmount?: { toNumber: () => number };
    paymentDueAt?: Date | null;
    paymentMethod: string;
    createdBy: { fullName: string };
    createdById?: string;
    items: unknown[];
    _count?: { returns: number };
    crmOrder?: { id: string; number: number; title: string } | null;
  }): SaleDto => {
    const totalAmount = sale.totalAmount.toNumber();
    const amountPaid = sale.amountPaid.toNumber();
    const creditedAmount = sale.creditedAmount?.toNumber() ?? 0;
    const balanceDue = Math.round((totalAmount - amountPaid - creditedAmount) * 100) / 100;

    return {
      id: sale.id,
      number: sale.number ?? null,
      locationId: sale.locationId,
      locationName: sale.location.name,
      customerId: sale.customerId,
      customerName: sale.customer?.name ?? null,
      soldAt: sale.soldAt.toISOString(),
      totalAmount,
      amountPaid,
      creditedAmount,
      balanceDue,
      paymentDueDate: sale.paymentDueAt ? dueKeyOf(sale.paymentDueAt) : null,
      paymentStatus:
        balanceDue <= 0 ? PaymentStatus.PAID : amountPaid > 0 ? PaymentStatus.PARTIALLY_PAID : PaymentStatus.UNPAID,
      paymentMethod: sale.paymentMethod as PaymentMethod,
      itemsCount: sale.items.length,
      createdByName: sale.createdBy.fullName,
      returnsCount: sale._count?.returns ?? 0,
      crmOrder: sale.crmOrder ?? null,
    };
  };

  private toSaleDetailDto = (sale: {
    id: string;
    locationId: string;
    location: { name: string };
    customerId: string | null;
    customer: { name: string } | null;
    soldAt: Date;
    totalAmount: { toNumber: () => number };
    amountPaid: { toNumber: () => number };
    paymentMethod: string;
    createdBy: { fullName: string };
    items: {
      id: string;
      productId: string;
      product: { name: string };
      quantity: { toNumber: () => number };
      unitPrice: { toNumber: () => number };
      fullUnitPrice: { toNumber: () => number } | null;
      subtotal: { toNumber: () => number };
      promotion?: { name: string } | null;
      loyaltyDiscount?: { toNumber: () => number } | null;
      manualDiscount?: { toNumber: () => number } | null;
    }[];
    fiscalReceipt?: {
      status: string;
      ticketNumber: string | null;
      offlineTicketNumber: string | null;
      qrCode: string | null;
      isOffline: boolean;
    } | null;
    payments?: { method: string; amount: { toNumber: () => number } }[];
    loyaltyMember?: { id: string; phone: string; name: string | null } | null;
    loyaltyPointsEntries?: { type: string; points: { toNumber: () => number } }[];
    terminalMethod?: string | null;
    terminalTransactionId?: string | null;
    terminalCardMask?: string | null;
    manualDiscountAmount?: { toNumber: () => number } | null;
    discountApprovedByName?: string | null;
  }): SaleDetailDto => ({
    ...this.toSaleDto(sale),
    manualDiscountAmount: sale.manualDiscountAmount?.toNumber() ?? null,
    discountApprovedByName: sale.discountApprovedByName ?? null,
    // Both halves or nothing: a method without the transaction it refers to
    // cannot refund anything, so it would be a promise the till cannot keep.
    terminalPayment:
      sale.terminalMethod && sale.terminalTransactionId
        ? {
            method: sale.terminalMethod,
            transactionId: sale.terminalTransactionId,
            cardMask: sale.terminalCardMask ?? null,
          }
        : null,
    items: sale.items.map((item) => ({
      id: item.id,
      productId: item.productId,
      productName: item.product.name,
      quantity: item.quantity.toNumber(),
      unitPrice: item.unitPrice.toNumber(),
      fullUnitPrice: item.fullUnitPrice?.toNumber() ?? null,
      subtotal: item.subtotal.toNumber(),
      promotionName: item.promotion?.name ?? null,
      loyaltyDiscount: item.loyaltyDiscount?.toNumber() ?? null,
      manualDiscount: item.manualDiscount?.toNumber() ?? null,
    })),
    payments: (sale.payments ?? []).map((p) => ({
      method: p.method as PaymentMethod,
      amount: p.amount.toNumber(),
    })),
    loyalty: sale.loyaltyMember
      ? {
          memberId: sale.loyaltyMember.id,
          phone: sale.loyaltyMember.phone,
          name: sale.loyaltyMember.name,
          pointsRedeemed: (sale.loyaltyPointsEntries ?? []).filter((e) => e.type === "REDEEM").reduce((s, e) => s - e.points.toNumber(), 0),
          pointsEarned: (sale.loyaltyPointsEntries ?? []).filter((e) => e.type === "EARN").reduce((s, e) => s + e.points.toNumber(), 0),
        }
      : null,
    fiscalReceipt: sale.fiscalReceipt
      ? {
          status: sale.fiscalReceipt.status as FiscalReceiptStatusDto,
          // An offline receipt has no fiscal number yet — its own offline
          // number is what identifies it until it syncs, so show that
          // rather than nothing.
          ticketNumber: sale.fiscalReceipt.ticketNumber ?? sale.fiscalReceipt.offlineTicketNumber,
          qrCode: sale.fiscalReceipt.qrCode,
          isOffline: sale.fiscalReceipt.isOffline,
        }
      : null,
  });
}

// «Заказ торта» on a check: exactly one line «Торт на заказ» × 1 at the order's price, no other order, no markdown.
// Returns the order's fields, trimmed.
export function checkTillCustomOrder(dto: CreateSaleDto, customOrderProductId: string | null) {
  const order = dto.customOrder!;
  if (dto.crmOrderId) throw new BadRequestException("К чеку уже привязан другой заказ");
  const line = dto.items[0];
  if (!customOrderProductId || dto.items.length !== 1 || line.productId !== customOrderProductId) {
    throw new BadRequestException("Заказ торта пробивается отдельным чеком — уберите из чека другие товары");
  }
  if (line.quantity !== 1 || line.fullUnitPrice !== undefined || Math.round(line.unitPrice * 100) !== Math.round(order.price * 100)) {
    throw new BadRequestException("Сумма в чеке не совпадает с ценой заказа");
  }
  const customerName = order.customerName.trim();
  const title = order.title.trim();
  if (!customerName) throw new BadRequestException("Укажите имя заказчика");
  if (!title) throw new BadRequestException("Укажите, какой торт заказали");
  const dueAt = new Date(order.dueAt);
  if (Number.isNaN(dueAt.getTime())) throw new BadRequestException("Укажите, когда заберут заказ");
  return {
    customerName,
    phone: order.phone?.trim() || null,
    title,
    details: order.details?.trim() || null,
    weightKg: order.weightKg ?? null,
    dueAt,
    price: Math.round(order.price * 100) / 100,
  };
}
