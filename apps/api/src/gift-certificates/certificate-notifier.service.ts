import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { GiftCertificate } from "@prisma/client";
import { GIFT_CERTIFICATE_CANCEL_ROLES, GIFT_CERTIFICATE_PAYMENT_LABELS_RU, GiftCertificatePayment } from "@bakery-os/shared";
import { PrismaService } from "../prisma/prisma.service";
import { businessDateOf } from "../reconciliation/reconciliation.service";
import { TelegramBotService } from "../telegram/telegram-bot.service";
import { escapeHtml, formatMoney } from "../telegram/telegram-format";
import { CertificateNews, onCertificateNews } from "./certificate-news";

const time = (d: Date) => d.toLocaleString("ru-RU", { timeZone: "Asia/Almaty", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
const line = (...parts: (string | null | undefined)[]) => parts.filter(Boolean).map((p) => escapeHtml(p!)).join(" · ");

// The message about one certificate, as its row stands after the event.
export function certificateMessage(kind: CertificateNews["kind"], c: GiftCertificate): string {
  const name = `сертификат № ${c.number} на ${formatMoney(c.amount.toNumber())}`;
  const how = c.payment ? GIFT_CERTIFICATE_PAYMENT_LABELS_RU[c.payment as GiftCertificatePayment] : null;
  if (kind === "SOLD") return `🎁 <b>${c.paid ? "Продан" : "Подарен"} ${name}</b>\n${line(c.paid ? how : null, c.locationName, c.issuedByName)}`;
  if (kind === "REISSUED") return `↩️ <b>Возврат: выдан новый ${name}</b>\n${line(c.locationName, c.issuedByName)}`;
  if (kind === "CANCELLED") {
    return `❌ <b>Аннулирован ${name}</b>\n${line(c.cancelRefunded ? "Деньги возвращены" : null, c.cancelledByName)}\n${line(c.cancelReason && `Причина: ${c.cancelReason}`)}`;
  }
  // Sold and spent within one day at one point: how a photographed barcode would be spent.
  const suspicious = c.usedAt && c.usedLocationName === c.locationName && businessDateOf(c.issuedAt) === businessDateOf(c.usedAt);
  return (
    `✅ <b>Использован ${name}</b>\n${line(`Чек № ${c.usedSaleNumber}`, formatMoney(c.usedAmount?.toNumber() ?? 0), c.usedLocationName, c.usedByName)}\n` +
    `${line(`${c.paid ? "Продан" : "Подарен"} ${time(c.issuedAt)}`, c.locationName, c.issuedByName)}` +
    (suspicious ? "\n⚠️ Продан и использован в один день на одной точке" : "")
  );
}

// Every sale, use and cancellation of a gift certificate goes to the owner's and administrators' Telegram:
// whoever would misuse one works at the till, so the till is not where it can be noticed.
@Injectable()
export class CertificateNotifier implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(CertificateNotifier.name);
  private stop?: () => void;

  constructor(
    private prisma: PrismaService,
    private telegram: TelegramBotService,
  ) {}

  onModuleInit(): void {
    this.stop = onCertificateNews((news) => void this.tell(news));
  }

  onModuleDestroy(): void {
    this.stop?.();
  }

  // Never throws and is never awaited by the till.
  async tell(news: CertificateNews): Promise<void> {
    try {
      if (!this.telegram.isEnabled()) return;
      const { organizationId } = news;
      const [users, rows] = await Promise.all([
        this.prisma.user.findMany({
          where: { organizationId, isActive: true, telegramId: { not: null }, role: { in: GIFT_CERTIFICATE_CANCEL_ROLES } },
          select: { telegramId: true },
        }),
        this.prisma.giftCertificate.findMany({
          where: { organizationId, ...(news.usedSaleId ? { usedSaleId: news.usedSaleId } : { id: { in: news.ids ?? [] } }) },
          orderBy: { number: "asc" },
        }),
      ]);
      if (users.length === 0 || rows.length === 0) return;
      const text = rows.map((c) => certificateMessage(news.kind, c)).join("\n\n");
      for (const u of users) {
        await this.telegram.sendMessage(u.telegramId!, text).catch((err) => this.logger.warn(`Telegram: ${err instanceof Error ? err.message : err}`));
      }
    } catch (err) {
      this.logger.warn(`Certificate message failed: ${err instanceof Error ? err.message : err}`);
    }
  }
}
