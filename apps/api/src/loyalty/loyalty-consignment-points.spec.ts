import { LoyaltyConsentSource as S, PaymentMethod, ProductType, Unit } from "@bakery-os/shared";
import { createIsolatedOrg, destroyOrg, IsolatedOrg } from "../../test/support/isolated-org";
import { buildServices } from "../../test/support/services";
import { ConsignmentService } from "../consignment/consignment.service";
import { PrismaService } from "../prisma/prisma.service";
import { LoyaltyPointsService } from "./loyalty-points.service";
import { LoyaltyService } from "./loyalty.service";

// Owner, 24.12.2026: points pay for goods «под реализацию» as well, and the supplier is owed what the customer
// actually paid; Керемет's and Фараби's goods (Product.loyaltyExcluded) keep their price.
describe("points on goods «под реализацию» and on excluded products (database)", () => {
  const prisma = new PrismaService();
  const services = buildServices(prisma);
  const points = new LoyaltyPointsService(prisma);
  const loyalty = new LoyaltyService(prisma, points);
  const consignment = new ConsignmentService(prisma, services.cash);
  const originalFiscal = process.env.FISCALIZATION_ENABLED;
  let org: IsolatedOrg;
  let supplierId: string;
  let bread: string;
  let cookies: string;
  let sausage: string;
  let memberId: string;
  let saleId: string;
  const from = new Date(Date.now() - 3600_000);
  const to = () => new Date(Date.now() + 3600_000);
  const balance = async () => (await points.balances(org.organizationId, [memberId])).get(memberId);
  const owed = async () => (await consignment.balances(org.organizationId)).find((b) => b.supplierId === supplierId)?.balance;
  const cart = () => [
    { productId: bread, quantity: 1, unitPrice: 460 },
    { productId: cookies, quantity: 1, unitPrice: 1250 },
    { productId: sausage, quantity: 1, unitPrice: 9800 },
  ];
  const sell = (redeem: number) =>
    services.sales.create(org.user, {
      locationId: org.storeId,
      paymentMethod: PaymentMethod.CASH,
      items: cart(),
      loyaltyMemberId: memberId,
      loyaltyPointsToRedeem: redeem,
    } as never);

  beforeAll(async () => {
    await prisma.$connect();
    delete process.env.FISCALIZATION_ENABLED;
    org = await createIsolatedOrg(prisma, "loyalty-consignment");
    supplierId = (await prisma.supplier.create({ data: { organizationId: org.organizationId, name: "Деревня" } })).id;
    const mk = async (data: object) =>
      (
        await prisma.product.create({
          data: { organizationId: org.organizationId, unit: Unit.PCS, type: ProductType.FINISHED_GOOD, trackInventory: false, ...data } as never,
        })
      ).id;
    bread = await mk({ name: "Хлеб", sku: "LC-1", price: 460 });
    cookies = await mk({ name: "Печенье", sku: "LC-2", price: 1250, consignmentSupplierId: supplierId });
    sausage = await mk({ name: "Колбаса", sku: "LC-3", price: 9800, loyaltyExcluded: true });
    await points.updateSettings(org.user, { enabled: true, maxRedeemPercent: 30 });
    memberId = (await loyalty.register(org.user, { phone: "+77071000071", personalDataConsent: true, source: S.AT_TILL })).id;
    await points.adjust(org.user, memberId, { points: 2000, reason: "для проверки" });
  });

  afterAll(async () => {
    if (originalFiscal === undefined) delete process.env.FISCALIZATION_ENABLED;
    else process.env.FISCALIZATION_ENABLED = originalFiscal;
    const leftovers = await destroyOrg(prisma, org.organizationId);
    await prisma.$disconnect();
    expect(leftovers).toEqual([]);
  });

  it("the limit is 30 % of the bread and the cookies, not of the sausage", async () => {
    await expect(sell(514)).rejects.toThrow(/не больше 513/);
  });

  it("the supplier is owed what was paid; our revenue and discounts hold only our part", async () => {
    const sale = await sell(513);
    saleId = sale.id;
    expect(sale.totalAmount).toBe(11510 - 513);
    const line = (id: string) => sale.items.find((i) => i.productId === id)!;
    expect(line(cookies)).toMatchObject({ subtotal: 875, fullUnitPrice: 1250, loyaltyDiscount: 375 });
    expect(line(bread)).toMatchObject({ subtotal: 322, loyaltyDiscount: 138 });
    expect(line(sausage)).toMatchObject({ subtotal: 9800, fullUnitPrice: null });
    // The first purchase's 5 %: our goods only, on the money part — the sausage still earns.
    expect(sale.loyalty).toMatchObject({ pointsRedeemed: 513, pointsEarned: 506.1 });
    expect(await owed()).toBe(875);
    const stored = await prisma.sale.findUniqueOrThrow({ where: { id: sale.id } });
    expect(stored.consignmentAmount.toNumber()).toBe(875);
    const pnl = await services.finance.getProfitAndLoss(org.organizationId, from, to());
    expect(pnl.discountsTotal).toBe(138);
    expect(pnl.netRevenue).toBe(322 + 9800);
  });

  it("returning the cookies gives the money and the points back and clears the debt", async () => {
    const before = (await balance())!;
    const ret = await services.returns.create(org.user, saleId, { items: [{ productId: cookies, quantity: 1 }] } as never);
    expect(ret.totalAmount).toBe(875);
    expect(await balance()).toBeCloseTo(before + 375, 2);
    expect(await owed()).toBe(0);
  });
});
