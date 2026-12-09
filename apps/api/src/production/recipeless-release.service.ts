import { createHash } from "crypto";
import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { ProductType, StockMovementType } from "@prisma/client";
import {
  RecipelessMaterialDto,
  RecipelessReleaseGroupDto,
  RecipelessSettlePreviewDto,
  RecipelessSettleResultDto,
  Unit,
} from "@bakery-os/shared";
import { PrismaService } from "../prisma/prisma.service";
import { AuthenticatedUser } from "../auth/auth.types";
import { recordAudit } from "../audit/audit";
import { round2, round3 } from "../common/money";
import { lockProductRows } from "../common/product-lock";
import { allowsNegativeStock, decrementStock } from "../common/stock-guard";
import { CostingService } from "../costing/costing.service";
import { expandRecipe, loadRecipeIndex } from "../recipes/recipe-tree";

// «Выпуск без техкарты» (owner, 09.12.2026). A baker's note used to stop when a product on it had no active
// техкарта, and the goods sat on the shop's shelf without being on its books. Now such a product is released
// onto the workshop anyway — a PRODUCTION_OUTPUT movement with no batch, stamped at whatever cost the product
// has today (usually none) — and NO raw material is consumed. Production is internal to inventory (no event,
// no P&L), so nothing in the books is invented; the raw materials simply stay on the workshop's books until
// the техкарта exists. Then «Списать сырьё за прошлые выпуски» consumes them for every open release in ONE
// document dated now (PRODUCTION_CONSUMPTION, no batch, stamped at today's cost). Nothing earlier is changed.

type Open = {
  id: string;
  productId: string;
  locationId: string;
  quantity: { toNumber(): number };
  createdAt: Date;
  source: string;
};

const SETTLE_TIMEOUT = { maxWait: 10_000, timeout: 60_000 };

@Injectable()
export class RecipelessReleaseService {
  private costing: CostingService;

  constructor(
    private prisma: PrismaService,
    costing?: CostingService,
  ) {
    this.costing = costing ?? new CostingService(prisma);
  }

  // Puts the products on the workshop's shelf without a техкарта. Only own, tracked finished goods —
  // anything else keeps the old refusal. Returns the release ids.
  async release(
    actor: AuthenticatedUser,
    locationId: string,
    lines: { productId: string; quantity: number }[],
    source: string,
  ): Promise<string[]> {
    const wanted = lines.map((l) => ({ productId: l.productId, quantity: round3(l.quantity) })).filter((l) => l.quantity > 0);
    if (wanted.length === 0) return [];
    const products = await this.prisma.product.findMany({
      where: { organizationId: actor.organizationId, id: { in: wanted.map((l) => l.productId) } },
      select: { id: true, name: true, type: true, trackInventory: true, consignmentSupplierId: true, minQuantity: true },
    });
    const byId = new Map(products.map((p) => [p.id, p]));
    const refused = wanted.filter((l) => {
      const p = byId.get(l.productId);
      return !p || p.type !== ProductType.FINISHED_GOOD || !p.trackInventory || p.consignmentSupplierId;
    });
    if (refused.length > 0) {
      throw new BadRequestException(`Нет действующей техкарты: ${refused.map((l) => byId.get(l.productId)?.name ?? "товар не найден").join(", ")}`);
    }
    const reason = `Выпуск без техкарты, сырьё не списано (${source})`;
    return this.prisma.$transaction(async (tx) => {
      const costs = await this.costing.snapshotCosts(actor.organizationId, wanted.map((l) => l.productId), tx);
      const ids: string[] = [];
      for (const line of wanted) {
        const product = byId.get(line.productId)!;
        const movement = await tx.stockMovement.create({
          data: {
            organizationId: actor.organizationId,
            locationId,
            productId: line.productId,
            type: StockMovementType.PRODUCTION_OUTPUT,
            quantity: line.quantity,
            reason,
            createdById: actor.id,
            ...this.costing.fields(costs.get(line.productId)),
          },
          select: { id: true },
        });
        await tx.stockLevel.upsert({
          where: { locationId_productId: { locationId, productId: line.productId } },
          update: { quantity: { increment: line.quantity } },
          create: { organizationId: actor.organizationId, locationId, productId: line.productId, quantity: line.quantity, minQuantity: product.minQuantity },
        });
        const row = await tx.recipelessRelease.create({
          data: { organizationId: actor.organizationId, productId: line.productId, locationId, quantity: line.quantity, movementId: movement.id, source },
          select: { id: true },
        });
        ids.push(row.id);
      }
      await recordAudit(tx, {
        organizationId: actor.organizationId,
        actorId: actor.id,
        action: "production.recipelessRelease",
        entityType: "Location",
        entityId: locationId,
        after: { source, lines: wanted.map((l) => ({ product: byId.get(l.productId)!.name, quantity: l.quantity })) },
      });
      return ids;
    });
  }

