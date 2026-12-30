import { BadRequestException, Injectable, Logger } from "@nestjs/common";
import { Cron } from "@nestjs/schedule";
import {
  COMEBACK_RULES,
  CrmComebackDto,
  CrmComebackPersonDto,
  CrmComebackReach,
  LoyaltyComebackKind,
  LoyaltyMemberStatus,
  LoyaltyPointsEntryType,
} from "@bakery-os/shared";
import { recordAudit } from "../audit/audit";
import { AuthenticatedUser } from "../auth/auth.types";
import { ownAmount } from "../common/own-sales";
import { startOfZonedDay } from "../common/zoned-day";
import { buyerActivity, foldMerged, marketingChannels, mergeResolver } from "../loyalty/buyer-activity";
import { CustomerBotService } from "../loyalty/customer-bot.service";
import { LoyaltyPointsService } from "../loyalty/loyalty-points.service";
import { PrismaService } from "../prisma/prisma.service";
import { comebackKind, comebackText, DAY } from "./rhythm";

const HISTORY_DAYS = 3 * 365;
const HOUR = 3_600_000;
// Somebody from the bakery wrote to them lately: no automatic message on top.
const STAFF_CONTACT_DAYS = 14;
const MAILING_REST_DAYS = 3;
const SENT_SHOWN = 100;
const SENDER = "Бонусная программа";

type Candidate = CrmComebackPersonDto & { lastAt: Date; ids: string[]; rings: boolean };

// «Возврат клиентов»: one automatic message to a customer who stopped coming.
// Off until the owner switches it on; the rules are COMEBACK_RULES.
@Injectable()
export class ComebackService {
  private readonly logger = new Logger(ComebackService.name);
  private running = new Set<string>();

  constructor(
    private prisma: PrismaService,
    private points: LoyaltyPointsService,
    private bot: CustomerBotService,
  ) {}

  // ── who ───────────────────────────────────────────────────────────────────

  private async candidates(organizationId: string, now: Date): Promise<Candidate[]> {
    const today = startOfZonedDay(now).getTime();
    const [members, agreed, activity, written, contacts, app, phones, mailed] = await Promise.all([
      this.prisma.loyaltyMember.findMany({ where: { organizationId }, select: { id: true, name: true, phone: true, status: true, mergedIntoId: true } }),
      marketingChannels(this.prisma, organizationId),
      buyerActivity(this.prisma, organizationId, "member", { since: new Date(today - HISTORY_DAYS * DAY), now }),
      this.prisma.loyaltyComeback.findMany({ where: { organizationId, sentAt: { gt: new Date(now.getTime() - COMEBACK_RULES.giveUpDays * DAY) } }, select: { memberId: true, sentAt: true } }),
      this.prisma.crmContact.findMany({ where: { organizationId, memberId: { not: null }, at: { gte: new Date(today - STAFF_CONTACT_DAYS * DAY) } }, select: { memberId: true } }),
      this.prisma.clubLoginRequest.findMany({ where: { organizationId, status: "USED", memberId: { not: null } }, select: { memberId: true }, distinct: ["memberId"] }),
      this.prisma.clubPushSubscription.findMany({ where: { organizationId }, select: { memberId: true }, distinct: ["memberId"] }),
      this.prisma.loyaltyMailingRecipient.findMany({ where: { mailing: { organizationId, createdAt: { gt: new Date(now.getTime() - MAILING_REST_DAYS * DAY) } } }, select: { memberId: true } }),
    ]);
    const byId = new Map(members.map((m) => [m.id, m]));
    const finalId = mergeResolver(byId);
    const idsOf = new Map<string, string[]>();
    for (const m of members) idsOf.set(finalId(m.id), [...(idsOf.get(finalId(m.id)) ?? []), m.id]);
    const lastWritten = new Map<string, number>();
    for (const w of written) lastWritten.set(finalId(w.memberId), Math.max(lastWritten.get(finalId(w.memberId)) ?? 0, w.sentAt.getTime()));
    // A holiday card to everybody counts too: not two messages in a row.
    const byStaff = new Set([...contacts, ...mailed].map((c) => finalId(c.memberId as string)));

    const gone = [...foldMerged(activity, finalId)].filter(([id, a]) => {
      const sent = lastWritten.get(id);
      return (
        byId.get(id)?.status === LoyaltyMemberStatus.ACTIVE &&
        agreed.has(id) &&
        !byStaff.has(id) &&
        // Once per absence, and never more often than the repeat limit.
        !(sent && (sent > now.getTime() - COMEBACK_RULES.repeatDays * DAY || sent > a.lastAt.getTime())) &&
        // Any balance will do here: only whether a message is due at all.
        comebackKind(a.days, today, 0) !== null
      );
    });
    const ids = gone.map(([id]) => id);
    const inApp = new Set(app.map((r) => r.memberId as string));
    const withPhone = new Set(phones.map((r) => r.memberId));
    const [positions, telegram] = await Promise.all([this.points.positions(organizationId, ids), this.bot.isEnabled() ? this.bot.reachableIds(ids) : new Set<string>()]);

    const out: Candidate[] = [];
    for (const [id, a] of gone) {
      const rings = withPhone.has(id) || telegram.has(id);
      if (!rings && !inApp.has(id)) continue; // nowhere to write: no gift nobody would hear of
      const p = positions.get(id);
      const points = (p?.available ?? 0) + (p?.pending ?? 0);
      const m = byId.get(id)!;
      out.push({
        memberId: id,
        name: m.name,
        phone: m.phone,
        kind: comebackKind(a.days, today, points)!,
        daysSinceLastVisit: Math.round((today - a.days[a.days.length - 1]) / DAY),
        visits: a.days.length,
        points,
        lastAt: a.lastAt,
        ids: idsOf.get(id) ?? [id],
        rings,
      });
    }
    // Regular buyers first, then the freshest absence: the likeliest to return.
    const rank = (c: Candidate) => (c.kind === LoyaltyComebackKind.ONCE ? 1 : 0);
    return out.sort((x, y) => rank(x) - rank(y) || x.daysSinceLastVisit - y.daysSinceLastVisit || y.visits - x.visits || x.memberId.localeCompare(y.memberId));
  }

