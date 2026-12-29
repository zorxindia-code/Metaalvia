import "server-only";
import { Prisma } from "@prisma/client";
import { record, type Tx } from "./activity";
import { db } from "./db";
import { formatMoney, toDay } from "./format";
import {
  type Body,
  MAX_TOTAL,
  orNotFound,
  readAmount,
  readDate,
  readItem,
  readOptionalText,
  readQuantity,
  readStatus,
  vatOn,
} from "./inputs";
import { getPage } from "./paging";
import { PURCHASE_STATUSES } from "./record-kinds";
import { purchaseSearch, saleSearch } from "./search";
import type { Admin } from "./session";
import { getStock, keepStock } from "./stock";
import {
  MAX_LINES,
  type ProductOption,
  type Rates,
  roundMoney,
  type ReturnRow,
  type Side,
  SIDES,
  type TradeRow,
  WALK_IN,
} from "./trade-kinds";
import { ApiError } from "./verify-token";

const items = { orderBy: { position: "asc" } } as const;
const saleParts = {
  items,
  customer: { select: { name: true } },
  order: { select: { number: true } },
} as const;
const purchaseParts = { items, supplier: { select: { name: true } } } as const;

type SaleRecord = Prisma.SaleGetPayload<{ include: typeof saleParts }>;
type PurchaseRecord = Prisma.PurchaseGetPayload<{
  include: typeof purchaseParts;
}>;

const toShared = (trade: SaleRecord | PurchaseRecord) => ({
  id: trade.id,
  number: trade.number,
  date: toDay(trade.date),
  items: trade.items.map((item) => ({
    id: item.id,
    productId: item.productId,
    itemName: item.itemName,
    quantity: item.quantity,
    unitPrice: Number(item.unitPrice),
    vatRate: Number(item.vatRate),
    returnedQuantity: item.returnedQuantity,
    returnedVat: Number(item.returnedVat),
  })),
  vat: Number(trade.vat),
  total: Number(trade.total),
  paid: Number(trade.paid),
  returnedQuantity: trade.returnedQuantity,
  returnedTotal: Number(trade.returnedTotal),
  refunded: Number(trade.refunded),
});

const toSaleRow = (sale: SaleRecord): TradeRow => ({
  ...toShared(sale),
  partyId: sale.customerId,
  partyName: sale.customer?.name ?? sale.customerName,
  orderNumber: sale.order?.number,
  status: sale.cancelledAt ? "CANCELLED" : undefined,
});

const toPurchaseRow = (purchase: PurchaseRecord): TradeRow => ({
  ...toShared(purchase),
  partyId: purchase.supplierId,
  partyName: purchase.supplier.name,
  status: purchase.status,
});

const latestFirst = [{ date: "desc" as const }, { number: "desc" as const }];

/** The latest few, for the overview. */
export async function listLatestPurchases(take: number) {
  const purchases = await db.purchase.findMany({
    orderBy: latestFirst,
    include: purchaseParts,
    take,
  });
  return purchases.map(toPurchaseRow);
}

/** One page of sales or purchases, with the total of all of them after returns. */
export async function listTrades(
  side: Side,
  requestedPage: number,
  text = "",
) {
  const sales = saleSearch(text);
  const purchases = purchaseSearch(text);
  const sums = { _count: true, _sum: { total: true, returnedTotal: true } } as const;
  const [all, active] =
    side === "sales"
      ? await Promise.all([
          db.sale.count({ where: sales }),
          db.sale.aggregate({
            ...sums,
            where: { ...sales, cancelledAt: null },
          }),
        ])
      : await Promise.all([
          db.purchase.count({ where: purchases }),
          db.purchase.aggregate({
            ...sums,
            where: { ...purchases, status: { not: "CANCELLED" } },
          }),
        ]);
  const { page, pages, skip, take } = getPage(requestedPage, all);
  const query = { orderBy: latestFirst, skip, take };
  const rows =
    side === "sales"
      ? (
          await db.sale.findMany({
            ...query,
            where: sales,
            include: saleParts,
          })
        ).map(toSaleRow)
      : (
          await db.purchase.findMany({
            ...query,
            where: purchases,
            include: purchaseParts,
          })
        ).map(toPurchaseRow);
  const total = roundMoney(
    Number(active._sum.total ?? 0) - Number(active._sum.returnedTotal ?? 0),
  );
  return { rows, count: all, total, page, pages };
}

