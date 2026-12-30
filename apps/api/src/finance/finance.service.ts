import { CashScope, CashScopeIndex, scopeCashEvents } from "./events/cash-scope";
import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { purchaseOrderOwed } from "../procurement/purchase-owed";
import { PrismaService } from "../prisma/prisma.service";
import { customerAdvanceBalances } from "../sales/customer-advances";
import { cogsDeltaOf, correctionsInRange, lossDeltaOf } from "./cost-correction/stored";
import { buildDirectionPnl } from "./direction-pnl";
import { BusinessDirection, DirectionAllocationBase, DirectionAllocationDto, directionIdOfSale, directionSharesError } from "@bakery-os/shared";
import { assertDirection, loadDirectionContext } from "../directions/direction-context";
import { audited } from "../audit/audit";
import { CostingService } from "../costing/costing.service";
import { FinancialEventProjector } from "./events/projector";
import { PeriodGuard } from "./periods/period-guard";
import { AccountingPolicyService } from "./accounting-policy.service";
import { isExplicitlyNotDepreciated, resolveDepreciableTerms } from "../fixed-assets/depreciation-calculators";
import { monthRange } from "../common/reporting-period";
import { CERTIFICATE_SALES_LABEL, signedCashAmount } from "./events/cash-events";
import { expenseAccrualEffect, isCategoryFullyClassified, pnlLineOfTreatment } from "./events/rules";
import { buildCashFlowFromEvents } from "./events/cash-flow-statement";
import { buildCashFlowMonthly, cashFlowOperations } from "./events/cash-flow-monthly";
import { monthRanges } from "../common/month-ranges";
import { dayRanges, weekRanges } from "../common/day-ranges";
import { round2, round3 } from "../common/money";
import {
  BreakEvenDto,
  BreakEvenFixedCostLineDto,
  BreakEvenStatus,
  CASH_MOVEMENT_TYPE_LABELS_RU,
  CashFlowDto,
  CashFlowLineDto,
  CashFlowMonthlyDto,
  CashFlowOperationsDto,
  CashSection,
  CASH_MOVEMENT_INFLOW_TYPES,
  CashAccountType,
  NOT_BUSINESS_MONEY,
  partnerShortName,
  CashMovementType,
  CompensationType,
  CostCoverageDto,
  InventoryLossKind,
  InventoryLossLineDto,
  INVENTORY_LOSS_KIND_LABELS_RU,
  NetProfitStatus,
  NotConfiguredItem,
  PnlLine,
  CostBasis,
  CostBehavior,
  DepreciationMethod,
  ExpenseDto,
  ExpenseStatus,
  FinanceDashboardDto,
  InventoryValuationDto,
  PayrollExclusionReason,
  PaymentStatus,
  PlannedBreakEvenDto,
  PlannedFixedCostDto,
  PlannedPayrollExclusionDto,
  ProductCostSourceDto,
  ProductCostSourceKey,
  ProductLocationRowDto,
  ProductPnLDetailDto,
  ProductPnLDto,
  ProductPriceRowDto,
  ProductType,
  ProductUnitCostRowDto,
  ProfitAndLossDto,
  PnlByLocationDto,
  PnlFiguresDto,
  Unit,
} from "@bakery-os/shared";
import {
  Prisma,
  EmployeeStatus as PrismaEmployeeStatus,
  StockMovementType,
  InvoiceStatus as PrismaInvoiceStatus,
} from "@prisma/client";
import { AuthenticatedUser } from "../auth/auth.types";
import { CashMovementsService } from "./cash-movements.service";
import { CreateExpenseDto } from "./dto/create-expense.dto";
import { RecordExpensePaymentDto } from "./dto/record-expense-payment.dto";
import { recordAudit } from "../audit/audit";
import { postLedgerSources } from "../ledger/event-posting";
import { startOfZonedDay } from "../common/zoned-day";

const EXPENSE_INCLUDE = { location: true, categoryRef: true, createdBy: true, directionRef: { select: { name: true } } };

// Tenge to two decimals. Floating-point sums of money drift into
// 1234.5600000000002, which then renders as a nonsense figure on a statement
// the owner is meant to reconcile against a real bank balance.
const roundMoney = (value: number): number => Number(value.toFixed(2));

@Injectable()
export class FinanceService {
  constructor(
    private prisma: PrismaService,
    private cashMovementsService: CashMovementsService,
    private costing: CostingService = new CostingService(prisma),
    private events: FinancialEventProjector = new FinancialEventProjector(prisma),
    private periodGuard: PeriodGuard = new PeriodGuard(prisma),
    private policyService: AccountingPolicyService = new AccountingPolicyService(prisma),
  ) {}

  async listExpenses(organizationId: string, locationId?: string): Promise<ExpenseDto[]> {
    const expenses = await this.prisma.expense.findMany({
      where: {
        organizationId,
        ...(locationId ? { locationId } : {}),
      },
      include: EXPENSE_INCLUDE,
      orderBy: { incurredOn: "desc" },
      take: 200,
    });

    return expenses.map(this.toExpenseDto);
  }

  async createExpense(user: AuthenticatedUser, dto: CreateExpenseDto): Promise<ExpenseDto> {
    if (dto.locationId) {
      const location = await this.prisma.location.findFirst({
        where: { id: dto.locationId, organizationId: user.organizationId },
      });
      if (!location) {
        throw new NotFoundException("Точка не найдена");
      }
    }
    if (dto.categoryId) {
      const category = await this.prisma.financeCategory.findFirst({
        where: { id: dto.categoryId, organizationId: user.organizationId },
      });
      if (!category) {
        throw new NotFoundException("Категория не найдена");
      }
    }

    // Fast path (default): logged and paid in one step, same as the flow
    // that existed before Expense had a lifecycle at all. Unchecked, it's
    // saved as a DRAFT with nothing paid yet — reviewed/confirmed later.
    const paidImmediately = dto.paidImmediately ?? true;
    if (paidImmediately && !dto.accountId) {
      throw new BadRequestException("Укажите счёт, с которого списаны деньги");
    }
    if (dto.accountId) {
      const account = await this.prisma.cashAccount.findFirst({
        where: { id: dto.accountId, organizationId: user.organizationId },
      });
      if (!account || !account.isActive) {
        throw new BadRequestException("Счёт не найден или заархивирован");
      }
    }

    // An expense dated inside a closed month would change a closed report.
    if (dto.incurredOn) await this.periodGuard.assertOpen(user.organizationId, new Date(dto.incurredOn));
    await assertDirection(this.prisma, user.organizationId, dto.directionId);

    const expense = await this.prisma.$transaction(async (tx) => {
      const created = await tx.expense.create({
        data: {
          organizationId: user.organizationId,
          locationId: dto.locationId,
          categoryId: dto.categoryId,
          status: paidImmediately ? ExpenseStatus.CONFIRMED : ExpenseStatus.DRAFT,
          amount: dto.amount,
          amountPaid: paidImmediately ? dto.amount : 0,
          description: dto.description,
          incurredOn: dto.incurredOn ? new Date(dto.incurredOn) : undefined,
          directionId: dto.directionId ?? null,
          createdById: user.id,
        },
        include: EXPENSE_INCLUDE,
      });

      if (paidImmediately) {
        await this.cashMovementsService.recordMovement(tx, {
          organizationId: user.organizationId,
          accountId: dto.accountId!,
          type: CashMovementType.EXPENSE_PAYMENT,
          amount: dto.amount,
          categoryId: dto.categoryId,
          expenseId: created.id,
          reason: dto.description,
          createdById: user.id,
        });
      }

      // A confirmed expense is accrued (payable + its P&L/balance line) at once.
      if (created.status === ExpenseStatus.CONFIRMED) {
        await postLedgerSources(tx, { organizationId: user.organizationId, actorId: user.id, scope: { expenseIds: [created.id] } });
      }

      return created;
    });

    return this.toExpenseDto(expense);
  }

  async confirmExpense(organizationId: string, expenseId: string, actorId: string | null): Promise<ExpenseDto> {
    const expense = await this.prisma.expense.findFirst({ where: { id: expenseId, organizationId } });
    if (!expense) {
      throw new NotFoundException("Расход не найден");
    }
    if (expense.status !== ExpenseStatus.DRAFT) {
      throw new BadRequestException("Расход уже подтверждён или отменён");
    }
    await this.periodGuard.assertOpen(organizationId, expense.incurredOn);
    const updated = await this.prisma.$transaction(async (tx) => {
      // Conditional, so two simultaneous confirmations cannot both go through.
      const flipped = await tx.expense.updateMany({
        where: { id: expenseId, status: ExpenseStatus.DRAFT },
        data: { status: ExpenseStatus.CONFIRMED },
      });
      if (flipped.count !== 1) {
        throw new BadRequestException("Расход уже подтверждён или отменён");
      }
      const saved = await tx.expense.findUniqueOrThrow({ where: { id: expenseId }, include: EXPENSE_INCLUDE });
      await postLedgerSources(tx, { organizationId, actorId: actorId ?? saved.createdById, scope: { expenseIds: [expenseId] } });
      await recordAudit(tx, {
        organizationId,
        actorId,
        action: "expense.confirm",
        entityType: "Expense",
        entityId: expenseId,
        before: { status: expense.status, amount: expense.amount },
        after: { status: ExpenseStatus.CONFIRMED, amount: expense.amount },
      });
      return saved;
    });
    return this.toExpenseDto(updated);
  }

