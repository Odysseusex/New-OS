import { gameStreak, PaymentMethod, ProductType, Unit, weekStartKey } from "@bakery-os/shared";
import { PrismaService } from "../prisma/prisma.service";
import { createIsolatedOrg, destroyOrg, IsolatedOrg } from "../../test/support/isolated-org";
import { buildServices } from "../../test/support/services";
import { LoyaltyPointsService } from "../loyalty/loyalty-points.service";
import { GameService } from "./game.service";

describe("the weekly streak (pure rule)", () => {
  // 23.11.2026 is a Monday.
  it("a week runs Monday to Sunday", () => {
    expect(weekStartKey("2026-11-23")).toBe("2026-11-23");
    expect(weekStartKey("2026-11-29")).toBe("2026-11-23");
    expect(weekStartKey("2026-11-30")).toBe("2026-11-30");
  });

  it("counts weeks in a row and keeps the run while this week is still open", () => {
    const days = ["2026-11-03", "2026-11-10", "2026-11-12", "2026-11-18"];
    // Thursday of the next week, nothing bought yet: the three weeks still stand.
    expect(gameStreak(days, "2026-11-26")).toEqual({ weeks: 3, thisWeekDone: false, daysLeft: 4, best: 3 });
    expect(gameStreak([...days, "2026-11-26"], "2026-11-26")).toMatchObject({ weeks: 4, thisWeekDone: true });
    // A whole week passed empty: the run is lost, the record stays.
    expect(gameStreak(days, "2026-12-02")).toMatchObject({ weeks: 0, thisWeekDone: false, best: 3 });
    expect(gameStreak([], "2026-11-29")).toEqual({ weeks: 0, thisWeekDone: false, daysLeft: 1, best: 0 });
  });
});

describe("game state from real checks (database)", () => {
  const prisma = new PrismaService();
  const services = buildServices(prisma);
  const game = new GameService(prisma);
  let org: IsolatedOrg;
  let other: IsolatedOrg;
  let memberId: string;
  const product: Record<string, string> = {};

  const buy = (names: string[], member = memberId) =>
    services.sales.create(org.user, {
      locationId: org.storeId,
      paymentMethod: PaymentMethod.CASH,
      loyaltyMemberId: member,
      items: names.map((n) => ({ productId: product[n], quantity: 1, unitPrice: 300 })),
    } as never);

  beforeAll(async () => {
    await prisma.$connect();
    org = await createIsolatedOrg(prisma, "game");
    other = await createIsolatedOrg(prisma, "game-other");
    for (const name of ["Булочка", "Самса", "Торт целый", "Торт ½", "Мука"]) {
      const row = await prisma.product.create({
        data: {
          organizationId: org.organizationId,
          name,
          sku: `G-${name}-${Date.now()}`,
          unit: Unit.PCS,
          type: name === "Мука" ? ProductType.RAW_MATERIAL : ProductType.FINISHED_GOOD,
          price: 300,
          trackInventory: false,
        },
      });
      product[name] = row.id;
    }
    await new LoyaltyPointsService(prisma).updateSettings(org.user, { enabled: true });
    memberId = (await prisma.loyaltyMember.create({ data: { organizationId: org.organizationId, phone: "+77075550001" } })).id;
  });

  afterAll(async () => {
    const left = [...(await destroyOrg(prisma, org.organizationId)), ...(await destroyOrg(prisma, other.organizationId))];
    await prisma.$disconnect();
    expect(left).toEqual([]);
  });

  it("is off until cards are set up, and refuses a product twice, a raw material or another organization's product", async () => {
    expect(await game.state(org.organizationId, memberId)).toMatchObject({ enabled: false, total: 0, sets: [] });
    const card = (name: string, ...names: string[]) => ({ name, picture: null, productIds: names.map((n) => product[n]) });
    await expect(game.save(org.user, { sets: [{ name: "А", giftProductId: null, cards: [card("Булочка", "Булочка"), card("Ещё", "Булочка")] }] })).rejects.toThrow(/двух карточках/);
    await expect(game.save(org.user, { sets: [{ name: "А", giftProductId: null, cards: [card("Мука", "Мука")] }] })).rejects.toThrow(/не участвует/);
    await expect(game.save(other.user, { sets: [{ name: "А", giftProductId: null, cards: [card("Булочка", "Булочка")] }] })).rejects.toThrow(/не найден/);
    const saved = await game.save(org.user, {
      sets: [
        { name: "Выпечка", giftProductId: product["Булочка"], cards: [card("Булочка", "Булочка"), card("Самса", "Самса")] },
        { name: "Торты", giftProductId: null, cards: [{ ...card("Торт", "Торт целый", "Торт ½"), picture: "medovik" }] },
      ],
    });
    expect(saved.map((s) => [s.name, s.giftProductName, s.cards.map((c) => c.name)])).toEqual([
      ["Выпечка", "Булочка", ["Булочка", "Самса"]],
      ["Торты", null, ["Торт"]],
    ]);
    expect(await game.config(other.user)).toEqual([]);
  });

  it("a purchase opens its card and counts the week; a half of a cake opens the cake's card", async () => {
    await buy(["Булочка"]);
    let state = await game.state(org.organizationId, memberId);
    expect(state).toMatchObject({ enabled: true, opened: 1, total: 3, streak: { weeks: 1, thisWeekDone: true } });
    expect(state.sets[0]).toMatchObject({ name: "Выпечка", gift: "Булочка", complete: false });
    expect(state.sets[0].cards.map((c) => c.opened)).toEqual([true, false]);

    await buy(["Самса", "Торт ½"]);
    state = await game.state(org.organizationId, memberId);
    expect(state.opened).toBe(3);
    expect(state.sets.map((s) => s.complete)).toEqual([true, true]);
    expect(state.sets[1].cards[0]).toMatchObject({ name: "Торт", picture: "medovik", opened: true });
  });

  it("another customer sees their own game, and a merged record's purchases count for the primary", async () => {
    const second = await prisma.loyaltyMember.create({ data: { organizationId: org.organizationId, phone: "+77075550002" } });
    expect(await game.state(org.organizationId, second.id)).toMatchObject({ opened: 0, streak: { weeks: 0, thisWeekDone: false } });
    await prisma.loyaltyMember.update({ where: { id: memberId }, data: { status: "MERGED", mergedIntoId: second.id } });
    expect(await game.state(org.organizationId, second.id)).toMatchObject({ opened: 3, streak: { weeks: 1 } });
  });

  it("weeks in a row are read from the checks' dates", async () => {
    const third = await prisma.loyaltyMember.create({ data: { organizationId: org.organizationId, phone: "+77075550003" } });
    for (let i = 0; i < 3; i++) {
      const sale = await buy(["Булочка"], third.id);
      await prisma.sale.update({ where: { id: sale.id }, data: { soldAt: new Date(Date.now() - i * 7 * 86_400_000) } });
    }
    expect((await game.state(org.organizationId, third.id)).streak).toMatchObject({ weeks: 3, thisWeekDone: true, best: 3 });
  });
});
