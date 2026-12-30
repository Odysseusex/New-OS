import { LoyaltyConsentSource as S, MAILING_CONTACT_NOTE, MAILING_DEFAULT_POINTS_TEXT, MAILING_DEFAULT_TEXT, MAILING_PICTURES, mailingText } from "@bakery-os/shared";
import { startOfZonedDay } from "../common/zoned-day";
import { ClubChatService } from "../loyalty/club-chat.service";
import { ClubPushService } from "../loyalty/club-push.service";
import { CustomerBotService } from "../loyalty/customer-bot.service";
import { LoyaltyAnalyticsService } from "../loyalty/loyalty-analytics.service";
import { LoyaltyPointsService } from "../loyalty/loyalty-points.service";
import { LoyaltyService } from "../loyalty/loyalty.service";
import { PrismaService } from "../prisma/prisma.service";
import { createIsolatedOrg, destroyOrg, IsolatedOrg } from "../../test/support/isolated-org";
import { MailingService } from "./mailing.service";

const NBSP = "\u00a0";
const texts = { picture: MAILING_PICTURES[0].path, text: MAILING_DEFAULT_TEXT, pointsText: MAILING_DEFAULT_POINTS_TEXT };

describe("the text of a card", () => {
  it("names the customer and the amount; without a name starts with a capital", () => {
    expect(mailingText("{имя}, сізде {баллы} бонус", { name: "Динара", points: 5000.7 })).toBe(`Динара, сізде 5${NBSP}000 бонус`);
    expect(mailingText(MAILING_DEFAULT_TEXT, { name: null, points: 0 })).toMatch(/^Келе жатқан Жаңа жылыңыз құтты болсын!/);
    // Telegram's limit for a caption.
    expect(mailingText(MAILING_DEFAULT_POINTS_TEXT, { name: "А".repeat(40), points: 1e6 }).length).toBeLessThan(1024);
  });
});