  async cancelExpense(organizationId: string, expenseId: string, actorId: string | null): Promise<ExpenseDto> {
    const expense = await this.prisma.expense.findFirst({ where: { id: expenseId, organizationId } });
    if (!expense) {
      throw new NotFoundException("Расход не найден");
    }
    if (expense.status === ExpenseStatus.CANCELLED) {
      throw new BadRequestException("Расход уже отменён");
    }
    if (expense.amountPaid.toNumber() > 0) {
      throw new BadRequestException("Нельзя отменить расход, по которому уже прошла оплата");
    }
    const updated = await this.prisma.$transaction(async (tx) => {
      const saved = await tx.expense.update({
        where: { id: expenseId },
        data: { status: ExpenseStatus.CANCELLED },
        include: EXPENSE_INCLUDE,
      });
      // The accrual no longer stands: its entry is cancelled by a reversal.
      await postLedgerSources(tx, { organizationId, actorId: actorId ?? saved.createdById, scope: { expenseIds: [expenseId] } });
      await recordAudit(tx, {
        organizationId,
        actorId,
        action: "expense.cancel",
        entityType: "Expense",
        entityId: expenseId,
        before: { status: expense.status, amount: expense.amount },
        after: { status: ExpenseStatus.CANCELLED, amount: expense.amount },
      });
      return saved;
    });
    return this.toExpenseDto(updated);
  }

  async recordExpensePayment(
    user: AuthenticatedUser,
    expenseId: string,
    dto: RecordExpensePaymentDto,
  ): Promise<ExpenseDto> {
    const expense = await this.prisma.expense.findFirst({
      where: { id: expenseId, organizationId: user.organizationId },
    });
    if (!expense) {
      throw new NotFoundException("Расход не найден");
    }
    if (expense.status !== ExpenseStatus.CONFIRMED) {
      throw new BadRequestException("Сначала подтвердите расход");
    }
    const balanceDue = expense.amount.toNumber() - expense.amountPaid.toNumber();
    if (dto.amount > balanceDue) {
      throw new BadRequestException("Сумма оплаты превышает остаток задолженности");
    }
    const account = await this.prisma.cashAccount.findFirst({
      where: { id: dto.accountId, organizationId: user.organizationId },
    });
    if (!account || !account.isActive) {
      throw new BadRequestException("Счёт не найден или заархивирован");
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      await this.cashMovementsService.recordMovement(tx, {
        organizationId: user.organizationId,
        accountId: dto.accountId,
        type: CashMovementType.EXPENSE_PAYMENT,
        amount: dto.amount,
        categoryId: expense.categoryId ?? undefined,
        expenseId: expense.id,
        reason: expense.description ?? undefined,
        createdById: user.id,
      });
      return tx.expense.update({
        where: { id: expenseId },
        data: { amountPaid: { increment: dto.amount } },
        include: EXPENSE_INCLUDE,
      });
    });

