-- CreateEnum
CREATE TYPE "BakerQuestionStatus" AS ENUM ('DRAFT', 'OPEN', 'ANSWERED', 'CLOSED', 'CANCELLED');

-- AlterTable
ALTER TABLE "organizations" ADD COLUMN     "bakerQuestionSequence" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "baker_questions" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "clientId" TEXT NOT NULL,
    "status" "BakerQuestionStatus" NOT NULL DEFAULT 'DRAFT',
    "title" TEXT NOT NULL,
    "comment" TEXT,
    "parts" JSONB NOT NULL,
    "assigneeIds" TEXT[],
    "assigneeNames" TEXT[],
    "askedById" TEXT NOT NULL,
    "askedByName" TEXT NOT NULL,
    "askedAt" TIMESTAMP(3),
    "answers" JSONB,
    "answeredById" TEXT,
    "answeredByName" TEXT,
    "answeredAt" TIMESTAMP(3),
    "followUp" TEXT,
    "earlier" JSONB NOT NULL DEFAULT '[]',
    "closedById" TEXT,
    "closedByName" TEXT,
    "closedAt" TIMESTAMP(3),
    "closeNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "baker_questions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "baker_question_photos" (
    "id" TEXT NOT NULL,
    "questionId" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "mime" TEXT NOT NULL,
    "data" TEXT NOT NULL,
    "bytes" INTEGER NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "caption" TEXT,
    "marks" JSONB NOT NULL DEFAULT '[]',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "baker_question_photos_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "baker_questions_organizationId_status_idx" ON "baker_questions"("organizationId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "baker_questions_organizationId_number_key" ON "baker_questions"("organizationId", "number");

-- CreateIndex
CREATE UNIQUE INDEX "baker_questions_organizationId_clientId_key" ON "baker_questions"("organizationId", "clientId");

-- CreateIndex
CREATE INDEX "baker_question_photos_questionId_idx" ON "baker_question_photos"("questionId");

-- AddForeignKey
ALTER TABLE "baker_question_photos" ADD CONSTRAINT "baker_question_photos_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "baker_questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

