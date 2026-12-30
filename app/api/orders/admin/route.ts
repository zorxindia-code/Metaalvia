import { adminAdd } from "@/lib/admin-routes";
import { addOrder } from "@/lib/orders";

/** Admin only: add an order taken by phone or in person. Users order at /api/orders. */
export const POST = adminAdd(addOrder);
