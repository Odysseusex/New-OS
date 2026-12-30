import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from "@nestjs/common";
import { Cron } from "@nestjs/schedule";
import { LoyaltyMailing, LoyaltyMailingState, LoyaltyMailingStatus, Prisma } from "@prisma/client";
import {
  LoyaltyConsentChannel,
  LoyaltyMemberStatus,
  MAILING_FROM_HOUR,
  MAILING_NAME,
  MAILING_CONTACT_NOTE,
  MAILING_PICTURES,
  MAILING_POINTS,
  MAILING_POINTS_FROM,
  MAILING_TEXT_MAX,
  MAILING_TO_HOUR,
  MailingDto,
  MailingOverviewDto,
  MailingState,
  mailingText,
  normalizeKzPhone,
  StartMailingRequestDto,
} from "@bakery-os/shared";
import { recordAudit } from "../audit/audit";
import { AuthenticatedUser } from "../auth/auth.types";
import { startOfZonedDay } from "../common/zoned-day";
import { marketingChannels, mergeResolver } from "../loyalty/buyer-activity";
import { CustomerBotService } from "../loyalty/customer-bot.service";
import { LoyaltyPointsService } from "../loyalty/loyalty-points.service";
import { PrismaService } from "../prisma/prisma.service";
import { politeName } from "./rhythm";

const HOUR = 3_600_000;
// A second one so soon is a slip of the finger, not a plan.
const REST_HOURS = 12;
// The list by hand is walked over a couple of days: a mark made yesterday still counts.
const HAND_DAYS = 14;
// Telegram takes about 30 messages a second; we stay far below it.
const PAUSE_MS = 60;
const PAGE = 100;

type Texts = StartMailingRequestDto;

// «Открытка всем» (the owner, 30.12.2026): a picture and a short text to every customer
// who agreed to messages and can be reached by the app or Telegram. Whoever has neither
// is listed for a person to write to in WhatsApp.
@Injectable()
export class MailingService {
  private readonly logger = new Logger(MailingService.name);
  private running = new Set<string>();

  constructor(
    private prisma: PrismaService,
    private points: LoyaltyPointsService,
    private bot: CustomerBotService,
  ) {}

  // ── who ───────────────────────────────────────────────────────────────────

  private async people(organizationId: string) {
    const [members, agreed, app, phones] = await Promise.all([
      this.prisma.loyaltyMember.findMany({ where: { organizationId, status: LoyaltyMemberStatus.ACTIVE }, select: { id: true, name: true, phone: true }, orderBy: { createdAt: "asc" } }),
      marketingChannels(this.prisma, organizationId),
      this.prisma.clubLoginRequest.findMany({ where: { organizationId, status: "USED", memberId: { not: null } }, select: { memberId: true }, distinct: ["memberId"] }),
      this.prisma.clubPushSubscription.findMany({ where: { organizationId }, select: { memberId: true }, distinct: ["memberId"] }),
    ]);
    const willing = members.filter((m) => agreed.has(m.id));
    const ids = willing.map((m) => m.id);
    const inApp = new Set([...app, ...phones].map((r) => r.memberId as string));
    const [positions, telegram] = await Promise.all([this.points.positions(organizationId, ids), this.bot.isEnabled() ? this.bot.reachableIds(ids) : new Set<string>()]);
    const all = willing.map((m) => ({
      ...m,
      // What can be spent today: a bonus that opens tomorrow is not promised.
      points: Math.floor(positions.get(m.id)?.available ?? 0),
      reachable: inApp.has(m.id) || telegram.has(m.id),
      whatsapp: !!agreed.get(m.id)?.has(LoyaltyConsentChannel.WHATSAPP),
    }));
    return { reachable: all.filter((m) => m.reachable), byHand: all.filter((m) => !m.reachable && m.whatsapp), total: members.length };
  }

  private textFor(texts: Texts, m: { name: string | null; points: number }): string {
    return mailingText(m.points >= MAILING_POINTS_FROM ? texts.pointsText : texts.text, { name: politeName(m.name), points: m.points });
  }

