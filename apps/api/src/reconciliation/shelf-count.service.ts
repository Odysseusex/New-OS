import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { LocationType, Prisma, ShelfCountStatus as PrismaStatus } from "@prisma/client";
import {
  AddShelfCountEntryRequestDto,
  RECONCILIATION_ROLES,
  Role,
  ShelfCountDto,
  SHELF_COUNT_REPORT_ROLES,
  ShelfCountEntryKind,
  ShelfCountSettingsDto,
  UpdateShelfCountSettingsRequestDto,
  WEEKDAY_NAMES_RU,
  isoWeekdayOf,
  ShelfCountReportDto,
  Unit,
  ShelfCountStatus,
  ShelfCountStatusDto,
  ZeroUncountedRequestDto,
  ZeroUncountedResultDto,
} from "@bakery-os/shared";
import { PrismaService } from "../prisma/prisma.service";
import { AuthenticatedUser } from "../auth/auth.types";
import { recordAudit } from "../audit/audit";
import { round3 } from "../common/money";
import { CATEGORY_WITH_PARENT, categoryLabel } from "../common/category-label";
import { requireLocationScope } from "../common/location-scope";
import { businessDateOf, ReconciliationService } from "./reconciliation.service";

// «Пересчёт» on the cashiers' phones (owner, 27.11.2026): the count used to be written on a printed
// sheet and typed into «Сверка дня» afterwards. Now a point's shared phone login types it in directly —
// several phones at once, amounts adding up per product — and «Отправить» puts the totals into the
// day's «Сверка дня». It is BLIND (nothing here says what the books hold) and it moves nothing: stock
// changes only when a manager presses «Применить к остаткам» there, as before.
@Injectable()
export class ShelfCountService {
  constructor(
    private prisma: PrismaService,
    private reconciliation: ReconciliationService,
  ) {}

  // The point is the login's own; the day is today on the Almaty clock.
  private scope(user: AuthenticatedUser): { locationId: string; date: string } {
    if (user.role !== Role.SHELF_COUNTER) throw new ForbiddenException("Пересчёт с телефона ведут под входом «Пересчёт остатков»");
    if (!user.locationId) throw new ForbiddenException("Этот вход не привязан к точке — укажите точку в карточке сотрудника");
    return { locationId: user.locationId, date: businessDateOf(new Date()) };
  }

  private async sheet(db: PrismaService | Prisma.TransactionClient, organizationId: string, locationId: string, date: string) {
    return db.shelfCount.upsert({
      where: { organizationId_locationId_businessDate: { organizationId, locationId, businessDate: date } },
      create: { organizationId, locationId, businessDate: date },
      update: {},
    });
  }

  // «Пересчитывать раз в неделю»: such a product is on the phones' list only on the organization's weekly
  // day — or on any day once a phone typed something for it (that figure is never dropped).
  private async listing<L extends { productId: string }>(organizationId: string, date: string, lines: L[], touched: Set<string>) {
    const [org, weekly] = await Promise.all([
      this.prisma.organization.findUniqueOrThrow({ where: { id: organizationId }, select: { weeklyCountWeekday: true } }),
      this.prisma.product.findMany({
        where: { organizationId, countWeekly: true, id: { in: lines.map((l) => l.productId) } },
        select: { id: true },
      }),
    ]);
    const weeklyIds = new Set(weekly.map((p) => p.id));
    const weeklyDay = isoWeekdayOf(date) === org.weeklyCountWeekday;
    return {
      weeklyDay,
      weeklyIds,
      lines: lines.filter((l) => weeklyDay || !weeklyIds.has(l.productId) || touched.has(l.productId)),
    };
  }

  async get(user: AuthenticatedUser): Promise<ShelfCountDto> {
    const { locationId, date } = this.scope(user);
    // The same list «Сверка дня» shows and prints — with every figure of the books left out.
    const day = await this.reconciliation.get(user, locationId, date);
    const sheet = await this.sheet(this.prisma, user.organizationId, locationId, date);
    const entries = await this.prisma.shelfCountEntry.findMany({ where: { countId: sheet.id }, orderBy: { createdAt: "asc" } });
    const listed = await this.listing(user.organizationId, date, day.lines, new Set(entries.map((e) => e.productId)));
    return {
      locationId,
      locationName: day.locationName,
      date,
      status: sheet.status as ShelfCountStatus,
      sentAt: sheet.sentAt?.toISOString() ?? null,
      applied: day.appliedAt !== null,
      weeklyDay: listed.weeklyDay,
      products: listed.lines.map((l) => ({
        productId: l.productId,
        name: l.productName,
        sku: l.sku,
        unit: l.unit,
        categoryName: l.categoryName,
        weekly: listed.weeklyIds.has(l.productId),
      })),
      entries: entries.map((e) => ({
        clientId: e.clientId,
        productId: e.productId,
        quantity: e.quantity.toNumber(),
        kind: e.kind as ShelfCountEntryKind,
        deviceId: e.deviceId,
        at: e.createdAt.toISOString(),
      })),
    };
  }

