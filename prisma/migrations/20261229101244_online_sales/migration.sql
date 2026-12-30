-- AlterTable
ALTER TABLE "Sale" ADD COLUMN     "online" BOOLEAN NOT NULL DEFAULT false;

UPDATE "Sale" SET "online" = true WHERE "orderId" IS NOT NULL;