  // Open releases, one row per product and workshop.
  async list(user: AuthenticatedUser): Promise<RecipelessReleaseGroupDto[]> {
    const rows = await this.prisma.recipelessRelease.findMany({
      where: { organizationId: user.organizationId, settledAt: null, ...(user.locationId ? { locationId: user.locationId } : {}) },
      orderBy: { createdAt: "asc" },
    });
    return this.groups(user.organizationId, rows);
  }

  async preview(user: AuthenticatedUser, productId: string, locationId: string): Promise<RecipelessSettlePreviewDto> {
    const open = await this.open(user, productId, locationId);
    return this.plan(user.organizationId, productId, locationId, open);
  }

  // One document dated now: the raw materials of every open release of this product at this workshop.
  async settle(user: AuthenticatedUser, productId: string, locationId: string, signature: string): Promise<RecipelessSettleResultDto> {
    return this.prisma.$transaction(async (tx) => {
      // Two presses never consume twice: the open rows are locked and re-read.
      const locked = await tx.$queryRaw<{ id: string }[]>`
        SELECT "id" FROM "recipeless_releases"
        WHERE "organizationId" = ${user.organizationId} AND "productId" = ${productId} AND "locationId" = ${locationId} AND "settledAt" IS NULL
        ORDER BY "id" FOR UPDATE`;
      if (locked.length === 0) throw new ConflictException("Сырьё за эти выпуски уже списано — обновите экран");
      const open = await tx.recipelessRelease.findMany({ where: { id: { in: locked.map((r) => r.id) } }, orderBy: { createdAt: "asc" } });
      const plan = await this.plan(user.organizationId, productId, locationId, open, tx);
      if (plan.signature !== signature) throw new ConflictException("Пока вы смотрели, выпуски или техкарта изменились — откройте расчёт заново");
      if (!plan.group.hasRecipe) throw new BadRequestException(`У «${plan.group.productName}» нет действующей техкарты — сначала заведите её`);
      if (plan.missing.length > 0) throw new BadRequestException(`В техкарте не раскрыть: ${plan.missing.join(", ")}`);
      if (plan.materials.length === 0) throw new BadRequestException("В техкарте нет сырья, которое учитывается на складе");
      if (plan.shortage.length > 0 && !plan.allowNegativeStock) {
        throw new BadRequestException(`Не хватает сырья на производстве: ${plan.shortage.join(", ")}`);
      }

      await lockProductRows(tx, plan.materials.map((m) => m.productId));
      const costs = await this.costing.snapshotCosts(user.organizationId, plan.materials.map((m) => m.productId), tx);
      const allowNegative = await allowsNegativeStock(tx, user.organizationId, locationId);
      const reason = `Сырьё за выпуск без техкарты: ${plan.group.productName} × ${plan.group.quantity.toLocaleString("ru-RU")} (${plan.items.length} вып.)`;
      const movementIds: string[] = [];
      for (const m of plan.materials) {
        const created = await tx.stockMovement.create({
          data: {
            organizationId: user.organizationId,
            locationId,
            productId: m.productId,
            type: StockMovementType.PRODUCTION_CONSUMPTION,
            quantity: m.quantity,
            reason,
            createdById: user.id,
            ...this.costing.fields(costs.get(m.productId)),
          },
          select: { id: true },
        });
        movementIds.push(created.id);
        await decrementStock(
          tx,
          { organizationId: user.organizationId, locationId, productId: m.productId, quantity: m.quantity },
          `Не хватает сырья «${m.name}» на производстве`,
          allowNegative,
        );
      }
      const now = new Date();
      await tx.recipelessRelease.updateMany({
        where: { id: { in: open.map((r) => r.id) }, settledAt: null },
        data: { settledAt: now, settledById: user.id, settledByName: user.fullName, settlementMovementIds: movementIds },
      });
      await recordAudit(tx, {
        organizationId: user.organizationId,
        actorId: user.id,
        action: "production.recipelessSettle",
        entityType: "Product",
        entityId: productId,
        after: {
          product: plan.group.productName,
          location: plan.group.locationName,
          quantity: plan.group.quantity,
          releases: open.length,
          total: plan.total,
          materials: plan.materials.map((m) => ({ name: m.name, quantity: m.quantity })),
        },
      });
      return { settled: open.length, materials: movementIds.length, total: plan.total };
    }, SETTLE_TIMEOUT);
  }

  // ── helpers ──

  private async open(user: AuthenticatedUser, productId: string, locationId: string): Promise<Open[]> {
    if (user.locationId && user.locationId !== locationId) throw new NotFoundException("Точка не найдена");
    const open = await this.prisma.recipelessRelease.findMany({
      where: { organizationId: user.organizationId, productId, locationId, settledAt: null },
      orderBy: { createdAt: "asc" },
    });
    if (open.length === 0) throw new NotFoundException("Открытых выпусков без техкарты по этому товару нет");
    return open;
  }

