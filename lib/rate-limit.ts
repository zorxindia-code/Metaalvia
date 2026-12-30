import "server-only";
import { headers } from "next/headers";
import { fromNow } from "./auth-tools";
import { db } from "./db";

/**
 * Counts one try at something, and says whether it's still within `max` for
 * this stretch of time. Counted in the database, so parallel tries can't slip
 * past.
 */
export async function takeTurn(name: string, max: number, windowMs: number) {
  const key = `${name}:${Math.floor(Date.now() / windowMs)}`;
  const { count } = await db.rateLimit.upsert({
    where: { key },
    create: { key, count: 1, expiresAt: fromNow(windowMs) },
    update: { count: { increment: 1 } },
    select: { count: true },
  });
  if (count === 1) {
    await db.rateLimit.deleteMany({ where: { expiresAt: { lt: new Date() } } });
  }
  return count <= max;
}

export const clearTurns = (name: string) =>
  db.rateLimit.deleteMany({ where: { key: { startsWith: `${name}:` } } });

/** The visitor's address. Null when it isn't known. */
export async function getVisitor() {
  // The last one was added by our own proxy; the ones before can be made up.
  const chain = (await headers()).get("x-forwarded-for");
  return chain?.split(",").at(-1)?.trim() || null;
}
