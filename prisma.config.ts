import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "node prisma/seed.js",
  },
  datasource: {
    // Empty is fine for `prisma generate`, which runs on install without a .env.
    url: process.env.DATABASE_URL ?? "",
  },
});