  private check(dto: Texts): Texts {
    const picture = MAILING_PICTURES.find((p) => p.path === dto.picture)?.path;
    if (!picture) throw new BadRequestException("Выберите открытку");
    const text = dto.text.trim();
    const pointsText = dto.pointsText.trim();
    for (const t of [text, pointsText]) {
      if (!t) throw new BadRequestException("Напишите текст");
      if (t.length > MAILING_TEXT_MAX) throw new BadRequestException(`Текст не длиннее ${MAILING_TEXT_MAX} знаков`);
      const odd = (t.match(/\{[^}]*\}?/g) ?? []).find((p) => p !== MAILING_NAME && p !== MAILING_POINTS);
      if (odd) throw new BadRequestException(`Не понял «${odd}» в тексте. Можно только ${MAILING_NAME} и ${MAILING_POINTS}`);
    }
    if (text.includes(MAILING_POINTS)) throw new BadRequestException(`${MAILING_POINTS} можно писать только в тексте для тех, у кого есть бонусы`);
    return { picture, text, pointsText };
  }

  // ── the screen ────────────────────────────────────────────────────────────

  async overview(organizationId: string, now = new Date()): Promise<MailingOverviewDto> {
    const [people, latest, contacts] = await Promise.all([
      this.people(organizationId),
      this.prisma.loyaltyMailing.findFirst({ where: { organizationId }, orderBy: { createdAt: "desc" } }),
      this.prisma.crmContact.findMany({
        where: {
          organizationId,
          memberId: { not: null },
          // Anybody written to today, and whoever got this card by hand on an earlier day.
          OR: [{ at: { gte: startOfZonedDay(now) } }, { note: MAILING_CONTACT_NOTE, at: { gte: new Date(now.getTime() - HAND_DAYS * 24 * HOUR) } }],
        },
        select: { memberId: true },
      }),
    ]);
    const written = new Set(contacts.map((c) => c.memberId));
    return {
      reachable: people.reachable.length,
      withPoints: people.reachable.filter((m) => m.points >= MAILING_POINTS_FROM).length,
      byHand: people.byHand.map((m) => ({ memberId: m.id, name: politeName(m.name), phone: m.phone, points: m.points, written: written.has(m.id) })),
      noConsent: people.total - people.reachable.length - people.byHand.length,
      latest: latest && (await this.toDto(latest)),
    };
  }

  private async toDto(m: LoyaltyMailing): Promise<MailingDto> {
    const rows = await this.prisma.loyaltyMailingRecipient.groupBy({ by: ["state"], where: { mailingId: m.id }, _count: { _all: true } });
    const states: Record<MailingState, number> = { WAITING: 0, APP: 0, TELEGRAM: 0, CHAT: 0, NONE: 0 };
    for (const r of rows) states[r.state] = r._count._all;
    return {
      id: m.id,
      picture: m.picture,
      text: m.text,
      pointsText: m.pointsText,
      status: m.status,
      byName: m.createdByName,
      at: m.createdAt.toISOString(),
      finishedAt: m.finishedAt?.toISOString() ?? null,
      states,
      total: Object.values(states).reduce((s, n) => s + n, 0),
    };
  }

  // ── a trial, to one phone ─────────────────────────────────────────────────

  // Both texts, exactly as customers would get them.
  async test(user: AuthenticatedUser, dto: Texts & { phone: string }): Promise<{ name: string | null; state: MailingState }> {
    const texts = this.check(dto);
    const phone = normalizeKzPhone(dto.phone);
    if (!phone) throw new BadRequestException("Проверьте номер телефона");
    const members = await this.prisma.loyaltyMember.findMany({ where: { organizationId: user.organizationId }, select: { id: true, name: true, phone: true, status: true, mergedIntoId: true } });
    const byId = new Map(members.map((m) => [m.id, m]));
    const found = members.find((m) => m.phone === phone);
    const member = found && byId.get(mergeResolver(byId)(found.id));
    if (!member) throw new NotFoundException("С таким номером в бонусной программе никого нет");
    const held = Math.floor((await this.points.positions(user.organizationId, [member.id])).get(member.id)?.available ?? 0);
    const name = politeName(member.name);
    const key = `mailing-test:${Date.now()}`;
    const state = await this.bot.sendPicture(member.id, { picture: texts.picture, text: mailingText(texts.text, { name, points: held }) }, `${key}:1`);
    if (state === "NONE") throw new BadRequestException("Этому клиенту программа написать не может: нет ни приложения, ни Telegram");
    await this.bot.sendPicture(member.id, { picture: texts.picture, text: mailingText(texts.pointsText, { name, points: Math.max(held, MAILING_POINTS_FROM) }) }, `${key}:2`);
    return { name: member.name, state };
  }

  // ── sending ───────────────────────────────────────────────────────────────

  async start(user: AuthenticatedUser, dto: Texts, now = new Date()): Promise<MailingDto> {
    const { organizationId } = user;
    const texts = this.check(dto);
    const org = await this.prisma.organization.findUnique({ where: { id: organizationId }, select: { demoParentId: true } });
    if (!org || org.demoParentId) throw new BadRequestException("В песочнице сообщения не отправляются");
    const { reachable } = await this.people(organizationId);
    if (reachable.length === 0) throw new BadRequestException("Писать некому");
    try {
      const saved = await this.prisma.$transaction(async (tx) => {
        const recent = await tx.loyaltyMailing.findFirst({ where: { organizationId, createdAt: { gt: new Date(now.getTime() - REST_HOURS * HOUR) } } });
        if (recent) throw new ConflictException("Рассылка сегодня уже была: второй раз всем не пишем");
        const mailing = await tx.loyaltyMailing.create({ data: { organizationId, ...texts, createdById: user.id, createdByName: user.fullName, createdAt: now } });
        await tx.loyaltyMailingRecipient.createMany({ data: reachable.map((m) => ({ mailingId: mailing.id, memberId: m.id, text: this.textFor(texts, m) })) });
        await recordAudit(tx, {
          organizationId,
          actorId: user.id,
          action: "loyaltyMailing.start",
          entityType: "LoyaltyMailing",
          entityId: mailing.id,
          after: { ...texts, recipients: reachable.length },
        });
        return mailing;
      });
      return this.toDto(saved);
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") throw new ConflictException("Рассылка уже идёт");
      throw err;
    }
  }

  async stop(user: AuthenticatedUser): Promise<MailingDto> {
    const mailing = await this.prisma.loyaltyMailing.findFirst({ where: { organizationId: user.organizationId, status: LoyaltyMailingStatus.SENDING } });
    if (!mailing) throw new BadRequestException("Сейчас ничего не отправляется");
    const saved = await this.prisma.$transaction(async (tx) => {
      const row = await tx.loyaltyMailing.update({ where: { id: mailing.id }, data: { status: LoyaltyMailingStatus.STOPPED, finishedAt: new Date() } });
      await recordAudit(tx, { organizationId: user.organizationId, actorId: user.id, action: "loyaltyMailing.stop", entityType: "LoyaltyMailing", entityId: row.id });
      return row;
    });
    return this.toDto(saved);
  }

  // A restart of the server in the middle, or a morning after a late press: goes on from
  // the first customer not written to yet.
  @Cron("20 * * * * *")
  async resume() {
    const rows = await this.prisma.loyaltyMailing.findMany({ where: { status: LoyaltyMailingStatus.SENDING }, select: { id: true } });
    for (const { id } of rows) await this.runSafely(id);
  }

  async runSafely(id: string): Promise<void> {
    await this.run(id).catch((err) => this.logger.error("Mailing failed", err instanceof Error ? err.stack : String(err)));
  }

  async run(id: string, clock: () => Date = () => new Date()): Promise<number> {
    if (this.running.has(id)) return 0;
    this.running.add(id);
    let sent = 0;
    try {
      for (;;) {
        const now = clock();
        const hour = (now.getTime() - startOfZonedDay(now).getTime()) / HOUR;
        if (hour < MAILING_FROM_HOUR || hour >= MAILING_TO_HOUR) return sent;
        const mailing = await this.prisma.loyaltyMailing.findUnique({ where: { id } });
        if (mailing?.status !== LoyaltyMailingStatus.SENDING) return sent;
        const page = await this.prisma.loyaltyMailingRecipient.findMany({ where: { mailingId: id, state: LoyaltyMailingState.WAITING }, orderBy: { id: "asc" }, take: PAGE });
        if (page.length === 0) {
          await this.prisma.loyaltyMailing.updateMany({ where: { id, status: LoyaltyMailingStatus.SENDING }, data: { status: LoyaltyMailingStatus.DONE, finishedAt: new Date() } });
          this.logger.log(`Mailing ${id} finished`);
          return sent;
        }
        for (const [i, r] of page.entries()) {
          // «Остановить» is felt within a few messages, not after the whole page.
          if (i % 10 === 9 && (await this.prisma.loyaltyMailing.findUnique({ where: { id }, select: { status: true } }))?.status !== LoyaltyMailingStatus.SENDING) return sent;
          const state = await this.bot.sendPicture(r.memberId, { picture: mailing.picture, text: r.text }, `mailing:${id}`);
          await this.prisma.loyaltyMailingRecipient.update({ where: { id: r.id }, data: { state, sentAt: new Date() } });
          if (state !== "NONE") sent += 1;
          await new Promise((done) => setTimeout(done, PAUSE_MS));
        }
      }
    } finally {
      this.running.delete(id);
    }
  }
}