/** One bill, or null. */
export async function getTrade(side: Side, id: string) {
  const where = { id };
  if (side === "sales") {
    const sale = await db.sale.findUnique({ where, include: saleParts });
    return sale && toSaleRow(sale);
  }
  const purchase = await db.purchase.findUnique({
    where,
    include: purchaseParts,
  });
  return purchase && toPurchaseRow(purchase);
}

/** Every product with its stock, for the item list in forms. */
export async function listProductOptions(): Promise<ProductOption[]> {
  const products = await db.product.findMany({
    orderBy: { name: "asc" },
    select: { id: true, name: true, price: true, openingStock: true },
  });
  const stock = await getStock(products);
  return products.map(({ id, name, price }) => ({
    id,
    name,
    price: Number(price),
    stock: stock.get(id) ?? 0,
  }));
}

/**
 * The prices agreed with a customer or supplier: for each product, the one on
 * their latest bill. A bill with another price changes it from then on. Online
 * orders use the shop price and free items have none, so neither counts. Pass a
 * bill as `except` to get the prices from before it.
 */
export async function getLastRates(
  side: Side,
  partyId: string,
  except = "",
): Promise<Rates> {
  if (!partyId) return {};
  type Found = {
    productId: string;
    number: number;
    date: Date;
    unitPrice: Prisma.Decimal;
    vatRate: Prisma.Decimal;
  };
  const found =
    side === "sales"
      ? await db.$queryRaw<Found[]>`
          SELECT DISTINCT ON (i."productId")
            i."productId", t."number", t."date", i."unitPrice", i."vatRate"
          FROM "SaleItem" i JOIN "Sale" t ON t."id" = i."saleId"
          WHERE t."customerId" = ${partyId} AND t."id" <> ${except}
            AND t."cancelledAt" IS NULL
            AND NOT t."online" AND i."productId" IS NOT NULL AND i."unitPrice" > 0
          ORDER BY i."productId", t."date" DESC, t."number" DESC, i."position" DESC`
      : await db.$queryRaw<Found[]>`
          SELECT DISTINCT ON (i."productId")
            i."productId", t."number", t."date", i."unitPrice", i."vatRate"
          FROM "PurchaseItem" i JOIN "Purchase" t ON t."id" = i."purchaseId"
          WHERE t."supplierId" = ${partyId} AND t."id" <> ${except}
            AND t."status" <> 'CANCELLED' AND i."productId" IS NOT NULL
            AND i."unitPrice" > 0
          ORDER BY i."productId", t."date" DESC, t."number" DESC, i."position" DESC`;
  return Object.fromEntries(
    found.map(({ productId, number, date, unitPrice, vatRate }) => [
      productId,
      {
        number,
        date: toDay(date),
        unitPrice: Number(unitPrice),
        vatRate: Number(vatRate),
      },
    ]),
  );
}

/**
 * The lines of a bill and their totals. A line is an item from Products, or
 * anything else by name. Only products have stock.
 */
async function readLines(body: Body) {
  const lines: unknown[] = Array.isArray(body.items) ? body.items : [];
  if (lines.length === 0) throw new ApiError(400, "Add at least one item.");
  if (lines.length > MAX_LINES) {
    throw new ApiError(400, `Keep a bill to ${MAX_LINES} items or fewer.`);
  }
  const bodies = lines.map((line) => (line ?? {}) as Body);
  const ids = bodies.map((line) => String(line.productId ?? "")).filter(Boolean);
  const products = new Map(
    (
      await db.product.findMany({
        where: { id: { in: ids } },
        select: { id: true, name: true },
      })
    ).map(({ id, name }) => [id, name]),
  );
  const items = bodies.map((line, position) => {
    const productId = String(line.productId ?? "") || null;
    if (!productId) return { position, productId, ...readItem(line) };
    const itemName = products.get(productId);
    if (!itemName) {
      throw new ApiError(400, "A product no longer exists. Choose another.");
    }
    return { position, productId, ...readItem({ ...line, itemName }) };
  });
  const zero = new Prisma.Decimal(0);
  const total = items.reduce((sum, item) => sum.plus(item.total), zero);
  if (total.greaterThan(MAX_TOTAL)) {
    throw new ApiError(400, "This bill is too large. Split it into smaller ones.");
  }
  return {
    items,
    vat: items.reduce((sum, item) => sum.plus(item.vat), zero),
    total,
  };
}

