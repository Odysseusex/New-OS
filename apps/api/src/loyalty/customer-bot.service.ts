import { createHash } from "node:crypto";
import { BadRequestException, HttpException, Injectable, Logger, OnModuleInit } from "@nestjs/common";
import { Cron } from "@nestjs/schedule";
import { Markup, Telegraf } from "telegraf";
import type { Update } from "telegraf/types";
import {
  CLUB_CHAT_MAX_LENGTH,
  LoyaltyConsentChannel,
  LoyaltyConsentSource,
  LoyaltyMemberStatus,
  LoyaltyTelegramStatusDto,
  normalizeKzPhone,
  SendLoyaltyTelegramResultDto,
  LOYALTY_TIER_LABELS_RU,
  LoyaltyTier,
} from "@bakery-os/shared";
import { AuthenticatedUser } from "../auth/auth.types";
import { PrismaService } from "../prisma/prisma.service";
import { demoOrganizationIds } from "../common/demo-guard";
import { escapeHtml } from "../telegram/telegram-format";
import { recordChannelConsent } from "./channel-consent";
import { LoyaltyPointsService } from "./loyalty-points.service";
import { consentState } from "./loyalty.service";
import { pointsPosition } from "./points-ledger";
import { confirmClubLogin } from "../club/club-confirm";
import { ClubChatService } from "./club-chat.service";
import { ClubPushService } from "./club-push.service";
import { WhatsAppService, WhatsAppTemplateKey } from "./whatsapp.service";

// The CUSTOMER bot — a separate bot from the staff one (its own token,
// CUSTOMER_BOT_TOKEN), so a buyer never sees a staff menu and the staff bot
// never has to tell the two apart. A customer links their chat by sharing their
// OWN phone number (Telegram's contact button, checked against the sender), and
// is messaged only while they are an ACTIVE member whose current consent for
// the TELEGRAM channel is granted. Pressing «Да» in the bot records that consent
// like any other (source TELEGRAM_BOT); «Отписаться» or blocking the bot records
// the withdrawal.
//
// It is also the one entry point for messages to customers on any channel:
// WhatsApp is the main one (the owner's choice: most customers are not on
// Telegram), Telegram covers whoever WhatsApp does not. WhatsApp is paid per
// message, so each automatic notice has its own switch in the settings.

export interface BotTransport {
  send(chatId: string, text: string, extra?: object): Promise<void>;
  // A picture (path under /site) with the text under it.
  photo?(chatId: string, picture: string, text: string): Promise<void>;
}

export interface BotReply {
  text: string;
  extra?: object;
}

// Where the pictures of our messages are served from.
const PUBLIC_SITE = "https://www.ar-amir.com";
const BOT_NAME = "Клиент (Telegram)";
const EXPIRY_NOTICE_DAYS = 7;
const MAX_MERGE_HOPS = 10;
const DAY = 86_400_000;

const pointsFmt = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 });
const moneyFmt = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 });
const dateFmt = new Intl.DateTimeFormat("ru-RU", { timeZone: "Asia/Almaty", day: "2-digit", month: "2-digit", year: "numeric" });

// Only the balance: no subscribe/unsubscribe buttons (the owner's decision — a
// standing «unsubscribe» button invites it). Typing «стоп» is still honoured.
const MENU = Markup.keyboard([["💰 Мои баллы"]]).resize();
const STOP_WORDS = new Set(["стоп", "stop", "отписаться", "🔕 отписаться"]);
const ASK_PHONE = Markup.keyboard([[Markup.button.contactRequest("📱 Отправить мой номер")]]).resize().oneTime();

@Injectable()
export class CustomerBotService implements OnModuleInit {
  private readonly logger = new Logger(CustomerBotService.name);
  private bot: Telegraf | null = null;
  private transport: BotTransport | null = null;
  private username: string | null = null;
  // Customer-app sign-ins started from the bot's deep link, by chat (minutes-long).
  private pendingLogins = new Map<string, { code: string; at: number }>();
  // Why the bot is not connected, in words the owner can act on (never the token).
  private problem: string | null = null;
  private lastAttempt = 0;
  // What Telegram itself says about delivering to us (getWebhookInfo), checked every few minutes.
  private webhookProblem: string | null = null;
  private lastWebhookCheck = 0;

  constructor(
    private prisma: PrismaService,
    private points: LoyaltyPointsService,
    private whatsapp?: WhatsAppService,
    private push?: ClubPushService,
    private chat?: ClubChatService,
  ) {}

  // ── lifecycle ─────────────────────────────────────────────────────────────

  async onModuleInit() {
    const token = CustomerBotService.token();
    if (!token) {
      this.logger.warn("CUSTOMER_BOT_TOKEN not set — customer Telegram bot disabled");
      return;
    }
    const bot = new Telegraf(token);
    this.bot = bot;
    this.transport = { send: async (chatId, text, extra) => void (await bot.telegram.sendMessage(chatId, text, { parse_mode: "HTML", ...(extra ?? {}) })), photo: (chatId, picture, text) => this.sendPhoto(bot, chatId, picture, text) };
    this.registerHandlers(bot);
    await this.connect();
    // Self-heal (15.11.2026: the bot stopped answering /start while the server was up): every
    // 5 minutes ask Telegram where it delivers our updates; if not to us, register again.
    setInterval(() => void this.checkWebhook().catch(() => undefined), 5 * 60_000).unref();
    // A failed start (Telegram unreachable, a token being changed) is retried every minute —
    // until it works the app shows «Вход временно недоступен».
    setInterval(() => void this.ensureConnected(), 60_000).unref();
  }

