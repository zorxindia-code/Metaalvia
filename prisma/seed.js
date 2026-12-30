// Creates (or updates) the admin account from ADMIN_* in .env.
// Run with: npm run db:seed
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
const password = process.env.ADMIN_PASSWORD;
const name = process.env.ADMIN_NAME?.trim() || "Admin";

if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set.");
if (!email) throw new Error("ADMIN_EMAIL is not set.");
if (!password || password.length < 12) {
  throw new Error("ADMIN_PASSWORD must be at least 12 characters.");
}
if (Buffer.byteLength(password) > 72) {
  throw new Error("ADMIN_PASSWORD must be at most 72 bytes (bcrypt's limit).");
}

// Online, the codes really go to ADMIN_EMAIL, so nobody could sign in with one of these.
const isLocal = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(
  new URL(process.env.DATABASE_URL).hostname,
);
if (!isLocal && /(\.(test|example|invalid|localhost|local)|@example\.(com|org|net))$/.test(email)) {
  throw new Error("ADMIN_EMAIL isn't a real address. Sign-in codes are sent to it.");
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

try {
  const passwordHash = await bcrypt.hash(password, 12);
  const admin = await prisma.adminUser.upsert({
    where: { email },
    create: { email, name, passwordHash },
    update: { name, passwordHash },
  });
  // The password may have changed, so sign this admin out everywhere.
  await prisma.adminSession.deleteMany({ where: { adminId: admin.id } });
  await prisma.loginChallenge.deleteMany({ where: { adminId: admin.id } });
  await prisma.rateLimit.deleteMany({
    where: { key: { startsWith: `login:admin:${admin.id}:` } },
  });
  console.log(`Admin ready: ${admin.email}`);
} finally {
  await prisma.$disconnect();
}
