import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import {
  CreateCrmContactRequestDto,
  CrmChannelsDto,
  CrmContactChannel,
  CrmContactDto,
  CrmContactOutcome,
  CrmContactReason,
  CrmMemberListDto,
  CrmMemberProfileDto,
  CrmMemberRowDto,
  CrmOrderStage,
  CrmTimelineItemDto,
  CrmTodayCardDto,
  CrmTodayDto,
  COMEBACK_RULES,
  CRM_CONTACT_CHANNEL_LABELS_RU,
  CRM_CONTACT_OUTCOME_LABELS_RU,
  CRM_ORDER_STAGE_LABELS_RU,
  LOYALTY_POINTS_ENTRY_TYPE_LABELS_RU,
  MANUAL_WELCOME_BONUS_REASON,
  LoyaltyConsentChannel,
  LoyaltyConsentPurpose,
  LoyaltyMemberStatus,
  LoyaltySegment,
  LoyaltyTier,
  loyaltyTierBySpend,
  resolveLoyaltyTier,
} from "@bakery-os/shared";
import { AuthenticatedUser } from "../auth/auth.types";
import { ownAmount } from "../common/own-sales";
import { startOfZonedDay } from "../common/zoned-day";
import { PrismaService } from "../prisma/prisma.service";
import { nextBirthday } from "../loyalty/birthdays";
import { CustomerBotService } from "../loyalty/customer-bot.service";
import { boughtProducts, buyerActivity, foldMerged, marketingChannels, mergeResolver } from "../loyalty/buyer-activity";
import { LoyaltyAnalyticsService, purchaseGroups, rfmFrom } from "../loyalty/loyalty-analytics.service";
import { LoyaltyPointsService } from "../loyalty/loyalty-points.service";
import { consentState, LoyaltyService, memberSearchWhere } from "../loyalty/loyalty.service";
import { toOrderDto, ORDER_INCLUDE } from "./crm-orders.service";
import { contactCooldownDays, DAY, dueLimit, isNewcomer, retailVerdict, rhythmPosition, suggestedText, usualProducts, wholesaleVerdict } from "./rhythm";

const dayKey = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Almaty", year: "numeric", month: "2-digit", day: "2-digit" });
const RETAIL_HISTORY_DAYS = 365;
const WHOLESALE_HISTORY_DAYS = 180;
const RETURN_WINDOW_DAYS = 7;
// Points burning within this many days are named in the suggested message.
const EXPIRY_MENTION_DAYS = 30;
const COLUMN_LIMIT = 60;
const BIRTHDAY_AHEAD_DAYS = 7;
const LIST_LIMIT = 300;
// A welcome is sent once: any quiet spell longer than the newcomer window
// keeps the card from coming back (contacts are read 60 days back).
const NEWCOMER_COOLDOWN_DAYS = 30;

type Money = { toNumber(): number };
const netOf = (s: { totalAmount: Money; consignmentAmount: Money; returns: { totalAmount: Money; consignmentAmount: Money }[] }) =>
  ownAmount(s) - s.returns.reduce((sum, r) => sum + ownAmount(r), 0);
const round2 = (v: number) => Math.round(v * 100) / 100;
const SAME_FAMILY: Record<CrmContactReason, CrmContactReason[]> = {
  [CrmContactReason.DUE]: [CrmContactReason.DUE, CrmContactReason.LAPSED, CrmContactReason.OTHER, CrmContactReason.ORDER],
  [CrmContactReason.LAPSED]: [CrmContactReason.DUE, CrmContactReason.LAPSED, CrmContactReason.OTHER, CrmContactReason.ORDER],
  [CrmContactReason.BIRTHDAY]: [CrmContactReason.BIRTHDAY, CrmContactReason.ORDER],
  [CrmContactReason.WHOLESALE]: [CrmContactReason.WHOLESALE, CrmContactReason.OTHER, CrmContactReason.ORDER],
  [CrmContactReason.NEW]: [CrmContactReason.NEW, CrmContactReason.DUE, CrmContactReason.OTHER, CrmContactReason.ORDER],
  [CrmContactReason.ORDER]: [CrmContactReason.ORDER],
  [CrmContactReason.OTHER]: [CrmContactReason.OTHER],
};

@Injectable()
export class CrmService {
  constructor(
    private prisma: PrismaService,
    private loyalty: LoyaltyService,
    private points: LoyaltyPointsService,
    private analytics: LoyaltyAnalyticsService,
    private customerBot?: CustomerBotService,
  ) {}

  // ── shared reads ────────────────────────────────────────────────────────

  private async organization(organizationId: string) {
    const org = await this.prisma.organization.findUnique({ where: { id: organizationId }, select: { name: true, demoParentId: true } });
    if (!org) throw new NotFoundException("Организация не найдена");
    return { brand: org.name, isDemo: org.demoParentId !== null };
  }

