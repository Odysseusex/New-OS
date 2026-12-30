import { PrismaService } from "../prisma/prisma.service";
import { priceListLocationId } from "../common/price-source";
import { NOTE_PRODUCT } from "./baker-notes.service";

// What the goods cost in the shop (owner, 20.12.2026: «по цене на точках»): the first active shop's list (its
// «Цены: как на точке …» followed), the base price where it has none. «Продажа брака» is counted from it («Под зарплату» was too until 30.12.2026).
export async function shopPrices(prisma: PrismaService, organizationId: string, productIds?: string[]) {
  const store = await prisma.location.findFirst({
    where: { organizationId, type: "STORE", isActive: true },
    orderBy: { createdAt: "asc" },
    select: { id: true, name: true },
  });
  const products = await prisma.product.findMany({
    where: { organizationId, ...(productIds ? { id: { in: productIds } } : NOTE_PRODUCT) },
    select: { id: true, price: true },
  });
  const prices = new Map(products.map((p) => [p.id, p.price.toNumber()]));
  if (store) {
    const listId = await priceListLocationId(prisma, organizationId, store.id);
    const own = await prisma.productLocationPrice.findMany({
      where: { locationId: listId, productId: { in: products.map((p) => p.id) } },
      select: { productId: true, price: true },
    });
    for (const row of own) prices.set(row.productId, row.price.toNumber());
  }
  return { store, prices };
}