  // What became of each message. Only the app knows whether it was opened; Telegram never says.
  private async reach(organizationId: string): Promise<(comebackId: string) => CrmComebackReach> {
    const [chat, telegram] = await Promise.all([
      this.prisma.clubChatMessage.findMany({ where: { organizationId, noticeKey: { startsWith: "comeback:" } }, select: { noticeKey: true, readAt: true } }),
      this.prisma.loyaltyMessageLog.findMany({ where: { organizationId, key: { startsWith: "comeback:" } }, select: { key: true } }),
    ]);
    const opened = new Map(chat.map((m) => [m.noticeKey, m.readAt !== null]));
    const handedOver = new Set(telegram.map((m) => m.key));
    return (id) => {
      const key = `comeback:${id}`;
      if (opened.get(key)) return "READ";
      if (handedOver.has(key)) return "TELEGRAM";
      return opened.has(key) ? "UNREAD" : "NONE";
    };
  }

  private sentToday(organizationId: string, now: Date) {
    return this.prisma.loyaltyComeback.count({ where: { organizationId, sentAt: { gte: startOfZonedDay(now) } } });
  }

  // ── the screen ────────────────────────────────────────────────────────────

  async overview(organizationId: string, now = new Date()): Promise<CrmComebackDto> {
    const [row, settings, waiting, sentToday, sent] = await Promise.all([
      this.prisma.loyaltySettings.findUnique({ where: { organizationId }, select: { comebackEnabled: true } }),
      this.points.getSettings(organizationId),
      this.candidates(organizationId, now),
      this.sentToday(organizationId, now),
      this.prisma.loyaltyComeback.findMany({ where: { organizationId }, include: { member: { select: { name: true, phone: true } } }, orderBy: { sentAt: "desc" } }),
    ]);
    // Purchases after a message, counted within the return window.
    const members = await this.prisma.loyaltyMember.findMany({ where: { organizationId }, select: { id: true, mergedIntoId: true } });
    const finalId = mergeResolver(new Map(members.map((m) => [m.id, m])));
    const sales = sent.length
      ? await this.prisma.sale.findMany({
          where: { organizationId, loyaltyMemberId: { not: null }, soldAt: { gt: sent[sent.length - 1].sentAt } },
          select: { loyaltyMemberId: true, soldAt: true, totalAmount: true, consignmentAmount: true, returns: { select: { totalAmount: true, consignmentAmount: true } } },
          orderBy: { soldAt: "asc" },
        })
      : [];
    const byBuyer = new Map<string, typeof sales>();
    for (const s of sales) {
      if (ownAmount(s) <= 0) continue;
      const id = finalId(s.loyaltyMemberId as string);
      byBuyer.set(id, [...(byBuyer.get(id) ?? []), s]);
    }
    const stats = { sent: sent.length, giftPoints: 0, returned: 0, revenue: 0 };
    const reachOf = await this.reach(organizationId);
    const reach: CrmComebackDto["reach"] = { READ: 0, UNREAD: 0, TELEGRAM: 0, NONE: 0 };
    const history = sent.map((c) => {
      const back = (byBuyer.get(finalId(c.memberId)) ?? []).filter((s) => s.soldAt > c.sentAt && s.soldAt.getTime() <= c.sentAt.getTime() + COMEBACK_RULES.returnDays * DAY);
      stats.giftPoints += c.giftPoints.toNumber();
      if (back.length) stats.returned += 1;
      const became = reachOf(c.id);
      reach[became] += 1;
      for (const s of back) stats.revenue += ownAmount(s) - s.returns.reduce((sum, r) => sum + ownAmount(r), 0);
      return {
        id: c.id,
        memberId: c.memberId,
        name: c.member.name,
        phone: c.member.phone,
        kind: c.kind as LoyaltyComebackKind,
        sentAt: c.sentAt.toISOString(),
        returnedAt: back[0]?.soldAt.toISOString() ?? null,
        reach: became,
      };
    });
    stats.revenue = Math.round(stats.revenue * 100) / 100;

    const totals = { [LoyaltyComebackKind.GIFT]: 0, [LoyaltyComebackKind.POINTS]: 0, [LoyaltyComebackKind.ONCE]: 0 };
    for (const c of waiting) totals[c.kind] += 1;
    const sample = (kind: LoyaltyComebackKind) => comebackText(kind, { name: "Динара", points: 1240, redeemPercent: settings.maxRedeemPercent });
    return {
      enabled: row?.comebackEnabled ?? false,
      waiting: waiting.map(({ memberId, name, phone, kind, daysSinceLastVisit, visits, points }) => ({ memberId, name, phone, kind, daysSinceLastVisit, visits, points })),
      totals,
      silent: waiting.filter((c) => !c.rings).length,
      samples: { [LoyaltyComebackKind.GIFT]: sample(LoyaltyComebackKind.GIFT), [LoyaltyComebackKind.POINTS]: sample(LoyaltyComebackKind.POINTS), [LoyaltyComebackKind.ONCE]: sample(LoyaltyComebackKind.ONCE) },
      sentToday,
      stats,
      reach,
      sent: history.slice(0, SENT_SHOWN),
    };
  }

