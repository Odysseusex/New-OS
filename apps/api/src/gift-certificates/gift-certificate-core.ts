import { randomInt } from "crypto";
import { BadRequestException } from "@nestjs/common";
import { GiftCertificate, Prisma } from "@prisma/client";
import {
  BalanceTreatment,
  buildCertificateBarcode,
  CashAccountType,
  CashActivity,
  CashMovementType,
  coverWithCertificates,
  FinanceCategoryKind,
  GIFT_CERTIFICATE_MONTHS,
  GIFT_CERTIFICATES_PER_SALE,
  parseCertificateBarcode,
  PnlTreatment,
  SystemAccountKey,
} from "@bakery-os/shared";
import { AuthenticatedUser } from "../auth/auth.types";
import { recordAudit } from "../audit/audit";
import { round2 } from "../common/money";
import { CashMovementsService } from "../finance/cash-movements.service";
import { ensureSystemLedgerAccount } from "../ledger/ensure-system-account";
import { allocateRefund } from "../sales/refund-allocation";

// Everything a gift certificate does to the books, called inside the caller's own transaction.
//
// Selling one is not a sale: the money came in and the goods are still owed. Both sides run through one
// hidden clearing account (CashAccountType.CERTIFICATES), the way a participant's personal account
// works — cash-events.ts turns whatever happens on it into «Обязательства по подарочным сертификатам»:
//   bought       clearing → till / bank (a transfer)            money +, obligation +
//   used         SALE_RECEIPT on the clearing account           the check is paid, obligation −
//   unused rest  ADJUSTMENT + with an income article            obligation −, other income +
//   cancelled    till / bank → clearing, or the same income     money −  / income +, obligation −
// One the bakery gave for nothing is in no book until it is used; then what it covered is an expense.

type Tx = Prisma.TransactionClient;

export const CERTIFICATE_GIFT_ARTICLE = "Подарки клиентам (сертификаты)";
export const CERTIFICATE_REST_ARTICLE = "Неиспользованный остаток сертификатов";
const ACCOUNT_NAME = "Подарочные сертификаты";

// Call only while the organization's row is locked by this transaction (a number was just taken, a sale
// is being recorded): two first certificates at once must not make two accounts.
export async function certificateAccountId(tx: Tx, organizationId: string): Promise<string> {
  const existing = await tx.cashAccount.findFirst({ where: { organizationId, type: CashAccountType.CERTIFICATES }, select: { id: true } });
  if (existing) return existing.id;
  await ensureSystemLedgerAccount(tx, organizationId, SystemAccountKey.GIFT_CERTIFICATES);
  const created = await tx.cashAccount.create({ data: { organizationId, name: ACCOUNT_NAME, type: CashAccountType.CERTIFICATES }, select: { id: true } });
  return created.id;
}

async function article(tx: Tx, organizationId: string, name: string, kind: FinanceCategoryKind): Promise<string> {
  const found = await tx.financeCategory.findFirst({ where: { organizationId, name, kind }, select: { id: true } });
  if (found) return found.id;
  const created = await tx.financeCategory.create({
    data: {
      organizationId,
      name,
      kind,
      pnlTreatment: kind === FinanceCategoryKind.INCOME ? PnlTreatment.OTHER_INCOME : PnlTreatment.OPERATING_EXPENSE,
      cashActivity: CashActivity.OPERATING,
      balanceTreatment: BalanceTreatment.NONE,
    },
    select: { id: true },
  });
  return created.id;
}

export interface NewCertificate {
  amount: number;
  paid: boolean;
  payment: string | null;
  recipient?: string | null;
  location: { id: string; name: string } | null;
  clientId?: string | null;
  terminal?: { method: string; transactionId: string } | null;
  saleReturnId?: string | null;
  // Paper made ahead of its sale.
  prepared?: boolean;
}

// The date is printed before anybody knows the day of the sale: the end of the month a year ahead.
function preparedUntil(from: Date): Date {
  const almaty = 5 * 3600_000;
  const local = new Date(from.getTime() + almaty);
  // The first of the month after that one, less a second.
  return new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth() + GIFT_CERTIFICATE_MONTHS + 1, 1) - almaty - 1000);
}

