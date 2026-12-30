-- Existing sessions have no JWT, so everyone signs in again.
DELETE FROM "AdminSession";

-- AlterTable
ALTER TABLE "AdminSession" RENAME COLUMN "tokenHash" TO "sessionIdHash";
ALTER INDEX "AdminSession_tokenHash_key" RENAME TO "AdminSession_sessionIdHash_key";
ALTER TABLE "AdminSession" ADD COLUMN "token" TEXT NOT NULL,
ADD COLUMN "adminName" TEXT NOT NULL,
ADD COLUMN "adminEmail" TEXT NOT NULL;

-- CreateTable
CREATE TABLE "GalleryItem" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "imageUrl" TEXT NOT NULL,
    "imagePublicId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GalleryItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "GalleryItem_createdAt_idx" ON "GalleryItem"("createdAt");
