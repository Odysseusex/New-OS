import { COMEBACK_RULES, LoyaltyComebackKind as K, LoyaltyConsentSource as S, PaymentMethod, ProductType, Unit } from "@bakery-os/shared";
import { createIsolatedOrg, destroyOrg, IsolatedOrg } from "../../test/support/isolated-org";
import { buildServices } from "../../test/support/services";
import { startOfZonedDay } from "../common/zoned-day";
import { ClubChatService } from "../loyalty/club-chat.service";
import { ClubPushService } from "../loyalty/club-push.service";
import { CustomerBotService } from "../loyalty/customer-bot.service";
import { LoyaltyAnalyticsService } from "../loyalty/loyalty-analytics.service";
import { LoyaltyPointsService } from "../loyalty/loyalty-points.service";
import { LoyaltyService } from "../loyalty/loyalty.service";
import { PrismaService } from "../prisma/prisma.service";
import { ComebackService } from "./comeback.service";
import { CrmService } from "./crm.service";
import { comebackKind, comebackText, DAY } from "./rhythm";

const today = Date.UTC(2026, 11, 20) - 5 * 3600_000; // an Almaty midnight
const days = (...ago: number[]) => ago.map((a) => today - a * DAY).sort((a, b) => a - b);

describe("who gets a comeback message (pure)", () => {
  it("14 days without a purchase, and longer than the person's own gap", () => {
    expect(comebackKind(days(19, 16, 13), today, 0)).toBeNull(); // 13 days
    expect(comebackKind(days(20, 17, 14), today, 0)).toBe(K.GIFT); // 14 days
    expect(comebackKind(days(76, 45, 15), today, 0)).toBeNull(); // comes once a month: not late
    expect(comebackKind(days(35, 15), today, 0)).toBeNull(); // two purchases 20 days apart, 15 gone
    expect(comebackKind(days(35, 21), today, 0)).toBe(K.GIFT); // two purchases 14 days apart, 21 gone
    expect(comebackKind(days(130, 127, 124), today, 0)).toBeNull(); // gone for good
  });

  it("under 500 is «almost none»; one purchase never brings a gift", () => {
    expect(comebackKind(days(20, 17, 14), today, 499.99)).toBe(K.GIFT);
    expect(comebackKind(days(20, 17, 14), today, 500)).toBe(K.POINTS);
    expect(comebackKind(days(20), today, 0)).toBe(K.ONCE);
    expect(comebackKind(days(13), today, 0)).toBeNull();
  });

  it("the texts the owner approved, with or without a name", () => {
    expect(comebackText(K.POINTS, { name: "Динара Ахметова", points: 1240.6, redeemPercent: 30 })).toBe(
      "Динара, сәлеметсіз бе! Сізді көптен көрмедік, сағындық. Картаңызда 1\u00a0240 бонус бар — олармен чектің 30%-ына дейін төлей аласыз. Келіңіз, күтеміз!\n\n" +
        "Динара, здравствуйте! Давно вас не видели, соскучились. На вашей карте 1\u00a0240 бонусов — ими можно оплатить до 30% чека. Заходите, будем рады!",
    );
    expect(comebackText(K.GIFT, { name: null, points: 0, redeemPercent: 30 })).toContain(
      "Здравствуйте! Давно вас не видели, соскучились. Дарим вам 500 бонусов, они уже на вашей карте. Ими можно оплатить до 30% чека, действуют 14 дней.",
    );
    expect(comebackText(K.ONCE, { name: "Асель", points: 0, redeemPercent: 30 })).toContain("Асель, здравствуйте! Большое спасибо, что зашли к нам!");
    const hello = (name: string) => comebackText(K.ONCE, { name, points: 0, redeemPercent: 30 }).split("!")[0];
    expect(["ГҮЛБАРШЫН", "маржан", "Gulmaral🦋", "Е"].map(hello)).toEqual(["Гүлбаршын, сәлеметсіз бе", "Маржан, сәлеметсіз бе", "Gulmaral, сәлеметсіз бе", "Сәлеметсіз бе"]);
  });
});

