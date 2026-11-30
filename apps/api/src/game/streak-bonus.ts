import { Prisma } from "@prisma/client";
import { almatyDayKey, gameStreak, streakBonusPercent } from "@bakery-os/shared";
import { PrismaService } from "../prisma/prisma.service";

type Db = PrismaService | Prisma.TransactionClient;

/** The member and every record merged into them. */
export async function withMergedMembers(db: Db, memberId: string): Promise<string[]> {
  const ids = [memberId];
  for (let frontier = [memberId]; frontier.length; ) {
    const children = await db.loyaltyMember.findMany({ where: { mergedIntoId: { in: frontier } }, select: { id: true } });
    frontier = children.map((c) => c.id).filter((id) => !ids.includes(id));
    ids.push(...frontier);
  }
  return ids;
}

/**
 * The Almaty days that count for the flame: checks with some of OUR goods (consignment alone is
 * not our sale), not returned in full, from the game's launch on.
 */
export async function streakDayKeys(db: Db, organizationId: string, memberIds: string[], launch: Date | null, exceptSaleId?: string): Promise<string[]> {
  const sales = await db.sale.findMany({
    where: {
      organizationId,
      loyaltyMemberId: { in: memberIds },
      ...(exceptSaleId ? { id: { not: exceptSaleId } } : {}),
      ...(launch ? { soldAt: { gte: launch } } : {}),
      totalAmount: { gt: db.sale.fields.consignmentAmount },
    },
    select: { soldAt: true, totalAmount: true, consignmentAmount: true, returns: { select: { totalAmount: true, consignmentAmount: true } } },
  });
  return sales
    .filter((s) => {
      const own = Number(s.totalAmount) - Number(s.consignmentAmount);
      const back = s.returns.reduce((n, r) => n + Number(r.totalAmount) - Number(r.consignmentAmount), 0);
      return own - back > 0.005;
    })
    .map((s) => almatyDayKey(s.soldAt));
}

/**
 * Extra percent of bonus points this purchase earns for the flame the customer CAME with (the
 * purchase itself is left out). Nothing while the game is not launched.
 */
export async function memberStreakBonus(db: Db, organizationId: string, memberId: string, at: Date, saleId: string): Promise<number> {
  const org = await db.organization.findUnique({ where: { id: organizationId }, select: { gameStartsAt: true } });
  if (!org?.gameStartsAt || org.gameStartsAt > at) return 0;
  const days = await streakDayKeys(db, organizationId, await withMergedMembers(db, memberId), org.gameStartsAt, saleId);
  return streakBonusPercent(gameStreak(days, almatyDayKey(at)).weeks);
}
