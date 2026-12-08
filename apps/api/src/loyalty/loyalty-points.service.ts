import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import {
  DEFAULT_LOYALTY_SETTINGS,
  floorToTiyn,
  isPointsEarningLine,
  loyaltyEarnPoints,
  LOYALTY_MANAGE_ROLES,
  LoyaltyMemberStatus,
  LoyaltyPointsEntryDto,
  MANUAL_WELCOME_BONUS_REASON,
  LoyaltyPointsEntryType as T,
  LoyaltySettingsDto,
  LoyaltySummaryDto,
  LoyaltyTier,
  loyaltyTierPercent,
} from "@bakery-os/shared";
import { AuthenticatedUser } from "../auth/auth.types";
import { recordAudit } from "../audit/audit";
import { resolveTillApproval } from "../auth/till-pin";
import { startOfZonedDay } from "../common/zoned-day";
import { PrismaService } from "../prisma/prisma.service";
import { memberTier } from "./loyalty-tier";
import { memberStreakBonus } from "../game/streak-bonus";
import { memberRedeemLimit } from "./birthday-redeem";
import { addMonths, PointsPosition, pointsPosition, PointsRow } from "./points-ledger";

type Db = Prisma.TransactionClient | PrismaService;

const round2 = (value: number) => Math.round(value * 100) / 100;
const MAX_MERGE_HOPS = 10;

export interface PreparedSaleLoyalty {
  memberId: string;
  settings: LoyaltySettingsDto;
  available: number;
  // The share of the check points may pay for this member today (birthday days raise it).
  redeemPercent: number;
}

export interface SaleLoyaltyLine {
  productId: string;
  quantity: number;
  subtotal: number;
  fullUnitPrice: number | null;
  loyaltyDiscount: number | null;
  consignment: boolean;
}

// The points ledger: the one place that writes LoyaltyPointsEntry rows. Sales,
// returns, merges and manual corrections all come through here, inside their
// own transaction, after locking the member row — so two tills can never spend
// the same points twice.
@Injectable()
export class LoyaltyPointsService {
  constructor(private prisma: PrismaService) {}

  // ── settings ──────────────────────────────────────────────────────────────

  async getSettings(organizationId: string, db: Db = this.prisma): Promise<LoyaltySettingsDto> {
    const row = await db.loyaltySettings.findUnique({ where: { organizationId } });
    if (!row) return { ...DEFAULT_LOYALTY_SETTINGS };
    return {
      enabled: row.enabled,
      firstPurchaseEarnPercent: row.firstPurchaseEarnPercent.toNumber(),
      welcomeBonusPoints: row.welcomeBonusPoints.toNumber(),
      welcomeBonusDelayDays: row.welcomeBonusDelayDays,
      welcomeBonusDays: row.welcomeBonusDays,
      earnPercent: row.earnPercent.toNumber(),
      maxRedeemPercent: row.maxRedeemPercent.toNumber(),
      pointsLifetimeMonths: row.pointsLifetimeMonths,
      birthdayBonusPoints: row.birthdayBonusPoints.toNumber(),
      birthdayBonusDays: row.birthdayBonusDays,
      birthdayRedeemPercent: row.birthdayRedeemPercent.toNumber(),
      whatsappSaleNotices: row.whatsappSaleNotices,
      whatsappExpiryNotices: row.whatsappExpiryNotices,
      whatsappBirthdayNotices: row.whatsappBirthdayNotices,
      clubWhatsappLogin: row.clubWhatsappLogin,
      tillRegistration: row.tillRegistration,
      tiersEnabled: row.tiersEnabled,
      tierWindowDays: row.tierWindowDays,
      tierHoldDays: row.tierHoldDays,
      silverThreshold: row.silverThreshold.toNumber(),
      silverPercent: row.silverPercent.toNumber(),
      goldThreshold: row.goldThreshold.toNumber(),
      goldPercent: row.goldPercent.toNumber(),
      platinumThreshold: row.platinumThreshold.toNumber(),
      platinumPercent: row.platinumPercent.toNumber(),
    };
  }

