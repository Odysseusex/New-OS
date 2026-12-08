import { Injectable } from "@nestjs/common";
import { LocationType, ProductType } from "@prisma/client";
import { PriceListDto, PriceListGroupDto, Unit } from "@bakery-os/shared";
import { PrismaService } from "../prisma/prisma.service";
import { AuthenticatedUser } from "../auth/auth.types";
import { priceListLocationId } from "../common/price-source";
import { CATEGORY_WITH_PARENT, categoryLabel } from "../common/category-label";

// «Прайс-лист» on the door laptop (owner, 08.12.2026): the goods a point sells with that point's prices,
// grouped by category, for a printed sheet (drinks, water…). Reads only; the screen picks the groups.
@Injectable()
export class PriceListService {
  constructor(private prisma: PrismaService) {}

  async get(user: AuthenticatedUser, requested?: string): Promise<PriceListDto> {
    const organizationId = user.organizationId;
    const points = await this.prisma.location.findMany({
      where: { organizationId, type: LocationType.STORE, isActive: true },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    });
    // The asked point, else the user's own (the laptop's login is tied to its shop), else the first shop.
    const point = points.find((p) => p.id === requested) ?? points.find((p) => p.id === user.locationId) ?? points[0] ?? null;

    const [products, overrides] = await Promise.all([
      this.prisma.product.findMany({
        where: { organizationId, isActive: true, type: ProductType.FINISHED_GOOD, isOpenPrice: false, isCustomOrder: false },
        select: {
          id: true,
          name: true,
          unit: true,
          price: true,
          consignmentSupplierId: true,
          consignmentLocationId: true,
          categoryId: true,
          categoryRef: CATEGORY_WITH_PARENT,
        },
        orderBy: { name: "asc" },
      }),
      point
        ? priceListLocationId(this.prisma, organizationId, point.id).then((source) =>
            this.prisma.productLocationPrice.findMany({ where: { organizationId, locationId: source }, select: { productId: true, price: true } }),
          )
        : Promise.resolve([]),
    ]);
    const priceOf = new Map(overrides.map((o) => [o.productId, o.price.toNumber()]));

    const groups = new Map<string, PriceListGroupDto>();
    for (const p of products) {
      // Somebody else's goods tied to another point are not sold here.
      if (point && p.consignmentSupplierId && p.consignmentLocationId && p.consignmentLocationId !== point.id) continue;
      const key = p.categoryId ?? "";
      let group = groups.get(key);
      if (!group) {
        group = { categoryId: p.categoryId, label: categoryLabel(p.categoryRef) ?? "Без категории", products: [] };
        groups.set(key, group);
      }
      group.products.push({ id: p.id, name: p.name, unit: p.unit as Unit, price: priceOf.get(p.id) ?? p.price.toNumber() });
    }
    const list = [...groups.values()].sort((a, b) =>
      a.categoryId === null ? 1 : b.categoryId === null ? -1 : a.label.localeCompare(b.label, "ru"),
    );
    return { locationId: point?.id ?? null, locationName: point?.name ?? null, points, groups: list };
  }
}