describe("ComebackService (database)", () => {
  const prisma = new PrismaService();
  const points = new LoyaltyPointsService(prisma);
  const loyalty = new LoyaltyService(prisma, points);
  const push = new ClubPushService(prisma);
  const analytics = new LoyaltyAnalyticsService(prisma);
  const chat = new ClubChatService(prisma, push, analytics, points);
  const bot = new CustomerBotService(prisma, points, undefined, push, chat);
  const comeback = new ComebackService(prisma, points, bot);
  const crm = new CrmService(prisma, loyalty, points, analytics);
  const services = buildServices(prisma);
  const pushed: string[] = [];
  let org: IsolatedOrg;
  let bread: string;
  const noon = new Date(startOfZonedDay(new Date()).getTime() + 12 * 3600_000);
  const id: Record<string, string> = {};

  const buy = async (memberId: string, daysAgo: number) => {
    const sale = await services.sales.create(org.user, {
      locationId: org.storeId,
      paymentMethod: PaymentMethod.CASH,
      loyaltyMemberId: memberId,
      items: [{ productId: bread, quantity: 1, unitPrice: 1000 }],
    } as never);
    await prisma.sale.update({ where: { id: sale.id }, data: { soldAt: new Date(noon.getTime() - daysAgo * DAY) } });
    return sale.id;
  };
  const member = async (key: string, phone: string, ago: number[], opts: { app?: boolean } = {}) => {
    const m = await loyalty.register(org.user, { phone, name: key, personalDataConsent: true, marketingChannels: ["WHATSAPP"], source: S.AT_TILL } as never);
    id[key] = m.id;
    if (opts.app !== false) {
      await prisma.clubLoginRequest.create({
        data: { organizationId: org.organizationId, phone, code: "000000", secretHash: `cb-${m.id}`, status: "USED", memberId: m.id, expiresAt: new Date(Date.now() + 3600_000), usedAt: new Date() },
      });
    }
    for (const a of ago) await buy(m.id, a);
  };
  const kinds = async () => Object.fromEntries((await comeback.overview(org.organizationId, noon)).waiting.map((w) => [w.name, w.kind]));

  beforeAll(async () => {
    await prisma.$connect();
    org = await createIsolatedOrg(prisma, "comeback");
    bread = (
      await prisma.product.create({
        data: { organizationId: org.organizationId, name: "Хлеб", sku: "CB-1", price: 1000, unit: Unit.PCS, type: ProductType.FINISHED_GOOD, trackInventory: false } as never,
      })
    ).id;
    await points.updateSettings(org.user, { enabled: true, firstPurchaseEarnPercent: 1, earnPercent: 1 });
    push.transport = async (_t, payload) => void pushed.push(JSON.parse(payload).body);
    await member("Гулим", "+77071000501", [24, 20, 16]); // few points
    await member("Самал", "+77071000502", [24, 20, 16]); // many points
    await points.adjust(org.user, id["Самал"], { points: 900, reason: "Проверка остатка" });
    await member("Ерлан", "+77071000503", [20]); // once
    await member("Нурлан", "+77071000504", [9, 6, 3]); // comes regularly
    await member("Без приложения", "+77071000505", [24, 20, 16], { app: false }); // nowhere to write
    await prisma.clubPushSubscription.create({ data: { organizationId: org.organizationId, memberId: id["Гулим"], endpoint: `https://fcm.googleapis.com/cb-${org.organizationId}`, p256dh: "x", auth: "y" } });
  });

  afterAll(async () => {
    const leftovers = await destroyOrg(prisma, org.organizationId);
    await prisma.$disconnect();
    expect(leftovers).toEqual([]);
  });

  it("lists who is due, by kind, and writes nothing while it is off", async () => {
    expect(await kinds()).toEqual({ Гулим: K.GIFT, Самал: K.POINTS, Ерлан: K.ONCE });
    const o = await comeback.overview(org.organizationId, noon);
    expect(o).toMatchObject({ enabled: false, totals: { GIFT: 1, POINTS: 1, ONCE: 1 }, silent: 2, sentToday: 0 });
    expect(await comeback.run(org.organizationId, noon)).toBe(0);
    expect(await prisma.loyaltyComeback.count({ where: { organizationId: org.organizationId } })).toBe(0);
  });

  it("gives 500 for 14 days to whoever holds little, one message each, only by day, never twice", async () => {
    await comeback.setEnabled(org.user, true);
    // Saving the programme card does not touch the switch.
    await points.updateSettings(org.user, { earnPercent: 1 });
    expect(await comeback.run(org.organizationId, new Date(noon.getTime() - 3 * 3600_000))).toBe(0); // 09:00
    expect(await comeback.run(org.organizationId, new Date(noon.getTime() + 8 * 3600_000))).toBe(0); // 20:00

    const before = await points.balances(org.organizationId, [id["Гулим"], id["Самал"], id["Ерлан"]]);
    const [a, b] = await Promise.all([comeback.run(org.organizationId, noon), comeback.run(org.organizationId, noon)]);
    expect(a + b).toBe(3);
    expect(await comeback.run(org.organizationId, noon)).toBe(0);
    const gifts = await prisma.loyaltyPointsEntry.findMany({ where: { organizationId: org.organizationId, type: "GIFT" } });
    expect(gifts).toHaveLength(1);
    expect(gifts[0]).toMatchObject({ memberId: id["Гулим"] });
    expect(gifts[0].points.toNumber()).toBe(500);
    expect(gifts[0].expiresAt!.getTime()).toBe(startOfZonedDay(noon).getTime() + 15 * DAY);
    const after = await points.balances(org.organizationId, [id["Гулим"], id["Самал"], id["Ерлан"]]);
    expect(after.get(id["Гулим"])! - before.get(id["Гулим"])!).toBeCloseTo(500);
    expect(after.get(id["Самал"])).toBe(before.get(id["Самал"]));
    expect(after.get(id["Ерлан"])).toBe(before.get(id["Ерлан"]));

    // In the app's chat, and on the phone that allowed it.
    const messages = await prisma.clubChatMessage.findMany({ where: { organizationId: org.organizationId, noticeKey: { startsWith: "comeback:" } } });
    expect(messages.map((m) => m.memberId).sort()).toEqual([id["Гулим"], id["Самал"], id["Ерлан"]].sort());
    expect(pushed).toHaveLength(1);
    expect(pushed[0]).toContain("Дарим вам 500 бонусов");
    expect((await comeback.overview(org.organizationId, noon)).waiting).toEqual([]);
  });

  it("the board stops asking to write to them; the card shows the message; a purchase counts as «вернулся» and starts the 90 days", async () => {
    const t = await crm.today(org.organizationId, noon);
    const onBoard = [...t.due, ...t.lapsed, ...t.newcomers].map((c) => c.memberId);
    expect(onBoard).not.toContain(id["Гулим"]);
    expect(onBoard).toContain(id["Без приложения"]);
    const profile = await crm.profile(org.organizationId, id["Гулим"], noon);
    expect(profile.timeline.filter((e) => e.title === "Автоматическое сообщение")).toHaveLength(1);
    expect(profile.timeline.some((e) => e.kind === "POINTS" && e.detail?.startsWith("Подарок"))).toBe(true);

    await buy(id["Гулим"], -1);
    const o = await comeback.overview(org.organizationId, new Date(noon.getTime() + 2 * DAY));
    expect(o.stats).toEqual({ sent: 3, giftPoints: 500, returned: 1, revenue: 1000 });
    expect(o.sent.find((s) => s.memberId === id["Гулим"])?.returnedAt).not.toBeNull();
    // Opened in the app / not opened / handed over by Telegram, which never says whether it was read.
    expect(o.reach).toEqual({ READ: 0, UNREAD: 3, TELEGRAM: 0, NONE: 0 });
    await chat.threadForMember(id["Гулим"]);
    const own = await prisma.loyaltyComeback.findFirstOrThrow({ where: { memberId: id["Ерлан"] } });
    await prisma.loyaltyMessageLog.create({ data: { organizationId: org.organizationId, memberId: id["Ерлан"], key: `comeback:${own.id}`, text: "x" } });
    const seen = await comeback.overview(org.organizationId, noon);
    expect(seen.reach).toEqual({ READ: 1, UNREAD: 1, TELEGRAM: 1, NONE: 0 });
    expect(Object.fromEntries(seen.sent.map((s) => [s.name, s.reach]))).toEqual({ Гулим: "READ", Самал: "UNREAD", Ерлан: "TELEGRAM" });
    // Gone again 30 days later: within three months nothing more; after them — once.
    const later = (n: number) => new Date(noon.getTime() + n * DAY);
    const due = async (n: number) => (await comeback.overview(org.organizationId, later(n))).waiting.map((w) => w.name);
    expect(await due(30)).not.toContain("Гулим");
    expect(await due(COMEBACK_RULES.repeatDays + 1)).toContain("Гулим");
    // Never came back since the message: not written to a second time.
    expect(await due(COMEBACK_RULES.repeatDays + 1)).not.toContain("Самал");
  });

  it("whoever the staff wrote to lately, and whoever bought in the meantime, is left alone", async () => {
    await member("Айша", "+77071000506", [24, 20, 16]);
    await member("Дана", "+77071000507", [24, 20, 16]);
    expect(await kinds()).toMatchObject({ Айша: K.GIFT, Дана: K.GIFT });
    await crm.recordContact(org.user, { memberId: id["Айша"], channel: "CALL", outcome: "TALKED", reason: "LAPSED" } as never);
    await buy(id["Дана"], 0);
    expect(await kinds()).toEqual({});
    await comeback.setEnabled(org.user, false);
    expect((await comeback.overview(org.organizationId, noon)).enabled).toBe(false);
    const audit = await prisma.auditLog.findMany({ where: { organizationId: org.organizationId, action: "loyaltyComeback.switch" }, orderBy: { createdAt: "asc" } });
    expect(audit.map((a) => a.after)).toEqual([{ enabled: true }, { enabled: false }]);
  });
});
