import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { almatyDayKey, ClubGameDto, GameConfigSetDto, gameSeason, gameStreak, nextStreakGift, openGameCards } from "@bakery-os/shared";
import { AuthenticatedUser } from "../auth/auth.types";
import { recordAudit } from "../audit/audit";
import { PrismaService } from "../prisma/prisma.service";
import { SaveGameConfigDto } from "./game.dto";

// «Игра» in the customer app. The bakery stores only the configuration (sets → cards → products);
// a customer's streak and opened cards are READ from their real checks on every request, so
// nothing here can drift from what was really bought and the till's sale is not touched at all.
// The collection is a SEASON (one calendar month) and opens one new card a day at most; a check or a
// product returned in full counts for nothing.
/** Midnight in Almaty (UTC+5, no summer time) of a YYYY-MM-DD day. */
const dayStart = (dayKey: string) => new Date(`${dayKey}T00:00:00+05:00`);

@Injectable()
export class GameService {
  constructor(private prisma: PrismaService) {}

  /** The member and every record merged into them. */
  private async withMerged(memberId: string): Promise<string[]> {
    const ids = [memberId];
    for (let frontier = [memberId]; frontier.length; ) {
      const children = await this.prisma.loyaltyMember.findMany({ where: { mergedIntoId: { in: frontier } }, select: { id: true } });
      frontier = children.map((c) => c.id).filter((id) => !ids.includes(id));
      ids.push(...frontier);
    }
    return ids;
  }

  /** The game as one customer sees it — for the bakery's own preview (any member of the organization). */
  async preview(user: AuthenticatedUser, memberId: string): Promise<ClubGameDto & { memberName: string | null }> {
    const member = await this.prisma.loyaltyMember.findFirst({ where: { id: memberId, organizationId: user.organizationId }, select: { id: true, name: true } });
    if (!member) throw new NotFoundException("Клиент не найден");
    return { ...(await this.state(user.organizationId, member.id)), memberName: member.name };
  }

  /** Customers with the most checks this month — a quick pick for the preview. */
  async previewMembers(user: AuthenticatedUser, now = new Date()) {
    const from = dayStart(gameSeason(almatyDayKey(now)).startDay);
    const rows = await this.prisma.sale.groupBy({
      by: ["loyaltyMemberId"],
      where: { organizationId: user.organizationId, loyaltyMemberId: { not: null }, soldAt: { gte: from } },
      _count: { _all: true },
      orderBy: { _count: { loyaltyMemberId: "desc" } },
      take: 12,
    });
    const members = await this.prisma.loyaltyMember.findMany({ where: { id: { in: rows.map((r) => r.loyaltyMemberId!) } }, select: { id: true, name: true, phone: true } });
    const byId = new Map(members.map((m) => [m.id, m]));
    return rows.flatMap((r) => {
      const m = byId.get(r.loyaltyMemberId!);
      return m ? [{ id: m.id, name: m.name, phoneTail: m.phone.slice(-4), checks: r._count._all }] : [];
    });
  }

  async state(organizationId: string, memberId: string, now = new Date()): Promise<ClubGameDto> {
    const today = almatyDayKey(now);
    const season = gameSeason(today);
    const [sets, ids, org] = await Promise.all([
      this.prisma.gameSet.findMany({
        where: { organizationId },
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
        include: { giftProduct: { select: { name: true } }, cards: { orderBy: { sortOrder: "asc" }, include: { products: { select: { productId: true } } } } },
      }),
      this.withMerged(memberId),
      this.prisma.organization.findUniqueOrThrow({ where: { id: organizationId }, select: { gameStartsAt: true } }),
    ]);
    const cardOf = new Map<string, string>();
    for (const set of sets) for (const card of set.cards) for (const p of card.products) cardOf.set(p.productId, card.id);
    // Everyone starts from zero on the day the game is launched; the collection also starts
    // again every calendar month.
    const launch = org.gameStartsAt;
    const seasonFrom = dayStart(season.startDay);
    const cardsFrom = launch && launch > seasonFrom ? launch : seasonFrom;

    const [sales, bought] = await Promise.all([
      // Only checks with some of OUR goods count for the streak (consignment alone is not our sale).
      this.prisma.sale.findMany({
        where: { organizationId, loyaltyMemberId: { in: ids }, ...(launch ? { soldAt: { gte: launch } } : {}), totalAmount: { gt: this.prisma.sale.fields.consignmentAmount } },
        select: { soldAt: true, totalAmount: true, consignmentAmount: true, returns: { select: { totalAmount: true, consignmentAmount: true } } },
      }),
      cardOf.size
        ? this.prisma.saleItem.findMany({
            where: { productId: { in: [...cardOf.keys()] }, sale: { organizationId, loyaltyMemberId: { in: ids }, soldAt: { gte: cardsFrom } } },
            select: { productId: true, quantity: true, saleId: true, sale: { select: { soldAt: true, returns: { select: { items: { select: { productId: true, quantity: true } } } } } } },
          })
        : Promise.resolve([]),
    ]);

    // A check returned in full keeps no week; a product returned in full opens no card.
    const kept = sales.filter((s) => {
      const own = Number(s.totalAmount) - Number(s.consignmentAmount);
      const back = s.returns.reduce((n, r) => n + Number(r.totalAmount) - Number(r.consignmentAmount), 0);
      return own - back > 0.005;
    });
    const soldQty = new Map<string, { qty: number; back: number; day: string; cardId: string }>();
    for (const line of bought) {
      const key = `${line.saleId}:${line.productId}`;
      const row = soldQty.get(key) ?? {
        qty: 0,
        back: line.sale.returns.reduce((n, r) => n + r.items.filter((i) => i.productId === line.productId).reduce((m, i) => m + Number(i.quantity), 0), 0),
        day: almatyDayKey(line.sale.soldAt),
        cardId: cardOf.get(line.productId)!,
      };
      row.qty += Number(line.quantity);
      soldQty.set(key, row);
    }
    const byDay = new Map<string, string[]>();
    for (const row of soldQty.values()) if (row.qty - row.back > 0.0005) byDay.set(row.day, [...(byDay.get(row.day) ?? []), row.cardId]);
    const shapes = sets.flatMap((set) => set.cards.map((card) => ({ id: card.id, setId: set.id })));
    const { opened, heldBack } = openGameCards(shapes, [...byDay].map(([day, cardIds]) => ({ day, cardIds })));
    const openedDay = new Map(opened.map((o) => [o.cardId, o.day]));

    const out = sets.map((set) => {
      const cards = set.cards.map((card) => ({
        id: card.id,
        name: card.name,
        picture: card.picture,
        opened: openedDay.has(card.id),
        openedDay: openedDay.get(card.id) ?? null,
      }));
      const giftCard = set.giftProductId ? set.cards.find((c) => c.products.some((p) => p.productId === set.giftProductId)) : undefined;
      return { id: set.id, name: set.name, gift: set.giftProduct?.name ?? null, giftPicture: giftCard?.picture ?? null, cards, complete: cards.length > 0 && cards.every((c) => c.opened) };
    });
    const total = out.reduce((n, s) => n + s.cards.length, 0);
    const streak = gameStreak(kept.map((s) => almatyDayKey(s.soldAt)), today);
    return {
      enabled: total > 0,
      streak,
      streakGift: nextStreakGift(streak.weeks),
      season: { key: season.key, endDay: season.endDay, daysLeft: season.daysLeft },
      sets: out,
      opened: openedDay.size,
      total,
      openedToday: opened.find((o) => o.day === today)?.cardId ?? null,
      heldBackToday: heldBack[today] ?? 0,
    };
  }

