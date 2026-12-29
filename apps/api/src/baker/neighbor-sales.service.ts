import { BadRequestException, ForbiddenException, Injectable } from "@nestjs/common";
import { LocationType } from "@prisma/client";
import {
  CreateNeighborSaleRequestDto,
  DEFECT_SALE_PERCENT,
  NEIGHBOR_SALE_MAX_LINES,
  NEIGHBOR_SALE_ROLES,
  NeighborSaleDto,
  NeighborSalePayment,
  NeighborSalesDayDto,
  PaymentMethod,
  Unit,
  debtDateKey,
  markdownPrice,
} from "@bakery-os/shared";
import { PrismaService } from "../prisma/prisma.service";
import { AuthenticatedUser } from "../auth/auth.types";
import { round2, round3 } from "../common/money";
import { addDays, startOfZonedDate } from "../common/day-ranges";
import { priceListLocationId } from "../common/price-source";
import { SalesService } from "../sales/sales.service";
import { CreateSaleDto } from "../sales/dto/create-sale.dto";
import { BakerNotesService, NOTE_PRODUCT } from "./baker-notes.service";
import { BakerAutoPostService } from "./baker-auto-post.service";
import { shopPrices } from "./shop-prices";

// A clientId seen recently → the sale it made. The API is one process; a phone resends within seconds.
const SEEN_TTL_MS = 30 * 60_000;

// «Продажа соседу» (owner, 29.11.2026): the workshop in the yard sells to its neighbours, paid on the spot.
// Nothing new in the books: what the workshop is short of is released first (as for a baker's note), then an
// ordinary retail sale at the workshop is made AS THE BAKER (so «Кассир» on the check is who sold). The price is
// the server's: the product's base price, or a STORE point's price list when the baker picks «как на точке».
// «Продажа брака» (owner, 29.12.2026) is the same sale at half the shop's price: the full price stays on the line
// (`fullUnitPrice`), so the reports count the difference as a markdown, and such a sale is told apart by it.
@Injectable()
export class NeighborSalesService {
  private readonly seen = new Map<string, { saleId: string; at: number }>();

  constructor(
    private prisma: PrismaService,
    private notes: BakerNotesService,
    private auto: BakerAutoPostService,
    private sales: SalesService,
  ) {}

  private assertRole(user: AuthenticatedUser) {
    if (!NEIGHBOR_SALE_ROLES.includes(user.role)) throw new ForbiddenException("Продавать соседям могут пекари и руководители");
  }

  async create(user: AuthenticatedUser, dto: CreateNeighborSaleRequestDto): Promise<NeighborSaleDto> {
    this.assertRole(user);
    const { source } = await this.notes.resolveSource(user, dto.sourceLocationId);
    const key = `${user.organizationId}:${dto.clientId}`;
    const now = Date.now();
    for (const [k, v] of this.seen) if (now - v.at > SEEN_TTL_MS) this.seen.delete(k);
    const earlier = this.seen.get(key);
    if (earlier) return this.one(user.organizationId, earlier.saleId);

    if (dto.payment !== "CASH" && dto.payment !== "KASPI") throw new BadRequestException("Выберите, как заплатили");
    const lines = (dto.lines ?? []).filter((l) => l.quantity > 0);
    if (lines.length === 0) throw new BadRequestException("Добавьте хотя бы один товар");
    if (lines.length > NEIGHBOR_SALE_MAX_LINES) throw new BadRequestException(`Не больше ${NEIGHBOR_SALE_MAX_LINES} строк`);
    const ids = lines.map((l) => l.productId);
    if (new Set(ids).size !== ids.length) throw new BadRequestException("Один и тот же товар указан дважды");
    if (lines.some((l) => !Number.isFinite(l.quantity) || l.quantity > 10_000)) throw new BadRequestException("Проверьте количество");
    const products = await this.prisma.product.findMany({
      where: { organizationId: user.organizationId, id: { in: ids }, ...NOTE_PRODUCT },
      select: { id: true, name: true, price: true },
    });
    if (products.length !== ids.length) throw new BadRequestException("Одного из товаров нет в программе — выберите товар из списка");
    const byId = new Map(products.map((p) => [p.id, p]));

    const special = new Map<string, number>();
    if (dto.defect) {
      (await shopPrices(this.prisma, user.organizationId, ids)).prices.forEach((price, id) => special.set(id, price));
    } else if (dto.priceLocationId) {
      const point = await this.prisma.location.findFirst({
        where: { id: dto.priceLocationId, organizationId: user.organizationId, type: LocationType.STORE, isActive: true },
        select: { id: true },
      });
      if (!point) throw new BadRequestException("Точка для цен не найдена");
      const listId = await priceListLocationId(this.prisma, user.organizationId, point.id);
      const rows = await this.prisma.productLocationPrice.findMany({ where: { locationId: listId, productId: { in: ids } }, select: { productId: true, price: true } });
      rows.forEach((r) => special.set(r.productId, r.price.toNumber()));
    }
    const items = lines.map((l) => {
      const p = byId.get(l.productId)!;
      const price = round2(special.get(l.productId) ?? p.price.toNumber());
      return {
        productId: l.productId,
        productName: p.name,
        quantity: round3(l.quantity),
        unitPrice: dto.defect ? markdownPrice(price, DEFECT_SALE_PERCENT) : price,
        fullUnitPrice: dto.defect ? price : undefined,
      };
    });
    if (items.some((i) => i.unitPrice <= 0)) {
      throw new BadRequestException(`Нет цены у товара: ${items.filter((i) => i.unitPrice <= 0).map((i) => i.productName).join(", ")}`);
    }

    // What the workshop does not hold is baked first — the same rule as for a baker's note.
    const actor = await this.auto.actor(user.organizationId);
    await this.auto.releaseShortage(actor, source.id, items, dto.defect ? "продажа брака" : "продажа соседу");
    const sale = await this.sales.create(user, {
      locationId: source.id,
      paymentMethod: dto.payment === "CASH" ? PaymentMethod.CASH : PaymentMethod.TRANSFER,
      items: items.map((i) => ({ productId: i.productId, quantity: i.quantity, unitPrice: i.unitPrice, fullUnitPrice: i.fullUnitPrice })),
    } as CreateSaleDto);
    this.seen.set(key, { saleId: sale.id, at: Date.now() });
    return this.one(user.organizationId, sale.id);
  }

