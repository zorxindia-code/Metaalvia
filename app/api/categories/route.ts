import { orNameTaken, readCategory } from "@/lib/categories";
import { db } from "@/lib/db";
import { verifyToken } from "@/lib/verify-token";

/** Admin only: add a category. */
export const POST = verifyToken(async (request) => {
  const data = await readCategory(request);
  const { id, name } = await orNameTaken(db.category.create({ data }));
  return Response.json({ category: { id, name } }, { status: 201 });
});