  async setEnabled(user: AuthenticatedUser, enabled: boolean): Promise<{ enabled: boolean }> {
    const { organizationId } = user;
    if (enabled && !(await this.points.getSettings(organizationId)).enabled) throw new BadRequestException("Сначала включите бонусную программу");
    await this.prisma.$transaction(async (tx) => {
      const before = await tx.loyaltySettings.findUnique({ where: { organizationId }, select: { comebackEnabled: true } });
      await tx.loyaltySettings.upsert({ where: { organizationId }, create: { organizationId, comebackEnabled: enabled, updatedById: user.id }, update: { comebackEnabled: enabled, updatedById: user.id } });
      await recordAudit(tx, {
        organizationId,
        actorId: user.id,
        action: "loyaltyComeback.switch",
        entityType: "LoyaltySettings",
        entityId: organizationId,
        before: { enabled: before?.comebackEnabled ?? false },
        after: { enabled },
      });
    });
    return { enabled };
  }

  // ── sending ───────────────────────────────────────────────────────────────

  // Every hour of the sending window (UTC+5): the free server may sleep through
  // some of them, and the daily limit makes a repeat harmless.
  @Cron("30 * * * *")
  async scheduled() {
    const rows = await this.prisma.loyaltySettings.findMany({ where: { enabled: true, comebackEnabled: true }, select: { organizationId: true } });
    for (const { organizationId } of rows) await this.runSafely(organizationId);
  }

