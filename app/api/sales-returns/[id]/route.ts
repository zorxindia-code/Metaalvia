import { adminDelete } from "@/lib/admin-routes";
import { deleteReturn } from "@/lib/trades";

/** Admin only. */
export const DELETE = adminDelete((id, admin) =>
  deleteReturn("sales", id, admin),
);
