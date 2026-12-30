import "server-only";
import { type Order, Prisma } from "@prisma/client";
import { record, type Tx } from "./activity";
import { db } from "./db";
import { formatMoney, fromDay, toDay, today } from "./format";
import { type Body, readDate, readItem, readStatus, readText } from "./inputs";
import { getPage } from "./paging";
import {
  ORDER_STATUSES,
  type OrderRow,
  type OrderStatus,
  STATUS_LABELS,
} from "./record-kinds";
import { orderSearch } from "./search";
import type { Admin } from "./session";
import { keepStock } from "./stock";
import { nextSaleNumber } from "./trades";
import { ApiError } from "./verify-token";

export const toOrderRow = (order: Order): OrderRow => ({
  id: order.id,
  number: order.number,
  name: order.customerName,
  itemName: order.itemName,
  isProduct: order.productId !== null,
  quantity: order.quantity,
  unitPrice: Number(order.unitPrice),
  vatRate: Number(order.vatRate),
  vat: Number(order.vat),
  total: Number(order.total),
  status: order.status,
  date: toDay(order.date),
  phone: order.phone ?? undefined,
  address: order.address ?? undefined,
});

/** One page of orders, newest first. Pass a user to get only theirs. */
export async function listOrders(
  requestedPage: number,
  { userId, text = "" }: { userId?: string; text?: string } = {},
) {
  const where = { userId, ...orderSearch(text) };
  const count = await db.order.count({ where });
  const { page, pages, skip, take } = getPage(requestedPage, count);
  const orders = await db.order.findMany({
    where,
    orderBy: [{ date: "desc" }, { number: "desc" }],
    skip,
    take,
  });
  return { rows: orders.map(toOrderRow), count, page, pages };
}

export const readOrderStatus = (body: Body) =>
  readStatus(body.status, ORDER_STATUSES);

export const readOrder = (body: Body) => ({
  customerName: readText(body.name, "customer name"),
  status: readOrderStatus(body),
  date: readDate(body.date),
  ...readItem(body),
});

const describe = (order: Order) =>
  [
    order.customerName,
    `${order.itemName} × ${order.quantity} at ${formatMoney(Number(order.unitPrice))}`,
    `total ${formatMoney(Number(order.total))}`,
    toDay(order.date),
    STATUS_LABELS[order.status].toLowerCase(),
  ].join(", ");

/** Makes other changes to this order wait until this one is done. */
async function lockOrder(tx: Tx, id: string) {
  await tx.$queryRaw`SELECT "id" FROM "Order" WHERE "id" = ${id} FOR UPDATE`;
  const order = await tx.order.findUnique({ where: { id } });
  if (!order) throw new ApiError(404, "This order no longer exists.");
  return order;
}

/**
 * Changes an order and keeps its sale in step: becoming delivered creates the
 * sale, and any other status cancels it. Delivering it again brings the same
 * sale back, with its invoice number and what was paid.
 */
export function updateOrder(
  id: string,
  data: Prisma.OrderUpdateInput & { status: OrderStatus },
  admin: Admin,
) {
  return db.$transaction(async (tx) => {
    const old = await lockOrder(tx, id);
    await tx.$queryRaw`
      SELECT "id" FROM "Sale" WHERE "orderId" = ${id} FOR UPDATE`;
    return keepStock(tx, [old.productId], async () => {
      const order = await tx.order.update({
        where: { id },
        // The stock follows the product, so its name can't become another's.
        data: old.productId ? { ...data, itemName: old.itemName } : data,
      });
      await updateSale(tx, order, admin);
      await record(
        tx,
        admin,
        "Changed",
        `Order #${order.number}`,
        `Before: ${describe(old)}. After: ${describe(order)}.`,
      );
      return order;
    });
  });
}

async function updateSale(tx: Tx, order: Order, admin: Admin) {
  const sale = await tx.sale.findUnique({
    where: { orderId: order.id },
    include: { items: true },
  });
  const blockReturned = () => {
    if (sale && sale.returnedQuantity > 0) {
      throw new ApiError(
        409,
        "Items from this order were returned. Delete the sales return first.",
      );
    }
  };
  const note = (action: "Added" | "Cancelled", number: number) =>
    record(
      tx,
      admin,
      action,
      `Sale #${number}`,
      `${order.customerName}, order #${order.number}, total ${formatMoney(Number(order.total))}`,
    );

  if (order.status !== "DELIVERED") {
    if (!sale || sale.cancelledAt) return;
    blockReturned();
    await tx.sale.update({
      where: { id: sale.id },
      data: { cancelledAt: new Date() },
    });
    await note("Cancelled", sale.number);
    return;
  }

  const amounts = { vat: order.vat, total: order.total };
  const item = {
    itemName: order.itemName,
    quantity: order.quantity,
    unitPrice: order.unitPrice,
    vatRate: order.vatRate,
    ...amounts,
  };
  if (sale) {
    const [old] = sale.items;
    const samePrice =
      old.quantity === order.quantity &&
      old.unitPrice.equals(order.unitPrice) &&
      old.vatRate.equals(order.vatRate);
    if (!samePrice) blockReturned();
    const paid = sale.paid.equals(sale.total)
      ? order.total
      : Prisma.Decimal.min(sale.paid, order.total);
    await tx.sale.update({
      where: { id: sale.id },
      data: {
        ...amounts,
        customerName: order.customerName,
        paid,
        cancelledAt: null,
      },
    });
    await tx.saleItem.update({ where: { id: old.id }, data: item });
    if (sale.cancelledAt) await note("Added", sale.number);
    return;
  }

  // People who order online get an account with their first delivery.
  const customer =
    order.userId &&
    (await tx.customer.upsert({
      where: { userId: order.userId },
      create: {
        userId: order.userId,
        name: order.customerName,
        phone: order.phone,
        address: order.address,
      },
      update: {},
    }));
  const { number } = await tx.sale.create({
    data: {
      ...amounts,
      number: await nextSaleNumber(tx),
      customerName: order.customerName,
      items: { create: { ...item, productId: order.productId, position: 0 } },
      orderId: order.id,
      online: true,
      customerId: customer ? customer.id : null,
      date: fromDay(today()),
      // Cash on delivery. An admin can lower it if some is still owed.
      paid: order.total,
    },
  });
  await note("Added", number);
}

/** Deletes an order. If it was delivered, its sale stays. */
export async function deleteOrder(id: string, admin: Admin) {
  await db.$transaction(async (tx) => {
    const order = await lockOrder(tx, id);
    await tx.order.delete({ where: { id } });
    const subject = `Order #${order.number}`;
    await record(tx, admin, "Deleted", subject, describe(order));
  });
}
