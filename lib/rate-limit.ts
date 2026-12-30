import "server-only";
import { isIPv6 } from "node:net";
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

/** One IPv6 visitor has a whole block of addresses, so the block counts as one. */
function toBlock(address: string) {
  if (!isIPv6(address) || address.includes(".")) return address;
  const [start, end] = address.split("::");
  const groups = start ? start.split(":") : [];
  if (end !== undefined) {
    const rest = end ? end.split(":") : [];
    while (groups.length + rest.length < 8) groups.push("0");
    groups.push(...rest);
  }
  const block = groups
    .slice(0, 4)
    .map((group) => parseInt(group, 16).toString(16));
  return `${block.join(":")}::/64`;
}

/** The visitor's address. Null when it isn't known. */
export async function getVisitor() {
  // The last one was added by our own proxy; the ones before can be made up.
  // Without a proxy, lib/visitor-address.ts already put the real one here.
  const chain = (await headers()).get("x-forwarded-for");
  const address = chain?.split(",").at(-1)?.trim();
  return address ? toBlock(address) : null;
}