describe("MailingService (database)", () => {
  const prisma = new PrismaService();
  const points = new LoyaltyPointsService(prisma);
  const loyalty = new LoyaltyService(prisma, points);
  const push = new ClubPushService(prisma);
  const analytics = new LoyaltyAnalyticsService(prisma);
  const chat = new ClubChatService(prisma, push, analytics, points);
  const bot = new CustomerBotService(prisma, points, undefined, push, chat);
  const mailing = new MailingService(prisma, points, bot);
  const noon = new Date(startOfZonedDay(new Date()).getTime() + 12 * 3600_000);
  const day = () => noon;
  const pushed: string[] = [];
  const photos: { chatId: string; picture: string; text: string }[] = [];
  let refuse: string | null = null;
  let org: IsolatedOrg;
  const id: Record<string, string> = {};

  const member = async (name: string, phone: string, channels: string[]) => {
    id[name] = (await loyalty.register(org.user, { phone, name, personalDataConsent: true, marketingChannels: channels, source: S.AT_TILL } as never)).id;
  };
  const link = (name: string) => prisma.loyaltyTelegramLink.create({ data: { organizationId: org.organizationId, memberId: id[name], chatId: `tg-${name}-${org.organizationId}`, telegramUserId: `u-${name}-${org.organizationId}` } as never });

  beforeAll(async () => {
    await prisma.$connect();
    org = await createIsolatedOrg(prisma, "mailing");
    await points.updateSettings(org.user, { enabled: true });
    push.transport = async (_t, payload) => void pushed.push(JSON.parse(payload).body);
    (bot as unknown as { transport: unknown; bot: unknown }).transport = {
      send: async () => {
        throw new Error("a card goes out with its picture");
      },
      photo: async (chatId: string, picture: string, text: string) => {
        if (refuse && chatId.includes(refuse)) throw { response: { error_code: 400 } };
        photos.push({ chatId, picture, text });
      },
    };
    (bot as unknown as { bot: unknown }).bot = {};
    await member("Гулим", "+77071000601", ["WHATSAPP"]); // the app, notifications on
    await prisma.clubLoginRequest.create({
      data: { organizationId: org.organizationId, phone: "+77071000601", code: "000000", secretHash: `ml-${id["Гулим"]}`, status: "USED", memberId: id["Гулим"], expiresAt: new Date(Date.now() + 3600_000), usedAt: new Date() },
    });
    await prisma.clubPushSubscription.create({ data: { organizationId: org.organizationId, memberId: id["Гулим"], endpoint: `https://fcm.googleapis.com/ml-${org.organizationId}`, p256dh: "x", auth: "y" } });
    await member("САМАЛ", "+77071000602", ["TELEGRAM"]); // Telegram, many bonuses
    await link("САМАЛ");
    await points.adjust(org.user, id["САМАЛ"], { points: 2345, reason: "Проверка остатка" });
    await member("Ерлан", "+77071000603", ["TELEGRAM"]); // Telegram, a few bonuses
    await link("Ерлан");
    await points.adjust(org.user, id["Ерлан"], { points: 28, reason: "Проверка остатка" });
    await member("Нурлан", "+77071000604", ["WHATSAPP"]); // only by hand
    await member("Айша", "+77071000605", []); // did not agree to messages
  });

  afterAll(async () => {
    const leftovers = await destroyOrg(prisma, org.organizationId);
    await prisma.$disconnect();
    expect(leftovers).toEqual([]);
  });

  it("counts whom the program reaches, whom a person writes to, and whom nobody may", async () => {
    const o = await mailing.overview(org.organizationId);
    expect(o).toMatchObject({ reachable: 3, withPoints: 1, noConsent: 1, latest: null });
    expect(o.byHand.map((p) => [p.name, p.written])).toEqual([["Нурлан", false]]);
  });

  it("whoever got the card by hand stays written to on the following days", async () => {
    const at = new Date(Date.now() - 2 * 24 * 3600_000);
    const contact = (note: string | null) =>
      prisma.crmContact.create({ data: { organizationId: org.organizationId, memberId: id["Нурлан"], channel: "WHATSAPP", outcome: "SENT", reason: "OTHER", note, at, byId: org.user.id, byName: "Проверка" } });
    const written = async () => (await mailing.overview(org.organizationId)).byHand.map((p) => p.written);
    await contact("Другое");
    expect(await written()).toEqual([false]);
    const row = await contact(MAILING_CONTACT_NOTE);
    expect(await written()).toEqual([true]);
    await prisma.crmContact.delete({ where: { id: row.id } });
  });

  it("a trial goes to one number only, both texts", async () => {
    await expect(mailing.test(org.user, { ...texts, phone: "123" })).rejects.toThrow(/номер/);
    await expect(mailing.test(org.user, { ...texts, phone: "+77071000699" })).rejects.toThrow(/никого нет/);
    await expect(mailing.test(org.user, { ...texts, phone: "+77071000604" })).rejects.toThrow(/ни приложения, ни Telegram/);
    expect(await mailing.test(org.user, { ...texts, phone: "8 707 100 06 03" })).toMatchObject({ state: "TELEGRAM" });
    expect(photos).toHaveLength(2);
    expect(photos[1].text).toContain(`1${NBSP}000 бонус`);
    expect(await prisma.loyaltyMailing.count({ where: { organizationId: org.organizationId } })).toBe(0);
    photos.length = 0;
  });

  it("refuses a text it could not fill in", async () => {
    await expect(mailing.start(org.user, { ...texts, picture: "https://evil.example/x.jpg" })).rejects.toThrow(/открытку/);
    await expect(mailing.start(org.user, { ...texts, text: "{name}, привет" })).rejects.toThrow(/Не понял/);
    await expect(mailing.start(org.user, { ...texts, text: "У вас {баллы}" })).rejects.toThrow(/у кого есть бонусы/);
  });

  it("writes to everybody once: by day, each their own text, a double press refused, a restart goes on", async () => {
    refuse = "Ерлан";
    const [a, b] = await Promise.allSettled([mailing.start(org.user, texts), mailing.start(org.user, texts)]);
    const ok = [a, b].filter((r) => r.status === "fulfilled");
    expect(ok).toHaveLength(1);
    const { id: mailingId } = (ok[0] as PromiseFulfilledResult<{ id: string }>).value;

    const night = () => new Date(startOfZonedDay(noon).getTime() + 23 * 3600_000);
    expect(await mailing.run(mailingId, night)).toBe(0);
    expect(photos).toHaveLength(0);

    await Promise.all([mailing.run(mailingId, day), mailing.run(mailingId, day)]);
    expect(pushed).toHaveLength(1);
    expect(photos).toEqual([{ chatId: `tg-САМАЛ-${org.organizationId}`, picture: texts.picture, text: expect.stringMatching(/^Самал, [\s\S]*Картаңызда 2\u00a0345 бонус бар/) }]);
    const o = await mailing.overview(org.organizationId);
    expect(o.latest).toMatchObject({ status: "DONE", total: 3, states: { WAITING: 0, APP: 1, TELEGRAM: 1, CHAT: 0, NONE: 1 } });
    // The picture is in the app's chat too; the few bonuses of the other customer are not named.
    const inChat = await chat.threadForMember(id["Гулим"]);
    expect(inChat.messages.at(-1)).toMatchObject({ picture: texts.picture, text: expect.stringContaining("Жартысын да алуға болады") });
    expect((await prisma.loyaltyMailingRecipient.findFirstOrThrow({ where: { memberId: id["Ерлан"] } })).text).not.toContain("бонус");

    // The server died after sending and before noting it down: the same customer is not written to again.
    await prisma.loyaltyMailing.update({ where: { id: mailingId }, data: { status: "SENDING" } });
    await prisma.loyaltyMailingRecipient.updateMany({ where: { mailingId, state: { not: "NONE" } }, data: { state: "WAITING" } });
    await mailing.run(mailingId, day);
    expect(pushed).toHaveLength(1);
    expect(photos).toHaveLength(1);
    expect((await mailing.overview(org.organizationId)).latest).toMatchObject({ status: "DONE", states: { APP: 1, TELEGRAM: 1, NONE: 1 } });
    await expect(mailing.start(org.user, texts)).rejects.toThrow(/уже была/);
  });

  it("stops on request", async () => {
    await prisma.loyaltyMailing.updateMany({ where: { organizationId: org.organizationId }, data: { createdAt: new Date(Date.now() - 5 * 86_400_000) } });
    const m = await mailing.start(org.user, texts);
    expect(await mailing.stop(org.user)).toMatchObject({ status: "STOPPED", states: { WAITING: 3 } });
    expect(await mailing.run(m.id, day)).toBe(0);
    expect(photos).toHaveLength(1);
    await expect(mailing.stop(org.user)).rejects.toThrow(/ничего не отправляется/);
  });
});