  // Connects again when the bot is not running (at most every 30 s). Never throws.
  async ensureConnected(): Promise<void> {
    if (this.bot && (!this.username || this.problem) && Date.now() - this.lastAttempt > 30_000) await this.connect().catch(() => undefined);
  }

  private webhookUrl(): string | null {
    const base = process.env.CUSTOMER_BOT_WEBHOOK_BASE_URL || process.env.RENDER_EXTERNAL_URL;
    return base ? `${base.replace(/\/$/, "")}/api/loyalty/telegram/webhook` : null;
  }

  // Telegram's own view of the webhook. A wrong / empty address (something else took the
  // token, or it was deleted) is set back; a delivery error is kept for the programme card.
  async checkWebhook(): Promise<void> {
    if (!this.bot || !this.username) return;
    this.lastWebhookCheck = Date.now();
    const expected = this.webhookUrl();
    if (!expected) return;
    const info = await this.bot.telegram.getWebhookInfo();
    if (info.url !== expected) {
      this.logger.warn(`Customer bot webhook pointed to "${info.url || "(none)"}" — registering it again`);
      await this.bot.telegram.setWebhook(expected, { secret_token: CustomerBotService.webhookSecret() });
      this.webhookProblem = null;
      return;
    }
    const recent = info.last_error_date && Date.now() / 1000 - info.last_error_date < 3600;
    this.webhookProblem = recent
      ? `Telegram не может доставить сообщения на сервер: ${info.last_error_message ?? "ошибка"}${info.pending_update_count ? ` (ждут доставки: ${info.pending_update_count})` : ""}`
      : null;
    if (recent) this.logger.warn(`Customer bot webhook error: ${info.last_error_message} (pending ${info.pending_update_count})`);
  }

  // Asks Telegram who the bot is and registers the webhook. Retried from status()
  // (at most every 30 s) so a fixed token works without another deploy.
  private async connect(): Promise<void> {
    if (!this.bot) return;
    this.lastAttempt = Date.now();
    try {
      this.bot.botInfo = await this.bot.telegram.getMe();
      this.username = this.bot.botInfo.username;
      // Render sets RENDER_EXTERNAL_URL itself; the webhook registers on every boot,
      // so the owner only ever sets the token.
      const url = this.webhookUrl();
      if (url) {
        await this.bot.telegram.setWebhook(url, { secret_token: CustomerBotService.webhookSecret() });
        this.problem = null;
      } else {
        this.problem = "Не задан адрес сервера для Telegram (RENDER_EXTERNAL_URL)";
      }
      this.logger.log(`Customer bot ready: @${this.username}${url ? " (webhook set)" : " (no public URL — webhook not set)"}`);
    } catch (err) {
      const code = (err as { response?: { error_code?: number; description?: string } }).response?.error_code;
      const description = (err as { response?: { description?: string } }).response?.description;
      this.problem =
        code === 401
          ? "Telegram не принял код бота: код неверный или отозван. Вставьте актуальный код от @BotFather"
          : code === 404
            ? "Код бота записан с ошибкой: проверьте, что он скопирован целиком"
            : `Telegram ответил ошибкой${description ? `: ${description}` : ""}`;
      this.logger.error(`Customer bot startup failed (${code ?? "no code"}: ${description ?? (err instanceof Error ? err.message : String(err))}) — check CUSTOMER_BOT_TOKEN`);
    }
  }

  // Derived from the token, so it needs no setting of its own and changes with it.
  static webhookSecret(): string {
    return createHash("sha256").update(`customer-bot:${CustomerBotService.token() ?? ""}`).digest("hex").slice(0, 48);
  }

  // A token never contains whitespace; a stray space from copy-paste is dropped.
  static token(): string | null {
    const raw = (process.env.CUSTOMER_BOT_TOKEN ?? "").replace(/\s+/g, "");
    return raw || null;
  }

  isEnabled(): boolean {
    return this.transport !== null;
  }

  // For specs: drive the bot without Telegram.
  useTransportForTests(transport: BotTransport | null) {
    this.transport = transport;
  }

  async handleUpdate(update: Update): Promise<void> {
    if (!this.bot) return;
    try {
      await this.bot.handleUpdate(update);
    } catch (err) {
      this.logger.error("Unhandled customer bot update", err instanceof Error ? err.stack : String(err));
    }
  }

