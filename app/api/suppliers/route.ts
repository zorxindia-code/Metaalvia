import { adminAdd } from "@/lib/admin-routes";
import { addParty } from "@/lib/parties";

/** Admin only. */
export const POST = adminAdd((body, admin) =>
  addParty("purchases", body, admin),
);