  private async members(organizationId: string) {
    const rows = await this.prisma.loyaltyMember.findMany({
      where: { organizationId },
      select: {
        id: true,
        phone: true,
        name: true,
        status: true,
        mergedIntoId: true,
        createdAt: true,
        tier: true,
        tierHeldUntil: true,
      },
    });
    const byId = new Map(rows.map((m) => [m.id, m]));
    const finalId = mergeResolver(byId);
    return { rows, byId, finalId };
  }

  private async telegramReachable(memberIds: string[]): Promise<Set<string>> {
    return this.customerBot?.isEnabled() ? this.customerBot.reachableIds(memberIds) : new Set();
  }

  // Signed in to the customer app (a collected session): the chat reaches them.
  private async appReachable(memberIds: string[]): Promise<Set<string>> {
    if (memberIds.length === 0) return new Set();
    const rows = await this.prisma.clubLoginRequest.findMany({
      where: { status: "USED", memberId: { in: memberIds } },
      select: { memberId: true },
      distinct: ["memberId"],
    });
    return new Set(rows.map((r) => r.memberId as string));
  }

  private channels(isDemo: boolean, whatsapp: boolean, telegram: boolean, app: boolean): CrmChannelsDto {
    // A sandbox customer's number is invented and may be somebody real's.
    if (isDemo) return { whatsapp: false, telegram: false, call: false, app };
    return { whatsapp, telegram, call: true, app };
  }

  // ── «Сегодня» ───────────────────────────────────────────────────────────