async function readSale(body: Body) {
  const { items, ...amounts } = await readLines(body);
  const date = readDate(body.date);
  const customerId = String(body.partyId ?? "") || null;
  if (!customerId) {
    const paid = amounts.total;
    const bill = { ...amounts, date, customerId, customerName: WALK_IN, paid };
    return { items, bill };
  }
  const customer = await db.customer.findUnique({ where: { id: customerId } });
  if (!customer) {
    throw new ApiError(400, "That customer no longer exists. Choose another.");
  }
  const paid = readAmount(body.paid, "amount paid", amounts.total);
  const customerName = customer.name;
  return { items, bill: { ...amounts, date, customerId, customerName, paid } };
}

async function readPurchase(body: Body) {
  const { items, ...amounts } = await readLines(body);
  const supplierId = String(body.partyId ?? "");
  if (!(await db.supplier.findUnique({ where: { id: supplierId } }))) {
    throw new ApiError(400, "Choose a supplier.");
  }
  return {
    items,
    bill: {
      ...amounts,
      date: readDate(body.date),
      supplierId,
      status: readStatus(body.status, PURCHASE_STATUSES),
      paid: readAmount(body.paid, "amount paid", amounts.total),
    },
  };
}

/** What the activity list says about a bill. */
function describe({ status, ...bill }: TradeRow) {
  const items = bill.items.map(
    (item) =>
      `${item.itemName} × ${item.quantity} at ${formatMoney(item.unitPrice)}`,
  );
  return [
    bill.partyName,
    items.join(", "),
    `total ${formatMoney(bill.total)}`,
    `paid ${formatMoney(bill.paid)}`,
    bill.date,
    ...(status ? [status.toLowerCase()] : []),
  ].join(", ");
}

/** "Sale #13" */
const nameOf = (side: Side, number: number) =>
  `${SIDES[side].noun[0].toUpperCase()}${SIDES[side].noun.slice(1)} #${number}`;

const readRow = async (tx: Tx, side: Side, id: string) =>
  side === "sales"
    ? toSaleRow(
        await tx.sale.findUniqueOrThrow({ where: { id }, include: saleParts }),
      )
    : toPurchaseRow(
        await tx.purchase.findUniqueOrThrow({
          where: { id },
          include: purchaseParts,
        }),
      );

/** Makes other changes to this bill wait until this one is done. */
async function lockBill(tx: Tx, side: Side, id: string) {
  const found =
    side === "sales"
      ? await tx.$queryRaw<unknown[]>`
          SELECT "id" FROM "Sale" WHERE "id" = ${id} FOR UPDATE`
      : await tx.$queryRaw<unknown[]>`
          SELECT "id" FROM "Purchase" WHERE "id" = ${id} FOR UPDATE`;
  if (found.length === 0) {
    throw new ApiError(404, `This ${SIDES[side].noun} no longer exists.`);
  }
}

/**
 * The next invoice number. A database sequence would skip one whenever a sale
 * couldn't be saved, so this counts on from the last, one sale at a time.
 */