  // One typed amount. Sent again after a bad signal (same clientId) it changes nothing.
  async addEntry(user: AuthenticatedUser, dto: AddShelfCountEntryRequestDto): Promise<{ saved: true }> {
    const { locationId, date } = this.scope(user);
    if (dto.kind !== "ADD" && dto.kind !== "SET") throw new BadRequestException("Неизвестное действие");
    const quantity = round3(dto.quantity);
    if (!Number.isFinite(quantity) || quantity < 0 || quantity > 100_000) throw new BadRequestException("Проверьте количество");
    const product = await this.prisma.product.findFirst({ where: { id: dto.productId, organizationId: user.organizationId }, select: { id: true } });
    if (!product) throw new NotFoundException("Товар не найден");
    await this.prisma.$transaction(async (tx) => {
      const sheet = await this.sheet(tx, user.organizationId, locationId, date);
      // Two phones typing the same product at once: one at a time, so a «Исправить» sees the true total.
      await tx.$queryRaw`SELECT id FROM shelf_counts WHERE id = ${sheet.id} FOR UPDATE`;
      const locked = await tx.shelfCount.findUniqueOrThrow({ where: { id: sheet.id } });
      if (await tx.shelfCountEntry.findUnique({ where: { countId_clientId: { countId: sheet.id, clientId: dto.clientId } } })) return;
      if (locked.status !== PrismaStatus.OPEN) throw new BadRequestException("Пересчёт уже отправлен — изменить его может только управляющий");
      let delta = quantity;
      if (dto.kind === "SET") {
        const sum = await tx.shelfCountEntry.aggregate({ where: { countId: sheet.id, productId: dto.productId }, _sum: { quantity: true } });
        delta = round3(quantity - (sum._sum.quantity?.toNumber() ?? 0));
      }
      await tx.shelfCountEntry.create({
        data: { countId: sheet.id, productId: dto.productId, quantity: delta, kind: dto.kind, clientId: dto.clientId.slice(0, 80), deviceId: dto.deviceId.slice(0, 80) },
      });
    });
    return { saved: true };
  }

  // «Остальные — нет на полке» (owner, 02.12.2026: the cashiers pressed «Нет на полке» on dozens of
  // products every evening). Only products of today's list that have NO entry at this moment get a SET 0 —
  // one another phone counted meanwhile keeps its figure. Same lock as a single entry.
  async zeroUncounted(user: AuthenticatedUser, dto: ZeroUncountedRequestDto): Promise<ZeroUncountedResultDto> {
    const { locationId, date } = this.scope(user);
    const asked = Array.from(new Set(dto.productIds ?? []));
    if (asked.length === 0) return { zeroed: 0, skipped: 0 };
    if (asked.length > 2000) throw new BadRequestException("Слишком много товаров");
    const day = await this.reconciliation.get(user, locationId, date);
    if (day.appliedAt) throw new BadRequestException("Остатки за этот день уже проведены — пересчёт закрыт");
    return this.prisma.$transaction(async (tx) => {
      const sheet = await this.sheet(tx, user.organizationId, locationId, date);
      await tx.$queryRaw`SELECT id FROM shelf_counts WHERE id = ${sheet.id} FOR UPDATE`;
      const locked = await tx.shelfCount.findUniqueOrThrow({ where: { id: sheet.id } });
      if (locked.status !== PrismaStatus.OPEN) throw new BadRequestException("Пересчёт уже отправлен — изменить его может только управляющий");
      const touched = new Set(
        (await tx.shelfCountEntry.findMany({ where: { countId: sheet.id }, select: { productId: true }, distinct: ["productId"] })).map((e) => e.productId),
      );
      const listed = new Set((await this.listing(user.organizationId, date, day.lines, touched)).lines.map((l) => l.productId));
      const ids = asked.filter((id) => listed.has(id) && !touched.has(id));
      if (ids.length > 0) {
        const stamp = Date.now().toString(36);
        await tx.shelfCountEntry.createMany({
          data: ids.map((productId) => ({
            countId: sheet.id,
            productId,
            quantity: 0,
            kind: "SET" as const,
            clientId: `zero:${stamp}:${productId}`.slice(0, 80),
            deviceId: dto.deviceId.slice(0, 80),
          })),
        });
      }
      return { zeroed: ids.length, skipped: asked.length - ids.length };
    });
  }

