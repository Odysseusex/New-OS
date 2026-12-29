import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { LocationType } from "@prisma/client";
import {
  BAKER_LOW_STOCK_ROLES,
  BAKER_STORAGE_TAKE_MAX_LINES,
  BakerStorageTakeDto,
  BakerStorageTakeRequestDto,
  Unit,
} from "@bakery-os/shared";
import { PrismaService } from "../prisma/prisma.service";
import { AuthenticatedUser } from "../auth/auth.types";
import { recordAudit } from "../audit/audit";
import { round3 } from "../common/money";
import { MaterialRequisitionsService } from "../production/requisitions.service";
import { BakerNotesService } from "./baker-notes.service";
import { BakerAutoPostService } from "./baker-auto-post.service";

// A clientId seen recently → the transfer it made. The API is one process; a phone resends within seconds.
const SEEN_TTL_MS = 30 * 60_000;
// How the transfer's note begins — «История» finds these documents by it.
export const STORAGE_TAKE_NOTE = "Достали из «";

// «Достать из морозильника» (owner, 16.12.2026): the confectioners freeze cakes ahead of New Year in a storage point
// (a WAREHOUSE). Taking them out is an ordinary transfer storage → workshop, so a note to a shop afterwards finds the
// cakes on the workshop's books and bakes nothing again. A baker may not make transfers, so — as for an automatically
// posted note — the document is made as the organization's owner and its note names the baker. Strict: never more
// than the storage holds.
@Injectable()
export class BakerStorageService {
  private readonly seen = new Map<string, { result: BakerStorageTakeDto; at: number }>();

  constructor(
    private prisma: PrismaService,
    private notes: BakerNotesService,
    private auto: BakerAutoPostService,
    private requisitions: MaterialRequisitionsService,
  ) {}

  async take(user: AuthenticatedUser, dto: BakerStorageTakeRequestDto): Promise<BakerStorageTakeDto> {
    if (!BAKER_LOW_STOCK_ROLES.includes(user.role)) throw new ForbiddenException("Доставать со склада могут пекари и руководители");
    const { source } = await this.notes.resolveSource(user, dto.sourceLocationId);
    const key = `${user.organizationId}:${dto.clientId}`;
    const now = Date.now();
    for (const [k, v] of this.seen) if (now - v.at > SEEN_TTL_MS) this.seen.delete(k);
    const earlier = this.seen.get(key);
    if (earlier) return earlier.result;

    const storage = await this.prisma.location.findFirst({
      where: { id: dto.storageLocationId, organizationId: user.organizationId, isActive: true, type: LocationType.WAREHOUSE },
      select: { id: true, name: true },
    });
    if (!storage) throw new NotFoundException("Склад не найден");

    const lines = (dto.lines ?? []).filter((l) => l.quantity > 0).map((l) => ({ productId: l.productId, quantity: round3(l.quantity) }));
    if (lines.length === 0) throw new BadRequestException("Укажите, что достали");
    if (lines.length > BAKER_STORAGE_TAKE_MAX_LINES) throw new BadRequestException(`Не больше ${BAKER_STORAGE_TAKE_MAX_LINES} строк`);
    const ids = lines.map((l) => l.productId);
    if (new Set(ids).size !== ids.length) throw new BadRequestException("Один и тот же товар указан дважды");
    if (lines.some((l) => !Number.isFinite(l.quantity) || l.quantity > 10_000)) throw new BadRequestException("Проверьте количество");

    const levels = await this.prisma.stockLevel.findMany({
      where: {
        organizationId: user.organizationId,
        locationId: storage.id,
        productId: { in: ids },
        product: { type: "FINISHED_GOOD", trackInventory: true, consignmentSupplierId: null },
      },
      select: { quantity: true, product: { select: { id: true, name: true, unit: true } } },
    });
    const byId = new Map(levels.map((l) => [l.product.id, l]));
    for (const line of lines) {
      const level = byId.get(line.productId);
      if (!level) throw new BadRequestException("Этого товара нет на складе — обновите список");
      const held = level.quantity.toNumber();
      if (line.quantity > held + 1e-9) {
        throw new BadRequestException(`«${level.product.name}»: в «${storage.name}» по учёту ${held}, а указано ${line.quantity}`);
      }
    }

    const actor = await this.auto.actor(user.organizationId);
    const doc = await this.requisitions.transfer(actor, {
      fromLocationId: storage.id,
      toLocationId: source.id,
      note: `${STORAGE_TAKE_NOTE}${storage.name}» · ${user.fullName}`,
      lines,
    });
    await this.prisma.$transaction(async (tx) => {
      await recordAudit(tx, {
        organizationId: user.organizationId,
        actorId: user.id,
        action: "bakerStorage.take",
        entityType: "MaterialRequisition",
        entityId: doc.id,
        after: { storage: storage.name, workshop: source.name, number: doc.number, lines },
      });
    });

    const result: BakerStorageTakeDto = {
      number: doc.number,
      storageName: storage.name,
      workshopName: source.name,
      pieces: round3(lines.filter((l) => byId.get(l.productId)!.product.unit === Unit.PCS).reduce((s, l) => s + l.quantity, 0)),
      lines: lines.map((l) => ({ productName: byId.get(l.productId)!.product.name, unit: byId.get(l.productId)!.product.unit as Unit, quantity: l.quantity })),
    };
    this.seen.set(key, { result, at: Date.now() });
    return result;
  }
}
