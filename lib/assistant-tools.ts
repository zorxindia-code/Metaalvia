import "server-only";
import { z } from "zod";
import { db } from "./db";
import { fromDay, toDay } from "./format";
import { listOrders } from "./orders";
import { listBalances } from "./parties";
import { listProductions } from "./productions";
import { contains } from "./search";
import { roundMoney, SIDES } from "./trade-kinds";
import { listProductOptions, listTrades } from "./trades";

// What the assistant can look up. Nothing here changes any data: a wrong answer
// or a misheard word can never touch the books.

const day = z.iso.date();
const side = z.enum(["sales", "purchases"]);
const search = z.string().max(100).describe("Part of a name, or a number. Empty for all.");
const page = z.number().int().min(1).describe("10 rows a page, latest first.");

type Tool = {
  name: string;
  description: string;
  input: z.ZodType;
  run: (input: unknown) => Promise<unknown>;
};

const tool = <Input extends z.ZodType>(
  name: string,
  description: string,
  input: Input,
  run: (input: z.infer<Input>) => Promise<unknown>,
): Tool => ({
  name,
  description,
  input,
  run: (raw) => run(input.parse(raw)),
});

const PAGES = [
  "/Admin",
  "/Admin/activity",
  "/Admin/orders",
  "/Admin/orders?edit=new",
  "/Admin/sales",
  "/Admin/sales/new",
  "/Admin/sales-returns",
  "/Admin/customers",
  "/Admin/purchases",
  "/Admin/purchases/new",
  "/Admin/purchase-returns",
  "/Admin/suppliers",
  "/Admin/production",
  "/Admin/production/new",
  "/Admin/products",
  "/Admin/categories",
] as const;

const items = {
  total: true,
  vat: true,
  returnedTotal: true,
  returnedVat: true,
} as const;
/** What to add up for whole bills, and for single lines of them. */
export const sums = { items, bills: { ...items, paid: true, refunded: true } } as const;

/** After returns. */
export function summarize(sum: Record<keyof typeof items, unknown>) {
  const total = Number(sum.total) - Number(sum.returnedTotal);
  const vat = Number(sum.vat) - Number(sum.returnedVat);
  return {
    beforeVat: roundMoney(total - vat),
    vat: roundMoney(vat),
    withVat: roundMoney(total),
  };
}

const summarizeBills = ({
  _sum,
  _count,
}: {
  _sum: Record<keyof typeof sums.bills, unknown>;
  _count: number;
}) => ({
  bills: _count,
  ...summarize(_sum),
  paidOnTheseBills: roundMoney(Number(_sum.paid) - Number(_sum.refunded)),
});

/** Sales and purchases between two days, both included, after returns. */
export async function getTotals(from: string, to: string) {
  const date = { gte: fromDay(from), lte: fromDay(to) };
  const [sales, purchases, received, sent] = await Promise.all([
    db.sale.aggregate({
      where: { date, cancelledAt: null },
      _sum: sums.bills,
      _count: true,
    }),
    db.purchase.aggregate({
      where: { date, status: { not: "CANCELLED" } },
      _sum: sums.bills,
      _count: true,
    }),
    db.customerPayment.aggregate({ where: { date }, _sum: { amount: true } }),
    db.supplierPayment.aggregate({ where: { date }, _sum: { amount: true } }),
  ]);
  const [sold, bought] = [summarizeBills(sales), summarizeBills(purchases)];
  return {
    from,
    to,
    sales: sold,
    purchases: bought,
    vatToPay: roundMoney(sold.vat - bought.vat),
    otherPaymentsFromCustomers: Number(received._sum.amount ?? 0),
    otherPaymentsToSuppliers: Number(sent._sum.amount ?? 0),
  };
}

export const TOOLS: Tool[] = [
  tool(
    "get_totals",
    "Total sales and purchases between two days, both included, after returns, with VAT and money paid. For a month, use its first and last day. Call it once per period to compare periods.",
    z.object({ from: day, to: day }),
    ({ from, to }) => getTotals(from, to),
  ),
  tool(
    "get_balances",
    "Money still to receive from customers (side sales) or to pay to suppliers (side purchases), as of now, over all time. Gives the total and each person, largest first. A negative balance is money we hold for them.",
    z.object({ side, search }),
    async ({ side, search }) => {
      const { total, credit, rows, matchingNames } = await listBalances(side, search);
      return {
        matchingNames,
        [SIDES[side].owes]: total,
        [SIDES[side].owed]: credit,
        withBalance: rows.length,
        // Enough to answer, without sending the whole list every time.
        rows: rows
          .slice(0, 50)
          .map(({ name, phone, balance }) => ({ name, phone, balance })),
      };
    },
  ),
  tool(
    "find_bills",
    "Sales or purchase bills with their items, prices, totals and what was paid. Search by customer or supplier name, or by bill number.",
    z.object({ side, search, page }),
    ({ side, search, page }) => listTrades(side, page, search),
  ),
  tool(
    "find_orders",
    "Online orders with their status. Search by customer name or order number.",
    z.object({ search, page }),
    ({ search, page }) => listOrders(page, { text: search }),
  ),
  tool(
    "find_productions",
    "Productions: what is being made, which step each one is at, and what is finished. Search by product name or production number. Use status PROCESSING for what is being made now.",
    z.object({
      status: z.enum(["PROCESSING", "FINISHED", "CANCELLED"]).nullable(),
      search,
      page,
    }),
    async ({ status, search, page }) => {
      const list = await listProductions(page, search, status);
      return {
        ...list,
        rows: list.rows.map(({ steps, current, ...row }) => ({
          ...row,
          currentStep:
            row.status === "PROCESSING" ? (steps[current]?.name ?? null) : null,
          stepsDone: `${current} of ${steps.length}`,
          steps: steps.map((step) => step.name),
        })),
      };
    },
  ),
  tool(
    "get_stock",
    "Products and raw materials with how many are in stock now and the selling price before VAT. Search by part of the name.",
    z.object({ search }),
    async ({ search }) => {
      const text = search.trim().toLowerCase();
      const found = (await listProductOptions()).filter(({ name }) =>
        name.toLowerCase().includes(text),
      );
      return {
        count: found.length,
        rows: found.slice(0, 200).map(({ name, price, stock }) => ({ name, price, stock })),
      };
    },
  ),
  tool(
    "get_purchase_prices",
    "What was paid for an item on past purchases, latest first, before VAT, with the supplier. Use it for questions about price changes.",
    z.object({ search }),
    async ({ search }) => {
      const items = await db.purchaseItem.findMany({
        where: {
          itemName: contains(search.trim()),
          purchase: { status: { not: "CANCELLED" } },
        },
        orderBy: [
          { purchase: { date: "desc" } },
          { purchase: { number: "desc" } },
        ],
        include: { purchase: { include: { supplier: true } } },
        take: 30,
      });
      return items.map(({ itemName, quantity, unitPrice, purchase }) => ({
        itemName,
        quantity,
        unitPrice: Number(unitPrice),
        date: toDay(purchase.date),
        purchaseNumber: purchase.number,
        supplier: purchase.supplier.name,
      }));
    },
  ),
  tool(
    "open_page",
    "Opens a page of the admin site on their screen. Use it only when they ask to open, show or go to a page, or want to add something, which they do on its page.",
    z.object({ path: z.enum(PAGES) }),
    async ({ path }) => ({ opened: path }),
  ),
];
