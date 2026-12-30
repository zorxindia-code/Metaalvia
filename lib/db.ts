import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

function createClient() {
  return new PrismaClient({
    adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
    // Changes to the same product wait for each other, so give them time.
    transactionOptions: { maxWait: 10_000, timeout: 15_000 },
  });
}

export const db = globalForPrisma.prisma ?? createClient();

// Hot reload re-runs this module; reuse one client so connections don't pile up.
if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;