  // Also right after the owner switches it on: nobody should wait for the next half hour wondering.
  async runSafely(organizationId: string): Promise<void> {
    await this.run(organizationId).catch((err) => this.logger.error("Comeback run failed", err instanceof Error ? err.stack : String(err)));
  }

  async run(organizationId: string, now = new Date()): Promise<number> {
    const hour = (now.getTime() - startOfZonedDay(now).getTime()) / HOUR;
    if (hour < COMEBACK_RULES.fromHour || hour >= COMEBACK_RULES.toHour || this.running.has(organizationId)) return 0;
    this.running.add(organizationId);
    try {
      const org = await this.prisma.organization.findUnique({ where: { id: organizationId }, select: { demoParentId: true } });
      const left = COMEBACK_RULES.dailyLimit - (await this.sentToday(organizationId, now));
      if (!org || org.demoParentId || left <= 0) return 0;
      const { maxRedeemPercent } = await this.points.getSettings(organizationId);
      let sent = 0;
      for (const c of (await this.candidates(organizationId, now)).slice(0, left)) {
        const message = await this.record(organizationId, c, maxRedeemPercent, now);
        if (message === "off") break;
        if (!message) continue;
        await this.bot.notifyComeback(c.memberId, message.text, `comeback:${message.id}`);
        sent += 1;
      }
      if (sent) this.logger.log(`Comeback messages sent: ${sent}`);
      return sent;
    } finally {
      this.running.delete(organizationId);
    }
  }

  // The gift and the record of the message commit together, under the member's
  // lock, after checking again that nothing changed since the list was made.
  private record(organizationId: string, c: Candidate, redeemPercent: number, now: Date): Promise<{ id: string; text: string } | "off" | null> {
    return this.prisma.$transaction(async (tx) => {
      const position = await this.points.settle(tx, organizationId, c.memberId, now);
      const settings = await tx.loyaltySettings.findUnique({ where: { organizationId }, select: { enabled: true, comebackEnabled: true } });
      if (!settings?.enabled || !settings.comebackEnabled) return "off";
      const [member, bought, written] = await Promise.all([
        tx.loyaltyMember.findUnique({ where: { id: c.memberId }, select: { status: true } }),
        tx.sale.count({ where: { organizationId, loyaltyMemberId: { in: c.ids }, soldAt: { gt: c.lastAt } } }),
        tx.loyaltyComeback.count({ where: { memberId: { in: c.ids }, sentAt: { gt: new Date(now.getTime() - COMEBACK_RULES.repeatDays * DAY) } } }),
      ]);
      if (member?.status !== LoyaltyMemberStatus.ACTIVE || bought > 0 || written > 0) return null;
      const points = position.available + position.pending;
      const kind = c.kind === LoyaltyComebackKind.ONCE ? c.kind : points < COMEBACK_RULES.giftPoints ? LoyaltyComebackKind.GIFT : LoyaltyComebackKind.POINTS;
      const giftPoints = kind === LoyaltyComebackKind.GIFT ? COMEBACK_RULES.giftPoints : 0;
      const text = comebackText(kind, { name: c.name, points, redeemPercent });
      if (giftPoints > 0) {
        await tx.loyaltyPointsEntry.create({
          data: {
            organizationId,
            memberId: c.memberId,
            type: LoyaltyPointsEntryType.GIFT,
            points: giftPoints,
            // To the end of the last of the promised days.
            expiresAt: new Date(startOfZonedDay(now).getTime() + (COMEBACK_RULES.giftDays + 1) * DAY),
            reason: "Давно не был — приглашение вернуться",
            createdByName: SENDER,
            createdAt: now,
          },
        });
      }
      const row = await tx.loyaltyComeback.create({ data: { organizationId, memberId: c.memberId, kind, giftPoints, text, lastPurchaseAt: c.lastAt, sentAt: now } });
      return { id: row.id, text };
    });
  }
}
