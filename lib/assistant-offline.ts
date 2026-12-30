import "server-only";
import type { ChatAnswer, ChatMessage } from "./assistant-kinds";
import { getTotals, summarize, sums } from "./assistant-tools";
import { db } from "./db";
import { formatDay, formatMoney, fromDay, toDay, today } from "./format";
import { listOrders } from "./orders";
import { listBalances } from "./parties";
import { formatQuantity } from "./production-kinds";
import { listProductions } from "./productions";
import { findNamed, type Period, type Question, readQuestion, type Topic } from "./question";
import { STATUS_LABELS } from "./record-kinds";
import { roundMoney, type Side } from "./trade-kinds";
import { listProductOptions } from "./trades";

// Answers the usual questions without any AI service: free, without a limit, and
// nothing leaves this server. It knows the words in lib/question.ts.

/** Longer lists are cut, because answers may be read aloud. */
const MAX_ROWS = 10;

type Named = { id: string; name: string };
type Asked = Question & {
  products: Named[];
  customers: Named[];
  suppliers: Named[];
};

const names = (list: Named[]) => list.map(({ name }) => name).join(", ");
const ids = (list: Named[]) => ({ in: list.map(({ id }) => id) });

function cut(lines: string[], count: number) {
  const shown = lines.slice(0, MAX_ROWS);
  const more = count - shown.length;
  return more > 0 ? [...shown, `And ${more} more.`] : shown;
}

/** Sales or purchases, of everything or of the ones that were named. */
async function describeTrades(side: Side, period: Period, asked: Asked) {
  const { products } = asked;
  const label = side === "sales" ? "sales" : "purchase";
  const when = period.name;
  const parties = side === "sales" ? asked.customers : asked.suppliers;
  const date = { gte: fromDay(period.from), lte: fromDay(period.to) };
  const sale = {
    date,
    cancelledAt: null,
    ...(asked.customers.length > 0 && { customerId: ids(asked.customers) }),
  };
  const purchase = {
    date,
    status: { not: "CANCELLED" as const },
    ...(asked.suppliers.length > 0 && { supplierId: ids(asked.suppliers) }),
  };
  const who = parties.length > 0 ? `${names(parties)}, ` : "";

  if (products.length > 0) {
    const _sum = { ...sums.items, quantity: true, returnedQuantity: true } as const;
    const { _sum: sum } =
      side === "sales"
        ? await db.saleItem.aggregate({ where: { productId: ids(products), sale }, _sum })
        : await db.purchaseItem.aggregate({
            where: { productId: ids(products), purchase },
            _sum,
          });
    const quantity = (sum.quantity ?? 0) - (sum.returnedQuantity ?? 0);
    const amount = formatMoney(summarize(sum).beforeVat);
    return `${who}${names(products)}, ${when}: ${label} ${quantity.toLocaleString("en-AE")} pieces, ${amount} (before VAT).`;
  }

  const result =
    side === "sales"
      ? await db.sale.aggregate({ where: sale, _sum: sums.bills, _count: true })
      : await db.purchase.aggregate({ where: purchase, _sum: sums.bills, _count: true });
  const { beforeVat, withVat } = summarize(result._sum);
  const bills = result._count;
  return `${who}${when}: ${label} ${formatMoney(beforeVat)} (before VAT). ${formatMoney(withVat)} with VAT. ${bills} ${bills === 1 ? "bill" : "bills"}.`;
}

async function describeProfit(period: Period) {
  const { sales, purchases } = await getTotals(period.from, period.to);
  const left = roundMoney(sales.beforeVat - purchases.beforeVat);
  return `${period.name}: sales minus purchases is ${formatMoney(left)} before VAT. Costs such as salaries and rent aren't in it, so this isn't the real profit.`;
}

async function describeVat(period: Period) {
  const { vatToPay, sales, purchases } = await getTotals(period.from, period.to);
  const amount = formatMoney(Math.abs(vatToPay));
  return `${period.name}: ${
    vatToPay < 0 ? `VAT to get back is ${amount}` : `VAT to pay is ${amount}`
  } (sales ${formatMoney(sales.vat)}, purchase ${formatMoney(purchases.vat)}).`;
}

async function describeBalances(side: Side, asked: Asked) {
  const parties = side === "sales" ? asked.customers : asked.suppliers;
  const all = await listBalances(side);
  const title = side === "sales" ? "Money to receive" : "Money to pay";

  if (parties.length > 0) {
    const chosen = all.rows.filter(({ id }) => parties.some((party) => party.id === id));
    if (chosen.length === 0) {
      return `${names(parties)}: nothing is left to pay.`;
    }
    return chosen
      .map(({ name, balance }) =>
        balance > 0
          ? `${title}, ${name}: ${formatMoney(balance)}.`
          : `${name}: paid too much by ${formatMoney(-balance)}.`,
      )
      .join("\n");
  }
  const rows = all.rows.filter(({ balance }) => balance > 0);
  if (rows.length === 0) return `${title}: nothing.`;
  return [
    `${title}: total ${formatMoney(all.total)}.`,
    ...cut(
      rows.map(({ name, balance }) => `${name}: ${formatMoney(balance)}`),
      rows.length,
    ),
  ].join("\n");
}

