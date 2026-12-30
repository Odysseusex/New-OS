-- CreateEnum
CREATE TYPE "GiftCertificateStatus" AS ENUM ('PREPARED', 'ACTIVE', 'USED', 'CANCELLED');

-- AlterEnum
ALTER TYPE "CashAccountType" ADD VALUE 'CERTIFICATES';

-- AlterEnum
ALTER TYPE "PaymentMethod" ADD VALUE 'CERTIFICATE';

-- AlterTable
ALTER TABLE "cash_movements" ADD COLUMN     "giftCertificateId" TEXT;

-- AlterTable
ALTER TABLE "organizations" ADD COLUMN     "giftCertificateSequence" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "gift_certificates" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "code" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "status" "GiftCertificateStatus" NOT NULL DEFAULT 'ACTIVE',
    "paid" BOOLEAN NOT NULL,
    "payment" TEXT,
    "recipient" TEXT,
    "locationId" TEXT,
    "locationName" TEXT,
    "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "preparedAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "issuedById" TEXT NOT NULL,
    "issuedByName" TEXT NOT NULL,
    "clientId" TEXT,
    "terminalMethod" TEXT,
    "terminalTransactionId" TEXT,
    "usedAt" TIMESTAMP(3),
    "usedSaleId" TEXT,
    "usedSaleNumber" INTEGER,
    "usedAmount" DECIMAL(12,2),
    "usedByName" TEXT,
    "usedLocationName" TEXT,
    "saleReturnId" TEXT,
    "cancelledAt" TIMESTAMP(3),
    "cancelledByName" TEXT,
    "cancelReason" TEXT,
    "cancelRefunded" BOOLEAN,

    CONSTRAINT "gift_certificates_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "gift_certificates_organizationId_issuedAt_idx" ON "gift_certificates"("organizationId", "issuedAt");

-- CreateIndex
CREATE INDEX "gift_certificates_usedSaleId_idx" ON "gift_certificates"("usedSaleId");

-- CreateIndex
CREATE UNIQUE INDEX "gift_certificates_organizationId_code_key" ON "gift_certificates"("organizationId", "code");

-- CreateIndex
CREATE UNIQUE INDEX "gift_certificates_organizationId_number_key" ON "gift_certificates"("organizationId", "number");

-- CreateIndex
CREATE UNIQUE INDEX "gift_certificates_organizationId_clientId_key" ON "gift_certificates"("organizationId", "clientId");

-- AddForeignKey
ALTER TABLE "cash_movements" ADD CONSTRAINT "cash_movements_giftCertificateId_fkey" FOREIGN KEY ("giftCertificateId") REFERENCES "gift_certificates"("id") ON DELETE SET NULL ON UPDATE CASCADE;

