import { adminDelete, adminUpdate } from "@/lib/admin-routes";
import { deleteParty, updateParty } from "@/lib/parties";

/** Admin only. */
export const PUT = adminUpdate((id, body, admin) =>
  updateParty("purchases", id, body, admin),
);
export const DELETE = adminDelete((id, admin) =>
  deleteParty("purchases", id, admin),
);
