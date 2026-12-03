import { LocationType, ProductType, Role, Unit, WriteOffReason } from "@bakery-os/shared";
import { PrismaService } from "../prisma/prisma.service";
import { createIsolatedOrg, destroyOrg, IsolatedOrg } from "../../test/support/isolated-org";
import { buildServices } from "../../test/support/services";
import { AuthenticatedUser } from "../auth/auth.types";
import { MaterialRequisitionsService } from "../production/requisitions.service";
import { RecipesService } from "../recipes/recipes.service";
import { BakerNotesService } from "./baker-notes.service";
import { BakerDayService } from "./baker-day.service";
import { BakerAutoPostService } from "./baker-auto-post.service";
import { BakerWriteOffsService } from "./baker-write-offs.service";

// «Списание» from the bakers' phone: an ordinary write-off at the workshop made as the baker; what the
// books do not hold yet is baked first; a resent request writes nothing twice.

const prisma = new PrismaService();
const services = buildServices(prisma);
const recipes = new RecipesService(prisma);
const notes = new BakerNotesService(prisma);
const requisitions = new MaterialRequisitionsService(prisma, services.costing);
const days = new BakerDayService(prisma, notes, services.production, requisitions, services.sales);
const auto = new BakerAutoPostService(prisma, notes, days, services.production, requisitions, services.sales, services.returns);
const writeOffs = new BakerWriteOffsService(prisma, notes, auto, services.inventory);

let org: IsolatedOrg;
let workshopId: string;
let baker: AuthenticatedUser;
let breadId: string;
let flourId: string;

const stock = async (productId: string) =>
  (await prisma.stockLevel.findUnique({ where: { locationId_productId: { locationId: workshopId, productId } } }))?.quantity.toNumber() ?? 0;

beforeAll(async () => {
  await prisma.$connect();
  org = await createIsolatedOrg(prisma, "baker-write-offs");
  const id = org.organizationId;
  workshopId = (await prisma.location.create({ data: { organizationId: id, name: "Цех", type: LocationType.BAKERY_PRODUCTION, city: "Тест", address: "—" } })).id;
  const flour = flourId = (await prisma.product.create({ data: { organizationId: id, name: "Мука", sku: "WO-1", type: ProductType.RAW_MATERIAL, price: 400, unit: Unit.KG } })).id;
  breadId = (await prisma.product.create({ data: { organizationId: id, name: "Хлеб", sku: "WO-2", type: ProductType.FINISHED_GOOD, price: 250, unit: Unit.PCS } })).id;
  const supplier = await prisma.supplier.create({ data: { organizationId: id, name: "Мельница" } });
  await services.procurement.activateCutover(org.user);
  const po = await services.procurement.create(org.user, { supplierId: supplier.id, locationId: workshopId, items: [{ productId: flour, quantity: 100, unitCost: 400 }] } as never);
  await services.procurement.receive(org.user, po.id);
  await recipes.create(org.user, { productId: breadId, yieldQuantity: 1, items: [{ ingredientProductId: flour, quantity: 0.5 }] } as never);
  const row = await prisma.user.create({
    data: { organizationId: id, fullName: "Пекарь Айгуль", email: `wo-${id}@iso.test`, passwordHash: "x", role: Role.PRODUCTION_STAFF, locationId: workshopId },
  });
  baker = { id: row.id, email: row.email, fullName: row.fullName, role: Role.PRODUCTION_STAFF, title: null, organizationId: id, regionId: null, locationId: workshopId };
  await services.production.release(org.user, { locationId: workshopId, lines: [{ productId: breadId, quantity: 2 }] });
});

afterAll(async () => {
  const leftovers = await destroyOrg(prisma, org.organizationId);
  await prisma.$disconnect();
  expect(leftovers).toEqual([]);
});

it("writes off as the baker, baking first what the books lack, and never twice", async () => {
  const day = await writeOffs.create(baker, { reason: WriteOffReason.PRODUCTION_DEFECT, clientId: "w1", lines: [{ productId: breadId, quantity: 5 }] });
  expect(await stock(breadId)).toBe(0);
  const moves = await prisma.stockMovement.findMany({ where: { organizationId: org.organizationId, type: "WRITE_OFF" } });
  expect(moves).toHaveLength(1);
  expect(moves[0].createdById).toBe(baker.id);
  expect(moves[0].writeOffReason).toBe(WriteOffReason.PRODUCTION_DEFECT);
  expect(moves[0].quantity.toNumber()).toBe(5);
  expect(day.writeOffs).toHaveLength(1);
  expect(day.writeOffs[0].lines[0]).toMatchObject({ productName: "Хлеб", quantity: 5 });
  expect(day.writeOffs[0].createdByName).toBe("Пекарь Айгуль");

  await writeOffs.create(baker, { reason: WriteOffReason.PRODUCTION_DEFECT, clientId: "w1", lines: [{ productId: breadId, quantity: 5 }] });
  expect(await prisma.stockMovement.count({ where: { organizationId: org.organizationId, type: "WRITE_OFF" } })).toBe(1);
});

it("asks for a comment on «Другое» and keeps it", async () => {
  await expect(writeOffs.create(baker, { reason: WriteOffReason.OTHER, clientId: "w2", lines: [{ productId: breadId, quantity: 1 }] })).rejects.toThrow("почему");
  const day = await writeOffs.create(baker, { reason: WriteOffReason.OTHER, comment: "упал на пол", clientId: "w3", lines: [{ productId: breadId, quantity: 1 }] });
  expect(day.writeOffs[0].comment).toBe("упал на пол");
  expect(day.writeOffs).toHaveLength(2);
});

it("«Под зарплату» needs who took it and is valued at the base price", async () => {
  await expect(writeOffs.create(baker, { reason: WriteOffReason.SALARY, clientId: "s1", lines: [{ productId: breadId, quantity: 2 }] })).rejects.toThrow("кто из сотрудников");
  const day = await writeOffs.create(baker, { reason: WriteOffReason.SALARY, comment: "Айгуль", clientId: "s2", lines: [{ productId: breadId, quantity: 2 }] });
  const doc = day.writeOffs.find((w) => w.reason === WriteOffReason.SALARY)!;
  expect(doc.comment).toBe("Айгуль");
  expect(doc.total).toBe(500);
});

it("«Списание» takes raw materials too — strictly from the books, never baking anything", async () => {
  const list = await writeOffs.products(baker);
  expect(list.map((p) => p.name)).toEqual(["Мука", "Хлеб"]);
  const before = await stock(flourId);
  expect(list[0].onHand).toBe(before);
  const batches = await prisma.productionBatch.count({ where: { organizationId: org.organizationId } });
  await writeOffs.create(baker, { reason: WriteOffReason.DAMAGED, clientId: "r1", lines: [{ productId: flourId, quantity: 2.5 }] });
  expect(await stock(flourId)).toBeCloseTo(before - 2.5, 3);
  await expect(writeOffs.create(baker, { reason: WriteOffReason.DAMAGED, clientId: "r2", lines: [{ productId: flourId, quantity: 10_000 }] })).rejects.toThrow();
  expect(await prisma.productionBatch.count({ where: { organizationId: org.organizationId } })).toBe(batches);
  // «Под зарплату» stays the bakers' goods only.
  await expect(writeOffs.create(baker, { reason: WriteOffReason.SALARY, comment: "Айгуль", clientId: "r3", lines: [{ productId: flourId, quantity: 1 }] })).rejects.toThrow("нет в программе");
});
