import { removeMaterial } from "@/lib/productions";
import { verifyToken } from "@/lib/verify-token";

type Context = RouteContext<"/api/productions/[id]/materials/[partId]">;

/** Admin only: remove a raw material from a production that isn't finished. */
export const DELETE = verifyToken(async (_request, context: Context, admin) => {
  const { id, partId } = await context.params;
  await removeMaterial(id, partId, admin);
  return Response.json({ ok: true });
});