// Takes the next number (which locks the organization's row until commit) and a code nobody can guess.
export async function createCertificate(tx: Tx, user: AuthenticatedUser, input: NewCertificate): Promise<GiftCertificate> {
  const { giftCertificateSequence: number } = await tx.organization.update({
    where: { id: user.organizationId },
    data: { giftCertificateSequence: { increment: 1 } },
    select: { giftCertificateSequence: true },
  });
  let code = "";
  do {
    code = buildCertificateBarcode(String(randomInt(0, 10_000_000_000)).padStart(10, "0"));
  } while (await tx.giftCertificate.count({ where: { organizationId: user.organizationId, code } }));
  const issuedAt = new Date();
  const expiresAt = input.prepared ? preparedUntil(issuedAt) : new Date(issuedAt);
  if (!input.prepared) expiresAt.setUTCMonth(expiresAt.getUTCMonth() + GIFT_CERTIFICATE_MONTHS);
  return tx.giftCertificate.create({
    data: {
      organizationId: user.organizationId,
      number,
      code,
      amount: input.amount,
      paid: input.paid,
      payment: input.payment,
      recipient: input.recipient ?? null,
      locationId: input.location?.id ?? null,
      locationName: input.location?.name ?? null,
      issuedAt,
      status: input.prepared ? "PREPARED" : "ACTIVE",
      preparedAt: input.prepared ? issuedAt : null,
      expiresAt,
      issuedById: user.id,
      issuedByName: user.fullName,
      clientId: input.clientId ?? null,
      terminalMethod: input.terminal?.method ?? null,
      terminalTransactionId: input.terminal?.transactionId ?? null,
      saleReturnId: input.saleReturnId ?? null,
    },
  });
}

const day = (d: Date) => d.toLocaleDateString("ru-RU", { timeZone: "Asia/Almaty", day: "2-digit", month: "2-digit", year: "numeric" });
const stamp = (d: Date) => `${day(d)} в ${d.toLocaleTimeString("ru-RU", { timeZone: "Asia/Almaty", hour: "2-digit", minute: "2-digit" })}`;

// Why a certificate cannot be spent, in the cashier's words; null = it can.
export function certificateRefusal(c: GiftCertificate, now = new Date()): string | null {
  if (c.status === "USED") {
    const where = c.usedLocationName ? `, ${c.usedLocationName}` : "";
    return `Сертификат № ${c.number} уже использован ${c.usedAt ? stamp(c.usedAt) : ""}${where}${c.usedSaleNumber ? `, чек № ${c.usedSaleNumber}` : ""}`;
  }
  if (c.status === "CANCELLED") return `Сертификат № ${c.number} аннулирован`;
  if (c.expiresAt <= now) return `Срок сертификата № ${c.number} истёк ${day(c.expiresAt)}`;
  if (c.status === "PREPARED") return `Сертификат № ${c.number} ещё не продан — сначала продайте его: кнопка «Сертификат»`;
  return null;
}

export interface CertificatePlan {
  uses: { certificate: GiftCertificate; covered: number }[];
  covered: number;
}

// Reads the scanned certificates and works out what they pay of this check. Nothing is spent yet.
export async function planCertificates(db: Pick<Tx, "giftCertificate">, organizationId: string, codes: string[], total: number): Promise<CertificatePlan> {
  const wanted = codes.map((c) => parseCertificateBarcode(c));
  if (wanted.some((c) => c === null)) throw new BadRequestException("Это не подарочный сертификат");
  if (new Set(wanted).size !== wanted.length) throw new BadRequestException("Один сертификат отсканирован дважды");
  if (wanted.length > GIFT_CERTIFICATES_PER_SALE) throw new BadRequestException(`В одном чеке не больше ${GIFT_CERTIFICATES_PER_SALE} сертификатов`);
  const rows = await db.giftCertificate.findMany({ where: { organizationId, code: { in: wanted as string[] } } });
  const byCode = new Map(rows.map((r) => [r.code, r]));
  const certificates = wanted.map((code) => {
    const row = byCode.get(code as string);
    if (!row) throw new BadRequestException("Сертификат не найден — такого номера мы не выпускали");
    const refusal = certificateRefusal(row);
    if (refusal) throw new BadRequestException(refusal);
    return { row, amount: row.amount.toNumber() };
  });
  const uses = coverWithCertificates(total, certificates).map((u) => ({ certificate: u.certificate.row, covered: u.covered }));
  const spare = uses.find((u) => u.covered <= 0);
  if (spare) throw new BadRequestException(`Сертификат № ${spare.certificate.number} не нужен: чек уже покрыт. Уберите его`);
  return { uses, covered: round2(uses.reduce((s, u) => s + u.covered, 0)) };
}

