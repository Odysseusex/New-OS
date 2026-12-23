import { loyaltyRegistrations } from "./loyalty-registrations";
import { BadRequestException, forwardRef, Inject, Injectable } from "@nestjs/common";
import { DEFAULT_LOYALTY_CHURN_SETTINGS, LoyaltyAnalyticsDto, LoyaltyChurnSettings, LoyaltyMemberStatus, LoyaltySegment } from "@bakery-os/shared";
import { ownAmount } from "../common/own-sales";
import { startOfZonedDay } from "../common/zoned-day";
import { PrismaService } from "../prisma/prisma.service";
import { AnalyticsMember, computeLoyaltyAnalytics, rfmGroups, RFM_WINDOW_DAYS } from "./analytics";
import { BuyerActivity, buyerActivity, foldMerged, mergeResolver } from "./buyer-activity";
import { CustomerBotService } from "./customer-bot.service";
import { WhatsAppService } from "./whatsapp.service";

const REPORTING_TIME_ZONE = "Asia/Almaty";
const dateKeyFormat = new Intl.DateTimeFormat("en-CA", { timeZone: REPORTING_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" });

export interface PurchaseGroups {
  available: boolean;
  of: Map<string, LoyaltySegment>;
}

export const rfmFrom = (now: Date) => new Date(now.getTime() - RFM_WINDOW_DAYS * 86_400_000);

// `activity` read with `recentFrom: rfmFrom(now)` and merged records folded in.
export function purchaseGroups(activity: Map<string, BuyerActivity>, members: Map<string, { status: string }>): PurchaseGroups {
  const scored = [...activity].flatMap(([id, a]) => {
    const status = members.get(id)?.status;
    return a.recent && status && status !== LoyaltyMemberStatus.MERGED ? [{ id, ...a.recent }] : [];
  });
  return rfmGroups(scored);
}

// Reads sales with an attached member and hands them to the pure calculation.
// Revenue here is ours only (consignment goods and returns taken off), like every
// other analytics figure in the app.
@Injectable()
export class LoyaltyAnalyticsService {
  constructor(
    private prisma: PrismaService,
    // The bot writes notices into the app chat, and the chat reads these groups: a
    // loop of files, so both ends name each other lazily.
    @Inject(forwardRef(() => CustomerBotService)) private customerBot?: CustomerBotService,
    private whatsapp?: WhatsAppService,
  ) {}

  registrations(organizationId: string, from: Date, to: Date) {
    return loyaltyRegistrations(this.prisma, organizationId, from, to);
  }

  // The purchase groups alone (CRM, mass messages) — the same rule as the analytics
  // screen, from sums the database adds up.
  async groups(organizationId: string, now: Date): Promise<PurchaseGroups> {
    const [members, activity] = await Promise.all([
      this.prisma.loyaltyMember.findMany({ where: { organizationId }, select: { id: true, status: true, mergedIntoId: true } }),
      buyerActivity(this.prisma, organizationId, "member", { since: startOfZonedDay(now, RFM_WINDOW_DAYS), now, recentFrom: rfmFrom(now) }),
    ]);
    const byId = new Map(members.map((m) => [m.id, m]));
    return purchaseGroups(foldMerged(activity, mergeResolver(byId)), byId);
  }

  async analytics(organizationId: string, from: Date, to: Date, churn: Partial<LoyaltyChurnSettings>): Promise<LoyaltyAnalyticsDto> {
    if (!(from < to)) throw new BadRequestException("Неверный период");
    const settings = { ...DEFAULT_LOYALTY_CHURN_SETTINGS, ...Object.fromEntries(Object.entries(churn).filter(([, v]) => v !== undefined)) } as LoyaltyChurnSettings;
    for (const value of Object.values(settings)) {
      if (!Number.isInteger(value) || value < 1 || value > 730) throw new BadRequestException("Параметры радара — целые числа от 1 до 730");
    }
    // History far enough back for the year of RFM, the radar window and six monthly cohorts.
    const historyFrom = new Date(Math.min(from.getTime(), to.getTime() - Math.max(RFM_WINDOW_DAYS, settings.windowDays, 190) * 86_400_000));

    const [memberRows, memberSales, anonymousSales] = await Promise.all([
      this.prisma.loyaltyMember.findMany({
        where: { organizationId },
        select: { id: true, phone: true, name: true, status: true, mergedIntoId: true },
      }),
      this.prisma.sale.findMany({
        where: { organizationId, loyaltyMemberId: { not: null }, soldAt: { gte: historyFrom, lte: to } },
        select: {
          loyaltyMemberId: true,
          soldAt: true,
          totalAmount: true,
          consignmentAmount: true,
          returns: { select: { totalAmount: true, consignmentAmount: true } },
        },
      }),
      // Anonymous retail: no member and no wholesale customer.
      this.prisma.sale.findMany({
        where: { organizationId, loyaltyMemberId: null, customerId: null, soldAt: { gte: from, lte: to } },
        select: { totalAmount: true, consignmentAmount: true, returns: { select: { totalAmount: true, consignmentAmount: true } } },
      }),
    ]);

    // A merged duplicate's sales count for the record it was merged into.
    const byId = new Map(memberRows.map((m) => [m.id, m]));
    const finalId = mergeResolver(byId);
    const reachable = this.customerBot?.isEnabled() ? await this.customerBot.reachableIds(memberRows.map((m) => m.id)) : new Set<string>();
    const whatsappReachable = this.whatsapp?.isEnabled() ? await this.whatsapp.reachableIds(memberRows.map((m) => m.id)) : new Set<string>();
    const members = new Map<string, AnalyticsMember>(
      memberRows
        .filter((m) => m.status !== LoyaltyMemberStatus.MERGED)
        .map((m) => [
          m.id,
          { id: m.id, phone: m.phone, name: m.name, contactable: m.status === LoyaltyMemberStatus.ACTIVE, telegramReachable: reachable.has(m.id), whatsappReachable: whatsappReachable.has(m.id) },
        ]),
    );

    const net = (sale: { totalAmount: { toNumber(): number }; consignmentAmount: { toNumber(): number }; returns: { totalAmount: { toNumber(): number }; consignmentAmount: { toNumber(): number } }[] }) =>
      ownAmount(sale) - sale.returns.reduce((s, r) => s + ownAmount(r), 0);

    // A basket made only of consignment goods is not one of our sales.
    const visits = memberSales
      .filter((s) => ownAmount(s) > 0)
      .map((s) => ({ memberId: finalId(s.loyaltyMemberId as string), at: s.soldAt, amount: net(s) }));
    const anonymousOwn = anonymousSales.filter((s) => ownAmount(s) > 0);

    return computeLoyaltyAnalytics({
      from,
      to,
      visits,
      members,
      anonymous: { visits: anonymousOwn.length, revenue: anonymousOwn.reduce((s, sale) => s + net(sale), 0) },
      churn: settings,
      dateKey: (d) => dateKeyFormat.format(d),
    });
  }
}