  // The day's sales at the workshop with no customer, everyone's (owner, 29.12.2026: a baker has to see whether a
  // colleague has already rung the sale up).
  async day(user: AuthenticatedUser, dayKey?: string, requestedSource?: string, defect = false): Promise<NeighborSalesDayDto> {
    this.assertRole(user);
    const { source } = await this.notes.resolveSource(user, requestedSource);
    const key = dayKey && /^\d{4}-\d{2}-\d{2}$/.test(dayKey) ? dayKey : debtDateKey(new Date());
    const sales = (await this.between(user.organizationId, source.id, key, key)).map(({ sale }) => sale).filter((s) => s.defect === defect);
    const sum = (p?: NeighborSalePayment) => round2(sales.filter((s) => !p || s.payment === p).reduce((a, s) => a + s.total, 0));
    return { day: key, sales, cash: sum("CASH"), kaspi: sum("KASPI"), total: sum() };
  }

  // Almaty days from … to, both included, newest first; with who rang it up and what was returned since.
  async between(organizationId: string, locationId: string, fromKey: string, toKey: string): Promise<{ sale: NeighborSaleDto; createdById: string; returned: number }[]> {
    const rows = await this.prisma.sale.findMany({
      where: { organizationId, locationId, customerId: null, soldAt: { gte: startOfZonedDate(fromKey), lt: startOfZonedDate(addDays(toKey, 1)) } },
      include: { ...SALE_INCLUDE, returns: { select: { totalAmount: true } } },
      orderBy: { soldAt: "desc" },
    });
    return rows.map((r) => ({ sale: toDto(r), createdById: r.createdById, returned: round2(r.returns.reduce((s, x) => s + x.totalAmount.toNumber(), 0)) }));
  }

  private async one(organizationId: string, id: string): Promise<NeighborSaleDto> {
    const row = await this.prisma.sale.findFirstOrThrow({ where: { id, organizationId }, include: SALE_INCLUDE });
    return toDto(row);
  }
}

const SALE_INCLUDE = {
  createdBy: { select: { fullName: true } },
  items: { include: { product: { select: { name: true, unit: true } } }, orderBy: { id: "asc" as const } },
};

type SaleRow = {
  id: string;
  number: number | null;
  soldAt: Date;
  paymentMethod: string;
  totalAmount: { toNumber(): number };
  createdBy: { fullName: string };
  items: { productId: string; quantity: { toNumber(): number }; unitPrice: { toNumber(): number }; fullUnitPrice: { toNumber(): number } | null; subtotal: { toNumber(): number }; product: { name: string; unit: string } }[];
};

function toDto(row: SaleRow): NeighborSaleDto {
  return {
    id: row.id,
    number: row.number,
    at: row.soldAt.toISOString(),
    payment: row.paymentMethod === PaymentMethod.CASH ? "CASH" : "KASPI",
    defect: row.items.length > 0 && row.items.every((i) => i.fullUnitPrice !== null),
    total: row.totalAmount.toNumber(),
    createdByName: row.createdBy.fullName,
    lines: row.items.map((i) => ({
      productId: i.productId,
      productName: i.product.name,
      unit: i.product.unit as Unit,
      quantity: i.quantity.toNumber(),
      unitPrice: i.unitPrice.toNumber(),
      subtotal: i.subtotal.toNumber(),
    })),
  };
}
