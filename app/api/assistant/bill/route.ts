import { hasClaude } from "@/lib/claude";
import { readBill, readBillFile } from "@/lib/bill-reader";
import { ApiError, verifyToken } from "@/lib/verify-token";

/** Admin only: read a supplier's bill into a purchase to check. Saves nothing. */
export const POST = verifyToken(async (request, _context, admin) => {
  if (!hasClaude()) {
    throw new ApiError(503, "Reading bills needs ANTHROPIC_API_KEY in .env.");
  }
  const file = await readBillFile(request);
  return Response.json({ draft: await readBill(file, admin) });
});
