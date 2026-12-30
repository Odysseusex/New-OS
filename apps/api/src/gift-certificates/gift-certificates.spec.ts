import "reflect-metadata";
import { BalanceLine, BalanceStatus, CashSection, GiftCertificatePayment as Pay, parseCertificateBarcode, PaymentMethod, ProductType, Role, SystemAccountKey, Unit } from "@bakery-os/shared";
import { createIsolatedOrg, destroyOrg, IsolatedOrg } from "../../test/support/isolated-org";
import { glBalance, startLedger } from "../../test/support/ledger-fixture";
import { buildServices } from "../../test/support/services";
import { AuthenticatedUser } from "../auth/auth.types";
import { pathAllowedForRole } from "../common/role-scope";
import { BalanceService } from "../finance/balance/balance.service";
import { CashAccountsService } from "../finance/cash-accounts.service";
import { checkEventInvariants } from "../finance/events/invariants";
import { FinancialEventProjector } from "../finance/events/projector";
import { FinanceSetupService } from "../finance/finance-setup.service";
import { FiscalSettings } from "../fiscal/fiscal.settings";
import { LedgerDiagnosticsService } from "../ledger/ledger-diagnostics.service";
import { LedgerReportsService } from "../ledger/ledger-reports.service";
import { LedgerService } from "../ledger/ledger.service";
import { PrismaService } from "../prisma/prisma.service";
import { businessDateOf, ReconciliationService } from "../reconciliation/reconciliation.service";
import { CertificateNews, onCertificateNews } from "./certificate-news";
import { CertificateNotifier } from "./certificate-notifier.service";
import { GiftCertificatesService } from "./gift-certificates.service";

// «Подарочный сертификат», in a fresh organization with the general ledger ON: buying one is money and
// an obligation, never revenue; a check burns it once and whole; the books agree after every step.

const prisma = new PrismaService();
const services = buildServices(prisma);
const certificates = new GiftCertificatesService(prisma, services.cash, new FiscalSettings());
const accounts = new CashAccountsService(prisma);
const ledger = new LedgerService(prisma);
const balance = new BalanceService(prisma, services.finance);
const diagnostics = new LedgerDiagnosticsService(prisma, services.finance, balance, new LedgerReportsService(prisma, services.finance), ledger);
const projector = new FinancialEventProjector(prisma);
const reconciliation = new ReconciliationService(prisma, services.costing);

let org: IsolatedOrg;
let cashier: AuthenticatedUser;
let seller: AuthenticatedUser;
let cakeId: string;
let from: Date;
let keepId: string;

type Sheet = Awaited<ReturnType<BalanceService["getBalanceSheet"]>>;
const owed = (s: Sheet) => s.liabilities.lines.find((l) => l.line === BalanceLine.GIFT_CERTIFICATES)?.amount ?? 0;
const money = (s: Sheet) => s.assets.lines.find((l) => l.line === BalanceLine.CASH_AND_BANK)?.amount;
const till = async (id: string) => (await prisma.cashAccount.findUniqueOrThrow({ where: { id } })).currentBalance.toNumber();
const pnl = () => services.finance.getProfitAndLoss(org.organizationId, from, new Date(Date.now() + 60_000));

async function cleanBooks(): Promise<Sheet> {
  expect(checkEventInvariants(await projector.project(org.organizationId)).violations).toEqual([]);
  const sheet = await balance.getBalanceSheet(org.organizationId);
  expect(sheet.control.lines).toEqual([]);
  expect(sheet.status).toBe(BalanceStatus.BALANCED);
  const diag = await diagnostics.run(org.organizationId);
  expect(diag.checks.filter((c) => c.status !== "PASS")).toEqual([]);
  expect(await glBalance(ledger, org, SystemAccountKey.GIFT_CERTIFICATES)).toBe(owed(sheet));
  const now = new Date(Date.now() + 1000);
  const flow = await services.finance.getCashFlow(org.organizationId, from, now);
  expect(flow.reconciliation?.reconciles).toBe(true);
  expect(flow.inflowByType.reduce((sum, l) => sum + l.amount, 0)).toBeCloseTo(flow.totalInflow, 2);
  expect(flow.outflowByType.reduce((sum, l) => sum + l.amount, 0)).toBeCloseTo(flow.totalOutflow, 2);
  return sheet;
}

