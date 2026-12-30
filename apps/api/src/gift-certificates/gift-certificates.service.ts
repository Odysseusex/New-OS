import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { GiftCertificate, Prisma } from "@prisma/client";
import {
  CashAccountType,
  CashMovementType,
  GIFT_CERTIFICATE_CANCEL_ROLES,
  GIFT_CERTIFICATE_GIFT_ROLES,
  GIFT_CERTIFICATE_VIEW_ROLES,
  GiftCertificateDto,
  GiftCertificatePayment,
  GiftCertificateStatus,
  parseCertificateBarcode,
  Role,
  TILL_ROLES,
} from "@bakery-os/shared";
import { AuthenticatedUser } from "../auth/auth.types";
import { recordAudit } from "../audit/audit";
import { requireLocationScope } from "../common/location-scope";
import { nonCashAccountFor } from "../common/non-cash-account";
import { assertPersonalTill } from "../common/shared-till";
import { FiscalSettings } from "../fiscal/fiscal.settings";
import { CashMovementsService } from "../finance/cash-movements.service";
import { PrismaService } from "../prisma/prisma.service";
import { businessDateOf, businessDayRange } from "../reconciliation/reconciliation.service";
import { tellCertificateNews } from "./certificate-news";
import { burnRest, certificateAccountId, certificateRefusal, createCertificate } from "./gift-certificate-core";
import { CancelGiftCertificateDto, IssueGiftCertificateDto, PrepareGiftCertificatesDto, SellGiftCertificateDto } from "./gift-certificates.dto";

const LIST_LIMIT = 500;
// A resent «Продать» whose answer was lost: the paper this same cashier has just sold is their own sale.
const RESENT_WITHIN_MS = 15 * 60_000;

// `withCode`: only where the paper itself is being made — a list never carries what can be spent.
export function toCertificateDto(c: GiftCertificate, withCode: boolean, now = new Date()): GiftCertificateDto {
  return {
    id: c.id,
    number: c.number,
    code: withCode && (certificateRefusal(c, now) === null || (c.status === "PREPARED" && c.expiresAt > now)) ? c.code : null,
    codeTail: `•••• ${c.code.slice(-4)}`,
    amount: c.amount.toNumber(),
    status: c.status as GiftCertificateStatus,
    expired: (c.status === "ACTIVE" || c.status === "PREPARED") && c.expiresAt <= now,
    payment: c.payment as GiftCertificatePayment | null,
    paid: c.paid,
    recipient: c.recipient,
    issuedAt: c.issuedAt.toISOString(),
    preparedAt: c.preparedAt?.toISOString() ?? null,
    expiresAt: c.expiresAt.toISOString(),
    issuedByName: c.issuedByName,
    locationName: c.locationName,
    usedAt: c.usedAt?.toISOString() ?? null,
    usedByName: c.usedByName,
    usedLocationName: c.usedLocationName,
    usedSaleId: c.usedSaleId,
    usedSaleNumber: c.usedSaleNumber,
    usedAmount: c.usedAmount?.toNumber() ?? null,
    cancelledAt: c.cancelledAt?.toISOString() ?? null,
    cancelledByName: c.cancelledByName,
    cancelReason: c.cancelReason,
  };
}

@Injectable()
export class GiftCertificatesService {
  constructor(
    private prisma: PrismaService,
    private cash: CashMovementsService,
    private fiscalSettings: FiscalSettings,
  ) {}

