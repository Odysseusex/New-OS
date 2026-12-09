import { BadRequestException, ForbiddenException, Injectable } from "@nestjs/common";
import {
  BAKER_WRITE_OFF_REASONS,
  BAKER_WRITE_OFF_ROLES,
  BakerWriteOffDto,
  BakerWriteOffProductDto,
  BakerWriteOffsDayDto,
  CreateBakerWriteOffRequestDto,
  NEIGHBOR_SALE_MAX_LINES,
  ProductType,
  Role,
  Unit,
  WriteOffReason,
  debtDateKey,
} from "@bakery-os/shared";
import { PrismaService } from "../prisma/prisma.service";
import { AuthenticatedUser } from "../auth/auth.types";
import { round2, round3 } from "../common/money";
import { startOfZonedDate } from "../common/day-ranges";
import { InventoryService } from "../inventory/inventory.service";
import { BakerNotesService, NOTE_PRODUCT } from "./baker-notes.service";
import { BakerAutoPostService } from "./baker-auto-post.service";

const SEEN_TTL_MS = 30 * 60_000;
// Movements of one write-off are written in one transaction: same author and reason, within seconds.
const SAME_DOCUMENT_MS = 5_000;
export const BAKER_WRITE_OFF_NOTE = "С телефона пекаря";
// «Списание» takes any own stocked product (owner, 03.12.2026: raw materials too); «Под зарплату» only the bakers' goods.
const WRITE_OFF_PRODUCT = { isActive: true, trackInventory: true, consignmentSupplierId: null };
const TYPE_ORDER: Record<string, number> = { RAW_MATERIAL: 0, SEMI_FINISHED: 1, PACKAGING: 2, FINISHED_GOOD: 3 };

// «Списание» from the bakers' phone (owner, 30.11.2026). Nothing new in the books: what the workshop's
// books do not hold yet is released first (the same rule as a note or a neighbour's sale — the bread WAS
// baked), then an ordinary Склад → «Списание» document is made AS THE BAKER at the workshop.
@Injectable()
export class BakerWriteOffsService {
  private readonly seen = new Map<string, number>();

  constructor(
    private prisma: PrismaService,
    private notes: BakerNotesService,
    private auto: BakerAutoPostService,
    private inventory: InventoryService,
  ) {}

  private assertRole(user: AuthenticatedUser) {
    if (!BAKER_WRITE_OFF_ROLES.includes(user.role)) throw new ForbiddenException("Списывать могут пекари и руководители");
  }

  async create(user: AuthenticatedUser, dto: CreateBakerWriteOffRequestDto): Promise<BakerWriteOffsDayDto> {
    this.assertRole(user);
    const { source } = await this.notes.resolveSource(user, dto.sourceLocationId);
    const key = `${user.organizationId}:${dto.clientId}`;
    const now = Date.now();
    for (const [k, at] of this.seen) if (now - at > SEEN_TTL_MS) this.seen.delete(k);
    if (this.seen.has(key)) return this.day(user, undefined, source.id);

    const salary = dto.reason === WriteOffReason.SALARY;
    if (!salary && !BAKER_WRITE_OFF_REASONS.includes(dto.reason)) throw new BadRequestException("Выберите причину списания");
    const comment = dto.comment?.trim() || null;
    if (dto.reason === WriteOffReason.OTHER && !comment) throw new BadRequestException("Напишите, почему списываете");
    // Until employees are in the program, the name is typed (owner, 30.11.2026).
    if (salary && (!comment || comment.length < 2)) throw new BadRequestException("Впишите, кто из сотрудников взял");
    const lines = (dto.lines ?? []).filter((l) => l.quantity > 0);
    if (lines.length === 0) throw new BadRequestException("Добавьте хотя бы один товар");
    if (lines.length > NEIGHBOR_SALE_MAX_LINES) throw new BadRequestException(`Не больше ${NEIGHBOR_SALE_MAX_LINES} строк`);
    const ids = lines.map((l) => l.productId);
    if (new Set(ids).size !== ids.length) throw new BadRequestException("Один и тот же товар указан дважды");
    if (lines.some((l) => !Number.isFinite(l.quantity) || l.quantity > 10_000)) throw new BadRequestException("Проверьте количество");
    const products = await this.prisma.product.findMany({
      where: { organizationId: user.organizationId, id: { in: ids }, ...(salary ? NOTE_PRODUCT : WRITE_OFF_PRODUCT) },
      select: { id: true, name: true, type: true },
    });
    if (products.length !== ids.length) throw new BadRequestException("Одного из товаров нет в программе — выберите товар из списка");
    const byId = new Map(products.map((p) => [p.id, p]));
    const items = lines.map((l) => ({ productId: l.productId, productName: byId.get(l.productId)!.name, quantity: round3(l.quantity) }));

    // Only baked goods may be «released» first (the bread was baked); a raw material is written off strictly
    // from what the workshop's books hold — the ordinary write-off refuses more than that.
    const baked = items.filter((i) => byId.get(i.productId)!.type === ProductType.FINISHED_GOOD);
    if (baked.length > 0) {
      const actor = await this.auto.actor(user.organizationId);
      await this.auto.releaseShortage(actor, source.id, baked, "списание с телефона пекаря");
    }
    await this.inventory.applyBatch(user, "write-off", {
      locationId: source.id,
      writeOffReason: dto.reason,
      reason: comment ? `${BAKER_WRITE_OFF_NOTE}: ${comment}` : BAKER_WRITE_OFF_NOTE,
      lines: items.map((i) => ({ productId: i.productId, quantity: i.quantity })),
    });
    this.seen.set(key, Date.now());
    return this.day(user, undefined, source.id);
  }