  private async groups(organizationId: string, rows: Open[], db: PrismaService | Parameters<Parameters<PrismaService["$transaction"]>[0]>[0] = this.prisma): Promise<RecipelessReleaseGroupDto[]> {
    if (rows.length === 0) return [];
    const productIds = [...new Set(rows.map((r) => r.productId))];
    const locationIds = [...new Set(rows.map((r) => r.locationId))];
    const [products, locations, recipes] = await Promise.all([
      db.product.findMany({ where: { organizationId, id: { in: productIds } }, select: { id: true, name: true, unit: true } }),
      db.location.findMany({ where: { organizationId, id: { in: locationIds } }, select: { id: true, name: true } }),
      db.recipe.findMany({ where: { organizationId, isActive: true, productId: { in: productIds } }, select: { productId: true } }),
    ]);
    const product = new Map(products.map((p) => [p.id, p]));
    const location = new Map(locations.map((l) => [l.id, l.name]));
    const withRecipe = new Set(recipes.map((r) => r.productId));
    const out = new Map<string, RecipelessReleaseGroupDto>();
    for (const r of rows) {
      const key = `${r.productId}:${r.locationId}`;
      const g = out.get(key);
      const at = r.createdAt.toISOString();
      if (g) {
        g.quantity = round3(g.quantity + r.quantity.toNumber());
        g.releases += 1;
        if (at < g.firstAt) g.firstAt = at;
        if (at > g.lastAt) g.lastAt = at;
      } else {
        out.set(key, {
          productId: r.productId,
          productName: product.get(r.productId)?.name ?? "",
          unit: (product.get(r.productId)?.unit ?? "PCS") as Unit,
          locationId: r.locationId,
          locationName: location.get(r.locationId) ?? "",
          quantity: round3(r.quantity.toNumber()),
          releases: 1,
          firstAt: at,
          lastAt: at,
          hasRecipe: withRecipe.has(r.productId),
        });
      }
    }
    return [...out.values()].sort((a, b) => Number(b.hasRecipe) - Number(a.hasRecipe) || a.productName.localeCompare(b.productName, "ru"));
  }

  private async plan(
    organizationId: string,
    productId: string,
    locationId: string,
    open: Open[],
    db: PrismaService | Parameters<Parameters<PrismaService["$transaction"]>[0]>[0] = this.prisma,
  ): Promise<RecipelessSettlePreviewDto> {
    const [group] = await this.groups(organizationId, open, db);
    const recipe = await db.recipe.findFirst({ where: { organizationId, productId, isActive: true }, select: { yieldQuantity: true } });
    let materials: RecipelessMaterialDto[] = [];
    let missing: string[] = [];
    if (recipe && recipe.yieldQuantity.toNumber() > 0) {
      const index = await loadRecipeIndex(db, organizationId, [productId]);
      const node = index.get(productId);
      if (node) {
        const expanded = expandRecipe(node, group.quantity / recipe.yieldQuantity.toNumber(), index);
        missing = expanded.missing;
        const tracked = expanded.lines
          .map((l) => ({ ...l, quantity: round3(l.quantity) }))
          .filter((l) => l.ingredient.trackInventory && l.quantity > 0);
        const levels = await db.stockLevel.findMany({
          where: { locationId, productId: { in: tracked.map((l) => l.ingredient.productId) } },
          select: { productId: true, quantity: true },
        });
        const onHand = new Map(levels.map((l) => [l.productId, l.quantity.toNumber()]));
        const units = await db.product.findMany({ where: { id: { in: tracked.map((l) => l.ingredient.productId) } }, select: { id: true, unit: true } });
        const unitOf = new Map(units.map((u) => [u.id, u.unit as Unit]));
        materials = tracked
          .map((l) => ({
            productId: l.ingredient.productId,
            name: l.ingredient.name,
            unit: unitOf.get(l.ingredient.productId) ?? ("KG" as Unit),
            quantity: l.quantity,
            onHand: round3(onHand.get(l.ingredient.productId) ?? 0),
            unitCost: l.unitCost,
            value: l.unitCost === null ? null : round2(l.quantity * l.unitCost),
          }))
          .sort((a, b) => a.name.localeCompare(b.name, "ru"));
      }
    }
    const total = materials.some((m) => m.value === null) ? null : round2(materials.reduce((s, m) => s + (m.value ?? 0), 0));
    const shortage = materials.filter((m) => m.onHand < m.quantity).map((m) => m.name);
    const allowNegativeStock = await allowsNegativeStock(db as Parameters<typeof allowsNegativeStock>[0], organizationId, locationId);
    const signature = createHash("sha256")
      .update(JSON.stringify([open.map((r) => r.id), materials.map((m) => [m.productId, m.quantity])]))
      .digest("hex")
      .slice(0, 32);
    return {
      group,
      items: open.map((r) => ({ id: r.id, createdAt: r.createdAt.toISOString(), quantity: round3(r.quantity.toNumber()), source: r.source })),
      materials,
      total,
      missing,
      allowNegativeStock,
      shortage,
      signature,
    };
  }
}
