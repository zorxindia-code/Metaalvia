import "server-only";
import type { Prisma } from "@prisma/client";
import { fromNow } from "./auth-tools";
import { db } from "./db";
import { ApiError } from "./verify-token";

const DAY = 24 * 60 * 60_000;

/**
 * Adds something once, even if the same form reaches us twice: a double click,
 * or another try after the answer got lost. The form sends one key for all its
 * tries, and every try gets the first one's answer.
 */
export async function once(
  request: Request,
  personId: string,
  add: () => Promise<object>,
) {
  const answer = (result: unknown) => Response.json(result, { status: 201 });
  const sent = request.headers.get("idempotency-key");
  if (!sent) return answer(await add());
  if (!/^[\w-]{10,100}$/.test(sent)) throw new ApiError(400, "Reload the page.");

  const key = `${personId}:${sent}`;
  await db.savedRequest.deleteMany({
    where: { createdAt: { lt: fromNow(-DAY) } },
  });
  const { count } = await db.savedRequest.createMany({
    data: { key },
    skipDuplicates: true,
  });
  if (count === 0) {
    const first = await db.savedRequest.findUnique({ where: { key } });
    if (first?.result) return answer(first.result);
    throw new ApiError(409, "This is already being saved. Check the list.");
  }

  let result: object;
  try {
    result = await add();
  } catch (error) {
    // Nothing was added, so the same form may try again.
    await db.savedRequest.deleteMany({ where: { key } });
    throw error;
  }
  await db.savedRequest.update({
    where: { key },
    // Through JSON, so what's stored is exactly what was sent.
    data: { result: JSON.parse(JSON.stringify(result)) as Prisma.InputJsonValue },
  });
  return answer(result);
}
