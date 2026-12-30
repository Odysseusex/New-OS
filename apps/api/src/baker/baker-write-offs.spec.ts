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

it("«Под зарплату» needs a first name and surname and is valued at the base price stamped then, whatever the shop charges", async () => {
  await expect(writeOffs.create(baker, { reason: WriteOffReason.SALARY, clientId: "s1", lines: [{ productId: breadId, quantity: 2 }] })).rejects.toThrow("имя и фамилию");
  await expect(writeOffs.create(baker, { reason: WriteOffReason.SALARY, comment: "Айгуль", clientId: "s1b", lines: [{ productId: breadId, quantity: 2 }] })).rejects.toThrow("имя и фамилию");

  const day = await writeOffs.create(baker, { reason: WriteOffReason.SALARY, comment: "  айгуль   БЕКОВА ", clientId: "s2", lines: [{ productId: breadId, quantity: 2 }] });
  const doc = day.writeOffs.find((w) => w.reason === WriteOffReason.SALARY)!;
  expect(doc.comment).toBe("Айгуль Бекова");
  expect(doc.total).toBe(500);

  // The shop charges its own price (that one is for «Продажа брака»); what is taken stays at the base price.
  const shop = (await prisma.location.findFirst({ where: { organizationId: org.organizationId, type: LocationType.STORE, isActive: true }, orderBy: { createdAt: "asc" } }))!;
  await prisma.productLocationPrice.create({ data: { organizationId: org.organizationId, locationId: shop.id, productId: breadId, price: 300 } });
  const info = await writeOffs.salaryInfo(baker);
  expect(info.prices[breadId]).toBe(300);
  expect(info.names).toEqual(["Айгуль Бекова"]);
  await writeOffs.create(baker, { reason: WriteOffReason.SALARY, comment: "Айгуль Бекова", clientId: "s3", lines: [{ productId: breadId, quantity: 1 }] });
  await writeOffs.create(baker, { reason: WriteOffReason.SALARY, comment: "Ерлан Сапаров", clientId: "s4", lines: [{ productId: breadId, quantity: 3 }] });
  // The base price goes up: what was taken before keeps its price.
  await prisma.product.update({ where: { id: breadId }, data: { price: 280 } });
  await writeOffs.create(baker, { reason: WriteOffReason.SALARY, comment: "Ерлан Сапаров", clientId: "s5", lines: [{ productId: breadId, quantity: 1 }] });

  const report = await writeOffs.salaryReport(org.user);
  expect(report.people.map((p) => [p.name, p.total, p.entries.length])).toEqual([
    ["Айгуль Бекова", 750, 2],
    ["Ерлан Сапаров", 1030, 2],
  ]);
  expect(report.total).toBe(1780);
  expect(report.people[1].entries[0]).toMatchObject({ productName: "Хлеб", quantity: 3, unitPrice: 250, amount: 750, locationName: "Цех", createdByName: "Пекарь Айгуль" });
  // A period with nothing in it is empty, and a baker cannot read the report.
  expect((await writeOffs.salaryReport(org.user, "2020-01-01", "2020-01-31")).people).toEqual([]);
  await expect(writeOffs.salaryReport(baker)).rejects.toThrow("Нет доступа");
  // Accounting is untouched: still a write-off at cost.
  const rows = await prisma.stockMovement.findMany({ where: { organizationId: org.organizationId, writeOffReason: WriteOffReason.SALARY }, orderBy: { createdAt: "asc" } });
  expect(rows.map((r) => r.salaryPrice?.toNumber())).toEqual([250, 250, 250, 280]);
  expect(rows.every((r) => r.type === "WRITE_OFF")).toBe(true);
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
  await expect(writeOffs.create(baker, { reason: WriteOffReason.SALARY, comment: "Айгуль Бекова", clientId: "r3", lines: [{ productId: flourId, quantity: 1 }] })).rejects.toThrow("нет в программе");
});

const semiDocCount = (day: { writeOffs: { comment: string | null }[] }) => day.writeOffs.filter((w) => w.comment?.startsWith("Полуфабрикат")).length;

