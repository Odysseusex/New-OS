import { ean13CheckDigit } from "./weighed";

// «Подарочный сертификат»: a paper (or a picture in a messenger) worth a sum, spent ONCE at any of our
// tills. Its barcode is digits only — EAN-13 `23` + ten random digits + the check digit — so any
// scanner layout reads it and a number cannot be guessed. A purchase it pays for burns it whole: what
// the check did not use is not kept.

// PREPARED: printed ahead and worth nothing yet. It becomes money the moment a till scans it and takes the
// payment for it, so a stack of unsold paper (or its pictures) can lie anywhere.
export enum GiftCertificateStatus {
  PREPARED = "PREPARED",
  ACTIVE = "ACTIVE",
  USED = "USED",
  CANCELLED = "CANCELLED",
}

// How the certificate itself was paid for. GIFT = the bakery gives it for nothing.
export enum GiftCertificatePayment {
  CASH = "CASH",
  CARD = "CARD",
  TRANSFER = "TRANSFER",
  GIFT = "GIFT",
}

export const GIFT_CERTIFICATE_PAYMENT_LABELS_RU: Record<GiftCertificatePayment, string> = {
  [GiftCertificatePayment.CASH]: "Наличные",
  [GiftCertificatePayment.CARD]: "Карта / Kaspi",
  [GiftCertificatePayment.TRANSFER]: "Перевод",
  [GiftCertificatePayment.GIFT]: "Подарок от пекарни",
};

export const GIFT_CERTIFICATE_PREFIX = "23";
export const GIFT_CERTIFICATE_MIN = 500;
export const GIFT_CERTIFICATE_MAX = 500_000;
export const GIFT_CERTIFICATE_MONTHS = 12;
// How many certificates one check may take.
export const GIFT_CERTIFICATES_PER_SALE = 10;
// How many papers one request prepares.
export const GIFT_CERTIFICATES_PER_BATCH = 100;

// Ten digits → the 13 of the barcode.
export function buildCertificateBarcode(ten: string): string {
  if (!/^\d{10}$/.test(ten)) throw new Error("ten digits expected");
  const first12 = GIFT_CERTIFICATE_PREFIX + ten;
  return first12 + ean13CheckDigit(first12);
}

// A scanned code that is one of our certificates (13 digits), or null.
export function parseCertificateBarcode(raw: string): string | null {
  const code = raw.replace(/\s+/g, "");
  if (!/^\d{13}$/.test(code) || !code.startsWith(GIFT_CERTIFICATE_PREFIX)) return null;
  return ean13CheckDigit(code.slice(0, 12)) === code[12] ? code : null;
}

export interface GiftCertificateDto {
  id: string;
  number: number;
  // The barcode's 13 digits. Null where it is withheld: whoever holds the digits can spend the
  // certificate, so lists never carry them and a used or cancelled one has none to show.
  code: string | null;
  // «•••• 4821» for a list.
  codeTail: string;
  amount: number;
  status: GiftCertificateStatus;
  expired: boolean;
  payment: GiftCertificatePayment | null;
  // False: a gift of the bakery (nothing was paid for it).
  paid: boolean;
  recipient: string | null;
  // When it was sold or given; for a prepared one — when it was made.
  issuedAt: string;
  // When the paper was made, if that was before the sale.
  preparedAt: string | null;
  expiresAt: string;
  issuedByName: string;
  locationName: string | null;
  usedAt: string | null;
  usedByName: string | null;
  usedLocationName: string | null;
  usedSaleId: string | null;
  usedSaleNumber: number | null;
  // What the check actually took of it; the rest burned.
  usedAmount: number | null;
  cancelledAt: string | null;
  cancelledByName: string | null;
  cancelReason: string | null;
}

export interface IssueGiftCertificateRequestDto {
  amount: number;
  payment: GiftCertificatePayment;
  locationId?: string;
  recipient?: string;
  // Made by the screen once per certificate: a resent request returns the same certificate.
  clientId?: string;
  terminalPayment?: { method: string; transactionId: string; cardMask?: string };
}

// Papers made ahead, to be sold later at a till.
export interface PrepareGiftCertificatesRequestDto {
  amount: number;
  count: number;
  // A resent request returns the same papers.
  clientId: string;
}

// A till sells a prepared one: the code read off the paper itself.
export interface SellGiftCertificateRequestDto {
  code: string;
  payment: GiftCertificatePayment;
  locationId?: string;
  terminalPayment?: { method: string; transactionId: string; cardMask?: string };
}

export interface CancelGiftCertificateRequestDto {
  reason: string;
  // A bought certificate: true = the money was handed back, false = it stays with the bakery.
  refund: boolean;
}

// How certificates cover a check, in the order given: each pays the smaller of its sum and what is left.
export function coverWithCertificates<T extends { amount: number }>(total: number, certificates: T[]): { certificate: T; covered: number }[] {
  let left = Math.round(total * 100);
  return certificates.map((certificate) => {
    const covered = Math.min(left, Math.round(certificate.amount * 100));
    left -= covered;
    return { certificate, covered: covered / 100 };
  });
}