  async issue(user: AuthenticatedUser, dto: IssueGiftCertificateDto): Promise<GiftCertificateDto> {
    assertPersonalTill(user);
    // The till only sells paper that somebody else made (the owner's rule): a cashier never makes one.
    if (this.atTill(user)) throw new ForbiddenException("На кассе продаются только готовые сертификаты — отсканируйте штрихкод с бумаги");
    const gift = dto.payment === GiftCertificatePayment.GIFT;
    if (gift && !GIFT_CERTIFICATE_GIFT_ROLES.includes(user.role as Role)) {
      throw new ForbiddenException("Подарить сертификат от пекарни может только владелец или администратор");
    }
    const location = await this.pointOf(user, dto.locationId, gift);
    const again = () =>
      dto.clientId ? this.prisma.giftCertificate.findFirst({ where: { organizationId: user.organizationId, clientId: dto.clientId } }) : Promise.resolve(null);
    const made = await again();
    if (made) return toCertificateDto(made, true);

    try {
      const row = await this.prisma.$transaction(async (tx) => {
        const certificate = await createCertificate(tx, user, {
          amount: dto.amount,
          paid: !gift,
          payment: dto.payment,
          recipient: dto.recipient?.trim() || null,
          location,
          clientId: dto.clientId,
          terminal: dto.terminalPayment ?? null,
        });
        if (!gift && location) await this.takeMoney(tx, user, certificate, dto.payment, location);
        await recordAudit(tx, {
          organizationId: user.organizationId,
          actorId: user.id,
          action: "giftCertificate.issue",
          entityType: "GiftCertificate",
          entityId: certificate.id,
          after: { number: certificate.number, amount: dto.amount, payment: dto.payment, recipient: certificate.recipient, location: location?.name ?? null },
        });
        return certificate;
      });
      tellCertificateNews({ kind: "SOLD", organizationId: user.organizationId, ids: [row.id] });
      return toCertificateDto(row, true);
    } catch (err) {
      // The same press sent twice at once: the second finds what the first has just made.
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
        const twin = await again();
        if (twin) return toCertificateDto(twin, true);
      }
      throw err;
    }
  }

  // Papers made ahead: no money, no obligation, nothing in any book until a till sells one.
  async prepare(user: AuthenticatedUser, dto: PrepareGiftCertificatesDto): Promise<GiftCertificateDto[]> {
    const clientIds = Array.from({ length: dto.count }, (_, i) => `${dto.clientId}:${i + 1}`);
    const made = () => this.prisma.giftCertificate.findMany({ where: { organizationId: user.organizationId, clientId: { in: clientIds } }, orderBy: { number: "asc" } });
    const already = await made();
    if (already.length > 0) return already.map((c) => toCertificateDto(c, true));
    const rows = await this.prisma.$transaction(async (tx) => {
      const out: GiftCertificate[] = [];
      for (const clientId of clientIds) {
        out.push(await createCertificate(tx, user, { amount: dto.amount, paid: false, payment: null, location: null, clientId, prepared: true }));
      }
      await recordAudit(tx, {
        organizationId: user.organizationId,
        actorId: user.id,
        action: "giftCertificate.prepare",
        entityType: "GiftCertificate",
        entityId: out[0].id,
        after: { amount: dto.amount, count: out.length, numbers: `${out[0].number}–${out[out.length - 1].number}` },
      });
      return out;
    });
    return rows.map((c) => toCertificateDto(c, true));
  }

  // The till sells a prepared one: from here on it is an ordinary bought (or given) certificate.
  async sell(user: AuthenticatedUser, dto: SellGiftCertificateDto): Promise<GiftCertificateDto> {
    assertPersonalTill(user);
    const gift = dto.payment === GiftCertificatePayment.GIFT;
    if (gift && !GIFT_CERTIFICATE_GIFT_ROLES.includes(user.role as Role)) {
      throw new ForbiddenException("Подарить сертификат от пекарни может только владелец или администратор");
    }
    const code = parseCertificateBarcode(dto.code);
    if (!code) throw new BadRequestException("Это не подарочный сертификат");
    const location = await this.pointOf(user, dto.locationId, gift);
    let resent = false;
    const row = await this.prisma.$transaction(async (tx) => {
      // The organization's row first, like every other certificate document: one may make the hidden account.
      await tx.$queryRaw`SELECT id FROM organizations WHERE id = ${user.organizationId} FOR UPDATE`;
      const now = new Date();
      const claimed = await tx.giftCertificate.updateMany({
        where: { organizationId: user.organizationId, code, status: "PREPARED", expiresAt: { gt: now } },
        data: {
          status: "ACTIVE",
          paid: !gift,
          payment: dto.payment,
          issuedAt: now,
          issuedById: user.id,
          issuedByName: user.fullName,
          locationId: location?.id ?? null,
          locationName: location?.name ?? null,
          terminalMethod: dto.terminalPayment?.method ?? null,
          terminalTransactionId: dto.terminalPayment?.transactionId ?? null,
        },
      });
      const certificate = await tx.giftCertificate.findFirst({ where: { organizationId: user.organizationId, code } });
      if (!certificate) throw new NotFoundException("Сертификат не найден — такого номера мы не выпускали");
      if (claimed.count === 0) {
        const ownResend =
          certificate.status === "ACTIVE" &&
          certificate.preparedAt !== null &&
          certificate.issuedById === user.id &&
          certificate.payment === dto.payment &&
          certificate.locationId === (location?.id ?? null) &&
          certificate.terminalTransactionId === (dto.terminalPayment?.transactionId ?? null) &&
          now.getTime() - certificate.issuedAt.getTime() < RESENT_WITHIN_MS;
        if (ownResend) {
          resent = true;
          return certificate;
        }
        throw new BadRequestException(
          certificate.status === "ACTIVE" ? `Сертификат № ${certificate.number} уже продан` : (certificateRefusal(certificate, now) ?? "Сертификат нельзя продать"),
        );
      }
      if (!gift && location) await this.takeMoney(tx, user, certificate, dto.payment, location);
      await recordAudit(tx, {
        organizationId: user.organizationId,
        actorId: user.id,
        action: "giftCertificate.sell",
        entityType: "GiftCertificate",
        entityId: certificate.id,
        after: { number: certificate.number, amount: certificate.amount.toNumber(), payment: dto.payment, location: location?.name ?? null },
      });
      return certificate;
    });
    if (!resent) tellCertificateNews({ kind: "SOLD", organizationId: user.organizationId, ids: [row.id] });
    return toCertificateDto(row, false);
  }

  // The till reads a scanned certificate before the payment. Reading it spends nothing; one not sold yet
  // comes back as PREPARED, and the till offers to sell it.
  async lookup(user: AuthenticatedUser, raw: string): Promise<GiftCertificateDto> {
    const code = parseCertificateBarcode(raw ?? "");
    if (!code) throw new BadRequestException("Это не подарочный сертификат");
    const row = await this.prisma.giftCertificate.findFirst({ where: { organizationId: user.organizationId, code } });
    if (!row) throw new NotFoundException("Сертификат не найден — такого номера мы не выпускали");
    const unsold = row.status === "PREPARED" && row.expiresAt > new Date();
    const refusal = certificateRefusal(row);
    if (refusal && !unsold) throw new BadRequestException(refusal);
    return toCertificateDto(row, true);
  }

  private atTill(user: AuthenticatedUser): boolean {
    return (TILL_ROLES as readonly Role[]).includes(user.role as Role);
  }

  // A gift belongs to no point; a bought one is money in some point's till or bank.
  private async pointOf(user: AuthenticatedUser, asked: string | undefined, gift: boolean): Promise<{ id: string; name: string } | null> {
    if (!gift && this.fiscalSettings.isEnabled()) {
      throw new BadRequestException("Продажа сертификата через фискальную кассу ещё не настроена");
    }
    if (gift && !asked && !user.locationId) return null;
    const location = await this.prisma.location.findFirst({ where: { id: requireLocationScope(user, asked), organizationId: user.organizationId }, select: { id: true, name: true } });
    if (!location) throw new NotFoundException("Точка не найдена");
    return location;
  }

  private async takeMoney(tx: Prisma.TransactionClient, user: AuthenticatedUser, certificate: GiftCertificate, payment: GiftCertificatePayment, location: { id: string; name: string }): Promise<void> {
    const target = payment === GiftCertificatePayment.CASH ? await this.tillAccount(tx, user.organizationId, location) : await nonCashAccountFor(tx, user.organizationId, location.id);
    if (!target) throw new BadRequestException("Не настроен банковский счёт для оплат картой (Финансы → Банк и касса)");
    await this.move(tx, user, certificate, await certificateAccountId(tx, user.organizationId), target, `Продан подарочный сертификат № ${certificate.number}`);
  }

  private seesAll(user: AuthenticatedUser): boolean {
    return GIFT_CERTIFICATE_VIEW_ROLES.includes(user.role as Role);
  }

  // The till's staff see what their own point made today (to print it again); the others see everything.
  private scope(user: AuthenticatedUser): Prisma.GiftCertificateWhereInput {
    if (this.seesAll(user)) return { organizationId: user.organizationId };
    const { start, end } = businessDayRange(businessDateOf(new Date()));
    return { organizationId: user.organizationId, locationId: user.locationId ?? "-", issuedAt: { gte: start, lt: end } };
  }

  async list(user: AuthenticatedUser, today = false): Promise<GiftCertificateDto[]> {
    const { start, end } = businessDayRange(businessDateOf(new Date()));
    const rows = await this.prisma.giftCertificate.findMany({
      where: { AND: [this.scope(user), today ? { issuedAt: { gte: start, lt: end } } : {}] },
      orderBy: { number: "desc" },
      take: LIST_LIMIT,
    });
    return rows.map((r) => toCertificateDto(r, false));
  }

  // One certificate with its barcode: to print it or send it again. A cashier needs that only for one a
  // return has just made; the sold ones are paper in the buyer's hands, and a second copy could be spent.
  async get(user: AuthenticatedUser, id: string): Promise<GiftCertificateDto> {
    const row = await this.prisma.giftCertificate.findFirst({ where: { AND: [this.scope(user), { id }] } });
    if (!row) throw new NotFoundException("Сертификат не найден");
    return toCertificateDto(row, !this.atTill(user) || row.saleReturnId !== null);
  }

  async cancel(user: AuthenticatedUser, id: string, dto: CancelGiftCertificateDto): Promise<GiftCertificateDto> {
    if (!GIFT_CERTIFICATE_CANCEL_ROLES.includes(user.role as Role)) throw new ForbiddenException("Аннулировать сертификат может только владелец или администратор");
    const found = await this.prisma.giftCertificate.findFirst({ where: { id, organizationId: user.organizationId } });
    if (!found) throw new NotFoundException("Сертификат не найден");
    if (found.status !== "ACTIVE" && found.status !== "PREPARED") throw new BadRequestException(certificateRefusal(found) ?? "Сертификат нельзя аннулировать");
    const row = await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.giftCertificate.updateMany({
        where: { id, status: found.status },
        data: { status: "CANCELLED", cancelledAt: new Date(), cancelledByName: user.fullName, cancelReason: dto.reason.trim(), cancelRefunded: found.paid ? dto.refund : null },
      });
      if (claimed.count === 0) throw new BadRequestException("Сертификат уже использован или аннулирован");
      if (found.paid) {
        const clearing = await certificateAccountId(tx, user.organizationId);
        if (dto.refund) {
          // Back out of the account its money came into; one made by a return goes out of a till.
          const came = await tx.cashMovement.findFirst({ where: { giftCertificateId: id, type: CashMovementType.TRANSFER_IN }, select: { accountId: true } });
          const location = found.locationId ? await tx.location.findFirst({ where: { id: found.locationId, organizationId: user.organizationId }, select: { id: true, name: true } }) : null;
          const from = came?.accountId ?? (location ? await this.tillAccount(tx, user.organizationId, location) : null);
          if (!from) throw new BadRequestException("Не найден счёт, с которого вернуть деньги");
          await this.move(tx, user, found, from, clearing, `Возврат денег за сертификат № ${found.number}`);
        } else {
          await burnRest(tx, this.cash, user, found, found.amount.toNumber(), clearing);
        }
      }
      await recordAudit(tx, {
        organizationId: user.organizationId,
        actorId: user.id,
        action: "giftCertificate.cancel",
        entityType: "GiftCertificate",
        entityId: id,
        after: { number: found.number, amount: found.amount.toNumber(), refund: found.paid ? dto.refund : null },
        reason: dto.reason.trim(),
      });
      return tx.giftCertificate.findUniqueOrThrow({ where: { id } });
    });
    tellCertificateNews({ kind: "CANCELLED", organizationId: user.organizationId, ids: [id] });
    return toCertificateDto(row, false);
  }

  private async tillAccount(tx: Prisma.TransactionClient, organizationId: string, location: { id: string; name: string }): Promise<string> {
    const till = await tx.cashAccount.findFirst({ where: { organizationId, locationId: location.id, type: CashAccountType.CASH }, select: { id: true } });
    if (till) return till.id;
    const created = await tx.cashAccount.create({
      data: { organizationId, name: `Касса «${location.name}»`, type: CashAccountType.CASH, locationId: location.id },
      select: { id: true },
    });
    return created.id;
  }

  private async move(tx: Prisma.TransactionClient, user: AuthenticatedUser, certificate: GiftCertificate, from: string, to: string, reason: string): Promise<void> {
    const base = {
      organizationId: user.organizationId,
      amount: certificate.amount.toNumber(),
      reason,
      giftCertificateId: certificate.id,
      createdById: user.id,
      transferGroupId: `certificate-${certificate.id}-${Date.now()}`,
    };
    await this.cash.recordMovement(tx, { ...base, accountId: from, type: CashMovementType.TRANSFER_OUT });
    await this.cash.recordMovement(tx, { ...base, accountId: to, type: CashMovementType.TRANSFER_IN });
  }
}