  private registerHandlers(bot: Telegraf) {
    const safe = (fn: () => Promise<BotReply>, reply: (r: BotReply) => Promise<unknown>) =>
      fn()
        .then(reply)
        .catch((err) => this.logger.error("Customer bot handler failed", err instanceof Error ? err.stack : String(err)));

    bot.start((ctx) =>
      safe(async () => this.onStart(String(ctx.chat.id), ctx.startPayload), (r) => ctx.reply(r.text, { parse_mode: "HTML", ...(r.extra ?? {}) })),
    );
    bot.on("contact", (ctx) =>
      safe(
        async () => this.onContact(String(ctx.chat.id), String(ctx.from.id), ctx.message.contact),
        (r) => ctx.reply(r.text, { parse_mode: "HTML", ...(r.extra ?? {}) }),
      ),
    );
    // The buttons below are no longer offered, but old keyboards stay on customers' phones.
    bot.action(/^lc:(yes|no)$/, (ctx) =>
      safe(
        async () => {
          await ctx.answerCbQuery().catch(() => undefined);
          return this.setSubscription(String(ctx.chat?.id ?? ctx.from.id), ctx.match[1] === "yes");
        },
        (r) => ctx.reply(r.text, { parse_mode: "HTML", ...(r.extra ?? {}) }),
      ),
    );
    bot.hears("💰 Мои баллы", (ctx) => safe(async () => this.onBalance(String(ctx.chat.id)), (r) => ctx.reply(r.text, { parse_mode: "HTML", ...(r.extra ?? {}) })));
    bot.hears("🔔 Подписаться", (ctx) => safe(async () => this.setSubscription(String(ctx.chat.id), true), (r) => ctx.reply(r.text, { parse_mode: "HTML", ...(r.extra ?? {}) })));
    bot.hears("🔕 Отписаться", (ctx) => safe(async () => this.setSubscription(String(ctx.chat.id), false), (r) => ctx.reply(r.text, { parse_mode: "HTML", ...(r.extra ?? {}) })));
    bot.on("message", (ctx) =>
      safe(
        async () => {
          return this.onText(String(ctx.chat.id), "text" in ctx.message ? ctx.message.text : "");
        },
        (r) => ctx.reply(r.text, { parse_mode: "HTML", ...(r.extra ?? {}) }),
      ),
    );
  }

  // ── conversation (plain methods, so they are testable without Telegram) ────

  async onStart(chatId: string, payload?: string): Promise<BotReply> {
    // Opened from the customer app's «Войти через Telegram»: the code waits for the
    // customer's own contact, which is what proves the number.
    const login = /^in_(\d{6})$/.exec(payload ?? "");
    if (login) {
      this.pendingLogins.set(chatId, { code: login[1], at: Date.now() });
      return { text: "Чтобы войти в приложение Ar Amir, нажмите кнопку ниже и отправьте свой номер.", extra: ASK_PHONE };
    }
    const links = await this.linksForChat(chatId);
    if (links.length > 0) {
      return { text: "Вы подключены к бонусной программе. Нажмите «💰 Мои баллы», чтобы узнать баланс.", extra: MENU };
    }
    return {
      text: "Здравствуйте! Здесь можно смотреть свои бонусные баллы и получать уведомления о них.\n\nНажмите кнопку ниже, чтобы отправить свой номер телефона.",
      extra: ASK_PHONE,
    };
  }

  // Anything a customer types to the bot is a message to the bakery: it lands in CRM →
  // «Чаты» beside what they write in the app (our own messages invite them to answer).
  async onText(chatId: string, raw: string): Promise<BotReply> {
    const text = raw.trim();
    if (STOP_WORDS.has(text.toLowerCase())) return this.setSubscription(chatId, false);
    const link = text && !text.startsWith("/") && this.chat ? (await this.linksForChat(chatId))[0] : undefined;
    const member = link ? await this.finalMember(link.memberId) : null;
    if (!member || member.status !== LoyaltyMemberStatus.ACTIVE) return this.onStart(chatId);
    try {
      await this.chat!.sendFromMember(member.organizationId, member.id, text.slice(0, CLUB_CHAT_MAX_LENGTH));
    } catch (err) {
      if (err instanceof HttpException) return { text: escapeHtml(err.message), extra: MENU };
      throw err;
    }
    const inApp = await this.chat!.isAppMember(member.id);
    return { text: `Спасибо! Сообщение передано в пекарню.${inApp ? " Ответ придёт в приложение Ar Amir, раздел «Чат»." : ""}`, extra: MENU };
  }