  async today(organizationId: string, now = new Date()): Promise<CrmTodayDto> {
    const today = startOfZonedDay(now).getTime();
    const retailSince = new Date(today - RETAIL_HISTORY_DAYS * DAY);
    const wholesaleSince = new Date(today - WHOLESALE_HISTORY_DAYS * DAY);
    const [org, universe, agreed, activity, contacts, family, customers, customerActivity, orders, comebacks] = await Promise.all([
      this.organization(organizationId),
      this.members(organizationId),
      marketingChannels(this.prisma, organizationId),
      buyerActivity(this.prisma, organizationId, "member", { since: retailSince, now, recentFrom: rfmFrom(now) }),
      this.prisma.crmContact.findMany({ where: { organizationId, at: { gte: new Date(today - 60 * DAY) } }, orderBy: { at: "desc" } }),
      this.prisma.loyaltyFamilyMember.findMany({ where: { organizationId, archivedAt: null } }),
      this.prisma.customer.findMany({ where: { organizationId, isActive: true }, select: { id: true, name: true, phone: true } }),
      buyerActivity(this.prisma, organizationId, "customer", { since: wholesaleSince, now }),
      this.prisma.crmOrder.findMany({
        where: { organizationId, stage: { notIn: [CrmOrderStage.DONE, CrmOrderStage.CANCELLED] }, dueAt: { lt: new Date(today + 2 * DAY) } },
        orderBy: { dueAt: "asc" },
        take: 10,
      }),
      this.prisma.loyaltyComeback.findMany({ where: { organizationId, sentAt: { gte: new Date(today - COMEBACK_RULES.returnDays * DAY) } }, select: { memberId: true } }),
    ]);
    const { byId, finalId } = universe;
    // Member → what they bought in the year; the groups come from the same figures.
    const bought = foldMerged(activity, finalId);
    const segments = purchaseGroups(bought, byId);

    const contactable = (id: string) => byId.get(id)?.status === LoyaltyMemberStatus.ACTIVE && agreed.has(id);
    // Written to automatically («Возврат клиентов»): not asked for a second message by hand.
    const writtenTo = new Set(comebacks.map((c) => finalId(c.memberId)));
    const contactsOf = new Map<string, typeof contacts>();
    for (const c of contacts) {
      const key = c.memberId ? `m:${finalId(c.memberId)}` : c.customerId ? `c:${c.customerId}` : null;
      if (!key) continue;
      contactsOf.set(key, [...(contactsOf.get(key) ?? []), c]);
    }
    // Today → the card is done; within the cooldown → hidden; else → shown.
    const contactStatus = (key: string, reason: CrmContactReason, cooldownDays: number) => {
      const relevant = (contactsOf.get(key) ?? []).filter((c) => SAME_FAMILY[reason].includes(c.reason as CrmContactReason));
      const latest = relevant[0];
      if (!latest) return { state: "open" as const };
      if (latest.at.getTime() >= today) return { state: "done" as const, contact: latest };
      if (latest.at.getTime() >= today - cooldownDays * DAY) return { state: "hidden" as const };
      return { state: "open" as const };
    };

    type Draft = Omit<CrmTodayCardDto, "usual" | "pointsBalance" | "suggestedText" | "channels">;
    const drafts: Draft[] = [];
    const newcomerCandidates: { memberId: string; lastAt: Date; p: ReturnType<typeof rhythmPosition> }[] = [];
    const doneContact = new Map<string, (typeof contacts)[number]>();

    for (const [memberId, { days, lastAt }] of bought) {
      if (!contactable(memberId) || writtenTo.has(memberId)) continue;
      const p = rhythmPosition(days, today);
      if (isNewcomer(p)) {
        newcomerCandidates.push({ memberId, lastAt, p });
        continue;
      }
      const verdict = retailVerdict(p);
      if (!verdict) continue;
      const reason = verdict === "DUE" ? CrmContactReason.DUE : CrmContactReason.LAPSED;
      const status = contactStatus(`m:${memberId}`, reason, contactCooldownDays(p.rhythmDays));
      if (status.state === "hidden") continue;
      const m = byId.get(memberId)!;
      const key = `member:${memberId}`;
      if (status.state === "done") doneContact.set(key, status.contact);
      drafts.push({
        key,
        reason,
        memberId,
        customerId: null,
        name: m.name,
        phone: m.phone,
        rhythmDays: p.rhythmDays,
        daysSinceLastVisit: p.daysSince,
        overdueDays: p.overdueDays,
        stopped: verdict === "LAPSED",
        lastVisitAt: lastAt.toISOString(),
        visits: p.visitDays,
        segment: segments.of.get(memberId) ?? null,
        birthday: null,
        contactedAt: null,
        contactOutcome: null,
        contactedByName: null,
      });
    }

    // One purchase in the year may still not be the first ever: a year-old buyer is not new.
    const candidateIds = new Set(newcomerCandidates.map((c) => c.memberId));
    const olderBuyers = candidateIds.size
      ? await this.prisma.sale.findMany({
          where: {
            organizationId,
            soldAt: { lt: new Date(today - RETAIL_HISTORY_DAYS * DAY) },
            loyaltyMemberId: { in: universe.rows.filter((m) => candidateIds.has(finalId(m.id))).map((m) => m.id) },
          },
          select: { loyaltyMemberId: true },
          distinct: ["loyaltyMemberId"],
        })
      : [];
    const notNew = new Set(olderBuyers.map((s) => finalId(s.loyaltyMemberId as string)));
    for (const { memberId, lastAt, p } of newcomerCandidates) {
      if (notNew.has(memberId)) continue;
      // Welcomed once: after the message the card does not come back.
      const status = contactStatus(`m:${memberId}`, CrmContactReason.NEW, NEWCOMER_COOLDOWN_DAYS);
      if (status.state === "hidden") continue;
      const m = byId.get(memberId)!;
      const key = `member:${memberId}`;
      if (status.state === "done") doneContact.set(key, status.contact);
      drafts.push({
        key,
        reason: CrmContactReason.NEW,
        memberId,
        customerId: null,
        name: m.name,
        phone: m.phone,
        rhythmDays: null,
        daysSinceLastVisit: p.daysSince,
        overdueDays: null,
        stopped: false,
        lastVisitAt: lastAt.toISOString(),
        visits: 1,
        segment: segments.of.get(memberId) ?? null,
        birthday: null,
        contactedAt: null,
        contactOutcome: null,
        contactedByName: null,
      });
    }

    for (const f of family) {
      const memberId = finalId(f.memberId);
      if (!contactable(memberId)) continue;
      const next = nextBirthday(now, f.birthMonth, f.birthDay);
      const inDays = Math.round((next.at.getTime() - today) / DAY);
      if (inDays < 0 || inDays > BIRTHDAY_AHEAD_DAYS) continue;
      const status = contactStatus(`m:${memberId}`, CrmContactReason.BIRTHDAY, 14);
      if (status.state === "hidden") continue;
      const m = byId.get(memberId)!;
      const own = bought.get(memberId);
      const key = `birthday:${f.id}`;
      if (status.state === "done") doneContact.set(key, status.contact);
      drafts.push({
        key,
        reason: CrmContactReason.BIRTHDAY,
        memberId,
        customerId: null,
        name: m.name,
        phone: m.phone,
        rhythmDays: null,
        stopped: false,
        daysSinceLastVisit: own ? Math.round((today - own.days[own.days.length - 1]) / DAY) : null,
        overdueDays: null,
        lastVisitAt: own?.lastAt.toISOString() ?? null,
        visits: own?.days.length ?? 0,
        segment: segments.of.get(memberId) ?? null,
        birthday: {
          familyId: f.id,
          name: f.name,
          relation: f.relation,
          date: dayKey.format(next.at),
          inDays,
          turns: f.birthYear ? next.year - f.birthYear : null,
        },
        contactedAt: null,
        contactOutcome: null,
        contactedByName: null,
      });
    }

    for (const c of customers) {
      const own = customerActivity.get(c.id);
      if (!own) continue;
      const { lastAt } = own;
      const p = rhythmPosition(own.days, today);
      if (!wholesaleVerdict(p)) continue;
      const status = contactStatus(`c:${c.id}`, CrmContactReason.WHOLESALE, contactCooldownDays(p.rhythmDays));
      if (status.state === "hidden") continue;
      const key = `customer:${c.id}`;
      if (status.state === "done") doneContact.set(key, status.contact);
      drafts.push({
        key,
        reason: CrmContactReason.WHOLESALE,
        memberId: null,
        customerId: c.id,
        name: c.name,
        phone: c.phone,
        rhythmDays: p.rhythmDays,
        daysSinceLastVisit: p.daysSince,
        overdueDays: p.overdueDays,
        stopped: p.daysSince! > dueLimit(p.rhythmDays!),
        lastVisitAt: lastAt.toISOString(),
        visits: p.visitDays,
        segment: null,
        birthday: null,
        contactedAt: null,
        contactOutcome: null,
        contactedByName: null,
      });
    }

    // The columns are cut BEFORE the details are read: what a customer usually buys and
    // their points are needed only for the cards shown, not for everybody who is due.
    const open = drafts.filter((d) => !doneContact.has(d.key));
    const pick = (reason: CrmContactReason, sort: (a: Draft, b: Draft) => number) => {
      const all = open.filter((d) => d.reason === reason).sort(sort);
      return { total: all.length, shown: all.slice(0, COLUMN_LIMIT) };
    };
    const columns = {
      newcomers: pick(CrmContactReason.NEW, (a, b) => (a.daysSinceLastVisit ?? 0) - (b.daysSinceLastVisit ?? 0)),
      due: pick(CrmContactReason.DUE, (a, b) => (b.overdueDays ?? 0) - (a.overdueDays ?? 0) || b.visits - a.visits),
      lapsed: pick(CrmContactReason.LAPSED, (a, b) => b.visits - a.visits),
      // A reorder that is merely late comes before a customer who stopped ordering.
      wholesale: pick(CrmContactReason.WHOLESALE, (a, b) => Number(a.stopped) - Number(b.stopped) || (b.overdueDays ?? 0) - (a.overdueDays ?? 0)),
      birthdays: pick(CrmContactReason.BIRTHDAY, (a, b) => (a.birthday?.inDays ?? 0) - (b.birthday?.inDays ?? 0)),
    };
    const doneDrafts = drafts.filter((d) => doneContact.has(d.key));
    const shown = [...Object.values(columns).flatMap((c) => c.shown), ...doneDrafts];

    const memberIds = [...new Set(shown.map((d) => d.memberId).filter((id): id is string => !!id))];
    const shownMembers = new Set(memberIds);
    const shownCustomers = shown.map((d) => d.customerId).filter((id): id is string => !!id);
    const [retailUsual, wholesaleUsual, followUp, positions, telegram, inApp, loyaltySettings] = await Promise.all([
      boughtProducts(this.prisma, organizationId, "member", new Map(universe.rows.map((m) => [m.id, finalId(m.id)] as const).filter(([, id]) => shownMembers.has(id))), retailSince, 40),
      boughtProducts(this.prisma, organizationId, "customer", new Map(shownCustomers.map((id) => [id, id])), wholesaleSince, 20),
      this.afterContact(organizationId, contacts.filter((c) => c.at.getTime() >= today - 30 * DAY), universe),
      this.points.positions(organizationId, memberIds),
      this.telegramReachable(memberIds),
      this.appReachable(memberIds),
      this.points.getSettings(organizationId),
    ]);
    const soonMs = now.getTime() + EXPIRY_MENTION_DAYS * DAY;

    const toCard = (d: Draft): CrmTodayCardDto => {
      const usual = d.customerId ? usualProducts(wholesaleUsual.get(d.customerId) ?? [], 3, true) : usualProducts(retailUsual.get(d.memberId as string) ?? []);
      const position = d.memberId ? positions.get(d.memberId) : undefined;
      const pointsBalance = position?.available ?? 0;
      // What burns first, if it is soon — the reason to write today.
      const lot = position?.liveLots.find((l) => l.remaining > 0);
      const expiring = lot && lot.expiresAt.getTime() <= soonMs ? { points: lot.remaining, lastDay: new Date(lot.expiresAt.getTime() - 1) } : null;
      const holderName = d.name?.trim().split(/\s+/)[0]?.toLowerCase();
      const contact = doneContact.get(d.key);
      return {
        ...d,
        usual,
        pointsBalance,
        channels: d.memberId
          ? this.channels(org.isDemo, !!agreed.get(d.memberId)?.has(LoyaltyConsentChannel.WHATSAPP), telegram.has(d.memberId), inApp.has(d.memberId))
          : { whatsapp: !org.isDemo && !!d.phone, telegram: false, call: !org.isDemo && !!d.phone, app: false },
        contactedAt: contact?.at.toISOString() ?? null,
        contactOutcome: (contact?.outcome as CrmContactOutcome) ?? null,
        contactedByName: contact?.byName ?? null,
        suggestedText: suggestedText(d.reason as "DUE" | "LAPSED" | "BIRTHDAY" | "WHOLESALE" | "NEW", {
          brand: org.brand,
          name: d.customerId ? null : d.name,
          usual,
          // Held, usable now or from tomorrow (a newcomer's welcome bonus waits a day).
          points: pointsBalance + (position?.pending ?? 0),
          redeemPercent: loyaltySettings.maxRedeemPercent,
          expiring,
          birthdayOf: d.birthday
            ? { name: d.birthday.name, relation: d.birthday.relation, isHolder: !!holderName && d.birthday.name.trim().toLowerCase().startsWith(holderName) && !d.birthday.relation }
            : undefined,
        }),
      };
    };

    const done = doneDrafts.map(toCard).sort((a, b) => (b.contactedAt ?? "").localeCompare(a.contactedAt ?? ""));
    const totals = {
      due: columns.due.total,
      newcomers: columns.newcomers.total,
      lapsed: columns.lapsed.total,
      wholesale: columns.wholesale.total,
      birthdays: columns.birthdays.total,
    };

    return {
      date: dayKey.format(now),
      due: columns.due.shown.map(toCard),
      newcomers: columns.newcomers.shown.map(toCard),
      lapsed: columns.lapsed.shown.map(toCard),
      wholesale: columns.wholesale.shown.map(toCard),
      birthdays: columns.birthdays.shown.map(toCard),
      totals,
      done,
      agenda: orders.map((o) => ({ orderId: o.id, number: o.number, title: o.title, customerName: o.customerName, dueAt: o.dueAt.toISOString(), stage: o.stage as CrmOrderStage })),
      stats: {
        toContact: Object.values(totals).reduce((sum, n) => sum + n, 0),
        contactedToday: done.length,
        contacts30: followUp.contacts,
        returned30: followUp.returned,
        returnedRevenue30: round2(followUp.revenue),
      },
    };
  }

