-- «Игра» in the customer app: which products are cards and how cards form sets. Additive.
CREATE TABLE "game_sets" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "giftProductId" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "game_sets_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "game_cards" (
    "id" TEXT NOT NULL,
    "setId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "picture" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "game_cards_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "game_card_products" (
    "cardId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    CONSTRAINT "game_card_products_pkey" PRIMARY KEY ("cardId","productId")
);
CREATE INDEX "game_sets_organizationId_idx" ON "game_sets"("organizationId");
CREATE INDEX "game_cards_setId_idx" ON "game_cards"("setId");
CREATE UNIQUE INDEX "game_card_products_productId_key" ON "game_card_products"("productId");
ALTER TABLE "game_sets" ADD CONSTRAINT "game_sets_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "game_sets" ADD CONSTRAINT "game_sets_giftProductId_fkey" FOREIGN KEY ("giftProductId") REFERENCES "products"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "game_cards" ADD CONSTRAINT "game_cards_setId_fkey" FOREIGN KEY ("setId") REFERENCES "game_sets"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "game_card_products" ADD CONSTRAINT "game_card_products_cardId_fkey" FOREIGN KEY ("cardId") REFERENCES "game_cards"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "game_card_products" ADD CONSTRAINT "game_card_products_productId_fkey" FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;
