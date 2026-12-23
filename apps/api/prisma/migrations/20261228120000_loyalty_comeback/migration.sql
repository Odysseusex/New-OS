-- CreateEnum
CREATE TYPE "LoyaltyComebackKind" AS ENUM ('POINTS', 'GIFT', 'ONCE');

-- AlterEnum
ALTER TYPE "LoyaltyPointsEntryType" ADD VALUE 'GIFT';

-- AlterTable
ALTER TABLE "loyalty_settings" ADD COLUMN     "comebackEnabled" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "loyalty_comebacks" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "memberId" TEXT NOT NULL,
    "kind" "LoyaltyComebackKind" NOT NULL,
    "giftPoints" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "text" TEXT NOT NULL,
    "lastPurchaseAt" TIMESTAMP(3) NOT NULL,
    "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "loyalty_comebacks_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "loyalty_comebacks_memberId_sentAt_idx" ON "loyalty_comebacks"("memberId", "sentAt");

-- CreateIndex
CREATE INDEX "loyalty_comebacks_organizationId_sentAt_idx" ON "loyalty_comebacks"("organizationId", "sentAt");

-- AddForeignKey
ALTER TABLE "loyalty_comebacks" ADD CONSTRAINT "loyalty_comebacks_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "loyalty_members"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

