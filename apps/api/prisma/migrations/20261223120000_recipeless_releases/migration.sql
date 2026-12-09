-- CreateTable
CREATE TABLE "recipeless_releases" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,
    "quantity" DECIMAL(12,3) NOT NULL,
    "movementId" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "settledAt" TIMESTAMP(3),
    "settledById" TEXT,
    "settledByName" TEXT,
    "settlementMovementIds" TEXT[],

    CONSTRAINT "recipeless_releases_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "recipeless_releases_movementId_key" ON "recipeless_releases"("movementId");

-- CreateIndex
CREATE INDEX "recipeless_releases_organizationId_settledAt_idx" ON "recipeless_releases"("organizationId", "settledAt");

-- AddForeignKey
ALTER TABLE "recipeless_releases" ADD CONSTRAINT "recipeless_releases_movementId_fkey" FOREIGN KEY ("movementId") REFERENCES "stock_movements"("id") ON DELETE CASCADE ON UPDATE CASCADE;

