import { adminDelete } from "@/lib/admin-routes";
import { readBody } from "@/lib/inputs";
import {
  deleteOrder,
  readOrder,
  readOrderStatus,
  toOrderRow,
  updateOrder,
} from "@/lib/orders";
import { verifyToken } from "@/lib/verify-token";

type Context = RouteContext<"/api/orders/[id]">;

/** Admin only: replace an order's details. */
export const PUT = verifyToken(async (request, context: Context, admin) => {
  const { id } = await context.params;
  const order = await updateOrder(id, readOrder(await readBody(request)), admin);
  return Response.json({ order: toOrderRow(order) });
});

/** Admin only: change just the status. */
export const PATCH = verifyToken(async (request, context: Context, admin) => {
  const { id } = await context.params;
  const status = readOrderStatus(await readBody(request));
  const order = await updateOrder(id, { status }, admin);
  return Response.json({ order: toOrderRow(order) });
});

/** Admin only: delete an order. If it was delivered, its sale stays. */
export const DELETE = adminDelete(deleteOrder);
