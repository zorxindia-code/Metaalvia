import { removeStep } from "@/lib/productions";
import { verifyToken } from "@/lib/verify-token";

type Context = RouteContext<"/api/productions/[id]/steps/[partId]">;

/** Admin only: remove a step from a production that isn't finished. */
export const DELETE = verifyToken(async (_request, context: Context, admin) => {
  const { id, partId } = await context.params;
  await removeStep(id, partId, admin);
  return Response.json({ ok: true });
});