    return this.toExpenseDto(updated);
  }

  // Values every product currently on hand as an asset — for the "Запуск
  // финансового учёта" opening balance and for anyone wanting a current
  // stock valuation later. RAW_MATERIAL uses Product.price directly (that
  // field IS cost for raw materials — see the schema comment). FINISHED_GOOD
  // NEVER uses Product.price (that's the sale price for that type); it goes
  // through the same recipe-cost/purchase-cost resolution as P&L COGS.
  // Products with neither a recipe nor purchase history are reported with
  // hasCostData=false and excluded from totalValue rather than guessed at.
  async getInventoryValuation(organizationId: string): Promise<InventoryValuationDto> {
    const [stockLevels, finishedGoodCosts] = await Promise.all([
      this.prisma.stockLevel.findMany({
        where: { organizationId, quantity: { gt: 0 } },
        include: { product: true, location: true },
      }),
      this.costing.currentUnitCosts(organizationId),
    ]);

    let totalValue = 0;
    let unknownValueLineItems = 0;
    const byProduct = stockLevels.map((level) => {
      const quantity = level.quantity.toNumber();
      const unitCost = finishedGoodCosts.get(level.productId)?.unitCost ?? null;
      const hasCostData = unitCost !== null;
      if (!hasCostData) unknownValueLineItems += 1;
      const value = hasCostData ? round2(unitCost * quantity) : 0;
      totalValue += value;

      return {
        productId: level.productId,
        productName: level.product.name,
        locationId: level.locationId,
        locationName: level.location.name,
        unit: level.product.unit as Unit,
        quantity,
        unitCost,
        value,
        hasCostData,
      };
    });

    byProduct.sort((a, b) => b.value - a.value);

    return { totalValue: round2(totalValue), unknownValueLineItems, byProduct };
  }

  // ОПиУ with a column per point plus «Итого» (ТЗ §8.2). Each column IS that
  // point's own P&L; whatever the network has that no point has goes to one
  // «Не отнесено к точкам» column, so the columns always add up to «Итого».
  async getPnlByLocation(organizationId: string, from: Date, to: Date): Promise<PnlByLocationDto> {
    const locations = await this.prisma.location.findMany({ where: { organizationId, isActive: true }, orderBy: { name: "asc" }, select: { id: true, name: true } });
    const [total, ...perPoint] = await Promise.all([
      this.getProfitAndLoss(organizationId, from, to),
      ...locations.map((l) => this.getProfitAndLoss(organizationId, from, to, l.id, { ownExpensesOnly: true })),
    ]);
    const pick = (p: ProfitAndLossDto): PnlFiguresDto => ({
      grossRevenue: p.grossRevenue,
      discountsTotal: p.discountsTotal,
      returnsTotal: p.returnsTotal,
      netRevenue: p.netRevenue,
      cogs: p.cogs,
      grossProfit: p.grossProfit,
      grossMarginPercent: p.grossMarginPercent,
      inventoryLosses: p.inventoryLosses,
      expensesTotal: p.expensesTotal,
      depreciation: p.depreciation,
      operatingProfit: p.operatingProfit,
      otherResult: p.otherResult,
      profitBeforeTax: p.profitBeforeTax,
      incomeTax: p.incomeTax,
      netProfit: p.netProfit,
    });
    const columns = locations.map((l, i) => ({ locationId: l.id, locationName: l.name, figures: pick(perPoint[i]) }));
    const totalFigures = pick(total);
    const keys = Object.keys(totalFigures) as (keyof PnlFiguresDto)[];
    const rest = {} as Record<keyof PnlFiguresDto, number | null>;
    for (const k of keys) {
      if (k === "grossMarginPercent") continue;
      const t = totalFigures[k];
      rest[k] = t === null ? null : round2(t - columns.reduce((s, c) => s + ((c.figures[k] as number | null) ?? 0), 0));
    }
    const restNet = rest.netRevenue ?? 0;
    rest.grossMarginPercent = restNet > 0 ? round2(((rest.grossProfit ?? 0) / restNet) * 100) : null;
    const hasRest = keys.some((k) => k !== "grossMarginPercent" && (rest[k] ?? 0) !== 0);
    // A point with nothing at all in the period is left out.
    const active = columns.filter((c) => keys.some((k) => k !== "grossMarginPercent" && ((c.figures[k] as number | null) ?? 0) !== 0));
    return {
      from: from.toISOString(),
      to: to.toISOString(),
      columns: hasRest ? [...active, { locationId: null, locationName: "Не отнесено к точкам", figures: rest as unknown as PnlFiguresDto }] : active,
      total: totalFigures,
    };
  }

  async getProfitAndLoss(
    organizationId: string,
    from: Date,
    to: Date,
    locationId?: string,
    // A point's P&L normally carries the company-wide expenses too (no point on
    // them); «ОПиУ по точкам» asks for the point's own only, so the columns add up.
    options: { ownExpensesOnly?: boolean } = {},
  ): Promise<ProfitAndLossDto> {
    const saleWhere = { organizationId, soldAt: { gte: from, lte: to }, ...(locationId ? { locationId } : {}) };
    const [saleTotals, soldLines, returns, movements, expenses] = await Promise.all([
      this.prisma.sale.aggregate({ where: saleWhere, _sum: { totalAmount: true, consignmentAmount: true } }),
      // Lines that are the same in everything a figure is computed from come as ONE row with their count: the
      // rounding is still done per line (round2 × count), so the result is the same to the тиын, while a month
      // of checks no longer has to fit in the server's memory (it did not: 29.12.2026).
      this.prisma.saleItem.groupBy({
        by: ["productId", "quantity", "unitPrice", "fullUnitPrice", "unitCost", "consignmentUnitCost"],
        // Somebody else's goods sold «под реализацию»: collected for their owner,
        // not our revenue, cost or margin.
        where: { consignmentSupplierId: null, sale: saleWhere },
        _sum: { subtotal: true },
        _count: { _all: true },
      }),
      // Returns belong to the period they were handed back in, not the period
      // of the sale they reverse.
      this.prisma.saleReturn.findMany({
        where: {
          organizationId,
          returnedAt: { gte: from, lte: to },
          ...(locationId ? { locationId } : {}),
        },
        select: {
          restocked: true,
          totalAmount: true,
          consignmentAmount: true,
          items: { select: { productId: true, quantity: true, subtotal: true, unitCost: true, consignmentUnitCost: true, consignmentSupplierId: true } },
        },
      }),
      // Stock that left or was corrected without a sale. A return-linked
      // WRITE_OFF is only the marker of a scrapped return (zero stock effect,
      // and its cost stays in COGS) — it is NOT an inventory loss.
      this.prisma.stockMovement.findMany({
        where: {
          organizationId,
          createdAt: { gte: from, lte: to },
          ...(locationId ? { locationId } : {}),
          // An erroneous receipt/write-off pair that was annulled is no loss.
          voidLine: null,
          OR: [
            { type: StockMovementType.WRITE_OFF, saleReturnId: null },
            { type: StockMovementType.ADJUSTMENT },
          ],
        },
        select: { productId: true, type: true, quantity: true, unitCost: true, stocktakeId: true },
      }),
      // Only confirmed obligations count toward P&L — a draft expense isn't
      // a real cost yet, a cancelled one never was.
      this.prisma.expense.findMany({
        where: {
          organizationId,
          status: ExpenseStatus.CONFIRMED,
          incurredOn: { gte: from, lte: to },
          ...(locationId ? (options.ownExpensesOnly ? { locationId } : { OR: [{ locationId }, { locationId: null }] }) : {}),
        },
        include: { categoryRef: true },
      }),
    ]);

    const ownReturnItems = returns.flatMap((r) => r.items.filter((i) => !i.consignmentSupplierId));
    const names = new Map(
      (
        await this.prisma.product.findMany({
          where: { id: { in: [...new Set([...soldLines, ...ownReturnItems].map((i) => i.productId))] } },
          select: { id: true, name: true },
        })
      ).map((p) => [p.id, p.name]),
    );
    // Today's cost is asked for only where a line has no cost of its own.
    const unstamped = [
      ...new Set([
        ...[...soldLines, ...ownReturnItems].filter((i) => !i.unitCost && !i.consignmentUnitCost).map((i) => i.productId),
        ...movements.filter((m) => !m.unitCost).map((m) => m.productId),
      ]),
    ];
    const currentCosts = unstamped.length > 0 ? await this.costing.currentUnitCosts(organizationId, this.prisma, unstamped) : new Map<string, { unitCost: number }>();

    // Unit cost for a line: the snapshot taken when it happened; consignment
    // terms for older consignment lines; only then TODAY's cost. The source is
    // counted so a report can say how much of its cost can still move.
    const coverage: CostCoverageDto = { snapshotLines: 0, fallbackLines: 0, unknownLines: 0 };
    const costOf = (
      snapshot: { toNumber: () => number } | null,
      consignment: { toNumber: () => number } | null,
      productId: string,
      lines = 1,
    ): number | null => {
      if (snapshot) {
        coverage.snapshotLines += lines;
        return snapshot.toNumber();
      }
      if (consignment) {
        coverage.snapshotLines += lines;
        return consignment.toNumber();
      }
      const current = currentCosts.get(productId);
      if (current) {
        coverage.fallbackLines += lines;
        return current.unitCost;
      }
      coverage.unknownLines += lines;
      return null;
    };

    const byProductMap = new Map<string, ProductPnLDto>();
    const productRow = (productId: string, name: string): ProductPnLDto => {
      let row = byProductMap.get(productId);
      if (!row) {
        row = {
          productId,
          productName: name,
          quantitySold: 0,
          revenue: 0,
          cogs: 0,
          grossProfit: 0,
          marginPercent: null,
          markupPercent: null,
          hasCostData: true,
        };
        byProductMap.set(productId, row);
      }
      return row;
    };

    let unknownCostLineItems = 0;
    let discountsTotal = 0;
    for (const line of soldLines) {
      const count = line._count._all;
      const quantity = line.quantity.toNumber();
      const unitCost = costOf(line.unitCost, line.consignmentUnitCost, line.productId, count);
      const hasCost = unitCost !== null;
      if (!hasCost) unknownCostLineItems += count;
      const row = productRow(line.productId, names.get(line.productId) ?? "");
      row.quantitySold += quantity * count;
      row.revenue += line._sum.subtotal?.toNumber() ?? 0;
      row.cogs += hasCost ? round2(unitCost * quantity) * count : 0;
      row.hasCostData = row.hasCostData && hasCost;
      if (line.fullUnitPrice) {
        discountsTotal += round2((line.fullUnitPrice.toNumber() - line.unitPrice.toNumber()) * quantity) * count;
      }
    }

    // Returns: revenue always reverses. Cost of goods reverses only when the
    // goods went back on the shelf — a scrapped return keeps its COGS, the
    // loaf really was made and is really gone. Cost reverses at what the SALE
    // booked (copied onto the return line), never at today's cost.
    for (const ret of returns) {
      for (const item of ret.items) {
        if (item.consignmentSupplierId) continue;
        const quantity = item.quantity.toNumber();
        const row = productRow(item.productId, names.get(item.productId) ?? "");
        row.quantitySold -= quantity;
        row.revenue -= item.subtotal.toNumber();
        if (ret.restocked) {
          const unitCost = costOf(item.unitCost, item.consignmentUnitCost, item.productId);
          if (unitCost !== null) row.cogs -= round2(unitCost * quantity);
        }
      }
    }

    // The month-end cost corrections recorded at close for months inside the
    // range (network-wide, so not on a single point's P&L): each product's cost
    // of goods moves by its own correction, losses get one line of their own.
    const corrections = locationId ? [] : await correctionsInRange(this.prisma, organizationId, from, to);
    let correctionLoss = 0;
    let correctionLossLines = 0;
    for (const correction of corrections) {
      for (const line of correction.lines) {
        const cogsDelta = cogsDeltaOf(line);
        if (cogsDelta !== 0) productRow(line.productId, line.productName).cogs += cogsDelta;
        const lossDelta = lossDeltaOf(line);
        if (lossDelta !== 0) correctionLossLines += 1;
      }
      correctionLoss += correction.lossAmount;
    }

    const byProduct = Array.from(byProductMap.values())
      .map((p) => {
        const revenue = round2(p.revenue);
        const cogs = round2(p.cogs);
        return {
          ...p,
          quantitySold: round3(p.quantitySold),
          revenue,
          cogs,
          grossProfit: round2(revenue - cogs),
          marginPercent: revenue > 0 ? ((revenue - cogs) / revenue) * 100 : null,
          markupPercent: p.hasCostData && cogs > 0 ? ((revenue - cogs) / cogs) * 100 : null,
        };
      })
      .sort((a, b) => b.revenue - a.revenue);

    // Own sales only: what was collected for consignment goods is not revenue.
    const soldConsignment = saleTotals._sum.consignmentAmount?.toNumber() ?? 0;
    const salesTotal = round2((saleTotals._sum.totalAmount?.toNumber() ?? 0) - soldConsignment);
    const returnsTotal = round2(returns.reduce((sum, r) => sum + r.totalAmount.toNumber() - r.consignmentAmount.toNumber(), 0));
    const consignmentTurnover = round2(
      soldConsignment -
        returns.reduce((sum, r) => sum + r.consignmentAmount.toNumber(), 0),
    );
    discountsTotal = round2(discountsTotal);
    const grossRevenue = round2(salesTotal + discountsTotal);
    const netRevenue = round2(grossRevenue - discountsTotal - returnsTotal);
    const cogs = round2(byProduct.reduce((sum, p) => sum + p.cogs, 0));
    const grossProfit = round2(netRevenue - cogs);
    const grossMarginPercent = netRevenue > 0 ? (grossProfit / netRevenue) * 100 : null;

    // Inventory losses: signed stock effect × the cost stamped on the row.
    // A shortage is a loss (+), a surplus a gain (−); write-offs are always losses.
    const lossByKind = new Map<InventoryLossKind, { amount: number; count: number }>();
    let unknownCostLossItems = 0;
    for (const m of movements) {
      const kind =
        m.type === StockMovementType.WRITE_OFF
          ? InventoryLossKind.WRITE_OFF
          : m.stocktakeId
            ? InventoryLossKind.STOCKTAKE
            : InventoryLossKind.ADJUSTMENT;
      // Loss quantity: write-off rows store a positive quantity that leaves
      // stock; adjustments store the signed delta, so a shortage is negative.
      const lossQuantity = m.type === StockMovementType.WRITE_OFF ? m.quantity.toNumber() : -m.quantity.toNumber();
      const unitCost = costOf(m.unitCost, null, m.productId);
      if (unitCost === null) {
        unknownCostLossItems += 1;
        continue;
      }
      const entry = lossByKind.get(kind) ?? { amount: 0, count: 0 };
      entry.amount += round2(lossQuantity * unitCost);
      entry.count += 1;
      lossByKind.set(kind, entry);
    }
    if (corrections.length > 0 && round2(correctionLoss) !== 0) {
      lossByKind.set(InventoryLossKind.COST_CORRECTION, { amount: round2(correctionLoss), count: correctionLossLines });
    }
    const inventoryLossLines: InventoryLossLineDto[] = Array.from(lossByKind.entries()).map(([kind, v]) => ({
      kind,
      label: INVENTORY_LOSS_KIND_LABELS_RU[kind],
      amount: round2(v.amount),
      count: v.count,
    }));
    const inventoryLosses = round2(inventoryLossLines.reduce((sum, l) => sum + l.amount, 0));

    // Expenses by what their category says they are (single rule set shared
    // with the cash-flow statement): operating expense, other/financial result,
    // recorded income tax, or a capital purchase that never reaches the P&L. A
    // category with no classification keeps counting as an operating expense —
    // what the system has always done — and is reported as such.
    const results = await this.categoryResults(organizationId, from, to, locationId, expenses, options.ownExpensesOnly);
    const extras = await this.periodExtras(organizationId, from, to, locationId);
    const expensesTotal = round2(results.operatingExpenses);
    const operatingProfit = round2(grossProfit - inventoryLosses - expensesTotal - extras.depreciation);
    const otherResult = round2(results.otherResult + extras.otherResult);
    const profitBeforeTax = round2(operatingProfit + otherResult);
    // Income tax has no approved policy: what was RECORDED is shown; without any
    // record it is unknown (null), never assumed to be 0%. Either way the bottom
    // line stays preliminary until the policy exists.
    const incomeTax: number | null = results.taxRecorded ? round2(results.incomeTax) : null;
    const notConfigured = [NotConfiguredItem.INCOME_TAX, ...extras.notConfigured];

    return {
      from: from.toISOString(),
      to: to.toISOString(),
      grossRevenue,
      discountsTotal,
      returnsTotal,
      netRevenue,
      revenue: netRevenue,
      cogs,
      grossProfit,
      grossMarginPercent,
      inventoryLosses,
      inventoryLossLines,
      unknownCostLossItems,
      expensesTotal,
      depreciation: extras.depreciation,
      operatingProfit,
      otherResult,
      profitBeforeTax,
      incomeTax,
      unclassifiedExpensesTotal: round2(results.unclassifiedExpenses),
      capitalizedExpensesTotal: round2(results.capitalized),
      operatingExpenseLines: articleLines(results.operatingLines),
      otherResultLines: articleLines(
        extras.otherResult !== 0 ? new Map([...results.otherLines, ["Выбытие основных средств", extras.otherResult]]) : results.otherLines,
      ),
      netProfit: round2(profitBeforeTax - (incomeTax ?? 0)),
      netProfitStatus: notConfigured.length === 0 ? NetProfitStatus.COMPLETE : NetProfitStatus.PRELIMINARY,
      notConfigured,
      unknownCostLineItems,
      consignmentTurnover,
      costCoverage: coverage,
      costingMethod: this.costing.methodLabel,
      byProduct,
    };
  }

  // The P&L split by business direction (опт / розница / заказы); common costs
  // by share of net revenue. Totals are this same period's P&L.
  async getPnlByDirection(organizationId: string, from: Date, to: Date, locationId?: string) {
    const [pnl, allocation] = await Promise.all([this.getProfitAndLoss(organizationId, from, to, locationId), this.getDirectionAllocation(organizationId)]);
    return buildDirectionPnl(this.prisma, this.costing, pnl, organizationId, from, to, locationId, allocation);
  }

  async getDirectionAllocation(organizationId: string): Promise<DirectionAllocationDto> {
    const org = await this.prisma.organization.findUniqueOrThrow({
      where: { id: organizationId },
      select: { directionAllocationBase: true, directionAllocationShares: true },
    });
    const base = Object.values(DirectionAllocationBase).includes(org.directionAllocationBase as DirectionAllocationBase)
      ? (org.directionAllocationBase as DirectionAllocationBase)
      : DirectionAllocationBase.REVENUE;
    if (base !== DirectionAllocationBase.MANUAL) return { base, shares: null };
    // Percentages stored before the directory are keyed by the system key: read them by id.
    const { system } = await loadDirectionContext(this.prisma, organizationId);
    const stored = (org.directionAllocationShares as Record<string, number> | null) ?? {};
    const shares = Object.fromEntries(
      Object.entries(stored).map(([key, v]) => [system[key as BusinessDirection] ?? key, v]),
    );
    return { base, shares };
  }

  // Management view only: changes how «Прибыль по направлениям» shares common costs, nothing in the books.
  async setDirectionAllocation(organizationId: string, actorId: string, dto: DirectionAllocationDto): Promise<DirectionAllocationDto> {
    if (!Object.values(DirectionAllocationBase).includes(dto.base)) throw new BadRequestException("Неизвестная база распределения");
    let shares: Record<string, number> | null = null;
    if (dto.base === DirectionAllocationBase.MANUAL) {
      const ids = (await loadDirectionContext(this.prisma, organizationId)).directions.filter((d) => d.isActive).map((d) => d.id);
      const problem = directionSharesError(dto.shares, ids);
      if (problem) throw new BadRequestException(problem);
      shares = Object.fromEntries(ids.map((d) => [d, round2(dto.shares?.[d] ?? 0)]));
    }
    const before = await this.getDirectionAllocation(organizationId);
    await audited(
      this.prisma,
      { organizationId, actorId, action: "directionAllocation.update", entityType: "Organization", entityId: organizationId, before },
      async (tx) => {
        await tx.organization.update({
          where: { id: organizationId },
          data: { directionAllocationBase: dto.base, directionAllocationShares: shares ?? Prisma.DbNull },
        });
        return { result: true, after: { base: dto.base, shares } };
      },
    );
    return { base: dto.base, shares };
  }

  // One product's row of the P&L, opened up. Totals follow getProfitAndLoss
  // line for line (same cost order: stamp, consignment terms, today's cost), so
  // the detail always adds up to the row it was opened from.
  async getProductPnlDetail(
    organizationId: string,
    productId: string,
    from: Date,
    to: Date,
    locationId?: string,
  ): Promise<ProductPnLDetailDto> {
    const product = await this.prisma.product.findFirst({ where: { id: productId, organizationId } });
    if (!product) throw new NotFoundException("Товар не найден");
    const [saleItems, returnItems, currentCosts] = await Promise.all([
      this.prisma.saleItem.findMany({
        where: {
          productId,
          consignmentSupplierId: null,
          sale: { organizationId, soldAt: { gte: from, lte: to }, ...(locationId ? { locationId } : {}) },
        },
        include: { sale: { select: { soldAt: true, locationId: true, location: { select: { name: true } } } } },
      }),
      this.prisma.saleReturnItem.findMany({
        where: {
          productId,
          consignmentSupplierId: null,
          saleReturn: { organizationId, returnedAt: { gte: from, lte: to }, ...(locationId ? { locationId } : {}) },
        },
        include: { saleReturn: { select: { restocked: true, locationId: true, location: { select: { name: true } } } } },
      }),
      this.costing.currentUnitCosts(organizationId, this.prisma, [productId]),
    ]);
    const current = currentCosts.get(productId) ?? null;

    type Source = { key: ProductCostSourceKey; unitCost: number | null };
    const sourceOf = (unitCost: Prisma.Decimal | null, costBasis: string | null, consignment: Prisma.Decimal | null): Source => {
      if (unitCost) return { key: (costBasis as CostBasis | null) ?? "STAMPED", unitCost: unitCost.toNumber() };
      if (consignment) return { key: CostBasis.CONSIGNMENT_TERMS, unitCost: consignment.toNumber() };
      if (current) return { key: "CURRENT", unitCost: current.unitCost };
      return { key: "NONE", unitCost: null };
    };

    const sources = new Map<ProductCostSourceKey, ProductCostSourceDto>();
    const unitCosts = new Map<string, ProductUnitCostRowDto>();
    const prices = new Map<string, ProductPriceRowDto>();
    const locations = new Map<string, ProductLocationRowDto>();
    const locationRow = (id: string, name: string) => {
      let row = locations.get(id);
      if (!row) {
        row = { locationId: id, locationName: name, quantity: 0, revenue: 0, cogs: 0, hasCostData: true };
        locations.set(id, row);
      }
      return row;
    };

    let salesQuantity = 0;
    let salesRevenue = 0;
    let salesCogs = 0;
    let discounts = 0;
    let hasCostData = true;
    for (const item of saleItems) {
      const quantity = item.quantity.toNumber();
      const subtotal = item.subtotal.toNumber();
      const source = sourceOf(item.unitCost, item.costBasis, item.consignmentUnitCost);
      const cogs = source.unitCost !== null ? round2(source.unitCost * quantity) : 0;
      salesQuantity += quantity;
      salesRevenue += subtotal;
      salesCogs += cogs;
      if (source.unitCost === null) hasCostData = false;
      if (item.fullUnitPrice) discounts += round2((item.fullUnitPrice.toNumber() - item.unitPrice.toNumber()) * quantity);

      const bySource = sources.get(source.key) ?? { source: source.key, quantity: 0, cogs: 0 };
      bySource.quantity += quantity;
      bySource.cogs += cogs;
      sources.set(source.key, bySource);

      const at = item.sale.soldAt.toISOString();
      const costKey = source.unitCost === null ? "none" : round2(source.unitCost).toFixed(2);
      const byCost = unitCosts.get(costKey) ?? { unitCost: source.unitCost === null ? null : round2(source.unitCost), quantity: 0, firstAt: at, lastAt: at };
      byCost.quantity += quantity;
      if (at < byCost.firstAt) byCost.firstAt = at;
      if (at > byCost.lastAt) byCost.lastAt = at;
      unitCosts.set(costKey, byCost);

      const full = item.fullUnitPrice?.toNumber() ?? null;
      const priceKey = `${item.unitPrice.toFixed(2)}|${full ?? ""}`;
      const byPrice = prices.get(priceKey) ?? { unitPrice: item.unitPrice.toNumber(), fullUnitPrice: full, quantity: 0, revenue: 0 };
      byPrice.quantity += quantity;
      byPrice.revenue += subtotal;
      prices.set(priceKey, byPrice);

      const byLocation = locationRow(item.sale.locationId, item.sale.location.name);
      byLocation.quantity += quantity;
      byLocation.revenue += subtotal;
      byLocation.cogs += cogs;
      byLocation.hasCostData = byLocation.hasCostData && source.unitCost !== null;
    }

    // Returns as in the P&L: revenue always reverses, cost only for goods put
    // back on the shelf, at what the sale booked.
    let returnsQuantity = 0;
    let returnsRevenue = 0;
    let returnsCogs = 0;
    for (const item of returnItems) {
      const quantity = item.quantity.toNumber();
      const subtotal = item.subtotal.toNumber();
      let cogs = 0;
      if (item.saleReturn.restocked) {
        const source = sourceOf(item.unitCost, null, item.consignmentUnitCost);
        if (source.unitCost !== null) cogs = round2(source.unitCost * quantity);
      }
      returnsQuantity += quantity;
      returnsRevenue += subtotal;
      returnsCogs += cogs;
      const byLocation = locationRow(item.saleReturn.locationId, item.saleReturn.location.name);
      byLocation.quantity -= quantity;
      byLocation.revenue -= subtotal;
      byLocation.cogs -= cogs;
    }

    const quantitySold = round3(salesQuantity - returnsQuantity);
    const revenue = round2(salesRevenue - returnsRevenue);
    // The month-end cost correction of this product, as on the P&L row.
    if (!locationId) {
      let correction = 0;
      for (const c of await correctionsInRange(this.prisma, organizationId, from, to)) {
        for (const line of c.lines) if (line.productId === productId) correction += cogsDeltaOf(line);
      }
      correction = round2(correction);
      if (correction !== 0) {
        salesCogs += correction;
        sources.set("COST_CORRECTION", { source: "COST_CORRECTION", quantity: 0, cogs: correction });
      }
    }
    const cogs = round2(salesCogs - returnsCogs);
    return {
      productId,
      productName: product.name,
      productType: product.type as ProductType,
      unit: product.unit as Unit,
      from: from.toISOString(),
      to: to.toISOString(),
      quantitySold,
      revenue,
      cogs,
      grossProfit: round2(revenue - cogs),
      marginPercent: revenue > 0 ? ((revenue - cogs) / revenue) * 100 : null,
      markupPercent: hasCostData && cogs > 0 ? ((revenue - cogs) / cogs) * 100 : null,
      hasCostData,
      salesQuantity: round3(salesQuantity),
      salesRevenue: round2(salesRevenue),
      returnsQuantity: round3(returnsQuantity),
      returnsRevenue: round2(returnsRevenue),
      returnsCogs: round2(returnsCogs),
      discounts: round2(discounts),
      averagePrice: quantitySold > 0 ? round2(revenue / quantitySold) : null,
      averageUnitCost: quantitySold > 0 && hasCostData ? round2(cogs / quantitySold) : null,
      currentUnitCost: current ? round2(current.unitCost) : null,
      currentCostBasis: current?.basis ?? null,
      costSources: [...sources.values()]
        .map((s) => ({ ...s, quantity: round3(s.quantity), cogs: round2(s.cogs) }))
        .sort((a, b) => b.quantity - a.quantity),
      unitCosts: [...unitCosts.values()].map((u) => ({ ...u, quantity: round3(u.quantity) })).sort((a, b) => a.firstAt.localeCompare(b.firstAt)),
      prices: [...prices.values()]
        .map((p) => ({ ...p, quantity: round3(p.quantity), revenue: round2(p.revenue) }))
        .sort((a, b) => b.quantity - a.quantity),
      byLocation: [...locations.values()]
        .map((l) => ({ ...l, quantity: round3(l.quantity), revenue: round2(l.revenue), cogs: round2(l.cogs) }))
        .sort((a, b) => b.revenue - a.revenue),
    };
  }

  private async categoryResults(
    organizationId: string,
    from: Date,
    to: Date,
    locationId: string | undefined,
    expenses: { amount: { toNumber: () => number }; categoryRef: { name: string; pnlTreatment: string; cashActivity: string; balanceTreatment: string } | null }[],
    ownOnly = false,
  ) {
    const out = {
      operatingExpenses: 0,
      otherResult: 0,
      incomeTax: 0,
      taxRecorded: false,
      unclassifiedExpenses: 0,
      capitalized: 0,
      // ТЗ §8.2: the same figures by article (ФОТ, аренда, проценты по кредитам…).
      operatingLines: new Map<string, number>(),
      otherLines: new Map<string, number>(),
    };
    const bump = (map: Map<string, number>, label: string, amount: number) => map.set(label, (map.get(label) ?? 0) + amount);
    const add = (line: PnlLine | null, amount: number, label = "Без статьи") => {
      switch (line) {
        case PnlLine.OPERATING_EXPENSE:
          out.operatingExpenses += amount;
          bump(out.operatingLines, label, amount);
          break;
        case PnlLine.OTHER_EXPENSE:
        case PnlLine.FINANCIAL_EXPENSE:
          out.otherResult -= amount;
          bump(out.otherLines, label, -amount);
          break;
        case PnlLine.INCOME_TAX:
          out.incomeTax += amount;
          out.taxRecorded = true;
          break;
        default:
          out.capitalized += amount;
      }
    };
    for (const e of expenses) {
      const effect = expenseAccrualEffect(e.categoryRef);
      const amount = e.amount.toNumber();
      if (effect.unclassified) out.unclassifiedExpenses += amount;
      add(effect.pnlLine, amount, e.categoryRef?.name ?? "Без статьи");
    }

    // Money that is a result by itself, with no expense document behind it: an
    // other-income receipt, a classified cash adjustment, a direct withdrawal
    // booked to an expense category. Only fully classified categories count;
    // the rest are visible in the cash-flow statement as unclassified.
    const direct = await this.prisma.cashMovement.findMany({
      where: {
        organizationId,
        occurredAt: { gte: from, lte: to },
        expenseId: null,
        type: {
          in: [
            CashMovementType.OTHER_INCOME,
            CashMovementType.OTHER_EXPENSE,
            CashMovementType.ADJUSTMENT,
            CashMovementType.CASH_DEPOSIT,
            CashMovementType.CASH_WITHDRAWAL,
          ],
        },
        categoryRef: { isNot: null },
        ...(locationId ? { account: ownOnly ? { locationId } : { OR: [{ locationId }, { locationId: null }] } } : {}),
      },
      include: { categoryRef: true },
    });
    for (const m of direct) {
      const category = m.categoryRef!;
      if (!isCategoryFullyClassified(category)) continue;
      const line = pnlLineOfTreatment(category.pnlTreatment);
      if (!line) continue;
      const signed = signedCashAmount(m.type, m.amount.toNumber());
      if (line === PnlLine.OTHER_INCOME || line === PnlLine.FINANCIAL_INCOME) {
        out.otherResult += signed;
        bump(out.otherLines, category.name, signed);
      } else add(line, -signed, category.name);
    }
    return out;
  }

  // Everything that sits between operating profit and net profit and comes
  // from modules built later (depreciation, financial/other results). Kept as
  // one seam so those phases extend this and nothing else in the P&L.
  private async periodExtras(
    organizationId: string,
    from: Date,
    to: Date,
    locationId?: string,
  ): Promise<{ depreciation: number; otherResult: number; notConfigured: NotConfiguredItem[] }> {
    const scope = locationId ? { OR: [{ locationId }, { locationId: null }] } : {};
    const [entries, disposals, activeAssets, policy] = await Promise.all([
      // Depreciation belongs to the month it was posted for, dated the last
      // instant of that month; it is in the period when that instant is.
      this.prisma.depreciationEntry.findMany({
        where: {
          organizationId,
          year: { gte: from.getUTCFullYear() - 1, lte: to.getUTCFullYear() + 1 },
          asset: scope,
        },
        select: { year: true, month: true, amount: true },
      }),
      this.prisma.fixedAsset.findMany({
        where: { organizationId, status: "DISPOSED", disposedAt: { gte: from, lte: to }, ...scope },
        select: { disposalResult: true },
      }),
      this.prisma.fixedAsset.findMany({
        where: { organizationId, status: "ACTIVE", ...scope },
        select: {
          acquisitionCost: true,
          depreciationMethod: true,
          usefulLifeMonths: true,
          salvageValue: true,
          depreciationStartYear: true,
          depreciationStartMonth: true,
        },
      }),
      this.policyService.get(organizationId),
    ]);

    const depreciation = round2(
      entries
        .filter((e) => {
          const end = monthRange(e.year, e.month).end.getTime();
          return end >= from.getTime() && end <= to.getTime();
        })
        .reduce((sum, e) => sum + e.amount.toNumber(), 0),
    );
    // Gain or loss on assets that left in the period: an "other" result.
    const otherResult = round2(disposals.reduce((sum, d) => sum + (d.disposalResult?.toNumber() ?? 0), 0));

    // An asset that neither depreciates on stated terms nor is explicitly marked
    // "not depreciated" is undecided — and the statement says so.
    const policyMethod =
      policy.depreciationMethod.source === "APPROVED" ? (policy.depreciationMethod.value as DepreciationMethod) : null;
    const policyLife = policy.depreciationUsefulLifeMonths.source === "APPROVED" ? policy.depreciationUsefulLifeMonths.value : null;
    const undecided = activeAssets.some(
      (a) => !resolveDepreciableTerms(a, policyMethod, policyLife) && !isExplicitlyNotDepreciated(a, policyMethod),
    );
    return {
      depreciation,
      otherResult,
      notConfigured: undecided ? [NotConfiguredItem.DEPRECIATION_POLICY] : [],
    };
  }

  // Break-even/contribution-margin analysis for the period — reuses
  // getProfitAndLoss()'s revenue/cogs rather than recomputing them; the only
  // new input is FinanceCategory.costBehavior applied to the same CONFIRMED
  // expenses P&L already counts. Deliberately not a forecast — it answers
  // "at this period's actual margin, what revenue would have covered fixed
  // costs", using this period's own numbers, nothing projected forward.
  async getBreakEven(organizationId: string, from: Date, to: Date, locationId?: string): Promise<BreakEvenDto> {
    const [pnl, expenses] = await Promise.all([
      this.getProfitAndLoss(organizationId, from, to, locationId),
      this.prisma.expense.findMany({
        where: {
          organizationId,
          status: ExpenseStatus.CONFIRMED,
          incurredOn: { gte: from, lte: to },
          ...(locationId ? { OR: [{ locationId }, { locationId: null }] } : {}),
        },
        include: { categoryRef: true },
      }),
    ]);

    let fixedExpensesTotal = 0;
    let variableExpensesTotal = 0;
    let unclassifiedExpensesTotal = 0;
    const fixedByCategory = new Map<string, { categoryName: string; amount: number }>();

    for (const expense of expenses) {
      // Only OPERATING expenses are costs of running the business: a capital
      // purchase, interest or income tax is not part of break-even.
      if (expenseAccrualEffect(expense.categoryRef).pnlLine !== PnlLine.OPERATING_EXPENSE) continue;
      const amount = expense.amount.toNumber();
      const behavior = expense.categoryRef?.costBehavior as CostBehavior | undefined;

      if (behavior === CostBehavior.FIXED) {
        fixedExpensesTotal += amount;
        const key = expense.categoryId ?? "uncategorized";
        const categoryName = expense.categoryRef?.name ?? "Без категории";
        const existing = fixedByCategory.get(key);
        if (existing) {
          existing.amount += amount;
        } else {
          fixedByCategory.set(key, { categoryName, amount });
        }
      } else if (behavior === CostBehavior.VARIABLE) {
        variableExpensesTotal += amount;
      } else {
        unclassifiedExpensesTotal += amount;
      }
    }

    const fixedCostLines: BreakEvenFixedCostLineDto[] = Array.from(fixedByCategory.entries())
      .map(([categoryId, v]) => ({ categoryId, categoryName: v.categoryName, amount: v.amount }))
      .sort((a, b) => b.amount - a.amount);

    const contributionMargin = pnl.revenue - (pnl.cogs + variableExpensesTotal);
    const contributionMarginPercent = pnl.revenue > 0 ? (contributionMargin / pnl.revenue) * 100 : null;

    let status: BreakEvenStatus;
    let breakEvenRevenue: number | null = null;

    if (pnl.revenue <= 0) {
      status = BreakEvenStatus.NO_SALES;
    } else if (fixedExpensesTotal <= 0) {
      status = BreakEvenStatus.NO_FIXED_COSTS_CLASSIFIED;
    } else if (contributionMargin <= 0) {
      status = BreakEvenStatus.NEGATIVE_MARGIN;
    } else {
      status = BreakEvenStatus.OK;
      breakEvenRevenue = fixedExpensesTotal / (contributionMargin / pnl.revenue);
    }

    return {
      from: from.toISOString(),
      to: to.toISOString(),
      status,
      revenue: pnl.revenue,
      cogs: pnl.cogs,
      variableExpensesTotal,
      fixedExpensesTotal,
      unclassifiedExpensesTotal,
      contributionMargin,
      contributionMarginPercent,
      breakEvenRevenue,
      fixedCostLines,
    };
  }

  // Planned-side break-even — the PLAN half of the plan/fact split.
  //
  // Reuses getBreakEven() wholesale for the contribution-margin ratio rather
  // than recomputing revenue/COGS/variable costs, so the planned and actual
  // views can never disagree about margin. The only thing swapped out is the
  // fixed-cost side: booked expenses give way to planned monthly pay rates
  // plus planned recurring costs.
  //
  // The result is always a MONTHLY revenue figure regardless of the selected
  // period — the margin ratio is scale-invariant so it transfers honestly,
  // but pro-rating a month of rent down to one day would read precise and
  // mean nothing.
  //
  // Nothing here writes: planned rows are never converted into Expense or
  // CashMovement, so a plan can never be double-counted against the actuals.
  async getPlannedBreakEven(
    organizationId: string,
    from: Date,
    to: Date,
    locationId?: string,
  ): Promise<PlannedBreakEvenDto> {
    // Location scoping matches the expense convention used throughout
    // Finance: a location-scoped view includes both that location's own
    // costs and organization-wide ones, since org-wide costs really do
    // burden every location.
    const locationFilter = locationId ? { OR: [{ locationId }, { locationId: null }] } : {};

    const [actual, employees, plannedRows] = await Promise.all([
      this.getBreakEven(organizationId, from, to, locationId),
      this.prisma.employee.findMany({
        where: {
          organizationId,
          status: PrismaEmployeeStatus.ACTIVE,
          ...locationFilter,
        },
        include: { compensations: { where: { effectiveTo: null } } },
        orderBy: { fullName: "asc" },
      }),
      this.prisma.plannedFixedCost.findMany({
        where: { organizationId, effectiveTo: null, ...locationFilter },
        include: { category: true, location: true, createdBy: true },
      }),
    ]);

    // Planned payroll: only MONTHLY rates can be summed into a monthly
    // total. Hourly/piece-rate staff have no planned hours or output volume
    // anywhere in the system, so any monthly figure for them would be
    // invented — they are excluded and reported by name instead of being
    // silently dropped, which would make the plan look more complete than
    // it is.
    let payrollTotal = 0;
    let includedEmployeeCount = 0;
    const nonMonthlyByType = new Map<CompensationType, string[]>();
    const withoutRate: string[] = [];

    for (const employee of employees) {
      const activeRate = employee.compensations[0];
      if (!activeRate) {
        withoutRate.push(employee.fullName);
        continue;
      }
      const paymentType = activeRate.paymentType as CompensationType;
      if (paymentType === CompensationType.MONTHLY) {
        payrollTotal += activeRate.amount.toNumber();
        includedEmployeeCount += 1;
      } else {
        const names = nonMonthlyByType.get(paymentType) ?? [];
        names.push(employee.fullName);
        nonMonthlyByType.set(paymentType, names);
      }
    }

    const exclusions: PlannedPayrollExclusionDto[] = [
      ...Array.from(nonMonthlyByType.entries()).map(([paymentType, employeeNames]) => ({
        reason: PayrollExclusionReason.NON_MONTHLY_RATE,
        paymentType,
        employeeCount: employeeNames.length,
        employeeNames,
      })),
      ...(withoutRate.length > 0
        ? [
            {
              reason: PayrollExclusionReason.NO_RATE_SET,
              paymentType: null,
              employeeCount: withoutRate.length,
              employeeNames: withoutRate,
            },
          ]
        : []),
    ];

    const plannedFixedCostLines: PlannedFixedCostDto[] = plannedRows
      .map((row) => ({
        id: row.id,
        categoryId: row.categoryId,
        categoryName: row.category.name,
        locationId: row.locationId,
        locationName: row.location?.name ?? null,
        amount: row.amount.toNumber(),
        effectiveFrom: row.effectiveFrom.toISOString(),
        effectiveTo: null as string | null,
        createdByName: row.createdBy.fullName,
        createdAt: row.createdAt.toISOString(),
      }))
      .sort((a, b) => b.amount - a.amount);

    const plannedOtherFixedTotal = plannedFixedCostLines.reduce((sum, line) => sum + line.amount, 0);
    const plannedFixedTotal = payrollTotal + plannedOtherFixedTotal;

    let status: BreakEvenStatus;
    let breakEvenRevenue: number | null = null;

    if (actual.revenue <= 0) {
      status = BreakEvenStatus.NO_SALES;
    } else if (plannedFixedTotal <= 0) {
      status = BreakEvenStatus.NO_PLANNED_FIXED_COSTS;
    } else if (actual.contributionMargin <= 0) {
      status = BreakEvenStatus.NEGATIVE_MARGIN;
    } else {
      status = BreakEvenStatus.OK;
      breakEvenRevenue = plannedFixedTotal / (actual.contributionMargin / actual.revenue);
    }

    return {
      from: from.toISOString(),
      to: to.toISOString(),
      status,
      revenue: actual.revenue,
      cogs: actual.cogs,
      variableExpensesTotal: actual.variableExpensesTotal,
      contributionMargin: actual.contributionMargin,
      contributionMarginPercent: actual.contributionMarginPercent,
      payroll: { total: payrollTotal, includedEmployeeCount, exclusions },
      plannedOtherFixedTotal,
      plannedFixedTotal,
      plannedFixedCostLines,
      breakEvenRevenue,
    };
  }

  // Sum of every unpaid balance on wholesale customer sales — the same
  // figure the Дебиторская задолженность tab and the dashboard card show,
  // extracted here so getDashboard and the finance-setup status endpoint
  // can't drift apart.
  async getAccountsReceivable(organizationId: string): Promise<number> {
    const unpaidSales = await this.prisma.sale.findMany({
      where: { organizationId, customerId: { not: null } },
      select: { totalAmount: true, amountPaid: true, creditedAmount: true },
    });
    return unpaidSales.reduce(
      (sum, s) => sum + Math.max(0, s.totalAmount.toNumber() - s.amountPaid.toNumber() - s.creditedAmount.toNumber()),
      0,
    );
  }

  // Sum of every unpaid balance on confirmed supplier invoices and
  // confirmed expenses — same figure the Кредиторская задолженность tab
  // and the dashboard card show.
  async getAccountsPayable(organizationId: string): Promise<number> {
    const p = await this.getPayablesBreakdown(organizationId);
    return roundMoney(p.suppliers + p.expenses + p.consignment);
  }

  // The same figure split the way the balance sheet needs it. Supplier invoices
  // (legacy) and received purchase orders are separate documents and are each
  // counted once.
  async getPayablesBreakdown(
    organizationId: string,
  ): Promise<{
    suppliers: number;
    // All unpaid confirmed expenses, payroll included (the payables total stays one figure).
    expenses: number;
    // The part of `expenses` on articles marked «Оплата труда».
    payroll: number;
    consignment: number;
    expensesByArticle: { label: string; amount: number }[];
    payrollByArticle: { label: string; amount: number }[];
  }> {
    const [unpaidInvoices, unpaidExpenses, consignmentOwed, orderPayables] = await Promise.all([
      this.prisma.invoice.findMany({
        where: { organizationId, status: PrismaInvoiceStatus.CONFIRMED },
        select: { totalCost: true, amountPaid: true },
      }),
      this.prisma.expense.findMany({
        where: { organizationId, status: ExpenseStatus.CONFIRMED },
        select: { amount: true, amountPaid: true, categoryRef: { select: { name: true, payroll: true } } },
      }),
      // Goods sold on consignment are money owed to their owner just as much
      // as an unpaid supplier invoice is, and it is owed from the moment they
      // sell — so it belongs in Кредиторская задолженность rather than
      // appearing out of nowhere on the day of the payout.
      this.getConsignmentOwed(organizationId),
      this.getPurchaseOrderPayables(organizationId),
    ]);
    return {
      suppliers: roundMoney(
        unpaidInvoices.reduce((sum, i) => sum + Math.max(0, i.totalCost.toNumber() - i.amountPaid.toNumber()), 0) + orderPayables,
      ),
      expenses: roundMoney(unpaidExpenses.reduce((sum, e) => sum + Math.max(0, e.amount.toNumber() - e.amountPaid.toNumber()), 0)),
      consignment: roundMoney(consignmentOwed),
      payroll: roundMoney(
        unpaidExpenses.reduce((sum, e) => sum + (e.categoryRef?.payroll ? Math.max(0, e.amount.toNumber() - e.amountPaid.toNumber()) : 0), 0),
      ),
      // ТЗ §8.3: unpaid expenses by article — «Оплата труда» articles separately.
      expensesByArticle: owedByArticle(unpaidExpenses.filter((e) => !e.categoryRef?.payroll)),
      payrollByArticle: owedByArticle(unpaidExpenses.filter((e) => e.categoryRef?.payroll)),
    };
  }

  // What is owed on purchase orders that were RECEIVED after the purchasing
  // cutover: the delivered total minus goods returned to the supplier minus
  // payments that have not been reversed (purchaseOrderOwed).
  // A placed order owes nothing, and one received before the cutover is legacy
  // (settled outside the system) — neither is counted. Legacy supplier
  // invoices are counted above, separately, and never through this path, so a
  // delivery cannot be owed twice.
  async getPurchaseOrderPayables(organizationId: string): Promise<number> {
    const org = await this.prisma.organization.findUnique({ where: { id: organizationId }, select: { purchaseCutoverAt: true } });
    if (!org?.purchaseCutoverAt) return 0;
    const orders = await this.prisma.purchaseOrder.findMany({
      where: { organizationId, status: "RECEIVED", receivedAt: { gte: org.purchaseCutoverAt } },
      select: {
        totalCost: true,
        receivedTotal: true,
        payments: { where: { reversedAt: null }, select: { amount: true, reversedAt: true } },
        supplierReturns: { select: { creditedAmount: true, refundedAmount: true } },
      },
    });
    // Goods handed back reduce it, money the supplier gave back for them puts it back.
    return roundMoney(orders.reduce((sum, o) => sum + Math.max(0, purchaseOrderOwed(o)), 0));
  }

  // Money paid or received ahead of the goods, gross (the debts are net of it
  // inside the events, so the balance sheet and the diagnostics add it back):
  // paid — advances on orders not yet received plus what a received order was
  // paid above its delivery; received — customers' advances not yet counted
  // toward a sale.
  async getAdvances(organizationId: string): Promise<{ paid: number; received: number }> {
    const org = await this.prisma.organization.findUnique({ where: { id: organizationId }, select: { purchaseCutoverAt: true } });
    const [placed, received, customers] = await Promise.all([
      this.prisma.purchaseOrderPayment.aggregate({
        where: { organizationId, reversedAt: null, purchaseOrder: { status: "PLACED" } },
        _sum: { amount: true },
      }),
      org?.purchaseCutoverAt
        ? this.prisma.purchaseOrder.findMany({
            where: { organizationId, status: "RECEIVED", receivedAt: { gte: org.purchaseCutoverAt } },
            select: {
              totalCost: true,
              receivedTotal: true,
              payments: { where: { reversedAt: null }, select: { amount: true, reversedAt: true } },
              supplierReturns: { select: { creditedAmount: true, refundedAmount: true } },
            },
          })
        : Promise.resolve([]),
      customerAdvanceBalances(this.prisma as never, organizationId),
    ]);
    const overpaid = received.reduce((sum, o) => sum + Math.max(0, -purchaseOrderOwed(o)), 0);
    return {
      paid: roundMoney((placed._sum.amount?.toNumber() ?? 0) + overpaid),
      received: roundMoney([...customers.values()].reduce((sum, v) => sum + Math.max(0, v), 0)),
    };
  }

  // Collected, minus handed back, minus already paid — the same running balance the
  // Расчёты по реализации screen shows, kept here so the dashboard's
  // Кредиторская задолженность and that screen cannot drift apart.
  //
  // Clamped at zero per supplier: paying one supplier ahead must not quietly
  // cancel out what is genuinely owed to another.
  async getConsignmentOwed(organizationId: string): Promise<number> {
    const [saleItems, returnItems, payments] = await Promise.all([
      this.prisma.saleItem.findMany({
        where: { consignmentSupplierId: { not: null }, sale: { organizationId } },
        select: { consignmentSupplierId: true, subtotal: true },
      }),
      this.prisma.saleReturnItem.findMany({
        where: { consignmentSupplierId: { not: null }, saleReturn: { organizationId } },
        select: { consignmentSupplierId: true, subtotal: true },
      }),
      this.prisma.consignmentPayment.findMany({
        where: { organizationId },
        select: { supplierId: true, amount: true },
      }),
    ]);

    const bySupplier = new Map<string, number>();
    const add = (supplierId: string, delta: number) =>
      bySupplier.set(supplierId, (bySupplier.get(supplierId) ?? 0) + delta);

    for (const item of saleItems) {
      add(item.consignmentSupplierId!, item.subtotal.toNumber());
    }
    for (const item of returnItems) {
      add(item.consignmentSupplierId!, -item.subtotal.toNumber());
    }
    for (const payment of payments) {
      add(payment.supplierId, -payment.amount.toNumber());
    }

    return Number(
      [...bySupplier.values()].reduce((sum, owed) => sum + Math.max(0, owed), 0).toFixed(2),
    );
  }

  // Powers the owner dashboard's at-a-glance cards. Balances/AR/AP are
  // point-in-time (as of now); profit figures cover the given period,
  // defaulting to the current calendar month.
  // ДДС — движение денежных средств over a period.
  //
  // The dashboard already answers "what moved today". This answers the
  // month-scale question the owner plans against: where the money came from,
  // where it went, and whether the period ended fuller than it started.
  //
  // Opening balance is derived from every movement BEFORE `from` rather than
  // read off the account, so the statement reconciles for ANY period asked
  // for, not just one ending today: opening + inflow − outflow is always the
  // closing balance. Closing is then computed the same way rather than taken
  // from CashAccount.currentBalance, because a period ending in the past must
  // not report today's balance as its own.
  //
  // ADJUSTMENT is signed (mirroring StockMovement) and so is classified by
  // the sign of its amount, not by its type — the same rule the dashboard and
  // the Telegram bot already use.
  // The point / account filter of the ДДС: which point each movement and account belongs to.
  private async cashScopeIndex(organizationId: string, scope: CashScope): Promise<CashScopeIndex | undefined> {
    if (!scope.locationId && !scope.direction) return undefined;
    const saleRef = { select: { locationId: true, customerId: true, crmOrderId: true } } as const;
    const [movements, accounts, ctx] = await Promise.all([
      this.prisma.cashMovement.findMany({
        where: { organizationId },
        select: {
          id: true,
          type: true,
          customerId: true,
          correctsMovementId: true,
          account: { select: { locationId: true } },
          sale: saleRef,
          saleReturn: { select: { locationId: true, sale: saleRef } },
          expense: { select: { locationId: true, directionId: true } },
          purchaseOrderPayment: { select: { purchaseOrder: { select: { locationId: true } } } },
        },
      }),
      this.prisma.cashAccount.findMany({ where: { organizationId }, select: { id: true, locationId: true } }),
      loadDirectionContext(this.prisma, organizationId),
    ]);
    const ownDirection = (m: (typeof movements)[number]): string | null => {
      if (m.sale) return directionIdOfSale(m.sale, ctx);
      if (m.saleReturn) return directionIdOfSale(m.saleReturn.sale, ctx);
      if (m.expense) return m.expense.directionId ?? null;
      // A wholesale customer's payment with no sale behind it is an advance.
      if (m.type === CashMovementType.CUSTOMER_PAYMENT && m.customerId) return ctx.system[BusinessDirection.WHOLESALE];
      return null;
    };
    const direct = new Map(movements.map((m) => [m.id, ownDirection(m)]));
    return {
      movementLocation: new Map(
        movements.map((m) => [
          m.id,
          m.sale?.locationId ??
            m.saleReturn?.locationId ??
            m.expense?.locationId ??
            m.purchaseOrderPayment?.purchaseOrder.locationId ??
            m.account.locationId ??
            null,
        ]),
      ),
      accountLocation: new Map(accounts.map((a) => [a.id, a.locationId])),
      // A correction follows the movement it corrects.
      movementDirection: new Map(
        movements.map((m) => [m.id, direct.get(m.id) ?? (m.correctsMovementId ? (direct.get(m.correctsMovementId) ?? null) : null)]),
      ),
    };
  }

  private async scopedEvents(organizationId: string, upTo: Date, scope: CashScope) {
    const [events, index] = await Promise.all([this.events.project(organizationId, { upTo }), this.cashScopeIndex(organizationId, scope)]);
    return scopeCashEvents(events, scope, index);
  }

  async getCashFlow(organizationId: string, from: Date, to: Date, scope: CashScope = {}): Promise<CashFlowDto> {
    const [events, allMovements, allAccounts, index] = await Promise.all([
      this.scopedEvents(organizationId, to, scope),
      this.prisma.cashMovement.findMany({
        where: {
          organizationId,
          ...(scope.accountId ? { accountId: scope.accountId } : {}),
          occurredAt: { gte: from, lte: to },
          // Internal transfers and opening balances are not money entering or
          // leaving the business; they have their own place in the statement.
          // Only a gift certificate bought (or paid back) is a transfer that is the buyer's money.
          OR: [
            { type: { notIn: [CashMovementType.TRANSFER_IN, CashMovementType.TRANSFER_OUT, CashMovementType.OPENING_BALANCE] } },
            { type: { in: [CashMovementType.TRANSFER_IN, CashMovementType.TRANSFER_OUT] }, giftCertificateId: { not: null } },
          ],
          // A check paid with a gift certificate moves no money.
          account: { type: { not: CashAccountType.CERTIFICATES } },
        },
        select: { id: true, type: true, amount: true, categoryId: true, categoryRef: { select: { name: true } } },
      }),
      // The statement closes on the business's own money: the participants' personal accounts are not it.
      this.prisma.cashAccount.findMany({ where: { organizationId, type: { notIn: NOT_BUSINESS_MONEY } }, select: { id: true, currentBalance: true } }),
      this.cashScopeIndex(organizationId, scope),
    ]);
    const movements = allMovements.filter(
      (m) =>
        (!scope.locationId || index?.movementLocation.get(m.id) === scope.locationId) &&
        (!scope.direction || (index?.movementDirection?.get(m.id) ?? null) === scope.direction),
    );
    // An account's statement reconciles with that account; a point shares bank accounts, so it has no ledger to match.
    const accounts = scope.accountId ? allAccounts.filter((a) => a.id === scope.accountId) : allAccounts;
    const statement = buildCashFlowFromEvents(events, from, to);

    const signedOf = (type: CashMovementType, amount: number): number =>
      type === CashMovementType.ADJUSTMENT
        ? amount
        : CASH_MOVEMENT_INFLOW_TYPES.includes(type)
          ? amount
          : -amount;

    const inflowByType = new Map<CashMovementType, { amount: number; count: number }>();
    const outflowByType = new Map<CashMovementType, { amount: number; count: number }>();
    const outflowByCategory = new Map<string | null, { categoryName: string; amount: number; count: number }>();
    let uncategorizedOutflow = 0;

    for (const m of movements) {
      const type = m.type as CashMovementType;
      const signed = signedOf(type, m.amount.toNumber());
      // A signed ADJUSTMENT of exactly zero moves nothing and belongs on
      // neither side; counting it as an outflow would inflate the count.
      if (signed === 0) continue;
      const magnitude = Math.abs(signed);
      const bucket = signed > 0 ? inflowByType : outflowByType;
      const entry = bucket.get(type) ?? { amount: 0, count: 0 };
      entry.amount += magnitude;
      entry.count += 1;
      bucket.set(type, entry);

      if (signed > 0) continue;
      // Grouped by category only on the way out: an inflow's category is
      // almost always just "выручка", while it is spending the owner needs
      // broken down to budget against.
      if (!m.categoryId) {
        uncategorizedOutflow += magnitude;
        continue;
      }
      const categoryEntry = outflowByCategory.get(m.categoryId) ?? {
        categoryName: m.categoryRef?.name ?? "Без категории",
        amount: 0,
        count: 0,
      };
      categoryEntry.amount += magnitude;
      categoryEntry.count += 1;
      outflowByCategory.set(m.categoryId, categoryEntry);
    }

    const toLines = (map: Map<CashMovementType, { amount: number; count: number }>): CashFlowLineDto[] =>
      Array.from(map.entries())
        .map(([type, v]) => ({
          type,
          label:
            type === CashMovementType.TRANSFER_IN
              ? CERTIFICATE_SALES_LABEL
              : type === CashMovementType.TRANSFER_OUT
                ? "Возврат денег за сертификат"
                : CASH_MOVEMENT_TYPE_LABELS_RU[type],
          amount: roundMoney(v.amount),
          count: v.count,
        }))
        .sort((a, b) => b.amount - a.amount);

    // The ledger check only applies to a period that runs up to now: the
    // accounts' current balances describe the present, not an earlier date.
    const runsToNow = to.getTime() >= Date.now();
    const accountsBalance = roundMoney(accounts.reduce((sum, a) => sum + a.currentBalance.toNumber(), 0));
    const difference = roundMoney(statement.closingBalance - accountsBalance);

    return {
      from: from.toISOString(),
      to: to.toISOString(),
      openingBalance: statement.openingBalance,
      openingDeclaredInPeriod: statement.openingDeclaredInPeriod,
      closingBalance: statement.closingBalance,
      totalInflow: statement.totalInflow,
      totalOutflow: statement.totalOutflow,
      netFlow: roundMoney(statement.totalInflow - statement.totalOutflow),
      sections: statement.sections,
      internalTransfers: statement.internalTransfers,
      reconciliation: runsToNow && !scope.locationId && !scope.direction ? { accountsBalance, difference, reconciles: difference === 0 } : null,
      inflowByType: toLines(inflowByType),
      outflowByType: toLines(outflowByType),
      outflowByCategory: Array.from(outflowByCategory.entries())
        .map(([categoryId, v]) => ({
          categoryId,
          categoryName: v.categoryName,
          amount: roundMoney(v.amount),
          count: v.count,
        }))
        .sort((a, b) => b.amount - a.amount),
      uncategorizedOutflow: roundMoney(uncategorizedOutflow),
    };
  }

  // ДДС with a column per calendar month (Almaty months), `fromMonth`…`toMonth`
  // inclusive as "YYYY-MM". Live from the events: a closed month's writes are
  // refused, so what it shows cannot differ from the month's frozen snapshot.
  async getCashFlowMonthly(organizationId: string, fromMonth: string, toMonth: string, scope: CashScope = {}): Promise<CashFlowMonthlyDto> {
    const ranges = monthRanges(fromMonth, toMonth);
    const events = await this.scopedEvents(organizationId, ranges[ranges.length - 1].to, scope);
    return buildCashFlowMonthly(events, ranges);
  }

  // The same grid with a column per week (Mon–Sun) or per day.
  async getCashFlowByDate(organizationId: string, granularity: "week" | "day", fromDate: string, toDate: string, scope: CashScope = {}): Promise<CashFlowMonthlyDto> {
    const ranges = granularity === "day" ? dayRanges(fromDate, toDate) : weekRanges(fromDate, toDate);
    const events = await this.scopedEvents(organizationId, ranges[ranges.length - 1].to, scope);
    return buildCashFlowMonthly(events, ranges);
  }

  // The movements behind a cell of the weekly/daily grid: whole days from/to.
  async getCashFlowOperationsByDate(
    organizationId: string,
    section: CashSection,
    label: string,
    fromDate: string,
    toDate: string,
    scope: CashScope = {},
  ): Promise<CashFlowOperationsDto> {
    const ranges = dayRanges(fromDate, toDate, new Date(), 400);
    const to = ranges[ranges.length - 1].to;
    const events = await this.scopedEvents(organizationId, to, scope);
    return cashFlowOperations(events, section, label, ranges[0].from, to);
  }

  // The movements behind one cell of the monthly ДДС (or a row's total: pass the
  // first month as `fromMonth` and the last as `toMonth`).
  async getCashFlowOperations(
    organizationId: string,
    section: CashSection,
    label: string,
    fromMonth: string,
    toMonth: string,
    scope: CashScope = {},
  ): Promise<CashFlowOperationsDto> {
    const ranges = monthRanges(fromMonth, toMonth);
    const from = ranges[0].from;
    const to = ranges[ranges.length - 1].to;
    const events = await this.scopedEvents(organizationId, to, scope);
    return cashFlowOperations(events, section, label, from, to);
  }

  async getDashboard(organizationId: string, from?: Date, to?: Date): Promise<FinanceDashboardDto> {
    const periodTo = to ?? new Date();
    const periodFrom = from ?? new Date(periodTo.getFullYear(), periodTo.getMonth(), 1);

    const startOfToday = startOfZonedDay(new Date());

    const [accounts, todayMovements, accountsReceivable, accountsPayable, pnl] = await Promise.all([
      this.prisma.cashAccount.findMany({ where: { organizationId, isActive: true } }),
      this.prisma.cashMovement.findMany({ where: { organizationId, occurredAt: { gte: startOfToday }, account: { type: { notIn: NOT_BUSINESS_MONEY } } } }),
      this.getAccountsReceivable(organizationId),
      this.getAccountsPayable(organizationId),
      this.getProfitAndLoss(organizationId, periodFrom, periodTo),
    ]);

    const partnerDebts = accounts
      .filter((a) => a.type === CashAccountType.PERSONAL)
      .map((a) => ({ accountId: a.id, name: partnerShortName(a.name), owed: roundMoney(-a.currentBalance.toNumber()) }))
      .sort((a, b) => a.name.localeCompare(b.name, "ru"));
    const cashOnHand = bankAndTills(accounts).reduce((sum, a) => sum + a.currentBalance.toNumber(), 0);
    const bankBalance = accounts
      .filter((a) => a.type === CashAccountType.BANK)
      .reduce((sum, a) => sum + a.currentBalance.toNumber(), 0);
    const cashRegisterBalance = accounts
      .filter((a) => a.type === CashAccountType.CASH)
      .reduce((sum, a) => sum + a.currentBalance.toNumber(), 0);

    let todayInflow = 0;
    let todayOutflow = 0;
    for (const m of todayMovements) {
      const amount = m.amount.toNumber();
      if (m.type === CashMovementType.ADJUSTMENT) {
        if (amount >= 0) todayInflow += amount;
        else todayOutflow += -amount;
      } else if (CASH_MOVEMENT_INFLOW_TYPES.includes(m.type as CashMovementType)) {
        todayInflow += amount;
      } else {
        todayOutflow += amount;
      }
    }

    return {
      cashOnHand,
      bankBalance,
      cashRegisterBalance,
      todayInflow,
      todayOutflow,
      accountsReceivable,
      accountsPayable,
      partnerDebts,
      grossProfit: pnl.grossProfit,
      operatingProfit: pnl.operatingProfit,
      netProfit: pnl.netProfit,
      netProfitStatus: pnl.netProfitStatus,
      notConfigured: pnl.notConfigured,
      period: { from: periodFrom.toISOString(), to: periodTo.toISOString() },
    };
  }

  private toExpenseDto = (expense: {
    id: string;
    locationId: string | null;
    location: { name: string } | null;
    categoryId: string | null;
    categoryRef: { name: string } | null;
    status: string;
    amount: { toNumber: () => number };
    amountPaid: { toNumber: () => number };
    description: string | null;
    incurredOn: Date;
    directionId?: string | null;
    directionRef?: { name: string } | null;
    createdBy: { fullName: string };
  }): ExpenseDto => {
    const amount = expense.amount.toNumber();
    const amountPaid = expense.amountPaid.toNumber();
    const balanceDue = amount - amountPaid;
    return {
      id: expense.id,
      locationId: expense.locationId,
      locationName: expense.location?.name ?? null,
      categoryId: expense.categoryId,
      categoryName: expense.categoryRef?.name ?? null,
      status: expense.status as ExpenseStatus,
      amount,
      amountPaid,
      balanceDue,
      paymentStatus:
        balanceDue <= 0 ? PaymentStatus.PAID : amountPaid > 0 ? PaymentStatus.PARTIALLY_PAID : PaymentStatus.UNPAID,
      description: expense.description,
      incurredOn: expense.incurredOn.toISOString(),
      createdByName: expense.createdBy.fullName,
      directionId: expense.directionId ?? null,
      directionName: expense.directionRef?.name ?? null,
    };
  };
}

// A P&L figure by article, largest first; zero lines left out.
function articleLines(map: Map<string, number>): { label: string; amount: number }[] {
  return [...map]
    .map(([label, amount]) => ({ label, amount: round2(amount) }))
    .filter((l) => l.amount !== 0)
    .sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount));
}

// Unpaid amount of confirmed expenses grouped by article (for the balance sheet breakdowns).
function owedByArticle(expenses: { amount: Prisma.Decimal; amountPaid: Prisma.Decimal; categoryRef: { name: string } | null }[]) {
  return articleLines(
    expenses.reduce((map, e) => {
      const owed = Math.max(0, e.amount.toNumber() - e.amountPaid.toNumber());
      const label = e.categoryRef?.name ?? "Без статьи";
      return owed > 0 ? map.set(label, (map.get(label) ?? 0) + owed) : map;
    }, new Map<string, number>()),
  );
}

const bankAndTills = <T extends { type: string }>(accounts: T[]): T[] => accounts.filter((a) => !NOT_BUSINESS_MONEY.includes(a.type as CashAccountType));