  async onContact(chatId: string, fromUserId: string, contact: { phone_number: string; user_id?: number }): Promise<BotReply> {
    // A forwarded contact card is somebody else's number.
    if (!contact.user_id || String(contact.user_id) !== fromUserId) {
      return { text: "Отправьте, пожалуйста, свой номер кнопкой «📱 Отправить мой номер».", extra: ASK_PHONE };
    }
    const phone = normalizeKzPhone(contact.phone_number);
    if (!phone) {
      return { text: "Бонусная программа работает с казахстанскими номерами. Этот номер не подходит." };
    }
    const pending = this.pendingLogins.get(chatId);
    this.pendingLogins.delete(chatId);
    if (pending && Date.now() - pending.at < 15 * 60_000) {
      const login = await confirmClubLogin(this.prisma, { phone, text: pending.code, channel: "TELEGRAM" });
      if (login.matched && !login.ok) return { text: login.message, extra: Markup.removeKeyboard() };
      if (login.matched) {
        const linked = await this.onContact(chatId, fromUserId, contact);
        return { text: `${login.message}\n\n${linked.text}`, extra: linked.extra };
      }
    }
    const found = await this.prisma.loyaltyMember.findMany({ where: { phone, organizationId: { notIn: await demoOrganizationIds(this.prisma) } } });
    const members = (await Promise.all(found.map((m) => this.finalMember(m.id)))).filter(
      (m): m is NonNullable<typeof m> => m !== null,
    );
    const unique = [...new Map(members.map((m) => [m.id, m])).values()];
    if (unique.length === 0) {
      return { text: "Этот номер не зарегистрирован в бонусной программе. Попросите кассира зарегистрировать вас — это займёт минуту.", extra: Markup.removeKeyboard() };
    }
    const active = unique.filter((m) => m.status === LoyaltyMemberStatus.ACTIVE);
    if (active.length === 0) {
      return { text: "Вы отозвали согласие на участие в программе. Чтобы вернуться, обратитесь к кассиру.", extra: Markup.removeKeyboard() };
    }
    for (const m of active) {
      await this.prisma.loyaltyTelegramLink.upsert({
        where: { memberId: m.id },
        create: { organizationId: m.organizationId, memberId: m.id, chatId, telegramUserId: fromUserId },
        update: { chatId, telegramUserId: fromUserId, linkedAt: new Date() },
      });
    }
    // Connecting the bot with their own number is the customer asking for these
    // messages: recorded as their consent, no extra question.
    for (const m of active) {
      if (!(await this.isSubscribed(m.id))) await this.recordTelegramConsent(m.organizationId, m.id, true, "Клиент сам подключил бота");
    }
    return { text: "Готово, вы подключены. Сюда будут приходить ваши баллы и подарки.", extra: MENU };
  }

  async setSubscription(chatId: string, granted: boolean): Promise<BotReply> {
    const links = await this.linksForChat(chatId);
    if (links.length === 0) return this.onStart(chatId);
    let changed = false;
    for (const link of links) {
      const member = await this.prisma.loyaltyMember.findUnique({ where: { id: link.memberId }, include: { consents: { orderBy: [{ recordedAt: "asc" }, { id: "asc" }] } } });
      if (!member || member.status !== LoyaltyMemberStatus.ACTIVE) continue;
      const before = consentState(member.consents);
      if (before.marketing.TELEGRAM === granted) continue;
      await this.recordTelegramConsent(member.organizationId, member.id, granted, null);
      changed = true;
    }
    if (granted) {
      return { text: changed ? "Спасибо! Уведомления включены." : "Уведомления уже включены.", extra: MENU };
    }
    return { text: changed ? "Уведомления отключены. Свои баллы вы по-прежнему можете смотреть здесь." : "Уведомления уже отключены.", extra: MENU };
  }

  async onBalance(chatId: string): Promise<BotReply> {
    const links = await this.linksForChat(chatId);
    if (links.length === 0) return this.onStart(chatId);
    const lines: string[] = [];
    for (const link of links) {
      const rows = await this.prisma.loyaltyPointsEntry.findMany({ where: { memberId: link.memberId } });
      const position = pointsPosition(
        rows.map((r) => ({ id: r.id, type: r.type, points: r.points.toNumber(), expiresAt: r.expiresAt, availableAt: r.availableAt, createdAt: r.createdAt })),
        new Date(),
      );
      lines.push(`На счёте: <b>${pointsFmt.format(position.available)}</b> баллов (1 балл = 1 ₸).`);
      const soon = position.liveLots.find((l) => !l.availableAt || l.availableAt.getTime() <= Date.now());
      if (soon) lines.push(`${pointsFmt.format(soon.remaining)} из них сгорят ${dateFmt.format(soon.expiresAt)}.`);
      if (position.pending > 0 && position.pendingFrom) {
        lines.push(`Ещё ${pointsFmt.format(position.pending)} бонусных баллов можно будет потратить с ${dateFmt.format(position.pendingFrom)}.`);
      }
    }
    return { text: lines.join("\n"), extra: MENU };
  }

  // ── messages to members ──────────────────────────────────────────────────

  // After a sale or a return: what moved and what is left. Never throws — a
  // message is a courtesy, it must not trouble the till.
  async notifyPoints(memberId: string, key: string, headline: string, redeemed: number, earned: number): Promise<void> {
    try {
      if (redeemed <= 0 && earned <= 0) return;
      const balance = (await this.points.balances((await this.orgOf(memberId)) ?? "", [memberId])).get(memberId) ?? 0;
      const parts = [headline];
      if (redeemed > 0) parts.push(`Оплачено баллами: ${pointsFmt.format(redeemed)}`);
      if (earned > 0) parts.push(`Начислено: +${pointsFmt.format(earned)}`);
      parts.push(`На счёте: <b>${pointsFmt.format(balance)}</b> баллов`);
      await this.sendToMember(memberId, parts.join("\n"), key, null);
    } catch (err) {
      this.logger.error(`Points notification for ${memberId} failed`, err instanceof Error ? err.stack : String(err));
    }
  }

