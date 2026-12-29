-- Sale: move the single item of each bill to its own row
CREATE TABLE "SaleItem" (
    "id" TEXT NOT NULL,
    "saleId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "productId" TEXT,
    "itemName" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unitPrice" DECIMAL(12,2) NOT NULL,
    "vatRate" DECIMAL(5,2) NOT NULL,
    "vat" DECIMAL(18,2) NOT NULL,
    "total" DECIMAL(18,2) NOT NULL,
    "returnedQuantity" INTEGER NOT NULL DEFAULT 0,
    "returnedTotal" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "returnedVat" DECIMAL(18,2) NOT NULL DEFAULT 0,
    CONSTRAINT "SaleItem_pkey" PRIMARY KEY ("id")
);
INSERT INTO "SaleItem" ("id", "saleId", "position", "productId", "itemName", "quantity", "unitPrice", "vatRate", "vat", "total", "returnedQuantity", "returnedTotal", "returnedVat")
SELECT gen_random_uuid()::text, "id", 0, "productId", "itemName", "quantity", "unitPrice", "vatRate", "vat", "total", "returnedQuantity", "returnedTotal", "returnedVat" FROM "Sale";
CREATE INDEX "SaleItem_saleId_idx" ON "SaleItem"("saleId");
CREATE INDEX "SaleItem_productId_idx" ON "SaleItem"("productId");
ALTER TABLE "SaleItem" ADD CONSTRAINT "SaleItem_saleId_fkey" FOREIGN KEY ("saleId") REFERENCES "Sale"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SaleItem" ADD CONSTRAINT "SaleItem_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "SalesReturn" ADD COLUMN "itemId" TEXT;
UPDATE "SalesReturn" r SET "itemId" = i."id" FROM "SaleItem" i WHERE i."saleId" = r."saleId";
ALTER TABLE "SalesReturn" ALTER COLUMN "itemId" SET NOT NULL;
ALTER TABLE "SalesReturn" DROP COLUMN "saleId";
CREATE INDEX "SalesReturn_itemId_idx" ON "SalesReturn"("itemId");
ALTER TABLE "SalesReturn" ADD CONSTRAINT "SalesReturn_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "SaleItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Sale" DROP COLUMN "productId", DROP COLUMN "itemName", DROP COLUMN "quantity", DROP COLUMN "unitPrice", DROP COLUMN "vatRate";

-- Purchase: move the single item of each bill to its own row
CREATE TABLE "PurchaseItem" (
    "id" TEXT NOT NULL,
    "purchaseId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "productId" TEXT,
    "itemName" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unitPrice" DECIMAL(12,2) NOT NULL,
    "vatRate" DECIMAL(5,2) NOT NULL,
    "vat" DECIMAL(18,2) NOT NULL,
    "total" DECIMAL(18,2) NOT NULL,
    "returnedQuantity" INTEGER NOT NULL DEFAULT 0,
    "returnedTotal" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "returnedVat" DECIMAL(18,2) NOT NULL DEFAULT 0,
    CONSTRAINT "PurchaseItem_pkey" PRIMARY KEY ("id")
);
INSERT INTO "PurchaseItem" ("id", "purchaseId", "position", "productId", "itemName", "quantity", "unitPrice", "vatRate", "vat", "total", "returnedQuantity", "returnedTotal", "returnedVat")
SELECT gen_random_uuid()::text, "id", 0, "productId", "itemName", "quantity", "unitPrice", "vatRate", "vat", "total", "returnedQuantity", "returnedTotal", "returnedVat" FROM "Purchase";
CREATE INDEX "PurchaseItem_purchaseId_idx" ON "PurchaseItem"("purchaseId");
CREATE INDEX "PurchaseItem_productId_idx" ON "PurchaseItem"("productId");
ALTER TABLE "PurchaseItem" ADD CONSTRAINT "PurchaseItem_purchaseId_fkey" FOREIGN KEY ("purchaseId") REFERENCES "Purchase"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PurchaseItem" ADD CONSTRAINT "PurchaseItem_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "PurchaseReturn" ADD COLUMN "itemId" TEXT;
UPDATE "PurchaseReturn" r SET "itemId" = i."id" FROM "PurchaseItem" i WHERE i."purchaseId" = r."purchaseId";
ALTER TABLE "PurchaseReturn" ALTER COLUMN "itemId" SET NOT NULL;
ALTER TABLE "PurchaseReturn" DROP COLUMN "purchaseId";
CREATE INDEX "PurchaseReturn_itemId_idx" ON "PurchaseReturn"("itemId");
ALTER TABLE "PurchaseReturn" ADD CONSTRAINT "PurchaseReturn_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "PurchaseItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Purchase" DROP COLUMN "productId", DROP COLUMN "itemName", DROP COLUMN "quantity", DROP COLUMN "unitPrice", DROP COLUMN "vatRate";

