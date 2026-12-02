-- «Торт на заказ»: the till line a custom cake order is rung up on (additive).
ALTER TABLE "products" ADD COLUMN "isCustomOrder" BOOLEAN NOT NULL DEFAULT false;