  async products(user: AuthenticatedUser, requestedSource?: string): Promise<BakerWriteOffProductDto[]> {
    this.assertRole(user);
    const { source } = await this.notes.resolveSource(user, requestedSource);
    const [products, levels] = await Promise.all([
      this.prisma.product.findMany({
        where: { organizationId: user.organizationId, ...WRITE_OFF_PRODUCT },
        select: { id: true, name: true, sku: true, unit: true, type: true },
      }),
      this.prisma.stockLevel.findMany({ where: { organizationId: user.organizationId, locationId: source.id }, select: { productId: true, quantity: true } }),
    ]);
    const onHand = new Map(levels.map((l) => [l.productId, l.quantity.toNumber()]));
    return products
      .map((p) => ({ id: p.id, name: p.name, sku: p.sku, unit: p.unit as Unit, type: p.type as ProductType, onHand: onHand.get(p.id) ?? 0 }))
      .sort((a, b) => (TYPE_ORDER[a.type] ?? 9) - (TYPE_ORDER[b.type] ?? 9) || a.name.localeCompare(b.name, "ru"));
  }

  // The day's write-offs at the workshop: a baker sees their own, the day roles everyone's.
  async day(user: AuthenticatedUser, dayKey?: string, requestedSource?: string): Promise<BakerWriteOffsDayDto> {
    this.assertRole(user);
    const { source } = await this.notes.resolveSource(user, requestedSource);
    const key = dayKey && /^\d{4}-\d{2}-\d{2}$/.test(dayKey) ? dayKey : debtDateKey(new Date());
    const own = user.role === Role.PRODUCTION_STAFF;
    const rows = await this.prisma.stockMovement.findMany({
      where: {
        organizationId: user.organizationId,
        locationId: source.id,
        type: "WRITE_OFF",
        batchId: null,
        createdAt: { gte: startOfZonedDate(key), lt: startOfZonedDate(nextDay(key)) },
        ...(own ? { createdById: user.id } : {}),
      },
      select: {
        createdAt: true,
        createdById: true,
        reason: true,
        writeOffReason: true,
        quantity: true,
        productId: true,
        product: { select: { name: true, unit: true, price: true } },
        createdBy: { select: { fullName: true } },
      },
      orderBy: { createdAt: "asc" },
    });
    const docs: (BakerWriteOffDto & { by: string; last: number })[] = [];
    for (const r of rows) {
      const at = r.createdAt.getTime();
      const reason = (r.writeOffReason ?? WriteOffReason.OTHER) as WriteOffReason;
      const comment = commentOf(r.reason);
      const prev = docs[docs.length - 1];
      if (!prev || prev.by !== r.createdById || prev.reason !== reason || prev.comment !== comment || at - prev.last > SAME_DOCUMENT_MS) {
        docs.push({ key: `${r.createdById}:${at}`, at: r.createdAt.toISOString(), reason, comment, createdByName: r.createdBy.fullName, lines: [], total: 0, by: r.createdById, last: at });
      }
      const doc = docs[docs.length - 1];
      doc.last = at;
      const unitPrice = r.product.price.toNumber();
      doc.lines.push({ productId: r.productId, productName: r.product.name, unit: r.product.unit as Unit, quantity: r.quantity.toNumber(), unitPrice });
      doc.total = round2(doc.total + r.quantity.toNumber() * unitPrice);
    }
    return { day: key, writeOffs: docs.reverse().map(({ by: _by, last: _last, ...d }) => d) };
  }
}

function commentOf(reason: string | null): string | null {
  if (!reason || reason === BAKER_WRITE_OFF_NOTE) return null;
  return reason.startsWith(`${BAKER_WRITE_OFF_NOTE}: `) ? reason.slice(BAKER_WRITE_OFF_NOTE.length + 2) : reason;
}

function nextDay(key: string): string {
  const d = new Date(`${key}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}
