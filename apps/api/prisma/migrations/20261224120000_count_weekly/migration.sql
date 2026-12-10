-- «Пересчитывать раз в неделю»: additive.
ALTER TABLE "products" ADD COLUMN "countWeekly" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "organizations" ADD COLUMN "weeklyCountWeekday" INTEGER NOT NULL DEFAULT 7;