  async notifySale(
    sale: { id: string; totalAmount: number; loyalty: { memberId: string; pointsRedeemed: number; pointsEarned: number } | null },
    // The level this purchase lifted the member to, if it did (the app is told).
    tierUp: { tier: LoyaltyTier; percent: number } | null = null,
  ) {
    if (!sale.loyalty) return;
    const { memberId, pointsRedeemed, pointsEarned } = sale.loyalty;
    if (tierUp) {
      await this.inApp(memberId, `tier:${sale.id}`, async () => ({
        title: `Новый уровень — ${LOYALTY_TIER_LABELS_RU[tierUp.tier]}`,
        body: `Теперь вы получаете ${pointsFmt.format(tierUp.percent)}% бонусами с каждой покупки.`,
      }));
    }
    if (pointsRedeemed <= 0 && pointsEarned <= 0) return;
    const told = await this.inApp(memberId, `sale:${sale.id}`, async () => {
      const balance = await this.balanceOf(memberId);
      const parts = [
        ...(pointsEarned > 0 ? [`Начислено: +${pointsFmt.format(pointsEarned)}`] : []),
        ...(pointsRedeemed > 0 ? [`Оплачено бонусами: ${pointsFmt.format(pointsRedeemed)}`] : []),
        `На счёте: ${pointsFmt.format(balance)}`,
      ];
      return { title: `Спасибо за покупку на ${moneyFmt.format(sale.totalAmount)} ₸!`, body: parts.join(" · ") };
    });
    if (told) return;
    if (await this.useWhatsApp(memberId, "whatsappSaleNotices", "purchase")) {
      await this.viaWhatsApp(memberId, "purchase", (balance) => [moneyFmt.format(sale.totalAmount), pointsFmt.format(pointsEarned), pointsFmt.format(pointsRedeemed), pointsFmt.format(balance)], `sale:${sale.id}`, null);
    } else if (await this.viaTelegram(memberId)) {
      await this.notifyPoints(memberId, `sale:${sale.id}`, `Спасибо за покупку на ${moneyFmt.format(sale.totalAmount)} ₸!`, pointsRedeemed, pointsEarned);
    }
  }

  async notifyReturn(memberId: string, saleReturnId: string, refunded: number, reversed: number) {
    if (refunded <= 0 && reversed <= 0) return;
    const told = await this.inApp(memberId, `return:${saleReturnId}`, async () => {
      const balance = await this.balanceOf(memberId);
      const parts = [
        ...(refunded > 0 ? [`Бонусы вернулись: +${pointsFmt.format(refunded)}`] : []),
        ...(reversed > 0 ? [`Начисление отменено: −${pointsFmt.format(reversed)}`] : []),
        `На счёте: ${pointsFmt.format(balance)}`,
      ];
      return { title: "Оформлен возврат товара", body: parts.join(" · ") };
    });
    if (told) return;
    if (await this.useWhatsApp(memberId, "whatsappSaleNotices", "return")) {
      await this.viaWhatsApp(memberId, "return", (balance) => [pointsFmt.format(refunded), pointsFmt.format(reversed), pointsFmt.format(balance)], `return:${saleReturnId}`, null);
      return;
    }
    if (!(await this.viaTelegram(memberId))) return;
    try {
      const balance = (await this.points.balances((await this.orgOf(memberId)) ?? "", [memberId])).get(memberId) ?? 0;
      const parts = ["Оформлен возврат товара."];
      if (refunded > 0) parts.push(`Баллы, которыми вы платили, вернулись: +${pointsFmt.format(refunded)}`);
      if (reversed > 0) parts.push(`Начисление за возвращённый товар отменено: −${pointsFmt.format(reversed)}`);
      parts.push(`На счёте: <b>${pointsFmt.format(balance)}</b> баллов`);
      await this.sendToMember(memberId, parts.join("\n"), `return:${saleReturnId}`, null);
    } catch (err) {
      this.logger.error(`Return notification for ${memberId} failed`, err instanceof Error ? err.stack : String(err));
    }
  }

