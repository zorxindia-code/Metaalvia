-- AlterTable
ALTER TABLE "AdminUser" DROP COLUMN "loginAttempts",
DROP COLUMN "loginWindowEndsAt";

-- AlterTable
ALTER TABLE "Sale" ADD COLUMN     "cancelledAt" TIMESTAMP(3),
ALTER COLUMN "number" DROP DEFAULT;
DROP SEQUENCE "Sale_number_seq";

-- AlterTable
ALTER TABLE "User" DROP COLUMN "loginAttempts",
DROP COLUMN "loginWindowEndsAt";

-- CreateTable
CREATE TABLE "Activity" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "adminId" TEXT NOT NULL,
    "adminName" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "detail" TEXT NOT NULL,

    CONSTRAINT "Activity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RateLimit" (
    "key" TEXT NOT NULL,
    "count" INTEGER NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RateLimit_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "SavedRequest" (
    "key" TEXT NOT NULL,
    "result" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SavedRequest_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE INDEX "Activity_createdAt_idx" ON "Activity"("createdAt");

-- CreateIndex
CREATE INDEX "RateLimit_expiresAt_idx" ON "RateLimit"("expiresAt");

-- CreateIndex
CREATE INDEX "SavedRequest_createdAt_idx" ON "SavedRequest"("createdAt");
