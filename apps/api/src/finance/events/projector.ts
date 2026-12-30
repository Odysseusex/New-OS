import { Inject, Injectable } from "@nestjs/common";
import { CashAccountType, CashMovementType, FinancialEvent } from "@bakery-os/shared";
import { PrismaService } from "../../prisma/prisma.service";
import { CashMovementSource, cashMovementEvent, transferEvent } from "./cash-events";
import { CategoryLike } from "./rules";
import { purchaseEvents } from "./purchase-events";
import { fixedAssetEvents } from "./fixed-asset-events";
import { accrualEvents } from "./accrual-events";
import { costCorrectionEvents } from "./cost-correction-events";
import { CostingService } from "../../costing/costing.service";
import { inPages } from "../../common/in-pages";
import { DbClient, ProjectionScope, scoped } from "./scope";
export type { DbClient, ProjectionScope } from "./scope";
export { scoped } from "./scope";

export interface ProjectionOptions {
  // Only events that happened at or before this moment. Defaults to everything.
  upTo?: Date;
  scope?: ProjectionScope;
}

const MOVEMENT_SELECT = {
  id: true,
  accountId: true,
  type: true,
  amount: true,
  occurredAt: true,
  categoryId: true,
  expenseId: true,
  invoiceId: true,
  consignmentPaymentId: true,
  purchaseOrderPaymentId: true,
  supplierReturnId: true,
  fixedAssetId: true,
  saleId: true,
  transferGroupId: true,
  categoryRef: true,
  expense: { select: { categoryRef: true } },
  account: { select: { type: true } },
} as const;

// Rebuilds the organization's financial events from its source ledgers and
// documents. Nothing here writes: the result is a pure function of what is
// stored, sorted deterministically, so running it twice over unchanged data
// gives byte-identical output (invariant I5).
@Injectable()
export class FinancialEventProjector {
  constructor(
    // A union type erases the DI token, so it is named explicitly.
    @Inject(PrismaService) private prisma: DbClient,
    private costing: CostingService = new CostingService(prisma as PrismaService),
  ) {}

  // Every event family, side by side. Each source returns its own events; the
  // projector only merges and orders them.
  async project(organizationId: string, opts: ProjectionOptions = {}): Promise<FinancialEvent[]> {
    const parts = await Promise.all([
      this.cashEvents(organizationId, opts),
      purchaseEvents(this.prisma, organizationId, opts),
      fixedAssetEvents(this.prisma, organizationId, opts),
      accrualEvents(this.prisma, this.costing, organizationId, opts),
      costCorrectionEvents(this.prisma, organizationId, opts),
    ]);
    const events = parts.flat();
    // Deterministic order: time, then key. Never insertion order.
    events.sort((a, b) => (a.occurredAt === b.occurredAt ? (a.key < b.key ? -1 : a.key > b.key ? 1 : 0) : a.occurredAt < b.occurredAt ? -1 : 1));
    return events;
  }

  private async cashEvents(organizationId: string, opts: ProjectionOptions): Promise<FinancialEvent[]> {
    const ids = scoped(opts.scope, "cashMovementIds");
    if (ids && ids.length === 0) return [];
    const read = (at: { orderBy: [{ occurredAt: "asc" }, { id: "asc" }] }) =>
      this.prisma.cashMovement.findMany({
        where: { organizationId, ...(ids ? { id: { in: ids } } : {}), ...(opts.upTo ? { occurredAt: { lte: opts.upTo } } : {}) },
        select: MOVEMENT_SELECT,
        ...at,
      });
    const orderBy: [{ occurredAt: "asc" }, { id: "asc" }] = [{ occurredAt: "asc" }, { id: "asc" }];
    // One document's movements at once; a report's — every movement there is — a page at a time.
    let rows = ids ? await read({ orderBy }) : [];
    if (ids) {
      // A transfer is one event over two movements: bring the other leg in.
      const groups = [...new Set(rows.map((r) => r.transferGroupId).filter((g): g is string => !!g))];
      if (groups.length > 0) {
        const known = new Set(rows.map((r) => r.id));
        const legs = await this.prisma.cashMovement.findMany({
          where: { organizationId, transferGroupId: { in: groups }, id: { notIn: [...known] } },
          select: MOVEMENT_SELECT,
        });
        rows = [...rows, ...legs];
      }
    }

    const events: FinancialEvent[] = [];
    const transferGroups = new Map<string, CashMovementSource[]>();
    for await (const page of ids ? [rows] : inPages(read, { size: 3000, orderBy })) for (const row of page) {
      const source: CashMovementSource = {
        id: row.id,
        accountId: row.accountId,
        type: row.type,
        amount: row.amount.toNumber(),
        occurredAt: row.occurredAt,
        categoryId: row.categoryId,
        expenseId: row.expenseId,
        invoiceId: row.invoiceId,
        consignmentPaymentId: row.consignmentPaymentId,
        purchaseOrderPaymentId: row.purchaseOrderPaymentId,
        supplierReturnId: row.supplierReturnId,
        fixedAssetId: row.fixedAssetId,
        saleId: row.saleId,
        transferGroupId: row.transferGroupId,
        personal: row.account.type === CashAccountType.PERSONAL,
        certificate: row.account.type === CashAccountType.CERTIFICATES,
      };
      if (row.type === CashMovementType.TRANSFER_IN || row.type === CashMovementType.TRANSFER_OUT) {
        if (row.transferGroupId) {
          const group = transferGroups.get(row.transferGroupId) ?? [];
          group.push(source);
          transferGroups.set(row.transferGroupId, group);
        } else {
          events.push(transferEvent([source], `transfer:single-${row.id}`));
        }
        continue;
      }
      // An expense payment carries the expense's category when the movement has none of its own.
      const category: CategoryLike | null = row.categoryRef ?? row.expense?.categoryRef ?? null;
      events.push(cashMovementEvent(source, category));
    }
    for (const [group, legs] of transferGroups) events.push(transferEvent(legs, `transfer:${group}`));
    return events;
  }
}