async function describeProductions(asked: Asked) {
  const { number, finished, products } = asked;
  const status = finished ? "FINISHED" : "PROCESSING";
  const search = number?.toString() ?? (products.length === 1 ? products[0].name : "");
  const { rows, count } = await listProductions(1, search, search ? null : status);
  if (count === 0) {
    if (search) return `Production ${search}: not found.`;
    return finished ? "No production is finished yet." : "Nothing is being made now.";
  }
  const lines = rows.map(({ number, productName, quantity, made, status, steps, current }) => {
    const title = `#${number} ${productName}, ${quantity.toLocaleString("en-AE")} pieces`;
    if (status === "FINISHED") {
      return `${title}: finished, ${made} made.`;
    }
    if (status === "CANCELLED") return `${title}: cancelled.`;
    const step = steps[current];
    return step
      ? `${title}: now at ${step.name}. ${current} of ${steps.length} steps done.`
      : `${title}: all steps done.`;
  });
  return [
    ...(count > 1 ? [`Production: ${count} in all.`] : []),
    ...cut(lines, count),
  ].join("\n");
}

async function describeStock(asked: Asked) {
  const { products } = asked;
  const all = await listProductOptions();
  const chosen =
    products.length > 0
      ? all.filter(({ id }) => products.some((product) => product.id === id))
      : [...all].sort((a, b) => a.stock - b.stock);
  if (chosen.length === 0) return "There are no products.";
  return [
    ...(products.length === 0 ? ["Stock, the lowest first:"] : []),
    ...cut(
      chosen.map(({ name, stock }) => `${name}: stock ${formatQuantity(stock)}`),
      chosen.length,
    ),
  ].join("\n");
}

async function describePrices(asked: Asked) {
  const { products, suppliers } = asked;
  if (products.length === 0) {
    return "Which item's price? Say its name too.";
  }
  const found = await Promise.all(
    products.slice(0, 5).map(async ({ id, name }) => {
      const items = await db.purchaseItem.findMany({
        where: {
          productId: id,
          purchase: {
            status: { not: "CANCELLED" },
            ...(suppliers.length > 0 && { supplierId: ids(suppliers) }),
          },
        },
        orderBy: [{ purchase: { date: "desc" } }, { purchase: { number: "desc" } }],
        include: { purchase: { include: { supplier: true } } },
        take: 5,
      });
      if (items.length === 0) {
        return `${name}: never purchased.`;
      }
      return [
        `${name}, purchase price before VAT:`,
        ...items.map(
          ({ unitPrice, purchase }) =>
            `${formatDay(toDay(purchase.date), true)}: ${formatMoney(Number(unitPrice))}, ${purchase.supplier.name}`,
        ),
      ].join("\n");
    }),
  );
  return found.join("\n\n");
}

async function describeOrders(asked: Asked) {
  const { number } = asked;
  const { rows, count } = await listOrders(1, { text: number?.toString() ?? "" });
  if (count === 0) return "There are no orders.";
  return [
    `Orders: ${count}. Latest first:`,
    ...rows
      .slice(0, 5)
      .map(
        (order) =>
          `#${order.number} ${order.name}, ${order.itemName} × ${order.quantity}: ${STATUS_LABELS[order.status]}`,
      ),
  ].join("\n");
}

function describe(topic: Topic, asked: Asked, periods: Period[]) {
  const forEach = (get: (period: Period) => Promise<string>) =>
    Promise.all(periods.map(get)).then((parts) => parts.join("\n"));
  switch (topic) {
    case "sales":
    case "purchases":
      return forEach((period) => describeTrades(topic, period, asked));
    case "profit":
      return forEach((period) => describeProfit(period));
    case "vat":
      return forEach((period) => describeVat(period));
    case "pay":
      return describeBalances("purchases", asked);
    case "receive":
      return describeBalances("sales", asked);
    case "production":
      return describeProductions(asked);
    case "stock":
      return describeStock(asked);
    case "price":
      return describePrices(asked);
    case "orders":
      return describeOrders(asked);
  }
}

/** Null when no guess of what was asked is something it knows. */
export async function answerOffline(
  chat: ChatMessage[],
  guesses: string[],
): Promise<ChatAnswer | null> {
  const day = today();
  const read = guesses.map((guess) => readQuestion(guess, day));
  let question = read.find(({ topics }) => topics.length > 0);
  if (!question) {
    // "And last month?" is about what they asked just before.
    const next = read.find(({ periods }) => periods.length > 0);
    const before = chat
      .slice(0, -1)
      .filter(({ role }) => role === "user")
      .map(({ text }) => readQuestion(text, day))
      .findLast(({ topics }) => topics.length > 0);
    if (!next || !before) return null;
    question = { ...before, periods: next.periods };
  }

  const select = { id: true, name: true } as const;
  const [products, customers, suppliers] = await Promise.all([
    db.product.findMany({ select }),
    db.customer.findMany({ select }),
    db.supplier.findMany({ select }),
  ]);
  // Another guess may have heard the name better.
  const find = (items: Named[]) =>
    read.map(({ words }) => findNamed(words, items)).find((found) => found.length > 0) ??
    findNamed(question.words, items);
  const asked: Asked = {
    ...question,
    products: find(products),
    customers: find(customers),
    suppliers: find(suppliers),
  };

  const periods =
    question.periods.length > 0
      ? question.periods
      : [{ from: `${day.slice(0, 7)}-01`, to: day, name: "This month" }];
  const parts = await Promise.all(
    question.topics.map((topic) => describe(topic, asked, periods)),
  );
  return { text: parts.join("\n\n") };
}

/** For questions it doesn't know. */
export const HELP = `I didn't understand that. You can ask:
How much are sales this month?
How much did we purchase last month?
Who do we have to pay?
Who owes us money?
Where is production now?
The name of any page in the sidebar, such as "customers"
Edit, then a name, or a number such as "edit sale 5"
An item's name with "stock" or "price"`;
