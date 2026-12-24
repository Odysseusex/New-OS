-- «Не оплачивается баллами»: additive. Керемет's and Фараби's goods keep their price (owner, 24.12.2026):
-- finished goods ever ordered from them, plus «Қаймақ 250 г», which has no order yet.
ALTER TABLE "products" ADD COLUMN "loyaltyExcluded" BOOLEAN NOT NULL DEFAULT false;

UPDATE "products" p SET "loyaltyExcluded" = true
WHERE p."type" = 'FINISHED_GOOD' AND p."consignmentSupplierId" IS NULL
  AND (
    btrim(p."name") = 'Қаймақ 250 г'
    OR EXISTS (
      SELECT 1 FROM "purchase_order_items" i
      JOIN "purchase_orders" o ON o."id" = i."purchaseOrderId"
      JOIN "suppliers" s ON s."id" = o."supplierId"
      WHERE i."productId" = p."id" AND btrim(s."name") IN ('Керемет (мясной магазин)', 'Фараби')
    )
  );