  // «Вернулись после сообщения»: a contact followed by a purchase within a week.
  private async afterContact(
    organizationId: string,
    recent: { memberId: string | null; customerId: string | null; at: Date }[],
    { rows, finalId }: { rows: { id: string }[]; finalId: (id: string) => string },
  ): Promise<{ contacts: number; returned: number; revenue: number }> {
    if (recent.length === 0) return { contacts: 0, returned: 0, revenue: 0 };
    const written = new Set(recent.flatMap((c) => (c.memberId ? [finalId(c.memberId)] : [])));
    const sales = await this.prisma.sale.findMany({
      where: {
        organizationId,
        soldAt: { gt: new Date(Math.min(...recent.map((c) => c.at.getTime()))) },
        OR: [
          { loyaltyMemberId: { in: rows.filter((m) => written.has(finalId(m.id))).map((m) => m.id) } },
          { customerId: { in: recent.flatMap((c) => (c.customerId ? [c.customerId] : [])) } },
        ],
      },
      select: {
        loyaltyMemberId: true,
        customerId: true,
        soldAt: true,
        totalAmount: true,
        consignmentAmount: true,
        returns: { select: { totalAmount: true, consignmentAmount: true } },
      },
    });
    // A basket made only of consignment goods is not one of our sales.
    const own = sales.filter((s) => ownAmount(s) > 0);
    const counted = new Set<(typeof own)[number]>();
    let returned = 0;
    for (const c of recent) {
      const after = own.filter(
        (s) =>
          (c.memberId ? !!s.loyaltyMemberId && finalId(s.loyaltyMemberId) === finalId(c.memberId) : !!c.customerId && s.customerId === c.customerId) &&
          s.soldAt > c.at &&
          s.soldAt.getTime() <= c.at.getTime() + RETURN_WINDOW_DAYS * DAY,
      );
      if (after.length > 0) returned += 1;
      for (const s of after) counted.add(s);
    }
    return { contacts: recent.length, returned, revenue: [...counted].reduce((sum, s) => sum + netOf(s), 0) };
  }

