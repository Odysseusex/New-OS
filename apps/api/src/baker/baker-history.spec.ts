import { BakerHistoryKind, BakerNoteKind, LocationType, ProductType, Role, SupplierIntakePayment, Unit, WriteOffReason, debtDateKey } from "@bakery-os/shared";
import { PrismaService } from "../prisma/prisma.service";
import { createIsolatedOrg, destroyOrg, IsolatedOrg } from "../../test/support/isolated-org";
import { buildServices } from "../../test/support/services";
import { AuthenticatedUser } from "../auth/auth.types";
import { addDays } from "../common/day-ranges";
import { MaterialRequisitionsService } from "../production/requisitions.service";
import { BakerNotesService } from "./baker-notes.service";
import { BakerDayService } from "./baker-day.service";
import { BakerAutoPostService } from "./baker-auto-post.service";
import { NeighborSalesService } from "./neighbor-sales.service";
import { BakerWriteOffsService } from "./baker-write-offs.service";
import { BakerStorageService } from "./baker-storage.service";
import { SupplierIntakesService } from "./supplier-intakes.service";
import { BakerHistoryService } from "./baker-history.service";

// «История»: a baker reads every entry of the workshop on any day — a colleague's too — and nothing else.

const originalFiscal = process.env.FISCALIZATION_ENABLED;
const prisma = new PrismaService();
const services = buildServices(prisma);
const notes = new BakerNotesService(prisma);
const requisitions = new MaterialRequisitionsService(prisma, services.costing);
const days = new BakerDayService(prisma, notes, services.production, requisitions, services.sales);
const auto = new BakerAutoPostService(prisma, notes, days, services.production, requisitions, services.sales, services.returns);
const neighbors = new NeighborSalesService(prisma, notes, auto, services.sales);
const writeOffs = new BakerWriteOffsService(prisma, notes, auto, services.inventory);
const storage = new BakerStorageService(prisma, notes, auto, requisitions);
const intakes = new SupplierIntakesService(prisma);
const history = new BakerHistoryService(prisma, notes, neighbors, writeOffs);

const today = debtDateKey(new Date());
const yesterday = addDays(today, -1);
let org: IsolatedOrg;
let workshopId: string;
let breadId: string;
let aigul: AuthenticatedUser;
let marat: AuthenticatedUser;

async function person(fullName: string, role: Role, locationId: string | null): Promise<AuthenticatedUser> {
  const row = await prisma.user.create({ data: { organizationId: org.organizationId, fullName, email: `${role}-${fullName.length}-${org.organizationId}@iso.test`, passwordHash: "x", role, locationId } });
  return { id: row.id, email: row.email, fullName, role, title: null, organizationId: org.organizationId, regionId: null, locationId };
}

beforeAll(async () => {
  await prisma.$connect();
  delete process.env.FISCALIZATION_ENABLED;
  org = await createIsolatedOrg(prisma, "baker-history");
  const id = org.organizationId;
  workshopId = (await prisma.location.create({ data: { organizationId: id, name: "Цех", type: LocationType.BAKERY_PRODUCTION, city: "Тест", address: "—" } })).id;
  const freezerId = (await prisma.location.create({ data: { organizationId: id, name: "Морозильник", type: LocationType.WAREHOUSE, city: "Тест", address: "—" } })).id;
  breadId = (await prisma.product.create({ data: { organizationId: id, name: "Хлеб", sku: "BH-1", type: ProductType.FINISHED_GOOD, price: 250, unit: Unit.PCS } })).id;
  aigul = await person("Айгуль Б", Role.PRODUCTION_STAFF, workshopId);
  marat = await person("Марат Каримов", Role.PRODUCTION_STAFF, workshopId);

  await neighbors.create(aigul, { payment: "CASH", clientId: "h1", lines: [{ productId: breadId, quantity: 2 }] });
  await neighbors.create(marat, { payment: "KASPI", clientId: "h2", lines: [{ productId: breadId, quantity: 1 }] });
  await neighbors.create(marat, { defect: true, payment: "CASH", clientId: "h2d", lines: [{ productId: breadId, quantity: 2 }] });
  await writeOffs.create(aigul, { reason: WriteOffReason.SALARY, comment: "Ерлан Сапаров", clientId: "h3", lines: [{ productId: breadId, quantity: 3 }] });
  await writeOffs.create(marat, { reason: WriteOffReason.PRODUCTION_DEFECT, comment: "подгорел", clientId: "h4", lines: [{ productId: breadId, quantity: 4 }] });
  await notes.create(marat, { kind: BakerNoteKind.DELIVERY, locationId: org.storeId, lines: [{ productId: breadId, quantity: 10 }] });
  const cancelled = await notes.create(marat, { kind: BakerNoteKind.DELIVERY, locationId: org.storeId, lines: [{ productId: breadId, quantity: 99 }] });
  await notes.cancel(marat, cancelled.id);
  await notes.create(aigul, { kind: BakerNoteKind.FRIDGE, lines: [{ productId: breadId, quantity: 5 }] });
  await prisma.stockLevel.create({ data: { organizationId: id, locationId: freezerId, productId: breadId, quantity: 6, minQuantity: 0 } });
  await storage.take(aigul, { storageLocationId: freezerId, clientId: "h5", lines: [{ productId: breadId, quantity: 6 }] });
  const sent = await intakes.create(marat, { locationId: workshopId, payment: SupplierIntakePayment.CASH, supplierName: "Мельница", total: 12000 });
  await prisma.supplierIntake.update({ where: { id: sent.id }, data: { status: "SENT" } });
  // Still uploading: nobody's history shows it.
  await intakes.create(aigul, { locationId: workshopId, payment: SupplierIntakePayment.CASH });
});