it("16.12: a semi-finished product without stock is written off as its техкарта's raw materials", async () => {
  const id = org.organizationId;
  const sugarId = (await prisma.product.create({ data: { organizationId: id, name: "Сахар", sku: "WO-3", type: ProductType.RAW_MATERIAL, price: 500, unit: Unit.KG } })).id;
  const waterId = (await prisma.product.create({ data: { organizationId: id, name: "Вода", sku: "WO-4", type: ProductType.RAW_MATERIAL, price: 0, unit: Unit.L, trackInventory: false } })).id;
  const creamId = (await prisma.product.create({ data: { organizationId: id, name: "Крем", sku: "WO-5", type: ProductType.SEMI_FINISHED, price: 0, unit: Unit.KG, trackInventory: false } })).id;
  await prisma.product.create({ data: { organizationId: id, name: "Глазурь без техкарты", sku: "WO-6", type: ProductType.SEMI_FINISHED, price: 0, unit: Unit.KG, trackInventory: false } });
  // 2 kg of cream = 1 kg flour + 0.5 kg sugar + water.
  await recipes.create(org.user, { productId: creamId, yieldQuantity: 2, items: [{ ingredientProductId: flourId, quantity: 1 }, { ingredientProductId: sugarId, quantity: 0.5 }, { ingredientProductId: waterId, quantity: 1 }] } as never);

  const list = await writeOffs.products(baker);
  const cream = list.find((p) => p.name === "Крем")!;
  expect(cream.fromRecipe).toBe(true);
  expect(list.some((p) => p.name === "Глазурь без техкарты")).toBe(false);

  // No sugar on the books and «Уход в минус» off: refused, nothing written (bread included).
  const flourBefore = await stock(flourId);
  const breadBefore = await stock(breadId);
  await expect(
    writeOffs.create(baker, { reason: WriteOffReason.PRODUCTION_DEFECT, clientId: "pf1", lines: [{ productId: creamId, quantity: 3 }] }),
  ).rejects.toThrow("Сахар");
  expect(await stock(flourId)).toBeCloseTo(flourBefore, 3);

  // With «Уход в минус» on, sugar goes below zero exactly as production would take it.
  await prisma.organization.update({ where: { id }, data: { allowNegativeStock: true } });
  const day = await writeOffs.create(baker, {
    reason: WriteOffReason.PRODUCTION_DEFECT,
    clientId: "pf2",
    lines: [{ productId: creamId, quantity: 3 }, { productId: breadId, quantity: 1 }],
  });
  // Flour: 1.5 kg for the cream (+ whatever baking the missing loaf took first).
  const flourOut = await prisma.stockMovement.findMany({ where: { organizationId: id, productId: flourId, type: "WRITE_OFF", reason: { contains: "Крем" } } });
  expect(flourOut.map((m) => m.quantity.toNumber())).toEqual([1.5]);
  expect(await stock(flourId)).toBeLessThanOrEqual(flourBefore - 1.5);
  expect(await stock(sugarId)).toBeCloseTo(-0.75, 3);
  expect(await stock(waterId)).toBe(0);
  expect(await stock(breadId)).toBeCloseTo(Math.max(breadBefore - 1, 0), 3);
  expect(semiDocCount(day)).toBe(1);
  const semiDoc = day.writeOffs.find((w) => w.comment?.startsWith("Полуфабрикат"))!;
  expect(semiDoc.comment).toBe("Полуфабрикат: Крем 3 кг");
  expect(semiDoc.lines.map((l) => l.productName).sort()).toEqual(["Мука", "Сахар"]);
  // A resend writes nothing twice.
  await writeOffs.create(baker, { reason: WriteOffReason.PRODUCTION_DEFECT, clientId: "pf2", lines: [{ productId: creamId, quantity: 3 }, { productId: breadId, quantity: 1 }] });
  expect(await stock(sugarId)).toBeCloseTo(-0.75, 3);
  expect(await stock(breadId)).toBeCloseTo(Math.max(breadBefore - 1, 0), 3);
  // Stock movements carry the reason and are ordinary write-offs at the workshop.
  const moves = await prisma.stockMovement.findMany({ where: { organizationId: id, productId: sugarId, type: "WRITE_OFF" } });
  expect(moves).toHaveLength(1);
  expect(moves[0].reason).toBe("С телефона пекаря: Полуфабрикат: Крем 3 кг");
});