  // ── contacts ────────────────────────────────────────────────────────────

  async recordContact(user: AuthenticatedUser, dto: CreateCrmContactRequestDto): Promise<CrmContactDto> {
    if (!dto.memberId && !dto.customerId) throw new BadRequestException("Не указан клиент");
    if (dto.memberId) {
      const m = await this.prisma.loyaltyMember.findFirst({ where: { id: dto.memberId, organizationId: user.organizationId }, select: { id: true } });
      if (!m) throw new NotFoundException("Клиент не найден");
    }
    if (dto.customerId) {
      const c = await this.prisma.customer.findFirst({ where: { id: dto.customerId, organizationId: user.organizationId }, select: { id: true } });
      if (!c) throw new NotFoundException("Клиент не найден");
    }
    if (dto.orderId) {
      const o = await this.prisma.crmOrder.findFirst({ where: { id: dto.orderId, organizationId: user.organizationId }, select: { id: true } });
      if (!o) throw new NotFoundException("Заказ не найден");
    }
    const row = await this.prisma.crmContact.create({
      data: {
        organizationId: user.organizationId,
        memberId: dto.memberId ?? null,
        customerId: dto.customerId ?? null,
        orderId: dto.orderId ?? null,
        channel: dto.channel,
        outcome: dto.outcome,
        reason: dto.reason,
        note: dto.note?.trim() || null,
        byId: user.id,
        byName: user.fullName,
      },
    });
    return toContactDto(row);
  }

