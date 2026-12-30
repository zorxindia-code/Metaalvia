import "server-only";
import type { Prisma } from "@prisma/client";
import type { Side } from "./trade-kinds";

// Turns what someone typed into a search box into database filters.

/** Case doesn't matter, and % and _ are ordinary characters. */
export const contains = (text: string) => ({
  contains: text.replace(/[\\%_]/g, "\\$&"),
  mode: "insensitive" as const,
});

/** "13" and "#13" are bill 13, never 113. Null when it isn't a number. */
function readNumber(text: string) {
  const digits = /^#?\s*(\d{1,10})$/.exec(text)?.[1];
  const number = Number(digits);
  // The largest number the column holds.
  return digits && number <= 2_147_483_647 ? number : null;
}

const byNumber = (text: string) => {
  const number = readNumber(text);
  return number === null ? [] : [{ number }];
};

export const orderSearch = (text: string): Prisma.OrderWhereInput =>
  text ? { OR: [...byNumber(text), { customerName: contains(text) }] } : {};

export const saleSearch = (text: string): Prisma.SaleWhereInput =>
  text
    ? {
        OR: [
          ...byNumber(text),
          { customer: { name: contains(text) } },
          // Walk-in customers.
          { customerId: null, customerName: contains(text) },
        ],
      }
    : {};

export const purchaseSearch = (text: string): Prisma.PurchaseWhereInput =>
  text
    ? { OR: [...byNumber(text), { supplier: { name: contains(text) } }] }
    : {};

export const productionSearch = (text: string): Prisma.ProductionWhereInput =>
  text ? { OR: [...byNumber(text), { productName: contains(text) }] } : {};

/** Products and categories, by name. */
export const nameSearch = (text: string) =>
  text ? { name: contains(text) } : {};

/** Customers and suppliers, by name or phone. */
export const partySearch = (text: string) =>
  text ? { OR: [{ name: contains(text) }, { phone: contains(text) }] } : {};

export const SEARCH_LISTS = {
  sales: ["sales", "trades"],
  purchases: ["purchases", "trades"],
  "sales-returns": ["sales", "returns"],
  "purchase-returns": ["purchases", "returns"],
  customers: ["sales", "parties"],
  suppliers: ["purchases", "parties"],
} as const satisfies Record<string, readonly [Side, string]>;
