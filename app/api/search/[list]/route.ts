import type { NextRequest } from "next/server";
import { listActivity } from "@/lib/activity";
import { listCategoryPage } from "@/lib/categories";
import { listOrders } from "@/lib/orders";
import { readPageNumber } from "@/lib/paging";
import { listParties } from "@/lib/parties";
import { listProductions } from "@/lib/productions";
import { listProductPage, readProductFilters } from "@/lib/products";
import { SEARCH_LISTS } from "@/lib/search";
import { listReturnable, listReturns, listTrades } from "@/lib/trades";
import { ApiError, verifyToken } from "@/lib/verify-token";

const search = { trades: listTrades, returns: listReturns, parties: listParties };

/** Admin only: one page of a list, narrowed to what was typed (`?q=`). */
export const GET = verifyToken(
  async (request, context: RouteContext<"/api/search/[list]">) => {
    const query = (request as NextRequest).nextUrl.searchParams;
    const text = (query.get("q") ?? "").trim().slice(0, 100);
    const page = readPageNumber(query.get("page") ?? "");
    const { list } = await context.params;

    if (list === "orders") {
      return Response.json(await listOrders(page, { text }));
    }
    if (list === "products") {
      const filters = readProductFilters(query);
      return Response.json(await listProductPage(page, text, filters));
    }
    if (list === "categories") {
      return Response.json(await listCategoryPage(page, text));
    }
    if (list === "activity") {
      return Response.json(await listActivity(page, text));
    }
    if (list === "productions") {
      return Response.json(await listProductions(page, text));
    }
    // The bills to choose from in the return forms.
    if (list === "returnable-sales" || list === "returnable-purchases") {
      const side = list === "returnable-sales" ? "sales" : "purchases";
      const rows = await listReturnable(side, text);
      return Response.json({ rows, page: 1, pages: 1 });
    }
    if (!Object.hasOwn(SEARCH_LISTS, list)) {
      throw new ApiError(404, "There is no such list.");
    }
    const [side, kind] = SEARCH_LISTS[list as keyof typeof SEARCH_LISTS];
    return Response.json(await search[kind](side, page, text));
  },
);
