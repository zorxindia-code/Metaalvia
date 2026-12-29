import { adminAdd } from "@/lib/admin-routes";
import { addReturn } from "@/lib/trades";

/** Admin only. */
export const POST = adminAdd((body, admin) =>
  addReturn("purchases", body, admin),
);
