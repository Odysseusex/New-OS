import { ForbiddenException, Injectable, Logger, NotFoundException } from "@nestjs/common";
import { Cron } from "@nestjs/schedule";
import { BAKER_LOW_STOCK_ROLES, BAKER_PHONE_ROLES, BakerLowStockDto, BakerLowStockItemDto, BakerStockDto, Unit, debtDateKey, isStockLow } from "@bakery-os/shared";
import { PrismaService } from "../prisma/prisma.service";
import { AuthenticatedUser } from "../auth/auth.types";
import { BakerNotesService } from "./baker-notes.service";
import { StaffPushService } from "./staff-push.service";

const KICK_EVERY_MS = 10 * 60_000;
const NAMES_IN_PUSH = 4;

// «Низкие остатки» for the bakers (owner, 30.11.2026): the workshop is the warehouse too, so every baker sees
// the same list — whatever is at or under its minimum there (`isStockLow`, the one rule of the program). A push
// goes to the bakers' phones once per product per Almaty day (a product still low tomorrow reminds again); the
// sent keys live in `telegram_notification_logs` (user + key, the same de-dup the staff bot uses) as `bakerLow:…`.
@Injectable()
export class BakerLowStockService {
  private readonly logger = new Logger(BakerLowStockService.name);
  private lastKick = 0;
  private running = false;

  constructor(
    private prisma: PrismaService,
    private notes: BakerNotesService,
    private push: StaffPushService,
  ) {}

  private async itemsAt(organizationId: string, locationId: string): Promise<BakerLowStockItemDto[]> {
    const levels = await this.prisma.stockLevel.findMany({
      where: { organizationId, locationId, minQuantity: { gt: 0 }, product: { trackInventory: true, isActive: true } },
      select: { quantity: true, minQuantity: true, product: { select: { id: true, name: true, unit: true, type: true } } },
    });
    return levels
      .filter((l) => isStockLow(l.quantity.toNumber(), l.minQuantity.toNumber()))
      .map((l) => ({
        productId: l.product.id,
        productName: l.product.name,
        unit: l.product.unit as Unit,
        quantity: l.quantity.toNumber(),
        minQuantity: l.minQuantity.toNumber(),
        rawMaterial: l.product.type !== "FINISHED_GOOD",
      }))
      .sort((a, b) => Number(b.rawMaterial) - Number(a.rawMaterial) || a.quantity / a.minQuantity - b.quantity / b.minQuantity || a.productName.localeCompare(b.productName, "ru"));
  }

  async list(user: AuthenticatedUser, requestedSource?: string): Promise<BakerLowStockDto> {
    if (!BAKER_LOW_STOCK_ROLES.includes(user.role)) throw new ForbiddenException("Нет доступа к остаткам производства");
    const { source } = await this.notes.resolveSource(user, requestedSource);
    this.kick();
    return { locationId: source.id, locationName: source.name, items: await this.itemsAt(user.organizationId, source.id) };
  }