export async function nextSaleNumber(tx: Tx) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('sale number'))`;
  const { _max } = await tx.sale.aggregate({ _max: { number: true } });
  return (_max.number ?? 0) + 1;
}

export async function addTrade(side: Side, body: Body, admin: Admin) {
  const read = side === "sales" ? await readSale(body) : null;
  const bought = read ? null : await readPurchase(body);
  const { items } = (read ?? bought)!;
  return db.$transaction((tx) =>
    keepStock(
      tx,
      items.map((item) => item.productId),
      async () => {
        const select = { id: true, number: true };
        const { id, number } = read
          ? await tx.sale.create({
              data: {
                ...read.bill,
                number: await nextSaleNumber(tx),
                items: { create: items },
              },
              select,
            })
          : await tx.purchase.create({
              data: { ...bought!.bill, items: { create: items } },
              select,
            });
        const row = await readRow(tx, side, id);
        await record(tx, admin, "Added", nameOf(side, number), describe(row));
        return { id };
      },
    ),
  );
}

const hasReturns = (side: Side) =>
  new ApiError(
    409,
    `This ${SIDES[side].noun} has returns. Delete them in ${SIDES[side].returnTitle} first.`,
  );

export async function updateTrade(
  side: Side,
  id: string,
  body: Body,
  admin: Admin,
) {
  const old = await getTrade(side, id);
  if (!old) {
    throw new ApiError(404, `This ${SIDES[side].noun} no longer exists.`);
  }
  // Only what was paid can change on a sale from an order. The rest is the order's.
  const isFromOrder = old.orderNumber !== undefined;
  const sale = side === "sales" && !isFromOrder ? await readSale(body) : null;
  const purchase = side === "purchases" ? await readPurchase(body) : null;

  await db.$transaction(async (tx) => {
    await lockBill(tx, side, id);
    const before = await readRow(tx, side, id);
    if (side === "sales" && before.status === "CANCELLED") {
      throw new ApiError(409, "This sale was cancelled, so it can't be changed.");
    }
    if ((before.orderNumber !== undefined) !== isFromOrder) {
      throw new ApiError(409, "This sale just changed. Try again.");
    }

    if (isFromOrder) {
      if (!before.partyId) {
        throw new ApiError(400, "This sale has no customer account.");
      }
      const total = new Prisma.Decimal(before.total);
      const paid = readAmount(body.paid, "amount paid", total);
      await tx.sale.update({ where: { id }, data: { paid } });
    } else {
      // Returns were priced from these details, so they can't change under them.
      if (before.returnedQuantity > 0) throw hasReturns(side);
      const { items } = (sale ?? purchase)!;
      const products = [...before.items, ...items].map((item) => item.productId);
      await keepStock(tx, products, async () => {
        if (sale) {
          await tx.sale.update({ where: { id }, data: sale.bill });
          await tx.saleItem.deleteMany({ where: { saleId: id } });
          await tx.saleItem.createMany({
            data: items.map((item) => ({ ...item, saleId: id })),
          });
        } else {
          await tx.purchase.update({ where: { id }, data: purchase!.bill });
          await tx.purchaseItem.deleteMany({ where: { purchaseId: id } });
          await tx.purchaseItem.createMany({
            data: items.map((item) => ({ ...item, purchaseId: id })),
          });
        }
      });
    }

    const after = await readRow(tx, side, id);
    await record(
      tx,
      admin,
      "Changed",
      nameOf(side, before.number),
      `Before: ${describe(before)}. After: ${describe(after)}.`,
    );
  });
}

/** Deletes a purchase. A sale is only cancelled, so its invoice number stays. */
export async function deleteTrade(side: Side, id: string, admin: Admin) {
  await db.$transaction(async (tx) => {
    await lockBill(tx, side, id);
    const row = await readRow(tx, side, id);
    if (row.orderNumber !== undefined) {
      throw new ApiError(
        409,
        "This sale came from an order. Change the order's status instead.",
      );
    }
    if (row.returnedQuantity > 0) throw hasReturns(side);
    const subject = nameOf(side, row.number);

    if (side === "sales") {
      if (row.status === "CANCELLED") {
        throw new ApiError(409, "This sale was already cancelled.");
      }
      await tx.sale.update({ where: { id }, data: { cancelledAt: new Date() } });
      await record(tx, admin, "Cancelled", subject, describe(row));
      return;
    }
    await keepStock(
      tx,
      row.items.map((item) => item.productId),
      () => tx.purchase.delete({ where: { id } }),
    );
    await record(tx, admin, "Deleted", subject, describe(row));
  });
}

/** The latest sales or purchases that still have something to return. */
export async function listReturnable(side: Side, text = "") {
  const query = { orderBy: latestFirst, take: 200 };
  if (side === "sales") {
    const sales = await db.sale.findMany({
      ...query,
      where: {
        ...saleSearch(text),
        cancelledAt: null,
        items: {
          some: { returnedQuantity: { lt: db.saleItem.fields.quantity } },
        },
      },
      include: saleParts,
    });
    return sales.map(toSaleRow);
  }
  const purchases = await db.purchase.findMany({
    ...query,
    where: {
      ...purchaseSearch(text),
      status: "RECEIVED",
      items: {
        some: { returnedQuantity: { lt: db.purchaseItem.fields.quantity } },
      },
    },
    include: purchaseParts,
  });
  return purchases.map(toPurchaseRow);
}

/** One page of returns, latest first. A search is for the bill, not the return. */
export async function listReturns(
  side: Side,
  requestedPage: number,
  text = "",
) {
  const ofSales = text ? { item: { sale: saleSearch(text) } } : {};
  const ofPurchases = text ? { item: { purchase: purchaseSearch(text) } } : {};
  const totals = { _count: true, _sum: { total: true } } as const;
  const { _count: count, _sum } =
    side === "sales"
      ? await db.salesReturn.aggregate({ ...totals, where: ofSales })
      : await db.purchaseReturn.aggregate({ ...totals, where: ofPurchases });
  const { page, pages, skip, take } = getPage(requestedPage, count);
  const query = { orderBy: latestFirst, skip, take };
  const found =
    side === "sales"
      ? (
          await db.salesReturn.findMany({
            ...query,
            where: ofSales,
            include: { item: { include: { sale: { include: saleParts } } } },
          })
        ).map((entry) => ({
          ...entry,
          trade: toSaleRow(entry.item.sale),
        }))
      : (
          await db.purchaseReturn.findMany({
            ...query,
            where: ofPurchases,
            include: {
              item: { include: { purchase: { include: purchaseParts } } },
            },
          })
        ).map((entry) => ({
          ...entry,
          trade: toPurchaseRow(entry.item.purchase),
        }));
  const rows: ReturnRow[] = found.map((entry) => ({
    id: entry.id,
    number: entry.number,
    date: toDay(entry.date),
    tradeNumber: entry.trade.number,
    partyName: entry.trade.partyName,
    itemName: entry.item.itemName,
    quantity: entry.quantity,
    vat: Number(entry.vat),
    total: Number(entry.total),
    refunded: Number(entry.refunded),
    note: entry.note,
  }));
  return { rows, count, total: Number(_sum.total ?? 0), page, pages };
}

/** An item on a bill, with the bill. Null once either is gone. */
async function findItem(tx: Tx, side: Side, id: string) {
  if (side === "sales") {
    const item = await tx.saleItem.findUnique({
      where: { id },
      include: { sale: { include: { customer: true } } },
    });
    if (!item) return null;
    const { sale, ...rest } = item;
    return {
      ...rest,
      bill: { ...sale, partyName: sale.customer?.name ?? sale.customerName },
      canReturn: sale.cancelledAt === null,
      // They have no account to put it on, so all of the money goes back.
      isWalkIn: sale.customerId === null,
    };
  }
  const item = await tx.purchaseItem.findUnique({
    where: { id },
    include: { purchase: { include: { supplier: true } } },
  });
  if (!item) return null;
  const { purchase, ...rest } = item;
  return {
    ...rest,
    bill: { ...purchase, partyName: purchase.supplier.name },
    canReturn: purchase.status === "RECEIVED",
    isWalkIn: false,
  };
}

type Returned = {
  number: number;
  quantity: number;
  total: Prisma.Decimal;
  refunded: Prisma.Decimal;
};

const recordReturn = (
  tx: Tx,
  admin: Admin,
  action: "Added" | "Deleted",
  side: Side,
  item: { itemName: string; bill: { number: number; partyName: string } },
  entry: Returned,
) => {
  const { returnNoun, refundLabel } = SIDES[side];
  return record(
    tx,
    admin,
    action,
    `${returnNoun[0].toUpperCase()}${returnNoun.slice(1)} #${entry.number}`,
    [
      item.bill.partyName,
      `${item.itemName} × ${entry.quantity}`,
      nameOf(side, item.bill.number).toLowerCase(),
      `total ${formatMoney(Number(entry.total))}`,
      `${refundLabel.toLowerCase()} ${formatMoney(Number(entry.refunded))}`,
    ].join(", "),
  );
};