  // ── customers list ──────────────────────────────────────────────────────

  async list(organizationId: string, query: { q?: string; segment?: string; sort?: string; tier?: string }, now = new Date()): Promise<CrmMemberListDto> {
    const today = startOfZonedDay(now).getTime();
    const where = memberSearchWhere(organizationId, { q: query.q });
    const settings = await this.points.getSettings(organizationId);
    const [universe, agreed, activity, members, total] = await Promise.all([
      this.members(organizationId),
      marketingChannels(this.prisma, organizationId),
      buyerActivity(this.prisma, organizationId, "member", {
        since: new Date(today - RETAIL_HISTORY_DAYS * DAY),
        now,
        recentFrom: rfmFrom(now),
        tierFrom: new Date(now.getTime() - settings.tierWindowDays * DAY),
      }),
      this.prisma.loyaltyMember.findMany({ where, select: { id: true }, orderBy: { createdAt: "desc" }, take: 5000 }),
      this.prisma.loyaltyMember.count({ where }),
    ]);
    const bought = foldMerged(activity, universe.finalId);
    const segments = purchaseGroups(bought, universe.byId);
    const segment = Object.values(LoyaltySegment).includes(query.segment as LoyaltySegment) ? (query.segment as LoyaltySegment) : null;
    const tierFilter = settings.tiersEnabled && Object.values(LoyaltyTier).includes(query.tier as LoyaltyTier) ? (query.tier as LoyaltyTier) : null;
    // The same rule as the member's own card (`memberTier`): own spend over the window,
    // the level reached kept until its hold runs out — read here for the whole list at
    // once, without writing anything back (the card / the next purchase stores it).
    const tierOf = (id: string): LoyaltyTier | null => {
      const m = universe.byId.get(id);
      if (!settings.tiersEnabled || !m || m.status !== LoyaltyMemberStatus.ACTIVE) return null;
      const spend = bought.get(id)?.tierSpend ?? 0;
      return resolveLoyaltyTier({
        earned: loyaltyTierBySpend(Math.max(0, round2(spend)), settings),
        stored: m.tier as LoyaltyTier,
        heldUntil: m.tierHeldUntil,
        now,
        holdDays: settings.tierHoldDays,
      }).tier;
    };

    let rows: CrmMemberRowDto[] = members.map(({ id }) => {
      const m = universe.byId.get(id)!;
      const own = bought.get(id);
      const p = rhythmPosition(own?.days ?? [], today);
      return {
        id,
        name: m.name,
        phone: m.phone,
        visits: p.visitDays,
        spend: round2(own?.spend ?? 0),
        lastVisitAt: own?.lastAt.toISOString() ?? null,
        daysSinceLastVisit: p.daysSince,
        rhythmDays: p.rhythmDays,
        overdueDays: p.overdueDays,
        segment: segments.of.get(id) ?? null,
        tier: tierOf(id),
        pointsBalance: 0,
        pointsPending: 0,
        whatsapp: !!agreed.get(id)?.has(LoyaltyConsentChannel.WHATSAPP),
        createdAt: m.createdAt.toISOString(),
      };
    });
    if (segment) rows = rows.filter((r) => r.segment === segment);
    let tierCounts: Record<LoyaltyTier, number> | null = null;
    if (settings.tiersEnabled) {
      tierCounts = { [LoyaltyTier.BASE]: 0, [LoyaltyTier.SILVER]: 0, [LoyaltyTier.GOLD]: 0, [LoyaltyTier.PLATINUM]: 0 };
      for (const r of rows) if (r.tier) tierCounts[r.tier] += 1;
    }
    if (tierFilter) rows = rows.filter((r) => r.tier === tierFilter);
    const sorters: Record<string, (a: CrmMemberRowDto, b: CrmMemberRowDto) => number> = {
      spend: (a, b) => b.spend - a.spend,
      visits: (a, b) => b.visits - a.visits,
      recent: (a, b) => (b.lastVisitAt ?? "").localeCompare(a.lastVisitAt ?? ""),
      new: (a, b) => b.createdAt.localeCompare(a.createdAt),
    };
    rows.sort(sorters[query.sort ?? "recent"] ?? sorters.recent);
    const filteredTotal = segment || tierFilter ? rows.length : total;
    rows = rows.slice(0, LIST_LIMIT);
    const positions = await this.points.positions(organizationId, rows.map((r) => r.id));
    for (const r of rows) {
      r.pointsBalance = positions.get(r.id)?.available ?? 0;
      r.pointsPending = positions.get(r.id)?.pending ?? 0;
    }
    return { items: rows, total: filteredTotal, segmentsAvailable: segments.available, tiersEnabled: settings.tiersEnabled, tierCounts };
  }

  // ── a customer's card ───────────────────────────────────────────────────