  // Once a day (12:05 Almaty — the server is likely awake then; on a sleeping free
  // instance a missed day is caught up the next one, the key prevents repeats).
  @Cron("5 7 * * *")
  async remindExpiringPoints(): Promise<number> {
    const whatsapp = this.whatsapp?.isEnabled() ? await this.whatsapp.reachableMemberIds() : [];
    // Everyone with the app: the reminder is written into their chat, and rings the phones that allowed it.
    const inApp = [
      ...(this.push ? (await this.prisma.clubPushSubscription.findMany({ select: { memberId: true }, distinct: ["memberId"] })).map((d) => d.memberId) : []),
      ...(this.chat ? await this.chat.allAppMemberIds() : []),
    ];
    if (!this.isEnabled() && whatsapp.length === 0 && inApp.length === 0) return 0;
    const links = this.isEnabled() ? await this.prisma.loyaltyTelegramLink.findMany({ select: { memberId: true } }) : [];
    const now = new Date();
    let sent = 0;
    for (const memberId of new Set([...whatsapp, ...inApp, ...links.map((l) => l.memberId)])) {
      try {
        const rows = await this.prisma.loyaltyPointsEntry.findMany({ where: { memberId } });
        const position = pointsPosition(
          rows.map((r) => ({ id: r.id, type: r.type, points: r.points.toNumber(), expiresAt: r.expiresAt, availableAt: r.availableAt, createdAt: r.createdAt })),
          now,
        );
        const soon = position.liveLots.filter((l) => l.expiresAt.getTime() - now.getTime() <= EXPIRY_NOTICE_DAYS * DAY);
        if (soon.length === 0) continue;
        const amount = soon.reduce((s, l) => s + l.remaining, 0);
        if (amount < 1) continue;
        const first = soon[0].expiresAt;
        const key = `expiry:${first.toISOString().slice(0, 10)}`;
        const told = await this.inApp(memberId, key, async () => ({
          title: "Бонусы скоро сгорят",
          body: `${pointsFmt.format(amount)} бонусов сгорят ${dateFmt.format(first)}. Приходите — оплатите ими часть покупки!`,
        }));
        if (told) {
          sent += 1;
        } else if (await this.useWhatsApp(memberId, "whatsappExpiryNotices", "expiring")) {
          if (await this.viaWhatsApp(memberId, "expiring", () => [pointsFmt.format(amount), dateFmt.format(first)], key, null)) sent += 1;
        } else if (await this.viaTelegram(memberId)) {
          const text = `${pointsFmt.format(amount)} ваших баллов сгорят ${dateFmt.format(first)}. Приходите — оплатите ими часть покупки!`;
          if (await this.sendToMember(memberId, text, key, null)) sent += 1;
        }
      } catch (err) {
        this.logger.error(`Expiry reminder for ${memberId} failed`, err instanceof Error ? err.stack : String(err));
      }
    }
    return sent;
  }

  // A message written by the owner (e.g. to the churn radar list).
  async sendManual(user: AuthenticatedUser, memberIds: string[], text: string): Promise<SendLoyaltyTelegramResultDto> {
    if (!this.isEnabled() && !this.whatsapp?.isEnabled() && !this.push) throw new BadRequestException("Не подключены ни WhatsApp, ни Telegram-бот");
    const clean = text.trim();
    const members = await this.prisma.loyaltyMember.findMany({ where: { id: { in: [...new Set(memberIds)] }, organizationId: user.organizationId }, select: { id: true } });
    const key = `manual:${Date.now()}`;
    let sent = 0;
    for (const m of members) {
      const ok = (await this.inApp(m.id, key, async () => ({ title: null, body: clean }), { id: user.id, fullName: user.fullName }))
        ? true
        : (await this.useWhatsApp(m.id, null, "news"))
          ? await this.viaWhatsApp(m.id, "news", () => [clean], key, user.id)
          : (await this.viaTelegram(m.id)) && (await this.sendToMember(m.id, escapeHtml(clean), key, user.id));
      if (ok) sent += 1;
    }
    return { sent, skipped: memberIds.length - sent };
  }

  // A birthday gift was just granted.
  // `early`: given before the day itself.
  async notifyBirthday(
    memberId: string,
    name: string,
    points: number,
    lastDay: Date,
    key: string,
    extra: { early?: boolean } = {},
  ): Promise<boolean> {
    const greeting = extra.early ? `${name}, с наступающим днём рождения! 🎂` : `С днём рождения, ${name}! 🎂`;
    try {
      const told = await this.inApp(memberId, key, async () => ({
        title: greeting,
        body: `Дарим ${pointsFmt.format(points)} бонусов — потратьте их до ${dateFmt.format(lastDay)}.`,
      }));
      if (told) return true;
      if (await this.useWhatsApp(memberId, "whatsappBirthdayNotices", "birthday")) {
        return await this.viaWhatsApp(memberId, "birthday", () => [name, pointsFmt.format(points), dateFmt.format(lastDay)], key, null);
      }
      if (!(await this.viaTelegram(memberId))) return false;
      const text = `${escapeHtml(greeting)}\nДарим ${pointsFmt.format(points)} баллов — потратьте их до ${dateFmt.format(lastDay)}.`;
      return await this.sendToMember(memberId, text, key, null);
    } catch (err) {
      this.logger.error(`Birthday message for ${memberId} failed`, err instanceof Error ? err.stack : String(err));
      return false;
    }
  }

  // «Давно вас не видели»: into the app's chat, ringing the phone; Telegram for whoever has
  // no app notifications. Never WhatsApp — it is paid, and nobody agreed to that expense.
  async notifyComeback(memberId: string, text: string, key: string): Promise<boolean> {
    try {
      if (await this.inApp(memberId, key, async () => ({ title: null, body: text }))) return true;
      return (await this.viaTelegram(memberId)) && (await this.sendToMember(memberId, escapeHtml(text), key, null));
    } catch (err) {
      this.logger.error(`Comeback message for ${memberId} failed`, err instanceof Error ? err.stack : String(err));
      return false;
    }
  }

