import { adminAdd } from "@/lib/admin-routes";
import { addProduction } from "@/lib/productions";

/** Admin only: start making a product from raw materials. */
export const POST = adminAdd(addProduction);
