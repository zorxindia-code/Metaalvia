import "server-only";
import { db } from "./db";
import { addDays, fromDay, toDay, today } from "./format";
import { toOrderRow } from "./orders";
import { ORDER_STATUSES } from "./record-kinds";
import { describeItems, roundMoney } from "./trade-kinds";
import { listLatestPurchases } from "./trades";

export const RANGES = [7, 30, 90] as const;

const sum = (values: number[]) =>
  roundMoney(values.reduce((a, b) => a + b, 0));

type Sums = Record<"total" | "vat" | "returnedTotal" | "returnedVat", unknown>;

const netVat = (sums: Sums) =>
  roundMoney(Number(sums.vat) - Number(sums.returnedVat));

/** After returns and before VAT: VAT is the government's, not income. */
const net = (sums: Sums) =>
  roundMoney(Number(sums.total) - Number(sums.returnedTotal) - netVat(sums));

/**
 * Figures for the last `days` days, today included, plus the same length of
 * time before that for comparison. A return is taken off the day of its sale or
 * purchase. Cancelled ones never count.
 */
export async function getOverview(days: number) {
  const end = today();
  const start = addDays(end, 1 - days);
  const previousStart = addDays(start, -days);

  const inRange = { gte: fromDay(start), lte: fromDay(end) };
  const bothRanges = { gte: fromDay(previousStart), lte: fromDay(end) };
  const active = { not: "CANCELLED" as const };
  const money = {
    total: true,
    vat: true,
    returnedTotal: true,
    returnedVat: true,
  } as const;

  const [
    salesByDay,
    ordersByDay,
    purchasesByDay,
    byStatus,
    items,
    recentOrders,
    recentPurchases,
  ] = await Promise.all([
    db.sale.groupBy({
      by: ["date"],
      where: { date: bothRanges, cancelledAt: null },
      _sum: money,
    }),
    db.order.groupBy({
      by: ["date"],
      where: { date: bothRanges, status: active },
      _count: true,
    }),
    db.purchase.groupBy({
      by: ["date"],
      where: { date: bothRanges, status: active },
      _sum: money,
    }),
    db.order.groupBy({
      by: ["status"],
      where: { date: inRange },
      _count: true,
    }),
    db.saleItem.groupBy({
      by: ["itemName"],
      where: { sale: { date: inRange, cancelledAt: null } },
      _sum: { ...money, quantity: true, returnedQuantity: true },
    }),
    db.order.findMany({
      orderBy: [{ date: "desc" }, { number: "desc" }],
      take: 5,
    }),
    listLatestPurchases(5),
  ]);

  const sales = new Map(salesByDay.map((day) => [toDay(day.date), net(day._sum)]));
  const orders = new Map(ordersByDay.map((day) => [toDay(day.date), day._count]));
  const purchases = new Map(
    purchasesByDay.map((day) => [toDay(day.date), net(day._sum)]),
  );

  const vatFrom = (groups: { date: Date; _sum: Sums }[], from: string) =>
    sum(
      groups
        .filter((day) => {
          const date = toDay(day.date);
          return date >= from && date < addDays(from, days);
        })
        .map((day) => netVat(day._sum)),
    );
  /** VAT collected from customers, less VAT paid to suppliers. */
  const readVat = (from: string) =>
    roundMoney(vatFrom(salesByDay, from) - vatFrom(purchasesByDay, from));

  const readDays = (from: string) =>
    Array.from({ length: days }, (_, index) => {
      const date = addDays(from, index);
      return {
        date,
        sales: sales.get(date) ?? 0,
        orders: orders.get(date) ?? 0,
        purchases: purchases.get(date) ?? 0,
      };
    });
  const totals = (list: ReturnType<typeof readDays>) => ({
    sales: sum(list.map((day) => day.sales)),
    orders: sum(list.map((day) => day.orders)),
    purchases: sum(list.map((day) => day.purchases)),
  });

  const daily = readDays(start);
  return {
    daily,
    current: { ...totals(daily), vat: readVat(start) },
    previous: {
      ...totals(readDays(previousStart)),
      vat: readVat(previousStart),
    },
    statuses: ORDER_STATUSES.map((status) => ({
      status,
      count: byStatus.find((group) => group.status === status)?._count ?? 0,
    })),
    topItems: items
      .map((item) => ({
        name: item.itemName,
        total: net(item._sum),
        quantity: (item._sum.quantity ?? 0) - (item._sum.returnedQuantity ?? 0),
      }))
      .filter((item) => item.quantity > 0)
      .sort((a, b) => b.total - a.total)
      .slice(0, 5),
    recentOrders: recentOrders.map(toOrderRow),
    recentPurchases: recentPurchases.map((purchase) => ({
      ...purchase,
      name: purchase.partyName,
      itemName: describeItems(purchase.items),
      status: purchase.status!,
    })),
  };
}