  // The totals go into the day's «Сверка дня» (its money figures and any product the phones did not
  // touch stay as they are); the sheet is locked.
  async send(user: AuthenticatedUser): Promise<ShelfCountDto> {
    const { locationId, date } = this.scope(user);
    const sheet = await this.sheet(this.prisma, user.organizationId, locationId, date);
    if (sheet.status !== PrismaStatus.OPEN) throw new BadRequestException("Пересчёт уже отправлен");
    const totals = await this.totals(sheet.id);
    if (totals.size === 0) throw new BadRequestException("Ещё ничего не посчитано");
    const day = await this.reconciliation.get(user, locationId, date);
    if (day.appliedAt) throw new BadRequestException("Остатки за этот день уже проведены — пересчёт закрыт");
    // Owner, 28.11.2026: nothing may stay uncounted — a product not on the shelf is sent as «Нет на полке» (0).
    const missing = (await this.listing(user.organizationId, date, day.lines, new Set(totals.keys()))).lines.filter((l) => !totals.has(l.productId));
    if (missing.length > 0) {
      const names = missing.slice(0, 5).map((l) => l.productName).join(", ");
      throw new BadRequestException(
        `Не посчитано товаров: ${missing.length} (${names}${missing.length > 5 ? " …" : ""}). Посчитайте их или нажмите «Нет на полке».`,
      );
    }
    const lines = new Map(day.lines.filter((l) => l.countedQuantity !== null).map((l) => [l.productId, l.countedQuantity as number]));
    for (const [productId, quantity] of totals) lines.set(productId, Math.max(0, quantity));
    const claimed = await this.prisma.shelfCount.updateMany({ where: { id: sheet.id, status: PrismaStatus.OPEN }, data: { status: PrismaStatus.SENT, sentAt: new Date() } });
    if (claimed.count !== 1) throw new BadRequestException("Пересчёт уже отправлен");
    try {
      await this.reconciliation.save(user, {
        locationId,
        date,
        openingCash: day.openingCash,
        countedCash: day.countedCash,
        countedCard: day.countedCard,
        countedTransfer: day.countedTransfer,
        note: day.note,
        lines: [...lines].map(([productId, countedQuantity]) => ({ productId, countedQuantity })),
      });
    } catch (err) {
      await this.prisma.shelfCount.updateMany({ where: { id: sheet.id }, data: { status: PrismaStatus.OPEN, sentAt: null } });
      throw err;
    }
    return this.get(user);
  }

  private async totals(countId: string): Promise<Map<string, number>> {
    const rows = await this.prisma.shelfCountEntry.groupBy({ by: ["productId"], where: { countId }, _sum: { quantity: true } });
    return new Map(rows.map((r) => [r.productId, round3(r._sum.quantity?.toNumber() ?? 0)]));
  }

  // ── «Пересчёты»: what every point's phones sent that day (bakers' screen, Склад → «Пересчёты») ──
  // Blind like the phones: only the counted quantities, never a figure of the books.
  async settings(user: AuthenticatedUser): Promise<ShelfCountSettingsDto> {
    if (!SHELF_COUNT_REPORT_ROLES.includes(user.role)) throw new ForbiddenException("Недостаточно прав");
    const [org, products] = await Promise.all([
      this.prisma.organization.findUniqueOrThrow({ where: { id: user.organizationId }, select: { weeklyCountWeekday: true } }),
      this.prisma.product.findMany({
        where: { organizationId: user.organizationId, countWeekly: true, isActive: true },
        orderBy: { name: "asc" },
        select: { id: true, name: true },
      }),
    ]);
    return { weeklyCountWeekday: org.weeklyCountWeekday, weeklyProducts: products };
  }

  async updateSettings(user: AuthenticatedUser, dto: UpdateShelfCountSettingsRequestDto): Promise<ShelfCountSettingsDto> {
    const weekday = dto.weeklyCountWeekday;
    if (!Number.isInteger(weekday) || !WEEKDAY_NAMES_RU[weekday]) throw new BadRequestException("Выберите день недели");
    await this.prisma.$transaction(async (tx) => {
      const before = await tx.organization.findUniqueOrThrow({ where: { id: user.organizationId }, select: { weeklyCountWeekday: true } });
      await tx.organization.update({ where: { id: user.organizationId }, data: { weeklyCountWeekday: weekday } });
      await recordAudit(tx, {
        organizationId: user.organizationId,
        actorId: user.id,
        action: "shelfCount.weeklyDay",
        entityType: "Organization",
        entityId: user.organizationId,
        before: { weeklyCountWeekday: before.weeklyCountWeekday },
        after: { weeklyCountWeekday: weekday },
      });
    });
    return this.settings(user);
  }