const sell = (quantity: number, extra: object = {}, user = org.user) =>
  services.sales.create(user, { locationId: org.storeId, items: [{ productId: cakeId, quantity, unitPrice: 1000 }], ...extra } as never);

beforeAll(async () => {
  delete process.env.FISCALIZATION_ENABLED;
  await prisma.$connect();
  org = await createIsolatedOrg(prisma, "certificate");
  const id = org.organizationId;
  cashier = { ...org.user, role: Role.CASHIER, locationId: org.storeId };
  seller = { ...org.user, role: Role.STORE_MANAGER, locationId: org.storeId };
  cakeId = (await prisma.product.create({ data: { organizationId: id, name: "Торт", sku: "GC-1", type: ProductType.FINISHED_GOOD, price: 1000, unit: Unit.PCS, trackInventory: false } })).id;
  from = new Date(Date.now() - 60_000);
  await new FinanceSetupService(prisma, services.finance).complete(org.user);
  await startLedger(ledger, org, 1);
});
afterAll(async () => {
  const leftovers = await destroyOrg(prisma, org.organizationId);
  await prisma.$disconnect();
  expect(leftovers).toEqual([]);
});

describe("подарочный сертификат", () => {
  it("bought for cash: money and an obligation, not revenue; a resent press makes no second one", async () => {
    const dto = { amount: 10_000, payment: Pay.CASH, recipient: "  Айгуль ", clientId: "press-1" };
    const c = await certificates.issue(seller, dto);
    expect(await certificates.issue(seller, dto)).toEqual(c);
    expect(c).toMatchObject({ number: 1, amount: 10_000, recipient: "Айгуль", paid: true, status: "ACTIVE" });
    expect(parseCertificateBarcode(c.code!)).toBe(c.code);
    const sheet = await cleanBooks();
    expect([money(sheet), owed(sheet), await till(org.cashAccountId)]).toEqual([10_000, 10_000, 10_000]);
    expect((await pnl()).revenue).toBe(0);
    const flow = await services.finance.getCashFlow(org.organizationId, from, new Date());
    expect(flow.sections.find((s) => s.section === CashSection.OPERATING)?.lines).toMatchObject([{ label: "Продажа подарочных сертификатов", inflow: 10_000 }]);
    // Nobody can pick or see its account.
    expect((await accounts.findAll(org.organizationId, true)).map((a) => a.type).sort()).toEqual(["BANK", "CASH"]);
    keepId = c.id;
  });

  it("the check burns it whole, once: the rest is other income, a second scan is refused", async () => {
    const { code } = await certificates.get(seller, keepId);
    const sale = await sell(7, { certificateCodes: [code] }, cashier);
    expect(sale).toMatchObject({ totalAmount: 7000, amountPaid: 7000, paymentMethod: PaymentMethod.CERTIFICATE });
    const sheet = await cleanBooks();
    expect([money(sheet), owed(sheet)]).toEqual([10_000, 0]);
    expect(await pnl()).toMatchObject({ revenue: 7000, netProfit: 10_000 });
    await expect(sell(1, { certificateCodes: [code] }, cashier)).rejects.toThrow(/уже использован/);
    await expect(certificates.lookup(cashier, code!)).rejects.toThrow(/уже использован/);
    expect(await certificates.get(cashier, keepId)).toMatchObject({ status: "USED", usedAmount: 7000, usedSaleNumber: sale.number, code: null });
  });

  it("card: into the bank, seen in the day's card takings; paid together with cash", async () => {
    const c = await certificates.issue(seller, { amount: 5000, payment: Pay.CARD });
    expect(await till(org.bankAccountId)).toBe(5000);
    const day = await reconciliation.get(org.user, org.storeId, businessDateOf(new Date()));
    expect(day.money).toMatchObject({ cardSales: 5000, cashSales: 0 });
    expect(day.money.tillMovements.reduce((sum, m) => sum + m.amount, 0)).toBe(10_000);

    await expect(sell(8, { certificateCodes: [c.code], payments: [{ method: PaymentMethod.CASH, amount: 1000 }, { method: PaymentMethod.CARD, amount: 1000 }] })).rejects.toThrow(/не совпадает/);
    const sale = await sell(8, { certificateCodes: [c.code], paymentMethod: PaymentMethod.CASH });
    expect(sale.payments).toEqual([{ method: PaymentMethod.CERTIFICATE, amount: 5000 }, { method: PaymentMethod.CASH, amount: 3000 }]);
    const sheet = await cleanBooks();
    expect([money(sheet), owed(sheet), await till(org.cashAccountId)]).toEqual([18_000, 0, 13_000]);

    // Half comes back: cash for the cash part, a new certificate for the certificate's.
    const back = await services.returns.create(org.user, sale.id, { items: [{ productId: cakeId, quantity: 4 }], restocked: true } as never);
    expect(back.certificates).toMatchObject([{ amount: 2500, paid: true, status: "ACTIVE" }]);
    expect(await till(org.cashAccountId)).toBe(11_500);
    expect(owed(await cleanBooks())).toBe(2500);

    // …and that one is cancelled with its money handed back.
    await certificates.cancel(org.user, back.certificates![0].id, { reason: "Покупатель просит деньги", refund: true });
    const after = await cleanBooks();
    expect([owed(after), await till(org.cashAccountId)]).toEqual([0, 9000]);
  });

  it("two tills, one certificate: only one sale goes through", async () => {
    const { code } = await certificates.issue(seller, { amount: 3000, payment: Pay.CASH });
    const results = await Promise.allSettled([sell(3, { certificateCodes: [code] }), sell(3, { certificateCodes: [code] }), sell(3, { certificateCodes: [code] })]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await prisma.sale.count({ where: { organizationId: org.organizationId } })).toBe(3);
    await cleanBooks();
  });

  it("a gift of the bakery: in no book until used, then an expense of what it covered", async () => {
    await expect(certificates.issue(seller, { amount: 5000, payment: Pay.GIFT })).rejects.toThrow(/только владелец/);
    await expect(certificates.issue(cashier, { amount: 5000, payment: Pay.CASH })).rejects.toThrow(/готовые/);
    const before = await cleanBooks();
    const profit = (await pnl()).netProfit;
    const gift = await certificates.issue(org.user, { amount: 5000, payment: Pay.GIFT });
    expect([money(await cleanBooks()), owed(await cleanBooks())]).toEqual([money(before), owed(before)]);
    const sale = await sell(4, { certificateCodes: [gift.code] });
    const after = await cleanBooks();
    expect([money(after), owed(after)]).toEqual([money(before), owed(before)]);
    const p = await pnl();
    expect(p.netProfit).toBe(profit);
    expect(p.operatingExpenseLines).toEqual([{ label: "Подарки клиентам (сертификаты)", amount: 4000 }]);

    const back = await services.returns.create(org.user, sale.id, { items: [{ productId: cakeId, quantity: 4 }], restocked: true } as never);
    expect(back.certificates).toMatchObject([{ amount: 4000, paid: false }]);
    expect(owed(await cleanBooks())).toBe(0);
    expect((await pnl()).netProfit).toBe(profit);
    await certificates.cancel(org.user, back.certificates![0].id, { reason: "Ошибка кассира", refund: false });
    await cleanBooks();
  });

  it("what is refused: unknown, expired, twice in a check, wholesale, a bare method, an extra one", async () => {
    const a = await certificates.issue(org.user, { amount: 2000, payment: Pay.CASH, locationId: org.storeId });
    const b = await certificates.issue(org.user, { amount: 2000, payment: Pay.CASH, locationId: org.storeId });
    await expect(sell(1, { certificateCodes: ["2300000000007"] })).rejects.toThrow(/не найден|не подарочный/);
    await expect(sell(1, { certificateCodes: [a.code, a.code] })).rejects.toThrow(/дважды/);
    await expect(sell(1, { certificateCodes: [a.code, b.code] })).rejects.toThrow(/не нужен/);
    await expect(sell(1, { paymentMethod: PaymentMethod.CERTIFICATE })).rejects.toThrow(/отсканируйте/);
    const customer = await prisma.customer.create({ data: { organizationId: org.organizationId, name: "Опт" } });
    await expect(sell(2, { certificateCodes: [a.code], customerId: customer.id, amountPaid: 2000 })).rejects.toThrow(/розничный/);
    await prisma.giftCertificate.update({ where: { id: a.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    await expect(sell(2, { certificateCodes: [a.code] })).rejects.toThrow(/истёк/);
    // Expired and kept: the obligation ends as other income.
    await certificates.cancel(org.user, a.id, { reason: "Срок истёк", refund: false });
    expect(owed(await cleanBooks())).toBe(2000);
    // Two together pay one check.
    const c = await certificates.issue(org.user, { amount: 3000, payment: Pay.CASH, locationId: org.storeId });
    expect((await sell(4, { certificateCodes: [b.code, c.code] })).paymentMethod).toBe(PaymentMethod.CERTIFICATE);
    expect(owed(await cleanBooks())).toBe(0);
  });

  it("prepared ahead: worth nothing until a till sells it, sold once, then an ordinary certificate", async () => {
    const before = await cleanBooks();
    const batch = { amount: 5000, count: 3, clientId: "batch-1" };
    const papers = await certificates.prepare(org.user, batch);
    expect(await certificates.prepare(org.user, batch)).toEqual(papers);
    expect(papers.map((c) => [c.status, c.amount, c.paid])).toEqual(Array(3).fill(["PREPARED", 5000, false]));
    expect(new Set(papers.map((c) => c.code)).size).toBe(3);
    // The printed date is the last day of a month.
    expect(new Date(new Date(papers[0].expiresAt).getTime() + 1000).toLocaleDateString("ru-RU", { timeZone: "Asia/Almaty", day: "numeric" })).toBe("1");
    expect([money(await cleanBooks()), owed(await cleanBooks())]).toEqual([money(before), owed(before)]);
    const [a, b, c] = papers.map((p) => p.code!);
    await expect(sell(5, { certificateCodes: [a] }, cashier)).rejects.toThrow(/ещё не продан/);
    expect(await certificates.lookup(cashier, a)).toMatchObject({ status: "PREPARED", amount: 5000 });

    // Two presses at once and a resent one: the money comes in once.
    const cashBefore = await till(org.cashAccountId);
    const sold = await Promise.all([certificates.sell(cashier, { code: a, payment: Pay.CASH }), certificates.sell(cashier, { code: a, payment: Pay.CASH })]);
    expect(sold[0]).toMatchObject({ status: "ACTIVE", paid: true, payment: "CASH", code: null });
    expect(await till(org.cashAccountId)).toBe(cashBefore + 5000);
    await expect(certificates.sell(seller, { code: a, payment: Pay.CARD })).rejects.toThrow(/уже продан/);
    expect(owed(await cleanBooks())).toBe(owed(before) + 5000);
    // The cashier cannot print a second copy of what was sold.
    expect((await certificates.get(cashier, papers[0].id)).code).toBeNull();
    expect((await sell(5, { certificateCodes: [a] }, cashier)).paymentMethod).toBe(PaymentMethod.CERTIFICATE);
    await expect(certificates.sell(cashier, { code: a, payment: Pay.CASH })).rejects.toThrow(/уже использован/);

    // By card: in the day's card takings on the day it is sold. Given away: only by the owner.
    await certificates.sell(cashier, { code: b, payment: Pay.CARD });
    await expect(certificates.sell(cashier, { code: c, payment: Pay.GIFT })).rejects.toThrow(/только владелец/);
    expect(await certificates.sell(org.user, { code: c, payment: Pay.GIFT })).toMatchObject({ status: "ACTIVE", paid: false });
    expect(owed(await cleanBooks())).toBe(owed(before) + 5000);
    const [spare] = await certificates.prepare(org.user, { amount: 10_000, count: 1, clientId: "batch-2" });
    await certificates.cancel(org.user, spare.id, { reason: "Испорчен при печати", refund: true });
    await expect(certificates.sell(cashier, { code: spare.code!, payment: Pay.CASH })).rejects.toThrow(/аннулирован/);
    expect(owed(await cleanBooks())).toBe(owed(before) + 5000);
  });

  it("lists never carry the barcode; a cashier sees only today's of their point; nobody moves the account by hand", async () => {
    const all = await certificates.list(org.user);
    expect(all.length).toBeGreaterThan(5);
    expect(all.every((c) => c.code === null)).toBe(true);
    await expect(certificates.get({ ...cashier, locationId: org.warehouseId }, keepId)).rejects.toThrow(/не найден/);
    const clearing = await prisma.cashAccount.findFirstOrThrow({ where: { organizationId: org.organizationId, type: "CERTIFICATES" } });
    await expect(services.cash.deposit(org.user, { accountId: clearing.id, amount: 1, reason: "x" } as never)).rejects.toThrow(/не найден/);
    expect(pathAllowedForRole(Role.ASSISTANT, "/gift-certificates", "POST")).toBe(true);
    expect(pathAllowedForRole(Role.ASSISTANT, "/gift-certificates/abc/cancel", "POST")).toBe(false);
    expect(pathAllowedForRole(Role.DISPATCHER, "/gift-certificates", "GET")).toBe(false);
  });

  it("the owner and administrators are told of each sale, use and cancellation; only they may cancel", async () => {
    const owner = await prisma.user.findUniqueOrThrow({ where: { id: org.user.id } });
    const telegramId = `cert-${org.organizationId}`;
    await prisma.user.update({ where: { id: org.user.id }, data: { telegramId, role: Role.OWNER } });
    const sent: [string, string][] = [];
    const notifier = new CertificateNotifier(prisma, { isEnabled: () => true, sendMessage: async (to: string, text: string) => void sent.push([to, text]) } as never);
    const news: CertificateNews[] = [];
    const stop = onCertificateNews((n) => void news.push(n));
    try {
      const [a, b] = await certificates.prepare(org.user, { amount: 5000, count: 2, clientId: "news" });
      expect(news).toEqual([]);
      await certificates.sell(cashier, { code: a.code!, payment: Pay.CASH });
      await certificates.sell(cashier, { code: a.code!, payment: Pay.CASH }); // the lost answer asked again
      await certificates.sell(cashier, { code: b.code!, payment: Pay.CARD });
      const sale = await sell(4, { certificateCodes: [a.code] }, cashier);
      for (const role of [Role.CASHIER, Role.SENIOR_CASHIER, Role.STORE_MANAGER]) {
        await expect(certificates.cancel({ ...cashier, role }, b.id, { reason: "Хочу деньги", refund: true })).rejects.toThrow(/только владелец или администратор/);
      }
      await certificates.cancel(org.user, b.id, { reason: "Покупатель <передумал>", refund: true });
      expect(news.map((n) => n.kind)).toEqual(["SOLD", "SOLD", "USED", "CANCELLED"]);

      for (const n of news) await notifier.tell(n);
      expect(sent.map(([to]) => to)).toEqual(Array(4).fill(telegramId));
      const text = sent.map(([, t]) => t);
      expect(text[2]).toContain(`Чек № ${sale.number}`);
      expect(text[2]).toContain("Продан и использован в один день на одной точке");
      expect(text[2]).toContain(cashier.fullName);
      expect(text[3]).toContain("Деньги возвращены");
      expect(text[3]).toContain("&lt;передумал&gt;");
      // The barcode never travels in a message.
      expect(text.join().includes(a.code!) || text.join().includes(b.code!)).toBe(false);
      const row = (await certificates.list(org.user)).find((c) => c.id === b.id);
      expect(row).toMatchObject({ issuedByName: cashier.fullName, cancelledByName: org.user.fullName });
      await cleanBooks();
    } finally {
      stop();
      await prisma.user.update({ where: { id: org.user.id }, data: { telegramId: owner.telegramId, role: owner.role } });
    }
  });
});