  async profile(organizationId: string, memberId: string, now = new Date()): Promise<CrmMemberProfileDto> {
    const member = await this.loyalty.findOne(organizationId, memberId);
    const today = startOfZonedDay(now).getTime();
    const ids = [member.id, ...member.mergedFrom.map((m) => m.id)];
    const [org, segments, sales, messages, contacts, orders, telegram, inApp, comebacks] = await Promise.all([
      this.organization(organizationId),
      this.analytics.groups(organizationId, now),
      this.prisma.sale.findMany({
        where: { organizationId, loyaltyMemberId: { in: ids } },
        select: {
          id: true,
          soldAt: true,
          totalAmount: true,
          consignmentAmount: true,
          items: { select: { quantity: true, product: { select: { name: true, consignmentSupplierId: true } } } },
          returns: { select: { id: true, returnedAt: true, totalAmount: true, consignmentAmount: true } },
        },
        orderBy: { soldAt: "desc" },
        take: 500,
      }),
      this.prisma.loyaltyMessageLog.findMany({ where: { memberId: { in: ids } }, orderBy: { sentAt: "desc" }, take: 40 }),
      this.prisma.crmContact.findMany({ where: { organizationId, memberId: { in: ids } }, orderBy: { at: "desc" }, take: 60 }),
      this.prisma.crmOrder.findMany({ where: { organizationId, memberId: { in: ids } }, include: ORDER_INCLUDE, orderBy: { dueAt: "desc" }, take: 30 }),
      this.telegramReachable([member.id]),
      this.appReachable([member.id]),
      this.prisma.loyaltyComeback.findMany({ where: { memberId: { in: ids } }, orderBy: { sentAt: "desc" }, take: 10 }),
    ]);

    const own = sales.filter((s) => ownAmount(s) > 0);
    const yearAgo = today - RETAIL_HISTORY_DAYS * DAY;
    const recent = own.filter((s) => s.soldAt.getTime() >= yearAgo);
    const p = rhythmPosition(recent.map((s) => startOfZonedDay(s.soldAt).getTime()), today);
    const days = [...new Set(recent.map((s) => startOfZonedDay(s.soldAt).getTime()))].sort((a, b) => a - b).slice(-25);
    const intervals = days.slice(1).map((d, i) => Math.round((d - days[i]) / DAY));
    const spend = round2(own.reduce((s, v) => s + netOf({ ...v, returns: v.returns }), 0));

    const favCount = new Map<string, number>();
    for (const s of recent) for (const name of new Set(s.items.filter((i) => !i.product.consignmentSupplierId).map((i) => i.product.name))) favCount.set(name, (favCount.get(name) ?? 0) + 1);
    const favorites = [...favCount]
      .sort(([an, a], [bn, b]) => b - a || an.localeCompare(bn, "ru"))
      .slice(0, 6)
      .map(([name, visits]) => ({ name, visits, share: recent.length ? visits / recent.length : 0 }));

    const qty = (q: number) => (Number.isInteger(q) ? String(q) : String(Math.round(q * 1000) / 1000).replace(".", ","));
    const timeline: CrmTimelineItemDto[] = [];
    for (const s of sales.slice(0, 40)) {
      // A check of somebody else's goods only («под реализацию») is no purchase of
      // ours, but it must not read as «Покупка · 0 ₸»: say what it was, with its money.
      const foreign = ownAmount(s) <= 0 && s.totalAmount.toNumber() > 0;
      const items = s.items
        .filter((i) => foreign || !i.product.consignmentSupplierId)
        .map((i) => (i.quantity.toNumber() === 1 ? i.product.name : `${i.product.name} ×${qty(i.quantity.toNumber())}`));
      timeline.push({
        id: `sale:${s.id}`,
        kind: "SALE",
        at: s.soldAt.toISOString(),
        title: foreign ? "Покупка товара под реализацию (бонусы не начисляются)" : "Покупка",
        detail: items.join(", ") || null,
        byName: null,
        amount: round2(foreign ? s.totalAmount.toNumber() : ownAmount(s)),
      });
      for (const r of s.returns) {
        timeline.push({ id: `return:${r.id}`, kind: "RETURN", at: r.returnedAt.toISOString(), title: "Возврат", detail: null, byName: null, amount: round2(ownAmount(r)) });
      }
    }
    for (const e of member.pointsHistory.slice(0, 40)) {
      timeline.push({
        id: `points:${e.id}`,
        kind: "POINTS",
        at: e.createdAt,
        title: `${e.points > 0 ? "+" : "−"}${pointsNumber.format(Math.abs(e.points))} ${pointsWord(Math.abs(e.points))}`,
        // A welcome bonus given by hand had no purchase behind it: «Начислено», not «Начислено за покупку».
        detail: (e.reason === MANUAL_WELCOME_BONUS_REASON ? "Начислено" : LOYALTY_POINTS_ENTRY_TYPE_LABELS_RU[e.type]) + (e.reason ? ` · ${e.reason}` : ""),
        byName: e.createdByName,
        amount: null,
      });
    }
    for (const c of comebacks) {
      timeline.push({ id: `comeback:${c.id}`, kind: "MESSAGE", at: c.sentAt.toISOString(), title: "Автоматическое сообщение", detail: c.text, byName: null, amount: null });
    }
    for (const m of messages) {
      // The same message in Telegram is already shown above.
      if (m.key.startsWith("comeback:")) continue;
      timeline.push({
        id: `msg:${m.id}`,
        kind: "MESSAGE",
        at: m.sentAt.toISOString(),
        title: `Сообщение в ${m.channel === LoyaltyConsentChannel.WHATSAPP ? "WhatsApp" : "Telegram"}`,
        // Telegram messages are stored as sent (HTML for Telegram): shown here as plain text.
        detail: m.text ? telegramHtmlToText(m.text) : m.text,
        byName: null,
        amount: null,
      });
    }
    for (const c of contacts) {
      timeline.push({
        id: `contact:${c.id}`,
        kind: "CONTACT",
        at: c.at.toISOString(),
        title: `${CRM_CONTACT_CHANNEL_LABELS_RU[c.channel as CrmContactChannel]} · ${CRM_CONTACT_OUTCOME_LABELS_RU[c.outcome as CrmContactOutcome]}`,
        detail: c.note,
        byName: c.byName,
        amount: null,
      });
    }
    for (const h of member.history) {
      const what = h.purpose === LoyaltyConsentPurpose.PERSONAL_DATA ? "обработку персональных данных" : `сообщения в ${h.channel === LoyaltyConsentChannel.WHATSAPP ? "WhatsApp" : h.channel === LoyaltyConsentChannel.TELEGRAM ? "Telegram" : "SMS"}`;
      timeline.push({ id: `consent:${h.id}`, kind: "CONSENT", at: h.recordedAt, title: `${h.granted ? "Согласие на" : "Отказ от"} ${what}`, detail: h.note, byName: h.recordedByName, amount: null });
    }
    for (const o of orders) {
      for (const e of o.events) {
        timeline.push({
          id: `order:${e.id}`,
          kind: "ORDER",
          at: e.at.toISOString(),
          title: e.fromStage ? `Заказ №${o.number}: ${CRM_ORDER_STAGE_LABELS_RU[e.toStage as CrmOrderStage]}` : `Заказ №${o.number} создан`,
          detail: o.title,
          byName: e.byName,
          amount: null,
        });
      }
    }
    timeline.push({ id: `registered:${member.id}`, kind: "REGISTERED", at: member.createdAt, title: "Зарегистрирован в бонусной программе", detail: null, byName: null, amount: null });
    timeline.sort((a, b) => b.at.localeCompare(a.at));

    return {
      member,
      stats: {
        visits: new Set(own.map((s) => dayKey.format(s.soldAt))).size,
        spend,
        averageCheck: own.length ? round2(spend / own.length) : null,
        firstVisitAt: own.length ? own[own.length - 1].soldAt.toISOString() : null,
        lastVisitAt: own.length ? own[0].soldAt.toISOString() : null,
        daysSinceLastVisit: own.length ? Math.round((today - startOfZonedDay(own[0].soldAt).getTime()) / DAY) : null,
      },
      rhythm: {
        days: p.rhythmDays,
        expectedAt: p.rhythmDays !== null && p.lastDay !== null ? new Date(p.lastDay + p.rhythmDays * DAY).toISOString() : null,
        overdueDays: p.overdueDays,
        intervals,
      },
      favorites,
      segment: segments.of.get(member.id) ?? null,
      timeline: timeline.slice(0, 100),
      orders: orders.map(toOrderDto),
      channels: this.channels(org.isDemo, consentState(member.history.slice().reverse() as never).marketing.WHATSAPP, telegram.has(member.id), inApp.has(member.id)),
    };
  }
}

export function toContactDto(row: {
  id: string;
  memberId: string | null;
  customerId: string | null;
  channel: string;
  outcome: string;
  reason: string;
  note: string | null;
  byName: string | null;
  at: Date;
}): CrmContactDto {
  return {
    id: row.id,
    memberId: row.memberId,
    customerId: row.customerId,
    channel: row.channel as CrmContactChannel,
    outcome: row.outcome as CrmContactOutcome,
    reason: row.reason as CrmContactReason,
    note: row.note,
    byName: row.byName,
    at: row.at.toISOString(),
  };
}

const pointsNumber = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 });

// «На счёте: <b>19,6</b> баллов» → «На счёте: 19,6 баллов».
export function telegramHtmlToText(html: string): string {
  return html
    .replace(/<[^>]*>/g, "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&");
}

function pointsWord(n: number): string {
  // A fraction («19,6») takes the genitive singular: «19,6 балла».
  if (!Number.isInteger(n)) return "балла";
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return "балл";
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return "балла";
  return "баллов";
}
