-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "soldAt" DATE;

-- CreateIndex
CREATE INDEX "Order_soldAt_idx" ON "Order"("soldAt");

-- Orders that were already delivered are sales too. Their order date is the best date known.
UPDATE "Order" SET "soldAt" = "date" WHERE "status" = 'DELIVERED';
