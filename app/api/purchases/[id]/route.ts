import { adminDelete, adminUpdate } from "@/lib/admin-routes";
import { deleteTrade, updateTrade } from "@/lib/trades";

/** Admin only. */
export const PUT = adminUpdate((id, body, admin) =>
  updateTrade("purchases", id, body, admin),
);
export const DELETE = adminDelete((id, admin) =>
  deleteTrade("purchases", id, admin),
);
