import { LocationType, ProductType, Role, Unit } from "@bakery-os/shared";
import { PrismaService } from "../prisma/prisma.service";
import { createIsolatedOrg, destroyOrg, IsolatedOrg } from "../../test/support/isolated-org";
import { buildServices } from "../../test/support/services";
import { AuthenticatedUser } from "../auth/auth.types";
import { MaterialRequisitionsService } from "../production/requisitions.service";
import { RecipesService } from "../recipes/recipes.service";
import { BakerNotesService } from "./baker-notes.service";
import { BakerDayService } from "./baker-day.service";
import { BakerAutoPostService } from "./baker-auto-post.service";
import { NeighborSalesService } from "./neighbor-sales.service";

// «Продажа соседу»: a baker rings up a sale to a neighbour of the workshop. The goods are baked first if the
// workshop does not hold them; the price is the program's (base, or a point's list); a resent request
// makes no second sale.

const originalFiscal = process.env.FISCALIZATION_ENABLED;
const prisma = new PrismaService();
const services = buildServices(prisma);
const recipes = new RecipesService(prisma);
const notes = new BakerNotesService(prisma);
const requisitions = new MaterialRequisitionsService(prisma, services.costing);
const days = new BakerDayService(prisma, notes, services.production, requisitions, services.sales);
const auto = new BakerAutoPostService(prisma, notes, days, services.production, requisitions, services.sales, services.returns);
const neighbors = new NeighborSalesService(prisma, notes, auto, services.sales);

let org: IsolatedOrg;
let workshopId: string;
let baker: AuthenticatedUser;
let breadId: string;
let bunId: string;

const stock = async (productId: string, locationId: string) =>
  (await prisma.stockLevel.findUnique({ where: { locationId_productId: { locationId, productId } } }))?.quantity.toNumber() ?? 0;

beforeAll(async () => {
  await prisma.$connect();
  delete process.env.FISCALIZATION_ENABLED;
  org = await createIsolatedOrg(prisma, "neighbor-sales");
  const id = org.organizationId;
  workshopId = (await prisma.location.create({ data: { organizationId: id, name: "Цех во дворе", type: LocationType.BAKERY_PRODUCTION, city: "Тест", address: "—" } })).id;
  const flour = (await prisma.product.create({ data: { organizationId: id, name: "Мука", sku: "NS-1", type: ProductType.RAW_MATERIAL, price: 400, unit: Unit.KG } })).id;
  breadId = (await prisma.product.create({ data: { organizationId: id, name: "Хлеб", sku: "NS-2", type: ProductType.FINISHED_GOOD, price: 250, unit: Unit.PCS } })).id;
  bunId = (await prisma.product.create({ data: { organizationId: id, name: "Булочка", sku: "NS-3", type: ProductType.FINISHED_GOOD, price: 150, unit: Unit.PCS } })).id;
  await prisma.productLocationPrice.create({ data: { organizationId: id, locationId: org.storeId, productId: breadId, price: 320 } });
  const supplier = await prisma.supplier.create({ data: { organizationId: id, name: "Мельница" } });
  await services.procurement.activateCutover(org.user);
  const po = await services.procurement.create(org.user, { supplierId: supplier.id, locationId: workshopId, items: [{ productId: flour, quantity: 100, unitCost: 400 }] } as never);
  await services.procurement.receive(org.user, po.id);
  await recipes.create(org.user, { productId: breadId, yieldQuantity: 1, items: [{ ingredientProductId: flour, quantity: 0.5 }] } as never);
  await recipes.create(org.user, { productId: bunId, yieldQuantity: 1, items: [{ ingredientProductId: flour, quantity: 0.2 }] } as never);
  const row = await prisma.user.create({
    data: { organizationId: id, fullName: "Пекарь Айгуль", email: `ns-${id}@iso.test`, passwordHash: "x", role: Role.PRODUCTION_STAFF, locationId: workshopId },
  });
  baker = { id: row.id, email: row.email, fullName: row.fullName, role: Role.PRODUCTION_STAFF, title: null, organizationId: id, regionId: null, locationId: workshopId };
  // Two loaves already on the workshop's shelf.
  await services.production.release(org.user, { locationId: workshopId, lines: [{ productId: breadId, quantity: 2 }] });
});

