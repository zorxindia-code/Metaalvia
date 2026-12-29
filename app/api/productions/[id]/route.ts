import { adminDelete, adminUpdate } from "@/lib/admin-routes";
import { cancelProduction, moveProduction } from "@/lib/productions";

/** Admin only: move to another step, or finish. */
export const PATCH = adminUpdate(moveProduction);

/** Admin only: cancel a production. It stays in the list. */
export const DELETE = adminDelete(cancelProduction);
