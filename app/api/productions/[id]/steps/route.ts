import { readBody } from "@/lib/inputs";
import { once } from "@/lib/once";
import { addStep } from "@/lib/productions";
import { verifyToken } from "@/lib/verify-token";

type Context = RouteContext<"/api/productions/[id]/steps">;

/** Admin only: add a step to a production that isn't finished. */
export const POST = verifyToken(async (request, context: Context, admin) => {
  const { id } = await context.params;
  const body = await readBody(request);
  return once(request, admin.id, async () => {
    await addStep(id, body, admin);
    return { ok: true };
  });
});
