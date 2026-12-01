import { LocationType, ProductType, Role, Unit } from "@bakery-os/shared";
import { PrismaService } from "../prisma/prisma.service";
import { createIsolatedOrg, destroyOrg, IsolatedOrg } from "../../test/support/isolated-org";
import { AuthenticatedUser } from "../auth/auth.types";
import { BakerNotesService } from "./baker-notes.service";
import { StaffPushService } from "./staff-push.service";
import { BakerLowStockService } from "./baker-low-stock.service";

// «Низкие остатки» for the bakers: what is at or under its minimum at the workshop; one push a day per product.

const prisma = new PrismaService();
const push = new StaffPushService(prisma);
const sent: string[] = [];
push.transport = async (_target, payload) => {
  sent.push(payload);
};
const service = new BakerLowStockService(prisma, new BakerNotesService(prisma), push);

let org: IsolatedOrg;
let baker: AuthenticatedUser;
let workshopId: string;

beforeAll(async () => {
  await prisma.$connect();
  org = await createIsolatedOrg(prisma, "baker-low-stock");
  const id = org.organizationId;
  workshopId = (await prisma.location.create({ data: { organizationId: id, name: "Цех", type: LocationType.BAKERY_PRODUCTION, city: "Тест", address: "—" } })).id;
  const make = async (name: string, sku: string, type: ProductType, quantity: number, minQuantity: number, locationId = workshopId) => {
    const p = await prisma.product.create({ data: { organizationId: id, name, sku, type, price: 100, unit: Unit.KG, minQuantity } });
    await prisma.stockLevel.create({ data: { organizationId: id, locationId, productId: p.id, quantity, minQuantity } });
  };
  await make("Мука", "LS-1", ProductType.RAW_MATERIAL, 5, 50);
  await make("Сахар", "LS-2", ProductType.RAW_MATERIAL, 80, 20);
  await make("Соль", "LS-3", ProductType.RAW_MATERIAL, 0, 0);
  await make("Хлеб", "LS-4", ProductType.FINISHED_GOOD, 2, 10);
  await make("Дрожжи", "LS-5", ProductType.RAW_MATERIAL, 0, 3, org.storeId);
  const row = await prisma.user.create({
    data: { organizationId: id, fullName: "Пекарь", email: `ls-${id}@iso.test`, passwordHash: "x", role: Role.PRODUCTION_STAFF, locationId: workshopId },
  });
  baker = { id: row.id, email: row.email, fullName: row.fullName, role: Role.PRODUCTION_STAFF, title: null, organizationId: id, regionId: null, locationId: workshopId };
});

afterAll(async () => {
  const leftovers = await destroyOrg(prisma, org.organizationId);
  await prisma.$disconnect();
  expect(leftovers).toEqual([]);
});

it("lists only what is low at the workshop, raw materials first", async () => {
  const low = await service.list(baker);
  expect(low.items.map((i) => i.productName)).toEqual(["Мука", "Хлеб"]);
  expect(low.items[0]).toMatchObject({ quantity: 5, minQuantity: 50, rawMaterial: true });
});

it("pushes once a day per product, and only to a phone that asked", async () => {
  const mine = () => sent.filter((p) => p.includes("Мука"));
  await service.pushNew();
  expect(mine()).toHaveLength(0);
  await prisma.staffPushSubscription.create({ data: { organizationId: org.organizationId, userId: baker.id, endpoint: `https://fcm.googleapis.com/x/${org.organizationId}`, p256dh: "k", auth: "a" } });
  await service.pushNew();
  expect(mine()).toHaveLength(1);
  expect(JSON.parse(mine()[0])).toMatchObject({ title: "Заканчивается на складе: 2", body: "Мука, Хлеб" });
  await service.pushNew();
  expect(mine()).toHaveLength(1);
});
