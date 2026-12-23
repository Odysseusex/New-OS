-- The lines of a check were found by reading the whole table every time. Index only: no data changes.
CREATE INDEX "sale_items_saleId_idx" ON "sale_items"("saleId");