afterAll(async () => {
  if (originalFiscal !== undefined) process.env.FISCALIZATION_ENABLED = originalFiscal;
  const leftovers = await destroyOrg(prisma, org.organizationId);
  await prisma.$disconnect();
  expect(leftovers).toEqual([]);
});

it("sells at the base price for cash, baking only what the workshop lacks", async () => {
  const sale = await neighbors.create(baker, { payment: "CASH", clientId: "a1", lines: [{ productId: breadId, quantity: 5 }, { productId: bunId, quantity: 2 }] });
  expect(sale.total).toBe(5 * 250 + 2 * 150);
  expect(sale.payment).toBe("CASH");
  expect(sale.createdByName).toBe("Пекарь Айгуль");
  // 2 loaves were on the shelf: 3 were baked; the buns were all baked.
  expect(await stock(breadId, workshopId)).toBe(0);
  expect(await stock(bunId, workshopId)).toBe(0);
  const row = await prisma.sale.findUniqueOrThrow({ where: { id: sale.id } });
  expect(row.locationId).toBe(workshopId);
  expect(row.customerId).toBeNull();
  expect(row.amountPaid.toNumber()).toBe(sale.total);
  // The money is in the workshop's own till.
  const till = await prisma.cashMovement.findFirst({ where: { saleId: sale.id }, include: { account: true } });
  expect(till?.account.type).toBe("CASH");
  expect(till?.account.locationId).toBe(workshopId);
});

it("charges a point's price list when asked, and a resent request makes no second sale", async () => {
  const dto = { payment: "KASPI" as const, priceLocationId: org.storeId, clientId: "b1", lines: [{ productId: breadId, quantity: 1 }, { productId: bunId, quantity: 1 }] };
  const first = await neighbors.create(baker, dto);
  const again = await neighbors.create(baker, dto);
  expect(again.id).toBe(first.id);
  // Bread has a point price, the bun falls back to its base price.
  expect(first.total).toBe(320 + 150);
  expect(first.payment).toBe("KASPI");
  const day = await neighbors.day(baker);
  expect(day.sales).toHaveLength(2);
  expect(day.cash).toBe(1550);
  expect(day.kaspi).toBe(470);
  expect(day.total).toBe(2020);
});

it("refuses a product that is not the workshop's own goods", async () => {
  const flour = await prisma.product.findFirstOrThrow({ where: { organizationId: org.organizationId, sku: "NS-1" } });
  await expect(neighbors.create(baker, { payment: "CASH", clientId: "c1", lines: [{ productId: flour.id, quantity: 1 }] })).rejects.toThrow("нет в программе");
});

it("sells spoiled goods at half the shop's price, apart from the neighbours' sales", async () => {
  // A price list sent along changes nothing: spoiled goods have one price.
  const dto = { defect: true, payment: "CASH" as const, clientId: "d1", lines: [{ productId: breadId, quantity: 2 }, { productId: bunId, quantity: 3 }] };
  const sale = await neighbors.create(baker, dto);
  expect((await neighbors.create(baker, dto)).id).toBe(sale.id);
  // Bread 320 in the shop → 160; the bun has only its base price 150 → 75.
  expect(sale.lines.map((l) => [l.productName, l.unitPrice]).sort()).toEqual([["Булочка", 75], ["Хлеб", 160]]);
  expect(sale.total).toBe(2 * 160 + 3 * 75);
  expect(sale.defect).toBe(true);
  expect(await stock(breadId, workshopId)).toBe(0);

  const row = await prisma.sale.findUniqueOrThrow({ where: { id: sale.id }, include: { items: true } });
  expect(row.items.map((i) => i.fullUnitPrice?.toNumber()).sort()).toEqual([150, 320]);
  expect(row.amountPaid.toNumber()).toBe(545);

  expect((await neighbors.day(baker)).total).toBe(2020);
  const spoiled = await neighbors.day(baker, undefined, undefined, true);
  expect(spoiled.sales.map((s) => s.id)).toEqual([sale.id]);
  expect(spoiled.cash).toBe(545);

  // The books: full price as revenue, the half taken off as a discount.
  const pnl = await services.finance.getProfitAndLoss(org.organizationId, new Date(Date.now() - 86_400_000), new Date(Date.now() + 60_000));
  expect(pnl.discountsTotal).toBe(545);
  expect(pnl.grossRevenue).toBe(2020 + 2 * 545);
  expect(pnl.netRevenue).toBe(2020 + 545);
});