  async updateSettings(user: AuthenticatedUser, dto: Partial<LoyaltySettingsDto>): Promise<LoyaltySettingsDto> {
    for (const key of ["firstPurchaseEarnPercent", "earnPercent", "maxRedeemPercent", "birthdayRedeemPercent", "silverPercent", "goldPercent", "platinumPercent"] as const) {
      const value = dto[key];
      if (value !== undefined && (value < 0 || value > 100 || Math.round(value * 100) !== value * 100)) {
        throw new BadRequestException("Процент — число от 0 до 100, не больше двух знаков после запятой");
      }
    }
    if (dto.pointsLifetimeMonths !== undefined && (!Number.isInteger(dto.pointsLifetimeMonths) || dto.pointsLifetimeMonths < 1 || dto.pointsLifetimeMonths > 120)) {
      throw new BadRequestException("Срок жизни баллов — целое число месяцев от 1 до 120");
    }
    const gift = dto.birthdayBonusPoints;
    if (gift !== undefined && (gift < 0 || Math.round(gift * 100) !== gift * 100)) {
      throw new BadRequestException("Подарок на день рождения — неотрицательное число баллов, не больше двух знаков после запятой");
    }
    const welcome = dto.welcomeBonusPoints;
    if (welcome !== undefined && (welcome < 0 || welcome > 1_000_000 || Math.round(welcome * 100) !== welcome * 100)) {
      throw new BadRequestException("Бонус за первую покупку — неотрицательная сумма, не больше двух знаков после запятой");
    }
    if (dto.welcomeBonusDelayDays !== undefined && (!Number.isInteger(dto.welcomeBonusDelayDays) || dto.welcomeBonusDelayDays < 0 || dto.welcomeBonusDelayDays > 30)) {
      throw new BadRequestException("Начало действия бонуса — целое число дней от 0 до 30");
    }
    if (dto.welcomeBonusDays !== undefined && (!Number.isInteger(dto.welcomeBonusDays) || dto.welcomeBonusDays < 1 || dto.welcomeBonusDays > 365)) {
      throw new BadRequestException("Срок бонуса за первую покупку — целое число дней от 1 до 365");
    }
    if (dto.birthdayBonusDays !== undefined && (!Number.isInteger(dto.birthdayBonusDays) || dto.birthdayBonusDays < 1 || dto.birthdayBonusDays > 365)) {
      throw new BadRequestException("Срок подарка — целое число дней от 1 до 365");
    }
    for (const key of ["silverThreshold", "goldThreshold", "platinumThreshold"] as const) {
      const value = dto[key];
      if (value !== undefined && (value <= 0 || value > 100_000_000 || Math.round(value * 100) !== value * 100)) {
        throw new BadRequestException("Порог уровня — сумма покупок больше нуля, не больше двух знаков после запятой");
      }
    }
    if (dto.tierWindowDays !== undefined && (!Number.isInteger(dto.tierWindowDays) || dto.tierWindowDays < 7 || dto.tierWindowDays > 730)) {
      throw new BadRequestException("Период для уровней — целое число дней от 7 до 730");
    }
    if (dto.tierHoldDays !== undefined && (!Number.isInteger(dto.tierHoldDays) || dto.tierHoldDays < 0 || dto.tierHoldDays > 365)) {
      throw new BadRequestException("Срок удержания уровня — целое число дней от 0 до 365");
    }
    return this.prisma.$transaction(async (tx) => {
      const before = await this.getSettings(user.organizationId, tx);
      const after = { ...before, ...Object.fromEntries(Object.entries(dto).filter(([, v]) => v !== undefined)) } as LoyaltySettingsDto;
      if (after.goldThreshold <= after.silverThreshold) {
        throw new BadRequestException("Порог «Золото» должен быть больше порога «Серебро»");
      }
      if (after.platinumThreshold <= after.goldThreshold) {
        throw new BadRequestException("Порог «Платина» должен быть больше порога «Золото»");
      }
      if (after.goldPercent < after.silverPercent) {
        throw new BadRequestException("Процент «Золото» не может быть меньше процента «Серебро»");
      }
      if (after.platinumPercent < after.goldPercent) {
        throw new BadRequestException("Процент «Платина» не может быть меньше процента «Золото»");
      }
      await tx.loyaltySettings.upsert({
        where: { organizationId: user.organizationId },
        create: { organizationId: user.organizationId, ...after, updatedById: user.id },
        update: { ...after, updatedById: user.id },
      });
      await recordAudit(tx, {
        organizationId: user.organizationId,
        actorId: user.id,
        action: "loyaltySettings.update",
        entityType: "LoyaltySettings",
        entityId: user.organizationId,
        before,
        after,
      });
      return after;
    });
  }