  async config(user: AuthenticatedUser): Promise<GameConfigSetDto[]> {
    const sets = await this.prisma.gameSet.findMany({
      where: { organizationId: user.organizationId },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      include: {
        giftProduct: { select: { name: true } },
        cards: { orderBy: { sortOrder: "asc" }, include: { products: { select: { productId: true, product: { select: { name: true } } } } } },
      },
    });
    return sets.map((set) => ({
      id: set.id,
      name: set.name,
      giftProductId: set.giftProductId,
      giftProductName: set.giftProduct?.name ?? null,
      cards: set.cards.map((card) => ({
        id: card.id,
        name: card.name,
        picture: card.picture,
        productIds: card.products.map((p) => p.productId),
        productNames: card.products.map((p) => p.product.name),
      })),
    }));
  }

  /** Replaces the whole configuration. Safe at any time: no customer data hangs on a card's id. */
  async save(user: AuthenticatedUser, dto: SaveGameConfigDto): Promise<GameConfigSetDto[]> {
    const organizationId = user.organizationId;
    const productIds = dto.sets.flatMap((s) => s.cards.flatMap((c) => c.productIds));
    const giftIds = dto.sets.map((s) => s.giftProductId).filter((id): id is string => !!id);
    if (new Set(productIds).size !== productIds.length) throw new BadRequestException("Один товар стоит в двух карточках. Товар может открывать только одну карточку");
    for (const set of dto.sets) {
      if (!set.cards.length) throw new BadRequestException(`В наборе «${set.name}» нет карточек`);
      for (const card of set.cards) if (!card.productIds.length) throw new BadRequestException(`У карточки «${card.name}» не выбран товар`);
    }
    const products = await this.prisma.product.findMany({
      where: { organizationId, id: { in: [...new Set([...productIds, ...giftIds])] } },
      select: { id: true, name: true, type: true, consignmentSupplierId: true },
    });
    const byId = new Map(products.map((p) => [p.id, p]));
    for (const id of [...productIds, ...giftIds]) {
      const product = byId.get(id);
      if (!product) throw new BadRequestException("Товар не найден");
      // The game follows the bonus programme: only our own finished goods take part.
      if (product.type !== "FINISHED_GOOD" || product.consignmentSupplierId) throw new BadRequestException(`«${product.name}» не участвует в игре: нужна своя готовая продукция`);
    }

    await this.prisma.$transaction(async (tx) => {
      const before = await tx.gameSet.findMany({ where: { organizationId }, select: { name: true, cards: { select: { name: true } } } });
      await tx.gameSet.deleteMany({ where: { organizationId } });
      for (const [i, set] of dto.sets.entries()) {
        await tx.gameSet.create({
          data: {
            organizationId,
            name: set.name.trim(),
            giftProductId: set.giftProductId || null,
            sortOrder: i,
            cards: {
              create: set.cards.map((card, j) => ({
                name: card.name.trim(),
                picture: card.picture || null,
                sortOrder: j,
                products: { create: card.productIds.map((productId) => ({ productId })) },
              })),
            },
          },
        });
      }
      await recordAudit(tx, {
        organizationId,
        actorId: user.id,
        action: "game.config",
        entityType: "Organization",
        entityId: organizationId,
        before: { sets: before.map((s) => ({ name: s.name, cards: s.cards.map((c) => c.name) })) },
        after: { sets: dto.sets.map((s) => ({ name: s.name, cards: s.cards.map((c) => c.name) })) },
      });
    });
    return this.config(user);
  }
}
