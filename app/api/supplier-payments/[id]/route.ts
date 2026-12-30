import { adminDelete } from "@/lib/admin-routes";
import { deletePayment } from "@/lib/parties";

/** Admin only. */
export const DELETE = adminDelete((id, admin) =>
  deletePayment("purchases", id, admin),
);
