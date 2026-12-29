import { adminAdd } from "@/lib/admin-routes";
import { addPayment } from "@/lib/parties";

/** Admin only. */
export const POST = adminAdd((body, admin) =>
  addPayment("purchases", body, admin),
);
