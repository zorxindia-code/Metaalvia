import type { NextRequest } from "next/server";
import { getLastRates } from "@/lib/trades";
import { ApiError, verifyToken } from "@/lib/verify-token";

/** Admin only: the last price of each product for a customer or supplier. */
export const GET = verifyToken(async (request) => {
  const query = (request as NextRequest).nextUrl.searchParams;
  const side = query.get("side");
  if (side !== "sales" && side !== "purchases") {
    throw new ApiError(400, "Choose sales or purchases.");
  }
  const rates = await getLastRates(
    side,
    query.get("partyId") ?? "",
    query.get("except") ?? "",
  );
  return Response.json({ rates });
});
