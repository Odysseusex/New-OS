-- CreateEnum
CREATE TYPE "LoyaltyMailingStatus" AS ENUM ('SENDING', 'STOPPED', 'DONE');

-- CreateEnum
CREATE TYPE "LoyaltyMailingState" AS ENUM ('WAITING', 'APP', 'TELEGRAM', 'CHAT', 'NONE');

-- AlterTable
ALTER TABLE "club_chat_messages" ADD COLUMN     "picture" TEXT;

-- CreateTable
CREATE TABLE "loyalty_mailings" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "picture" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "pointsText" TEXT NOT NULL,
    "status" "LoyaltyMailingStatus" NOT NULL DEFAULT 'SENDING',
    "createdById" TEXT NOT NULL,
    "createdByName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),

    CONSTRAINT "loyalty_mailings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "loyalty_mailing_recipients" (
    "id" TEXT NOT NULL,
    "mailingId" TEXT NOT NULL,
    "memberId" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "state" "LoyaltyMailingState" NOT NULL DEFAULT 'WAITING',
    "sentAt" TIMESTAMP(3),

    CONSTRAINT "loyalty_mailing_recipients_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "loyalty_mailings_organizationId_createdAt_idx" ON "loyalty_mailings"("organizationId", "createdAt");

-- One mailing at a time: a double press can never write to everybody twice.
CREATE UNIQUE INDEX "loyalty_mailings_one_sending" ON "loyalty_mailings"("organizationId") WHERE "status" = 'SENDING';

-- CreateIndex
CREATE UNIQUE INDEX "loyalty_mailing_recipients_mailingId_memberId_key" ON "loyalty_mailing_recipients"("mailingId", "memberId");

-- CreateIndex
CREATE INDEX "loyalty_mailing_recipients_mailingId_state_idx" ON "loyalty_mailing_recipients"("mailingId", "state");

-- CreateIndex
CREATE INDEX "loyalty_mailing_recipients_memberId_idx" ON "loyalty_mailing_recipients"("memberId");

-- AddForeignKey
ALTER TABLE "loyalty_mailing_recipients" ADD CONSTRAINT "loyalty_mailing_recipients_mailingId_fkey" FOREIGN KEY ("mailingId") REFERENCES "loyalty_mailings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "loyalty_mailing_recipients" ADD CONSTRAINT "loyalty_mailing_recipients_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "loyalty_members"("id") ON DELETE CASCADE ON UPDATE CASCADE;