afterAll(async () => {
  if (originalFiscal !== undefined) process.env.FISCALIZATION_ENABLED = originalFiscal;
  const leftovers = await destroyOrg(prisma, org.organizationId);
  await prisma.$disconnect();
  expect(leftovers).toEqual([]);
});

it("shows a baker everybody's entries of the day, each with its author", async () => {
  const { entries } = await history.list(aigul);
  const of = (kind: BakerHistoryKind) => entries.filter((e) => e.kind === kind);
  expect(of(BakerHistoryKind.NEIGHBOR).map((e) => [e.byName, e.mine, e.payment, e.total]).sort()).toEqual([
    ["Айгуль Б", true, "CASH", 500],
    ["Марат Каримов", false, "KASPI", 250],
  ]);
  expect(of(BakerHistoryKind.DEFECT)).toEqual([expect.objectContaining({ byName: "Марат Каримов", payment: "CASH", total: 250 })]);
  expect(of(BakerHistoryKind.SALARY)).toEqual([expect.objectContaining({ title: "Ерлан Сапаров", byName: "Айгуль Б", total: 750 })]);
  expect(of(BakerHistoryKind.WRITE_OFF)).toEqual([expect.objectContaining({ comment: "подгорел", byName: "Марат Каримов", total: null, lines: [expect.objectContaining({ productName: "Хлеб", quantity: 4 })] })]);
  // The cancelled note is not there.
  expect(of(BakerHistoryKind.NOTE)).toEqual([expect.objectContaining({ mine: false, total: 2500, lines: [expect.objectContaining({ quantity: 10 })] })]);
  expect(of(BakerHistoryKind.FRIDGE)).toHaveLength(1);
  expect(of(BakerHistoryKind.STORAGE)).toEqual([expect.objectContaining({ title: "Из «Морозильник»", byName: "Айгуль Б", mine: true })]);
  expect(of(BakerHistoryKind.INTAKE)).toEqual([expect.objectContaining({ byName: "Марат Каримов", total: 12000, status: { text: "Ждёт проведения", tone: "wait" } })]);
  expect(entries).toHaveLength(9);
});

it("reads an earlier day and a week, and refuses a stretch that is too long", async () => {
  expect((await history.list(aigul, yesterday, yesterday)).entries).toEqual([]);
  const sale = await prisma.sale.findFirstOrThrow({ where: { organizationId: org.organizationId, createdById: marat.id, paymentMethod: "TRANSFER" } });
  await prisma.sale.update({ where: { id: sale.id }, data: { soldAt: new Date(sale.soldAt.getTime() - 86_400_000) } });
  expect((await history.list(aigul, yesterday, yesterday)).entries).toEqual([expect.objectContaining({ kind: BakerHistoryKind.NEIGHBOR, day: yesterday, byName: "Марат Каримов" })]);
  const week = await history.list(aigul, addDays(today, -6), today);
  expect(week.entries).toHaveLength(9);
  expect(week.entries[8].day).toBe(yesterday);
  await expect(history.list(aigul, addDays(today, -31), today)).rejects.toThrow("31");
  await expect(history.list(aigul, today, yesterday)).rejects.toThrow("позже");
});

it("a returned neighbour's sale says so and counts what was kept", async () => {
  const sale = await prisma.sale.findFirstOrThrow({ where: { organizationId: org.organizationId, createdById: aigul.id }, });
  await services.returns.create(org.user, sale.id, { items: [{ productId: breadId, quantity: 1 }], restocked: false } as never);
  const { entries } = await history.list(aigul);
  expect(entries.find((e) => e.key === `sale:${sale.id}`)).toMatchObject({ total: 250, status: { text: "Был возврат" } });
  // The bread the neighbour brought back is not a baker's write-off.
  expect(entries.filter((e) => e.kind === BakerHistoryKind.WRITE_OFF)).toHaveLength(1);
});

it("an operator sees the notes and intakes but not the neighbours' takings", async () => {
  const operator = await person("Оператор", Role.OPERATOR, workshopId);
  const kinds = new Set((await history.list(operator)).entries.map((e) => e.kind));
  expect(kinds.has(BakerHistoryKind.NOTE)).toBe(true);
  expect(kinds.has(BakerHistoryKind.NEIGHBOR)).toBe(false);
  expect(kinds.has(BakerHistoryKind.SALARY)).toBe(false);
});
