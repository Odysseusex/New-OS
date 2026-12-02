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

  // A fixed «today» so the month and the week never depend on when the suite runs: Thursday 26.11.2026.
  const NOW = new Date("2026-11-26T12:00:00+05:00");
  const on = async (day: string, names: string[], member = memberId) => {
    const sale = await buy(names, member);
    await prisma.sale.update({ where: { id: sale.id }, data: { soldAt: new Date(`${day}T10:00:00+05:00`) } });
    return sale;
  };
  const state = (member = memberId, now = NOW) => game.state(org.organizationId, member, now);

  it("one new card a day however many were bought; a half of a cake opens the cake's card", async () => {
    await on("2026-11-24", ["Булочка", "Самса", "Торт ½"]);
    let s = await state();
    // «Торты» has one card left, «Выпечка» two: the set closest to its gift opens first.
    expect(s).toMatchObject({ enabled: true, opened: 1, total: 3, openedToday: null, heldBackToday: 0, streak: { weeks: 1, thisWeekDone: true } });
    expect(s.sets[1]).toMatchObject({ name: "Торты", complete: true });
    expect(s.sets[1].cards[0]).toMatchObject({ name: "Торт", picture: "medovik", opened: true, openedDay: "2026-11-24" });
    expect(s.sets[0].cards.map((c) => c.opened)).toEqual([false, false]);

    await on("2026-11-26", ["Булочка", "Самса"]);
    s = await state();
    expect(s).toMatchObject({ opened: 2, heldBackToday: 1 });
    expect(s.openedToday).toBe(s.sets[0].cards[0].id);
    expect(s.sets[0]).toMatchObject({ name: "Выпечка", gift: "Булочка", complete: false });
    expect(s.season).toEqual({ key: "2026-11", endDay: "2026-11-30", daysLeft: 5 });
    expect(s.streakBonus).toEqual({ percent: 0, next: { atWeeks: 2, percent: 1, left: 1 } });
  });

  it("the collection starts again every month; a product returned in full opens no card", async () => {
    expect(await state(memberId, new Date("2026-12-02T12:00:00+05:00"))).toMatchObject({ opened: 0, streak: { weeks: 1, thisWeekDone: false } });

    const fourth = await prisma.loyaltyMember.create({ data: { organizationId: org.organizationId, phone: "+77075550004" } });
    const sale = await on("2026-11-25", ["Булочка"], fourth.id);
    expect(await state(fourth.id)).toMatchObject({ opened: 1, streak: { weeks: 1 } });
    await services.returns.create(org.user, sale.id, { reason: "Передумал", restocked: true, items: [{ productId: product["Булочка"], quantity: 1 }] } as never);
    expect(await state(fourth.id)).toMatchObject({ opened: 0, streak: { weeks: 0 } });
  });

  it("everyone starts from zero on the day the game is launched", async () => {
    await prisma.organization.update({ where: { id: org.organizationId }, data: { gameStartsAt: new Date("2026-11-25T00:00:00+05:00") } });
    // The check of the 24th is before the launch: only the 26th counts.
    const s = await state();
    expect(s).toMatchObject({ opened: 1, streak: { weeks: 1 } });
    expect(s.sets[1].complete).toBe(false);
    await prisma.organization.update({ where: { id: org.organizationId }, data: { gameStartsAt: null } });
  });

  it("another customer sees their own game, a merged record's purchases count, and the preview is the same picture", async () => {
    const second = await prisma.loyaltyMember.create({ data: { organizationId: org.organizationId, phone: "+77075550002", name: "Айгерим" } });
    expect(await state(second.id)).toMatchObject({ opened: 0, streak: { weeks: 0, thisWeekDone: false } });
    await prisma.loyaltyMember.update({ where: { id: memberId }, data: { status: "MERGED", mergedIntoId: second.id } });
    expect(await state(second.id)).toMatchObject({ opened: 2, streak: { weeks: 1 } });
    expect(await game.preview(org.user, second.id)).toMatchObject({ memberName: "Айгерим", total: 3 });
    await expect(game.preview(other.user, second.id)).rejects.toThrow(/не найден/);
  });

  it("weeks in a row are read from the checks' dates", async () => {
    const third = await prisma.loyaltyMember.create({ data: { organizationId: org.organizationId, phone: "+77075550003" } });
    for (const day of ["2026-11-10", "2026-11-18", "2026-11-26"]) await on(day, ["Булочка"], third.id);
    expect((await state(third.id)).streak).toMatchObject({ weeks: 3, thisWeekDone: true, best: 3 });
    expect((await state(third.id)).streakBonus).toEqual({ percent: 1, next: { atWeeks: 4, percent: 2, left: 1 } });
  });

  it("the flame adds bonus points: +1 % from 2 weeks in a row, and nothing before the game is launched", async () => {
    const rateOf = async (saleId: string) => (await prisma.loyaltyPointsEntry.findFirstOrThrow({ where: { saleId, type: "EARN" } })).ratePercent!.toNumber();
    const fifth = await prisma.loyaltyMember.create({ data: { organizationId: org.organizationId, phone: "+77075550005" } });
    for (const weeksAgo of [3, 2, 1]) {
      const sale = await buy(["Булочка"], fifth.id);
      await prisma.sale.update({ where: { id: sale.id }, data: { soldAt: new Date(Date.now() - weeksAgo * 7 * 86_400_000) } });
    }
    // Not launched: an ordinary purchase at the member's own percent.
    const plain = await rateOf((await buy(["Булочка"], fifth.id)).id);
    // Launched 16 days ago: the two weeks before this one count (the check of three weeks ago does not), so +1 %.
    await prisma.organization.update({ where: { id: org.organizationId }, data: { gameStartsAt: new Date(Date.now() - 16 * 86_400_000) } });
    const withFlame = await buy(["Булочка"], fifth.id);
    expect(await rateOf(withFlame.id)).toBe(plain + 1);
    expect((await prisma.loyaltyPointsEntry.findFirstOrThrow({ where: { saleId: withFlame.id, type: "EARN" } })).reason).toBe("В том числе за огонёк: +1 %");
    await prisma.organization.update({ where: { id: org.organizationId }, data: { gameStartsAt: null } });
  });
});