  // WhatsApp is the main channel: it takes a notice when it is connected, the
  // member has agreed to it, this kind of notice is switched on and Meta has
  // approved its template. Decided BEFORE sending and never from a send result,
  // so a notice already sent (its key claimed) cannot fall through to Telegram.
  private async useWhatsApp(
    memberId: string,
    setting: "whatsappSaleNotices" | "whatsappExpiryNotices" | "whatsappBirthdayNotices" | null,
    template: WhatsAppTemplateKey,
  ): Promise<boolean> {
    try {
      if (!this.whatsapp?.isEnabled()) return false;
      if (setting) {
        const organizationId = await this.orgOf(memberId);
        if (!organizationId || !(await this.points.getSettings(organizationId))[setting]) return false;
      }
      return await this.whatsapp.canSend(memberId, template);
    } catch (err) {
      this.logger.error(`WhatsApp check for ${memberId} failed`, err instanceof Error ? err.stack : String(err));
      return false;
    }
  }

  // The customer app comes first: free, and the member asked for it. A notice is
  // written into the member's chat in the app (whoever is signed in), and rings
  // the phones that allowed notifications. Returns whether a phone was rung —
  // decided BEFORE sending, so the notice then goes to no other channel; a
  // member with the app but silent phones still gets it on WhatsApp / Telegram.
  private async inApp(
    memberId: string,
    key: string,
    build: () => Promise<{ title: string | null; body: string; picture?: string }>,
    by?: { id: string; fullName: string },
  ): Promise<boolean> {
    try {
      const [signedIn, phones] = await Promise.all([this.chat ? this.chat.isAppMember(memberId) : false, this.push ? this.push.hasDevices(memberId) : false]);
      if (!signedIn && !phones) return false;
      const message = await build();
      if (signedIn) await this.chat!.notice(memberId, key, message, by);
      if (phones) await this.push!.send(memberId, key, { title: message.title ?? "Ar Amir", body: message.body, url: signedIn ? "/app?tab=chat" : undefined });
      return phones;
    } catch (err) {
      this.logger.error(`App notice for ${memberId} failed`, err instanceof Error ? err.stack : String(err));
      return false;
    }
  }

  private async balanceOf(memberId: string): Promise<number> {
    const organizationId = await this.orgOf(memberId);
    return organizationId ? ((await this.points.balances(organizationId, [memberId])).get(memberId) ?? 0) : 0;
  }

  // Telegram, for whoever WhatsApp does not cover and who linked the bot.
  private async viaTelegram(memberId: string): Promise<boolean> {
    return this.isEnabled() && (await this.reachableIds([memberId])).has(memberId);
  }

  // Telegram fetches the picture from our site once; after that its own copy is used.
  private pictureIds = new Map<string, string>();
  private async sendPhoto(bot: Telegraf, chatId: string, picture: string, text: string): Promise<void> {
    const attempt = async () => {
      const sent = await bot.telegram.sendPhoto(chatId, this.pictureIds.get(picture) ?? `${PUBLIC_SITE}${picture}`, { caption: text, parse_mode: "HTML" });
      const own = sent.photo?.[sent.photo.length - 1]?.file_id;
      if (own) this.pictureIds.set(picture, own);
    };
    try {
      await attempt();
    } catch (err) {
      // «Too many requests»: wait as long as Telegram asks, once.
      const wait = (err as { response?: { parameters?: { retry_after?: number } } }).response?.parameters?.retry_after;
      if (!wait || wait > 60) throw err;
      await new Promise((r) => setTimeout(r, (wait + 1) * 1000));
      await attempt();
    }
  }

  // A picture with a text («Открытка всем»), by the first way that rings: the app, else
  // Telegram; without either it waits in the app's chat. Safe to repeat with the same key.
  async sendPicture(memberId: string, message: { text: string; picture: string }, key: string): Promise<"APP" | "TELEGRAM" | "CHAT" | "NONE"> {
    try {
      if (await this.inApp(memberId, key, async () => ({ title: null, body: message.text, picture: message.picture }))) return "APP";
      if (await this.prisma.loyaltyMessageLog.findUnique({ where: { memberId_key: { memberId, key } } })) return "TELEGRAM";
      if ((await this.viaTelegram(memberId)) && (await this.sendToMember(memberId, escapeHtml(message.text), key, null, message.picture))) return "TELEGRAM";
      return this.chat && (await this.chat.isAppMember(memberId)) ? "CHAT" : "NONE";
    } catch (err) {
      this.logger.error(`Picture for ${memberId} failed`, err instanceof Error ? err.stack : String(err));
      return "NONE";
    }
  }

  // Never throws.
  private async viaWhatsApp(memberId: string, template: WhatsAppTemplateKey, params: (balance: number) => string[], key: string, sentById: string | null): Promise<boolean> {
    try {
      if (!this.whatsapp) return false;
      const organizationId = await this.orgOf(memberId);
      const balance = organizationId ? ((await this.points.balances(organizationId, [memberId])).get(memberId) ?? 0) : 0;
      return await this.whatsapp.sendTemplate(memberId, template, params(balance), key, sentById);
    } catch (err) {
      this.logger.error(`WhatsApp notice for ${memberId} failed`, err instanceof Error ? err.stack : String(err));
      return false;
    }
  }

