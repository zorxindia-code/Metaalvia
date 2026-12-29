import { orNameTaken, readCategory } from "@/lib/categories";
import { db } from "@/lib/db";
import { orNotFound } from "@/lib/inputs";
import { verifyToken } from "@/lib/verify-token";

type Context = RouteContext<"/api/categories/[id]">;

/** Admin only: rename a category. */
export const PUT = verifyToken(async (request, context: Context) => {
  const { id } = await context.params;
  const data = await readCategory(request, id);
  const { name } = await orNameTaken(
    orNotFound(db.category.update({ where: { id }, data }), "category"),
  );
  return Response.json({ category: { id, name } });
});

/** Admin only: delete a category. Its products stay, without a category. */
export const DELETE = verifyToken(async (_request, context: Context) => {
  const { id } = await context.params;
  await orNotFound(db.category.delete({ where: { id } }), "category");
  return Response.json({ ok: true });
});