export async function addReturn(side: Side, body: Body, admin: Admin) {
  const { noun } = SIDES[side];
  const id = String(body.itemId ?? "");
  const quantity = readQuantity(body.quantity);
  const date = readDate(body.date);
  const note = readOptionalText(body.note, "note", 200);

  await db.$transaction(async (tx) => {
    const found = await findItem(tx, side, id);
    if (!found) throw new ApiError(404, "Choose an item to return.");
    await lockBill(tx, side, found.bill.id);
    // Read again: it may have changed while waiting.
    const item = await findItem(tx, side, id);
    if (!item) throw new ApiError(409, `This ${noun} just changed. Try again.`);
    const { bill } = item;
    if (!item.canReturn) {
      throw new ApiError(
        400,
        side === "sales"
          ? "This sale was cancelled."
          : "Only received purchases can be returned.",
      );
    }
    const left = item.quantity - item.returnedQuantity;
    if (quantity > left) {
      throw new ApiError(
        400,
        left === 0
          ? "All of this item was already returned."
          : `Only ${left} can still be returned.`,
      );
    }
    if (date < bill.date) {
      throw new ApiError(400, `The return can't be before the ${noun}.`);
    }

    // VAT on everything returned so far, less what earlier returns took off, so
    // rounding never adds up to more than was charged.
    const returned = item.returnedQuantity + quantity;
    const vat = Prisma.Decimal.max(
      0,
      vatOn(item.unitPrice.times(returned), item.vatRate).minus(
        item.returnedVat,
      ),
    );
    const total = item.unitPrice.times(quantity).plus(vat);
    const refunded = item.isWalkIn
      ? total
      : readAmount(body.refunded, "money given back", total);

    const added = {
      returnedQuantity: { increment: quantity },
      returnedTotal: { increment: total },
      returnedVat: { increment: vat },
    };
    const ofBill = {
      where: { id: bill.id },
      data: { ...added, refunded: { increment: refunded } },
    };
    const ofItem = { where: { id }, data: added };
    const data = { quantity, vat, total, refunded, date, note, itemId: id };
    const entry = await keepStock(tx, [item.productId], async () => {
      if (side === "sales") {
        await tx.sale.update(ofBill);
        await tx.saleItem.update(ofItem);
        return tx.salesReturn.create({ data });
      }
      await tx.purchase.update(ofBill);
      await tx.purchaseItem.update(ofItem);
      return tx.purchaseReturn.create({ data });
    });
    await recordReturn(tx, admin, "Added", side, item, entry);
  });
}

