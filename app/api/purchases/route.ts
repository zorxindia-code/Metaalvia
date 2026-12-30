import { adminAdd } from "@/lib/admin-routes";
import { addTrade } from "@/lib/trades";

/** Admin only. */
export const POST = adminAdd((body, admin) =>
  addTrade("purchases", body, admin),
);