  // The bot's @username for the app's deep link (null while it is not running).
  botUsername(): string | null {
    return this.isEnabled() ? this.username : null;
  }

  async status(organizationId: string): Promise<LoyaltyTelegramStatusDto> {
    if (this.bot && (!this.username || this.problem) && Date.now() - this.lastAttempt > 30_000) await this.connect();
    if (this.bot && this.username && Date.now() - this.lastWebhookCheck > 30_000) await this.checkWebhook().catch(() => undefined);
    const links = await this.prisma.loyaltyTelegramLink.findMany({ where: { organizationId }, select: { memberId: true } });
    const reachable = await this.reachableIds(links.map((l) => l.memberId));
    return {
      enabled: this.isEnabled() && this.username !== null,
      username: this.username,
      problem: this.bot ? (this.problem ?? this.webhookProblem) : null,
      linkedMembers: links.length,
      reachableMembers: reachable.size,
    };
  }

  // Who can be messaged right now: linked, ACTIVE, TELEGRAM consent granted.
  async reachableIds(memberIds: string[]): Promise<Set<string>> {
    if (memberIds.length === 0) return new Set();
    const members = await this.prisma.loyaltyMember.findMany({
      // A sandbox («Песочница») customer is invented: never messaged from the real bot.
      where: { id: { in: memberIds }, status: LoyaltyMemberStatus.ACTIVE, telegramLink: { isNot: null }, organizationId: { notIn: await demoOrganizationIds(this.prisma) } },
      include: { consents: { orderBy: [{ recordedAt: "asc" }, { id: "asc" }] } },
    });
    return new Set(members.filter((m) => consentState(m.consents).marketing.TELEGRAM).map((m) => m.id));
  }

  // The single gate every outgoing message passes. Returns whether it went out.
  async sendToMember(memberId: string, text: string, key: string, sentById: string | null, picture?: string): Promise<boolean> {
    if (!this.transport) return false;
    const reachable = await this.reachableIds([memberId]);
    if (!reachable.has(memberId)) return false;
    const link = await this.prisma.loyaltyTelegramLink.findUnique({ where: { memberId } });
    if (!link) return false;
    // Claim the key first: two parallel attempts never both send.
    try {
      await this.prisma.loyaltyMessageLog.create({ data: { organizationId: link.organizationId, memberId, key, text, sentById } });
    } catch {
      return false;
    }
    try {
      if (picture && this.transport.photo) await this.transport.photo(link.chatId, picture, text);
      else await this.transport.send(link.chatId, text);
      return true;
    } catch (err) {
      const code = (err as { response?: { error_code?: number } }).response?.error_code;
      if (code === 403) {
        // The customer blocked the bot: that is a withdrawal, recorded as one.
        await this.prisma.loyaltyTelegramLink.delete({ where: { memberId } }).catch(() => undefined);
        const member = await this.prisma.loyaltyMember.findUnique({ where: { id: memberId }, include: { consents: { orderBy: [{ recordedAt: "asc" }, { id: "asc" }] } } });
        if (member) await this.recordTelegramConsent(member.organizationId, memberId, false, "Клиент заблокировал бота");
      }
      await this.prisma.loyaltyMessageLog.deleteMany({ where: { memberId, key } }).catch(() => undefined);
      this.logger.warn(`Message to member ${memberId} not delivered (${code ?? "error"})`);
      return false;
    }
  }

  // ── helpers ───────────────────────────────────────────────────────────────

  private async recordTelegramConsent(organizationId: string, memberId: string, granted: boolean, note: string | null) {
    await recordChannelConsent(this.prisma, {
      organizationId,
      memberId,
      channel: LoyaltyConsentChannel.TELEGRAM,
      granted,
      source: LoyaltyConsentSource.TELEGRAM_BOT,
      recordedByName: BOT_NAME,
      note,
    });
  }

  private async isSubscribed(memberId: string): Promise<boolean> {
    const consents = await this.prisma.loyaltyConsent.findMany({ where: { memberId }, orderBy: [{ recordedAt: "asc" }, { id: "asc" }] });
    return consentState(consents).marketing.TELEGRAM;
  }

  private linksForChat(chatId: string) {
    return this.prisma.loyaltyTelegramLink.findMany({ where: { chatId } });
  }

  private async orgOf(memberId: string): Promise<string | null> {
    return (await this.prisma.loyaltyMember.findUnique({ where: { id: memberId }, select: { organizationId: true } }))?.organizationId ?? null;
  }

  private async finalMember(memberId: string) {
    let current = await this.prisma.loyaltyMember.findUnique({ where: { id: memberId } });
    for (let hop = 0; current?.mergedIntoId && hop < MAX_MERGE_HOPS; hop += 1) {
      current = await this.prisma.loyaltyMember.findUnique({ where: { id: current.mergedIntoId } });
    }
    return current;
  }
}