/** Undoes a return: the items and the money go back to how they were. */
export async function deleteReturn(side: Side, id: string, admin: Admin) {
  const { returnNoun } = SIDES[side];
  await db.$transaction(async (tx) => {
    const where = { id };
    const found =
      side === "sales"
        ? await tx.salesReturn.findUnique({ where })
        : await tx.purchaseReturn.findUnique({ where });
    const item = found && (await findItem(tx, side, found.itemId));
    if (!item) throw new ApiError(404, `This ${returnNoun} no longer exists.`);
    await lockBill(tx, side, item.bill.id);

    const entry = await keepStock(tx, [item.productId], async () => {
      const gone = await orNotFound<Returned & { vat: Prisma.Decimal }>(
        side === "sales"
          ? tx.salesReturn.delete({ where })
          : tx.purchaseReturn.delete({ where }),
        returnNoun,
      );
      const undo = {
        returnedQuantity: { decrement: gone.quantity },
        returnedTotal: { decrement: gone.total },
        returnedVat: { decrement: gone.vat },
      };
      const ofBill = {
        where: { id: item.bill.id },
        data: { ...undo, refunded: { decrement: gone.refunded } },
      };
      const ofItem = { where: { id: item.id }, data: undo };
      if (side === "sales") {
        await tx.sale.update(ofBill);
        await tx.saleItem.update(ofItem);
      } else {
        await tx.purchase.update(ofBill);
        await tx.purchaseItem.update(ofItem);
      }
      return gone;
    });
    await recordReturn(tx, admin, "Deleted", side, item, entry);
  });
}