  // What is on the books right now, whatever the day: the workshop (= what stayed in the fridge, less what the
  // day's notes already took) or a storage point such as the freezer. Own finished goods above zero only.
  async onHand(user: AuthenticatedUser, query: { sourceLocationId?: string; locationId?: string }): Promise<BakerStockDto> {
    if (!BAKER_LOW_STOCK_ROLES.includes(user.role)) throw new ForbiddenException("Нет доступа к остаткам производства");
    const { source } = await this.notes.resolveSource(user, query.sourceLocationId);
    let place: { id: string; name: string; storage: boolean } = { id: source.id, name: source.name, storage: false };
    if (query.locationId && query.locationId !== source.id) {
      const storage = await this.prisma.location.findFirst({
        where: { id: query.locationId, organizationId: user.organizationId, isActive: true, type: "WAREHOUSE" },
        select: { id: true, name: true },
      });
      if (!storage) throw new NotFoundException("Склад не найден");
      place = { ...storage, storage: true };
    }
    const levels = await this.prisma.stockLevel.findMany({
      where: {
        organizationId: user.organizationId,
        locationId: place.id,
        quantity: { gt: 0 },
        product: { type: "FINISHED_GOOD", trackInventory: true, consignmentSupplierId: null },
      },
      select: { quantity: true, product: { select: { id: true, name: true, unit: true, categoryRef: { select: { name: true } } } } },
    });
    const items = levels
      .map((l) => ({
        productId: l.product.id,
        productName: l.product.name,
        unit: l.product.unit as Unit,
        categoryName: l.product.categoryRef?.name ?? null,
        quantity: l.quantity.toNumber(),
      }))
      .sort((a, b) => (a.categoryName ?? "яяя").localeCompare(b.categoryName ?? "яяя", "ru") || a.productName.localeCompare(b.productName, "ru"));
    const pieces = items.filter((i) => i.unit === Unit.PCS).reduce((sum, i) => sum + i.quantity, 0);
    return { locationId: place.id, locationName: place.name, storage: place.storage, items, pieces: Math.round(pieces * 1000) / 1000 };
  }

  // The free server sleeps, so a baker opening the app also starts the check (at most once in ten minutes).
  kick(): void {
    if (Date.now() - this.lastKick < KICK_EVERY_MS) return;
    this.lastKick = Date.now();
    void this.pushNew();
  }

  @Cron("*/30 * * * *")
  async pushNew(): Promise<number> {
    if (this.running) return 0;
    this.running = true;
    let sent = 0;
    try {
      const devices = await this.prisma.staffPushSubscription.findMany({ select: { userId: true }, distinct: ["userId"] });
      if (devices.length === 0) return 0;
      const bakers = await this.prisma.user.findMany({
        where: { id: { in: devices.map((d) => d.userId) }, isActive: true, role: { in: BAKER_PHONE_ROLES }, locationId: { not: null } },
        select: { id: true, organizationId: true, locationId: true },
      });
      const day = debtDateKey(new Date());
      const byPlace = new Map<string, BakerLowStockItemDto[]>();
      for (const baker of bakers) {
        const place = `${baker.organizationId}:${baker.locationId}`;
        let items = byPlace.get(place);
        if (!items) byPlace.set(place, (items = await this.itemsAt(baker.organizationId, baker.locationId!)));
        if (items.length === 0) continue;
        const keys = new Map(items.map((i) => [`bakerLow:${i.productId}:${day}`, i]));
        const already = await this.prisma.telegramNotificationLog.findMany({ where: { userId: baker.id, key: { in: [...keys.keys()] } }, select: { key: true } });
        const seen = new Set(already.map((a) => a.key));
        const fresh = [...keys].filter(([key]) => !seen.has(key));
        if (fresh.length === 0) continue;
        const names = fresh.map(([, i]) => i.productName);
        const body = names.slice(0, NAMES_IN_PUSH).join(", ") + (names.length > NAMES_IN_PUSH ? ` и ещё ${names.length - NAMES_IN_PUSH}` : "");
        const delivered = await this.push.send(baker.organizationId, [baker.id], {
          title: fresh.length === 1 ? "Заканчивается на складе" : `Заканчивается на складе: ${fresh.length}`,
          body,
          tag: `baker-low-${day}`,
          url: "/baker?low=1",
        });
        // Marked only when a phone took it: a baker who switches notifications on later still hears of today's.
        if (delivered === 0) continue;
        await this.prisma.telegramNotificationLog.createMany({ data: fresh.map(([key]) => ({ userId: baker.id, key })), skipDuplicates: true });
        sent += 1;
      }
    } catch (err) {
      this.logger.warn(`Low-stock push failed: ${err instanceof Error ? err.message : err}`);
    } finally {
      this.running = false;
    }
    return sent;
  }
}