  // ── reading balances ──────────────────────────────────────────────────────

  async balances(organizationId: string, memberIds: string[], db: Db = this.prisma): Promise<Map<string, number>> {
    const positions = await this.positions(organizationId, memberIds, db);
    return new Map(memberIds.map((id) => [id, positions.get(id)!.available]));
  }

  async positions(organizationId: string, memberIds: string[], db: Db = this.prisma): Promise<Map<string, PointsPosition>> {
    if (memberIds.length === 0) return new Map();
    const rows = await db.loyaltyPointsEntry.findMany({
      where: { organizationId, memberId: { in: memberIds } },
      select: { id: true, memberId: true, type: true, points: true, expiresAt: true, availableAt: true, createdAt: true },
    });
    const byMember = new Map<string, PointsRow[]>();
    for (const r of rows) {
      const list = byMember.get(r.memberId) ?? [];
      list.push({ ...r, points: r.points.toNumber() });
      byMember.set(r.memberId, list);
    }
    const now = new Date();
    return new Map(memberIds.map((id) => [id, pointsPosition(byMember.get(id) ?? [], now)]));
  }

  async history(organizationId: string, memberId: string): Promise<LoyaltyPointsEntryDto[]> {
    const rows = await this.prisma.loyaltyPointsEntry.findMany({
      where: { organizationId, memberId },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
    return rows.map((r) => ({
      id: r.id,
      type: r.type as T,
      points: r.points.toNumber(),
      expiresAt: r.expiresAt?.toISOString() ?? null,
      availableAt: r.availableAt?.toISOString() ?? null,
      saleId: r.saleId,
      ratePercent: r.ratePercent?.toNumber() ?? null,
      reason: r.reason,
      createdByName: r.createdByName,
      createdAt: r.createdAt.toISOString(),
    }));
  }

  // Writes off what has expired, so the history says so. Called (under the member
  // lock) before anything else touches the balance.
  async settle(tx: Prisma.TransactionClient, organizationId: string, memberId: string, now = new Date()) {
    await tx.$queryRaw`SELECT id FROM loyalty_members WHERE id = ${memberId} FOR UPDATE`;
    const rows = await this.rows(tx, memberId);
    const position = pointsPosition(rows, now);
    if (position.dueToExpire > 0) {
      await tx.loyaltyPointsEntry.create({
        data: { organizationId, memberId, type: T.EXPIRE, points: -position.dueToExpire, reason: "Истёк срок жизни баллов", createdAt: now },
      });
      return pointsPosition([...rows, { id: "~expire", type: T.EXPIRE, points: -position.dueToExpire, expiresAt: null, createdAt: now }], now);
    }
    return position;
  }

  async settleOutside(organizationId: string, memberId: string) {
    await this.prisma.$transaction((tx) => this.settle(tx, organizationId, memberId));
  }

  // ── sales ─────────────────────────────────────────────────────────────────

  // Before the sale: is this member allowed to take part, and what do they hold?
  async prepareSale(organizationId: string, memberId: string): Promise<PreparedSaleLoyalty> {
    const settings = await this.getSettings(organizationId);
    if (!settings.enabled) throw new BadRequestException("Бонусная программа выключена");
    const member = await this.prisma.loyaltyMember.findFirst({ where: { id: memberId, organizationId } });
    if (!member) throw new NotFoundException("Клиент программы не найден");
    if (member.status !== LoyaltyMemberStatus.ACTIVE) {
      throw new BadRequestException("Клиент не участвует в программе (нет согласия или запись объединена)");
    }
    const available = (await this.balances(organizationId, [memberId])).get(memberId) ?? 0;
    return { memberId, settings, available, redeemPercent: (await memberRedeemLimit(this.prisma, memberId, settings)).percent };
  }

  // Inside the sale's transaction: spend, then earn on what was paid in money.
  async recordSale(
    tx: Prisma.TransactionClient,
    input: {
      user: AuthenticatedUser;
      prepared: PreparedSaleLoyalty;
      saleId: string;
      soldAt: Date;
      redeem: number;
      lines: SaleLoyaltyLine[];
    },
  ): Promise<{ pointsRedeemed: number; pointsEarned: number; tierUp: { tier: LoyaltyTier; percent: number } | null }> {
    const { user, prepared, saleId, soldAt } = input;
    const { memberId, settings } = prepared;
    const position = await this.settle(tx, user.organizationId, memberId, soldAt);
    const actor = { createdById: user.id, createdByName: user.fullName };

    const redeem = round2(input.redeem);
    if (redeem > 0) {
      if (redeem > position.available + 1e-9) {
        throw new BadRequestException(`Недостаточно баллов: на счёте ${position.available}, к списанию ${redeem}`);
      }
      await tx.loyaltyPointsEntry.create({
        data: { organizationId: user.organizationId, memberId, type: T.REDEEM, points: -redeem, saleId, ...actor, createdAt: soldAt },
      });
    }

    // «First purchase» = the first sale this member was attached to — unless the
    // welcome bonus was already given by hand (that purchase was of goods not in the
    // system), in which case this sale earns like any later one.
    // A check with none of our own money in it (0 ₸, or consignment goods only) is
    // not a purchase here: it used to take the «first purchase» without giving anything.
    const earlier =
      (await tx.sale.count({ where: { loyaltyMemberId: memberId, id: { not: saleId }, totalAmount: { gt: tx.sale.fields.consignmentAmount } } })) +
      ((await this.manualWelcomeGiven(tx, user.organizationId, memberId)) ? 1 : 0);
    const base = round2(input.lines.filter((l) => isPointsEarningLine({ ...l, quantity: l.quantity, unitPrice: 0 })).reduce((s, l) => s + l.subtotal, 0));
    // A fixed welcome bonus replaces the first-purchase percent. Any of our own goods
    // bring it — marked-down ones too (owner, 08.12.2026: a customer whose first buy was
    // yesterday's bread at half price lost the 5 000 for good). Consignment goods only do not.
    const welcome = earlier === 0 && settings.welcomeBonusPoints > 0 && input.lines.some((l) => !l.consignment && l.subtotal > 0);
    // With levels on, a later purchase earns the percent of the level the member
    // came with (this sale does not count toward its own percent).
    const tier = earlier === 0 ? null : await memberTier(tx, memberId, settings, soldAt, saleId);
    // «Игра»: while the flame burns, a later purchase earns extra percent (nothing before the game is launched).
    const flame = earlier === 0 ? 0 : await memberStreakBonus(tx, user.organizationId, memberId, soldAt, saleId);
    const rate = earlier === 0 ? settings.firstPurchaseEarnPercent : (tier?.percent ?? settings.earnPercent) + flame;
    const earned = welcome ? round2(settings.welcomeBonusPoints) : loyaltyEarnPoints(base, rate);
    if (earned > 0) {
      const delay = welcome ? settings.welcomeBonusDelayDays : 0;
      await tx.loyaltyPointsEntry.create({
        data: {
          organizationId: user.organizationId,
          memberId,
          type: T.EARN,
          points: earned,
          // Welcome bonus: from local midnight `delay` days on, for `welcomeBonusDays` days.
          expiresAt: welcome ? startOfZonedDay(soldAt, -(delay + settings.welcomeBonusDays)) : addMonths(soldAt, settings.pointsLifetimeMonths),
          availableAt: welcome && delay > 0 ? startOfZonedDay(soldAt, -delay) : null,
          saleId,
          ratePercent: welcome ? null : rate,
          reason: welcome ? "Бонус за первую покупку" : flame > 0 ? `В том числе за огонёк: +${flame} %` : null,
          ...actor,
          createdAt: soldAt,
        },
      });
    }
    // This sale may have lifted the member a level: remembered now, so the hold starts today.
    const before = (await tx.loyaltyMember.findUnique({ where: { id: memberId }, select: { tier: true } }))?.tier;
    const after = await memberTier(tx, memberId, settings, soldAt);
    const tierUp = after && before && after.tier !== before && after.tier !== LoyaltyTier.BASE && after.percent > loyaltyTierPercent(before as LoyaltyTier, settings)
      ? { tier: after.tier, percent: after.percent }
      : null;
    return { pointsRedeemed: redeem, pointsEarned: earned, tierUp };
  }

  // ── returns ───────────────────────────────────────────────────────────────
  // Cumulative, so several partial returns of one sale never drift by a тиын:
  // each return writes (what should have come back by now) − (what already did).

  async recordReturn(
    tx: Prisma.TransactionClient,
    input: {
      user: AuthenticatedUser;
      saleId: string;
      saleReturnId: string;
      memberId: string;
      saleLines: SaleLoyaltyLine[];
      // Quantities returned per product, this return included.
      returnedQtyByProduct: Map<string, number>;
      now: Date;
    },
  ): Promise<{ memberId: string; pointsRefunded: number; pointsReversed: number }> {
    const { user, saleId, saleReturnId, now } = input;
    const memberId = await this.finalMember(tx, input.memberId);
    const entries = await tx.loyaltyPointsEntry.findMany({ where: { saleId } });
    const previous = await tx.loyaltyPointsEntry.findMany({
      where: { saleReturn: { saleId }, type: { in: [T.REDEEM_REFUND, T.EARN_REVERSAL] } },
    });
    const sum = (rows: { points: Prisma.Decimal }[]) => rows.reduce((s, r) => s + r.points.toNumber(), 0);
    const redeemed = -sum(entries.filter((e) => e.type === T.REDEEM));
    const earned = sum(entries.filter((e) => e.type === T.EARN));
    if (redeemed <= 0 && earned <= 0) return { memberId, pointsRefunded: 0, pointsReversed: 0 };
    // A welcome bonus came for any own goods (marked-down ones too), so it goes back in
    // proportion to the own goods returned; a percent follows the lines that earned it.
    const welcomeEarn = entries.some((e) => e.type === T.EARN && e.ratePercent === null && e.reason === "Бонус за первую покупку");

    const byProduct = new Map<string, { qty: number; discount: number; earnBase: number }>();
    for (const l of input.saleLines) {
      const p = byProduct.get(l.productId) ?? { qty: 0, discount: 0, earnBase: 0 };
      p.qty += l.quantity;
      p.discount += l.loyaltyDiscount ?? 0;
      if (welcomeEarn ? !l.consignment : isPointsEarningLine({ ...l, unitPrice: 0 })) p.earnBase += l.subtotal;
      byProduct.set(l.productId, p);
    }
    let refundTarget = 0;
    let earnBaseReturned = 0;
    let earnBaseTotal = 0;
    for (const [productId, p] of byProduct) {
      const share = p.qty > 0 ? Math.min(1, (input.returnedQtyByProduct.get(productId) ?? 0) / p.qty) : 0;
      refundTarget += p.discount * share;
      earnBaseReturned += p.earnBase * share;
      earnBaseTotal += p.earnBase;
    }
    const alreadyRefunded = sum(previous.filter((e) => e.type === T.REDEEM_REFUND));
    const alreadyReversed = -sum(previous.filter((e) => e.type === T.EARN_REVERSAL));
    const refund = round2(Math.min(redeemed, round2(refundTarget)) - alreadyRefunded);
    const reverseTarget = earnBaseTotal > 0 ? floorToTiyn((earned * earnBaseReturned) / earnBaseTotal) : 0;
    const reverseWanted = round2(Math.min(earned, reverseTarget) - alreadyReversed);

    const settings = await this.getSettings(user.organizationId, tx);
    const position = await this.settle(tx, user.organizationId, memberId, now);
    const actor = { createdById: user.id, createdByName: user.fullName };
    if (refund > 0) {
      await tx.loyaltyPointsEntry.create({
        data: {
          organizationId: user.organizationId,
          memberId,
          type: T.REDEEM_REFUND,
          points: refund,
          expiresAt: addMonths(now, settings.pointsLifetimeMonths),
          saleId: null,
          saleReturnId,
          ...actor,
          createdAt: now,
        },
      });
    }
    // Points already spent elsewhere cannot be taken back; the balance never goes below zero.
    // A welcome bonus still waiting for its first day is taken back too.
    const reversible = round2(position.available + position.pending + Math.max(0, refund));
    const reverse = round2(Math.min(reverseWanted, reversible));
    if (reverse > 0) {
      await tx.loyaltyPointsEntry.create({
        data: {
          organizationId: user.organizationId,
          memberId,
          type: T.EARN_REVERSAL,
          points: -reverse,
          saleReturnId,
          reason: reverse < reverseWanted ? "Часть начисленных баллов уже потрачена" : null,
          ...actor,
          createdAt: now,
        },
      });
    }
    return { memberId, pointsRefunded: Math.max(0, refund), pointsReversed: reverse };
  }

  // ── manual correction ─────────────────────────────────────────────────────

  async adjust(user: AuthenticatedUser, memberId: string, dto: { points: number; reason: string }): Promise<number> {
    const reason = dto.reason.trim();
    if (reason.length < 5) throw new BadRequestException("Укажите причину корректировки (не короче 5 символов)");
    const points = round2(dto.points);
    if (points === 0 || Math.round(dto.points * 100) !== dto.points * 100) {
      throw new BadRequestException("Укажите число баллов, не ноль, не больше двух знаков после запятой");
    }
    const member = await this.prisma.loyaltyMember.findFirst({ where: { id: memberId, organizationId: user.organizationId } });
    if (!member) throw new NotFoundException("Клиент не найден");
    if (member.status === LoyaltyMemberStatus.MERGED) {
      throw new BadRequestException("Эта запись объединена с другой — корректируйте основную");
    }
    return this.prisma.$transaction(async (tx) => {
      const settings = await this.getSettings(user.organizationId, tx);
      const now = new Date();
      const before = await this.settle(tx, user.organizationId, memberId, now);
      if (points < 0 && -points > before.available + 1e-9) {
        throw new BadRequestException(`Нельзя списать больше, чем на счёте (${before.available})`);
      }
      await tx.loyaltyPointsEntry.create({
        data: {
          organizationId: user.organizationId,
          memberId,
          type: T.ADJUSTMENT,
          points,
          expiresAt: points > 0 ? addMonths(now, settings.pointsLifetimeMonths) : null,
          reason,
          createdById: user.id,
          createdByName: user.fullName,
          createdAt: now,
        },
      });
      const after = round2(before.available + points);
      await recordAudit(tx, {
        organizationId: user.organizationId,
        actorId: user.id,
        action: "loyaltyPoints.adjust",
        entityType: "LoyaltyMember",
        entityId: memberId,
        before: { balance: before.available },
        after: { balance: after, points },
        reason,
      });
      return after;
    });
  }

  // ── welcome bonus by hand ─────────────────────────────────────────────────
  // A customer registered at the till but bought goods that are not in the system,
  // so no check carried them and the welcome bonus never came. Exactly the bonus a
  // first purchase gives (same size, same wait, same lifetime), once, and only while
  // no purchase is on record; the next real purchase then earns like a later one.

  // Members merged into this one count as this one (their bonus moved here).
  private async withMerged(db: Db, organizationId: string, memberId: string): Promise<string[]> {
    const merged = await db.loyaltyMember.findMany({ where: { organizationId, mergedIntoId: memberId }, select: { id: true } });
    return [memberId, ...merged.map((m) => m.id)];
  }

  private async manualWelcomeGiven(db: Db, organizationId: string, memberId: string): Promise<boolean> {
    const ids = await this.withMerged(db, organizationId, memberId);
    const found = await db.loyaltyPointsEntry.findFirst({
      where: { organizationId, memberId: { in: ids }, type: T.EARN, saleId: null },
      select: { id: true },
    });
    return found !== null;
  }

  // The size of the bonus that can be given now, or null.
  async welcomeBonusAvailable(organizationId: string, memberId: string, db: Db = this.prisma): Promise<number | null> {
    const settings = await this.getSettings(organizationId, db);
    if (!settings.enabled || settings.welcomeBonusPoints <= 0) return null;
    const member = await db.loyaltyMember.findFirst({ where: { id: memberId, organizationId }, select: { status: true } });
    if (!member || member.status !== LoyaltyMemberStatus.ACTIVE) return null;
    const ids = await this.withMerged(db, organizationId, memberId);
    const sales = await db.sale.count({ where: { organizationId, loyaltyMemberId: { in: ids }, totalAmount: { gt: db.sale.fields.consignmentAmount } } });
    if (sales > 0) return null;
    if (await this.manualWelcomeGiven(db, organizationId, memberId)) return null;
    return round2(settings.welcomeBonusPoints);
  }

  async activateWelcomeBonus(user: AuthenticatedUser, memberId: string, approvalToken?: string): Promise<number> {
    // A manager / client manager gives it themselves; anyone else at the till needs a
    // senior cashier's PIN (a senior cashier approves themselves).
    const approver = LOYALTY_MANAGE_ROLES.includes(user.role)
      ? { id: user.id, fullName: user.fullName }
      : await resolveTillApproval(this.prisma, user, "WELCOME_BONUS", approvalToken);
    const member = await this.prisma.loyaltyMember.findFirst({ where: { id: memberId, organizationId: user.organizationId } });
    if (!member) throw new NotFoundException("Клиент не найден");
    return this.prisma.$transaction(async (tx) => {
      const now = new Date();
      // Locks the member row: a sale or a second click waits for this one.
      const before = await this.settle(tx, user.organizationId, memberId, now);
      const settings = await this.getSettings(user.organizationId, tx);
      if (!settings.enabled) throw new BadRequestException("Бонусная программа выключена");
      if (settings.welcomeBonusPoints <= 0) {
        throw new BadRequestException("Приветственный бонус не задан в настройках программы — начислять нечего");
      }
      const points = await this.welcomeBonusAvailable(user.organizationId, memberId, tx);
      if (points === null) {
        throw new BadRequestException(
          member.status !== LoyaltyMemberStatus.ACTIVE
            ? "Клиент не участвует в программе (нет согласия или запись объединена)"
            : "Приветственный бонус уже получен: у клиента есть покупка или бонус уже активирован",
        );
      }
      const delay = settings.welcomeBonusDelayDays;
      const reason = approver.id === user.id ? MANUAL_WELCOME_BONUS_REASON : `${MANUAL_WELCOME_BONUS_REASON} · подтвердил(а) ${approver.fullName}`;
      await tx.loyaltyPointsEntry.create({
        data: {
          organizationId: user.organizationId,
          memberId,
          type: T.EARN,
          points,
          expiresAt: startOfZonedDay(now, -(delay + settings.welcomeBonusDays)),
          availableAt: delay > 0 ? startOfZonedDay(now, -delay) : null,
          ratePercent: null,
          reason,
          createdById: user.id,
          createdByName: user.fullName,
          createdAt: now,
        },
      });
      await recordAudit(tx, {
        organizationId: user.organizationId,
        actorId: user.id,
        action: "loyaltyPoints.welcome",
        entityType: "LoyaltyMember",
        entityId: memberId,
        before: { balance: before.available },
        after: { points, approvedBy: approver.fullName },
        reason: MANUAL_WELCOME_BONUS_REASON,
      });
      return points;
    });
  }

  // The welcome bonus for many members at once (CRM → Клиенты): the ones named, or
  // — with `all` — the next page of the whole base after `afterId`. Each member goes
  // through the same rule as the single button; one who already has a purchase or a
  // bonus is skipped, not an error. The caller repeats until `nextAfterId` is null.
  async activateWelcomeBonusBulk(
    user: AuthenticatedUser,
    input: { memberIds?: string[]; all?: boolean; afterId?: string },
  ): Promise<{ given: number; skipped: number; points: number; nextAfterId: string | null }> {
    const settings = await this.getSettings(user.organizationId);
    if (!settings.enabled) throw new BadRequestException("Бонусная программа выключена");
    if (settings.welcomeBonusPoints <= 0) throw new BadRequestException("Приветственный бонус не задан в настройках программы — начислять нечего");
    const PAGE = 50;
    let ids: string[];
    let nextAfterId: string | null = null;
    if (input.all) {
      const page = await this.prisma.loyaltyMember.findMany({
        where: { organizationId: user.organizationId, status: LoyaltyMemberStatus.ACTIVE, ...(input.afterId ? { id: { gt: input.afterId } } : {}) },
        orderBy: { id: "asc" },
        take: PAGE,
        select: { id: true },
      });
      ids = page.map((m) => m.id);
      if (page.length === PAGE) nextAfterId = ids[ids.length - 1];
    } else {
      ids = [...new Set(input.memberIds ?? [])];
      if (ids.length === 0) throw new BadRequestException("Выберите клиентов");
      if (ids.length > PAGE) throw new BadRequestException(`Не больше ${PAGE} клиентов за один раз`);
    }
    let given = 0;
    let skipped = 0;
    for (const id of ids) {
      try {
        await this.activateWelcomeBonus(user, id);
        given += 1;
      } catch (err) {
        if (err instanceof BadRequestException || err instanceof NotFoundException) skipped += 1;
        else throw err;
      }
    }
    return { given, skipped, points: round2(settings.welcomeBonusPoints), nextAfterId };
  }

  // ── merge ─────────────────────────────────────────────────────────────────
  // The duplicate's live points move to the primary record lot by lot, keeping
  // each lot's own expiry date — a merge neither extends nor shortens them.

  async transferOnMerge(tx: Prisma.TransactionClient, user: AuthenticatedUser, duplicateId: string, primaryId: string): Promise<number> {
    const now = new Date();
    await this.settle(tx, user.organizationId, primaryId, now);
    const position = await this.settle(tx, user.organizationId, duplicateId, now);
    // Points still waiting for their first day move too, and keep waiting.
    const moving = round2(position.available + position.pending);
    if (moving <= 0) return 0;
    const actor = { createdById: user.id, createdByName: user.fullName, createdAt: now };
    await tx.loyaltyPointsEntry.create({
      data: { organizationId: user.organizationId, memberId: duplicateId, type: T.MERGE_OUT, points: -moving, reason: "Объединение записей", ...actor },
    });
    await tx.loyaltyPointsEntry.createMany({
      data: position.liveLots.map((lot) => ({
        organizationId: user.organizationId,
        memberId: primaryId,
        type: T.MERGE_IN,
        points: lot.remaining,
        expiresAt: lot.expiresAt,
        availableAt: lot.availableAt && lot.availableAt > now ? lot.availableAt : null,
        reason: "Объединение записей",
        ...actor,
      })),
    });
    return moving;
  }

  // ── summary ───────────────────────────────────────────────────────────────

  async summary(organizationId: string, from: Date, to: Date): Promise<LoyaltySummaryDto> {
    const rows = await this.prisma.loyaltyPointsEntry.findMany({
      where: { organizationId },
      select: { id: true, memberId: true, type: true, points: true, expiresAt: true, availableAt: true, createdAt: true },
    });
    const byMember = new Map<string, PointsRow[]>();
    let earned = 0;
    let redeemed = 0;
    let expired = 0;
    for (const r of rows) {
      const points = r.points.toNumber();
      const list = byMember.get(r.memberId) ?? [];
      list.push({ ...r, points });
      byMember.set(r.memberId, list);
      if (r.createdAt < from || r.createdAt > to) continue;
      if (r.type === T.EARN) earned += points;
      if (r.type === T.EARN_REVERSAL) earned += points;
      if (r.type === T.REDEEM) redeemed -= points;
      if (r.type === T.REDEEM_REFUND) redeemed -= points;
      if (r.type === T.EXPIRE) expired -= points;
    }
    const now = new Date();
    let outstanding = 0;
    let holders = 0;
    for (const list of byMember.values()) {
      const position = pointsPosition(list, now);
      // What expired but was never written off is gone all the same.
      // A welcome bonus waiting for its first day is held all the same.
      outstanding += position.available + position.pending;
      if (position.available + position.pending > 0) holders += 1;
      // Expired but not yet written off (it is, the next time the member is touched).
      if (position.dueToExpire > 0 && to >= now) expired += position.dueToExpire;
    }
    return {
      pointsOutstanding: round2(outstanding),
      membersWithPoints: holders,
      pointsEarned: round2(earned),
      pointsRedeemed: round2(redeemed),
      pointsExpired: round2(expired),
    };
  }

  // ── helpers ───────────────────────────────────────────────────────────────

  private async rows(db: Db, memberId: string): Promise<PointsRow[]> {
    const rows = await db.loyaltyPointsEntry.findMany({
      where: { memberId },
      select: { id: true, type: true, points: true, expiresAt: true, availableAt: true, createdAt: true },
    });
    return rows.map((r) => ({ ...r, points: r.points.toNumber() }));
  }

  // A return against a sale whose member was later merged credits the record it was merged into.
  private async finalMember(db: Db, memberId: string): Promise<string> {
    let id = memberId;
    for (let hop = 0; hop < MAX_MERGE_HOPS; hop += 1) {
      const m = await db.loyaltyMember.findUnique({ where: { id }, select: { mergedIntoId: true } });
      if (!m?.mergedIntoId) return id;
      id = m.mergedIntoId;
    }
    return id;
  }
}
