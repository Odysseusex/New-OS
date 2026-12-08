import { BusinessDirection, businessDirectionOf, PaymentMethod, ProductType, Role } from "@bakery-os/shared";
import { PrismaService } from "../prisma/prisma.service";
import { createIsolatedOrg, destroyOrg, IsolatedOrg } from "../../test/support/isolated-org";
import { buildServices } from "../../test/support/services";
import { ProductsService } from "../products/products.service";

// «Заказ торта» at the till (owner, 02.12.2026): a cake made to the customer's wish is paid in full on its own
// check at the agreed price; the order is created with the sale, in its transaction.

const prisma = new PrismaService();
const services = buildServices(prisma);
const products = new ProductsService(prisma);
const originalFiscal = process.env.FISCALIZATION_ENABLED;

let org: IsolatedOrg;
let cashier: IsolatedOrg["user"];
let cakeLine: string;
let bun: string;

const order = (over: Record<string, unknown> = {}) => ({
  customerName: "  Айгерим ",
  phone: "+77011234567",
  title: "Шоколадный, надпись «С днём рождения, Айша!»",
  details: "Фото в WhatsApp",
  weightKg: 2.5,
  dueAt: "2026-12-05T15:30:00+05:00",
  price: 18500,
  ...over,
});
const sell = (dto: Record<string, unknown>) =>
  services.sales.create(cashier, { locationId: org.storeId, paymentMethod: PaymentMethod.CASH, ...dto } as never);

beforeAll(async () => {
  await prisma.$connect();
  delete process.env.FISCALIZATION_ENABLED;
  org = await createIsolatedOrg(prisma, "till-custom-order");
  cashier = { ...org.user, role: Role.CASHIER, locationId: org.storeId };
  cakeLine = (await products.customOrderProduct(org.organizationId)).id;
  bun = (
    await prisma.product.create({
      data: { organizationId: org.organizationId, name: "Булочка", sku: "TCO-1", type: ProductType.FINISHED_GOOD, price: 200, unit: "PCS", trackInventory: false },
    })
  ).id;
});

afterAll(async () => {
  if (originalFiscal !== undefined) process.env.FISCALIZATION_ENABLED = originalFiscal;
  const leftovers = await destroyOrg(prisma, org.organizationId);
  await prisma.$disconnect();
  expect(leftovers).toEqual([]);
});

describe("«Торт на заказ» product", () => {
  it("is made once, untracked, and never listed in the catalogue", async () => {
    const again = await products.customOrderProduct(org.organizationId);
    expect(again.id).toBe(cakeLine);
    expect(again.isCustomOrder).toBe(true);
    expect(again.trackInventory).toBe(false);
    const list = await products.findAllForOrganization(org.organizationId, true, org.storeId);
    expect(list.some((p) => p.id === cakeLine)).toBe(false);
  });
});

describe("a cake order rung up at the till", () => {
  it("creates the order with the sale: paid, «Предоплата», in «Заказы»", async () => {
    const sale = await sell({ customOrder: order(), items: [{ productId: cakeLine, quantity: 1, unitPrice: 18500 }] });
    expect(sale.totalAmount).toBe(18500);
    const row = await prisma.sale.findUniqueOrThrow({ where: { id: sale.id }, include: { crmOrder: { include: { events: true } } } });
    expect(row.crmOrder).toMatchObject({
      customerName: "Айгерим",
      phone: "+77011234567",
      title: "Шоколадный, надпись «С днём рождения, Айша!»",
      details: "Фото в WhatsApp",
      prepaid: true,
      stage: "PREPAID",
      createdByName: cashier.fullName,
    });
    expect(row.crmOrder!.price!.toNumber()).toBe(18500);
    expect(row.crmOrder!.weightKg!.toNumber()).toBe(2.5);
    expect(row.crmOrder!.dueAt.toISOString()).toBe("2026-12-05T10:30:00.000Z");
    expect(row.crmOrder!.events.map((e) => e.toStage)).toEqual(["PREPAID"]);
    // No stock is touched by the order line.
    expect(await prisma.stockMovement.count({ where: { saleId: sale.id } })).toBe(0);
    // The sale counts in the «Заказы» direction.
    expect(businessDirectionOf(row)).toBe(BusinessDirection.ORDERS);
  });

  it("the till lists it, and «Выдан» takes it off the list once", async () => {
    const list = await services.sales.tillOrders(cashier);
    const mine = list.find((o) => o.customerName === "Айгерим")!;
    expect(mine).toMatchObject({ prepaid: true, stageLabel: "Предоплата", price: 18500 });
    await services.sales.handOverOrder(cashier, mine.id);
    await services.sales.handOverOrder(cashier, mine.id);
    expect((await services.sales.tillOrders(cashier)).some((o) => o.id === mine.id)).toBe(false);
    const events = await prisma.crmOrderEvent.findMany({ where: { orderId: mine.id }, orderBy: { at: "asc" } });
    expect(events.map((e) => e.toStage)).toEqual(["PREPAID", "DONE"]);
  });

  it("refuses a price other than the order's, other goods on the check, and the line without an order", async () => {
    const before = await prisma.crmOrder.count({ where: { organizationId: org.organizationId } });
    await expect(sell({ customOrder: order(), items: [{ productId: cakeLine, quantity: 1, unitPrice: 1000 }] })).rejects.toThrow(/не совпадает с ценой заказа/);
    await expect(sell({ customOrder: order(), items: [{ productId: cakeLine, quantity: 2, unitPrice: 18500 }] })).rejects.toThrow(/не совпадает с ценой заказа/);
    await expect(
      sell({
        customOrder: order(),
        items: [
          { productId: cakeLine, quantity: 1, unitPrice: 18500 },
          { productId: bun, quantity: 1, unitPrice: 200 },
        ],
      }),
    ).rejects.toThrow(/отдельным чеком/);
    await expect(sell({ items: [{ productId: cakeLine, quantity: 1, unitPrice: 18500 }] })).rejects.toThrow(/только через «Заказ торта»/);
    await expect(sell({ customOrder: order({ customerName: "  " }), items: [{ productId: cakeLine, quantity: 1, unitPrice: 18500 }] })).rejects.toThrow(/имя заказчика/);
    expect(await prisma.crmOrder.count({ where: { organizationId: org.organizationId } })).toBe(before);
  });

  it("an ordinary check is untouched", async () => {
    const sale = await sell({ items: [{ productId: bun, quantity: 2, unitPrice: 200 }] });
    expect(sale.totalAmount).toBe(400);
    expect((await prisma.sale.findUniqueOrThrow({ where: { id: sale.id } })).crmOrderId).toBeNull();
  });

  it("the till's card meter counts today's retail checks of the point", async () => {
    const share = await services.sales.tillCardShare(cashier);
    const checks = await prisma.sale.count({ where: { organizationId: org.organizationId, locationId: org.storeId, customerId: null } });
    expect(share).toMatchObject({ today: { checks, withCard: 0 }, goalPercent: 65 });
  });
});