  async report(user: AuthenticatedUser, date?: string): Promise<ShelfCountReportDto> {
    if (!SHELF_COUNT_REPORT_ROLES.includes(user.role)) throw new ForbiddenException("Недостаточно прав");
    const day = date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : businessDateOf(new Date());
    const [points, sheets] = await Promise.all([
      this.prisma.location.findMany({
        where: { organizationId: user.organizationId, isActive: true, type: LocationType.STORE },
        orderBy: { name: "asc" },
        select: { id: true, name: true },
      }),
      this.prisma.shelfCount.findMany({
        where: { organizationId: user.organizationId, businessDate: day },
        include: { entries: { select: { productId: true, quantity: true, deviceId: true } } },
      }),
    ]);
    const sent = sheets.filter((s) => s.status === PrismaStatus.SENT);
    const productIds = [...new Set(sent.flatMap((s) => s.entries.map((e) => e.productId)))];
    const products = await this.prisma.product.findMany({
      where: { id: { in: productIds } },
      select: { id: true, name: true, unit: true, categoryRef: CATEGORY_WITH_PARENT },
    });
    const byId = new Map(products.map((p) => [p.id, p]));
    const bySheet = new Map(sheets.map((s) => [s.locationId, s]));
    return {
      date: day,
      points: points.map((point) => {
        const sheet = bySheet.get(point.id);
        if (!sheet) return { locationId: point.id, locationName: point.name, status: null, sentAt: null, countedProducts: 0, devices: 0, lines: [] };
        const totals = new Map<string, number>();
        for (const e of sheet.entries) totals.set(e.productId, round3((totals.get(e.productId) ?? 0) + e.quantity.toNumber()));
        const lines =
          sheet.status === PrismaStatus.SENT
            ? [...totals]
                .map(([productId, quantity]) => {
                  const p = byId.get(productId);
                  return { productId, productName: p?.name ?? "—", categoryName: categoryLabel(p?.categoryRef), unit: (p?.unit ?? "PCS") as Unit, quantity: Math.max(0, quantity) };
                })
                .sort((a, b) => (a.categoryName ?? "яяя").localeCompare(b.categoryName ?? "яяя", "ru") || a.productName.localeCompare(b.productName, "ru"))
            : [];
        return {
          locationId: point.id,
          locationName: point.name,
          status: sheet.status as ShelfCountStatus,
          sentAt: sheet.sentAt?.toISOString() ?? null,
          countedProducts: totals.size,
          devices: new Set(sheet.entries.map((e) => e.deviceId)).size,
          lines,
        };
      }),
    };
  }

  // ── For «Сверка дня» ──

  async status(user: AuthenticatedUser, requestedLocationId: string | undefined, date: string): Promise<ShelfCountStatusDto> {
    const locationId = requireLocationScope(user, requestedLocationId);
    const sheet = await this.prisma.shelfCount.findUnique({
      where: { organizationId_locationId_businessDate: { organizationId: user.organizationId, locationId, businessDate: date } },
      include: { entries: { select: { productId: true, deviceId: true, createdAt: true } } },
    });
    if (!sheet || sheet.entries.length === 0) return { status: null, sentAt: null, countedProducts: 0, devices: 0, lastEntryAt: null };
    return {
      status: sheet.status as ShelfCountStatus,
      sentAt: sheet.sentAt?.toISOString() ?? null,
      countedProducts: new Set(sheet.entries.map((e) => e.productId)).size,
      devices: new Set(sheet.entries.map((e) => e.deviceId)).size,
      lastEntryAt: sheet.entries.reduce((m, e) => (e.createdAt > m ? e.createdAt : m), sheet.entries[0].createdAt).toISOString(),
    };
  }

  // «Вернуть на пересчёт»: the cashiers may go on counting; what they send next replaces their figures.
  async reopen(user: AuthenticatedUser, requestedLocationId: string | undefined, date: string): Promise<ShelfCountStatusDto> {
    if (!RECONCILIATION_ROLES.includes(user.role)) throw new ForbiddenException("Недостаточно прав");
    const locationId = requireLocationScope(user, requestedLocationId);
    const sheet = await this.prisma.shelfCount.findUnique({
      where: { organizationId_locationId_businessDate: { organizationId: user.organizationId, locationId, businessDate: date } },
    });
    if (!sheet || sheet.status !== PrismaStatus.SENT) throw new BadRequestException("Пересчёт за этот день не отправлен");
    if (date !== businessDateOf(new Date())) throw new BadRequestException("Вернуть на пересчёт можно только сегодняшний день");
    await this.prisma.$transaction(async (tx) => {
      await tx.shelfCount.update({ where: { id: sheet.id }, data: { status: PrismaStatus.OPEN, sentAt: null } });
      await recordAudit(tx, { organizationId: user.organizationId, actorId: user.id, action: "shelfCount.reopen", entityType: "ShelfCount", entityId: sheet.id, after: { date, locationId } });
    });
    return this.status(user, locationId, date);
  }
}
