import { BadRequestException, Injectable } from "@nestjs/common";
import { almatyDayKey, ClubGameDto, GameConfigSetDto, gameStreak } from "@bakery-os/shared";
import { AuthenticatedUser } from "../auth/auth.types";
import { recordAudit } from "../audit/audit";
import { PrismaService } from "../prisma/prisma.service";
import { SaveGameConfigDto } from "./game.dto";

// «Игра» in the customer app. The bakery stores only the configuration (sets → cards → products);
// a customer's streak and opened cards are READ from their real checks on every request, so
// nothing here can drift from what was really bought and the till's sale is not touched at all.
// Not counted yet: returns (a returned purchase keeps its week and its card).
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

  async state(organizationId: string, memberId: string, now = new Date()): Promise<ClubGameDto> {
    const [sets, ids] = await Promise.all([
      this.prisma.gameSet.findMany({
        where: { organizationId },
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
        include: { giftProduct: { select: { name: true } }, cards: { orderBy: { sortOrder: "asc" }, include: { products: { select: { productId: true } } } } },
      }),
      this.withMerged(memberId),
    ]);
    const cardOf = new Map<string, string>();
    for (const set of sets) for (const card of set.cards) for (const p of card.products) cardOf.set(p.productId, card.id);

    const [sales, bought] = await Promise.all([
      // Only checks with some of OUR goods count for the streak (consignment alone is not our sale).
      this.prisma.sale.findMany({
        where: { organizationId, loyaltyMemberId: { in: ids }, totalAmount: { gt: this.prisma.sale.fields.consignmentAmount } },
        select: { soldAt: true },
      }),
      cardOf.size
        ? this.prisma.saleItem.findMany({
            where: { productId: { in: [...cardOf.keys()] }, sale: { organizationId, loyaltyMemberId: { in: ids } } },
            select: { productId: true, sale: { select: { soldAt: true } } },
          })
        : Promise.resolve([]),
    ]);

    const openedAt = new Map<string, Date>();
    for (const line of bought) {
      const cardId = cardOf.get(line.productId)!;
      const earlier = openedAt.get(cardId);
      if (!earlier || line.sale.soldAt < earlier) openedAt.set(cardId, line.sale.soldAt);
    }
    const out = sets.map((set) => {
      const cards = set.cards.map((card) => ({
        id: card.id,
        name: card.name,
        picture: card.picture,
        opened: openedAt.has(card.id),
        openedAt: openedAt.get(card.id)?.toISOString() ?? null,
      }));
      return { id: set.id, name: set.name, gift: set.giftProduct?.name ?? null, cards, complete: cards.length > 0 && cards.every((c) => c.opened) };
    });
    const total = out.reduce((n, s) => n + s.cards.length, 0);
    return {
      enabled: total > 0,
      streak: gameStreak(sales.map((s) => almatyDayKey(s.soldAt)), almatyDayKey(now)),
      sets: out,
      opened: openedAt.size,
      total,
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