// Spends them on a recorded sale. One conditional UPDATE each: two tills scanning one certificate at the
// same moment cannot both win, and the loser's whole sale rolls back.
export async function spendCertificates(
  tx: Tx,
  cash: CashMovementsService,
  user: AuthenticatedUser,
  plan: CertificatePlan,
  sale: { id: string; number: number; locationName: string },
): Promise<void> {
  const organizationId = user.organizationId;
  const accountId = await certificateAccountId(tx, organizationId);
  for (const { certificate, covered } of plan.uses) {
    const now = new Date();
    const claimed = await tx.giftCertificate.updateMany({
      where: { id: certificate.id, status: "ACTIVE", expiresAt: { gt: now } },
      data: { status: "USED", usedAt: now, usedSaleId: sale.id, usedSaleNumber: sale.number, usedAmount: covered, usedByName: user.fullName, usedLocationName: sale.locationName },
    });
    if (claimed.count === 0) throw new BadRequestException(`Сертификат № ${certificate.number} уже использован — продажа не проведена`);
    const base = { organizationId, accountId, giftCertificateId: certificate.id, createdById: user.id };
    await cash.recordMovement(tx, { ...base, type: CashMovementType.SALE_RECEIPT, amount: covered, saleId: sale.id, reason: `Оплата сертификатом № ${certificate.number}` });
    if (!certificate.paid) {
      await cash.recordMovement(tx, {
        ...base,
        type: CashMovementType.ADJUSTMENT,
        amount: -covered,
        categoryId: await article(tx, organizationId, CERTIFICATE_GIFT_ARTICLE, FinanceCategoryKind.EXPENSE),
        reason: `Подаренный сертификат № ${certificate.number}`,
      });
    } else {
      await burnRest(tx, cash, user, certificate, round2(certificate.amount.toNumber() - covered), accountId);
    }
  }
}

// What a bought certificate leaves unused stays with the bakery: the obligation ends as other income.
export async function burnRest(tx: Tx, cash: CashMovementsService, user: AuthenticatedUser, certificate: GiftCertificate, rest: number, accountId: string): Promise<void> {
  if (rest <= 0) return;
  await cash.recordMovement(tx, {
    organizationId: user.organizationId,
    accountId,
    giftCertificateId: certificate.id,
    createdById: user.id,
    type: CashMovementType.ADJUSTMENT,
    amount: rest,
    categoryId: await article(tx, user.organizationId, CERTIFICATE_REST_ARTICLE, FinanceCategoryKind.INCOME),
    reason: `Остаток сертификата № ${certificate.number}`,
  });
}

// Goods paid with a certificate come back: no money goes out — the buyer gets a new certificate for that
// part (a bought one for what bought ones paid, a gift for what gifts paid).
export async function returnToCertificates(
  tx: Tx,
  cash: CashMovementsService,
  user: AuthenticatedUser,
  args: { saleId: string; saleReturnId: string; amount: number; location: { id: string; name: string } },
): Promise<GiftCertificate[]> {
  const used = await tx.giftCertificate.findMany({ where: { organizationId: user.organizationId, usedSaleId: args.saleId } });
  const sumOf = (paid: boolean) => round2(used.filter((c) => c.paid === paid).reduce((s, c) => s + (c.usedAmount?.toNumber() ?? 0), 0));
  const parts = allocateRefund(args.amount, [
    { method: "PAID", amount: sumOf(true) },
    { method: "GIFT", amount: sumOf(false) },
  ]);
  const out: GiftCertificate[] = [];
  for (const part of parts) {
    const paid = part.method === "PAID";
    const certificate = await createCertificate(tx, user, { amount: part.amount, paid, payment: null, location: args.location, saleReturnId: args.saleReturnId });
    const accountId = await certificateAccountId(tx, user.organizationId);
    const base = { organizationId: user.organizationId, accountId, giftCertificateId: certificate.id, createdById: user.id };
    await cash.recordMovement(tx, { ...base, type: CashMovementType.SALE_REFUND, amount: part.amount, saleId: args.saleId, reason: `Возврат на новый сертификат № ${certificate.number}` });
    if (!paid) {
      // The gift was booked as spent when it was used; it is unused again.
      await cash.recordMovement(tx, {
        ...base,
        type: CashMovementType.ADJUSTMENT,
        amount: part.amount,
        categoryId: await article(tx, user.organizationId, CERTIFICATE_GIFT_ARTICLE, FinanceCategoryKind.EXPENSE),
        reason: `Возврат подаренного сертификата, новый № ${certificate.number}`,
      });
    }
    await recordAudit(tx, {
      organizationId: user.organizationId,
      actorId: user.id,
      action: "giftCertificate.reissue",
      entityType: "GiftCertificate",
      entityId: certificate.id,
      after: { number: certificate.number, amount: part.amount, paid, saleReturnId: args.saleReturnId },
    });
    out.push(certificate);
  }
  return out;
}
