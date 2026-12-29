import "server-only";
import type { Tx } from "./activity";
import { db } from "./db";
import { ApiError } from "./verify-token";

type Countable = { id: string; openingStock: number };

/**
 * Stock is worked out from the records each time, so editing or deleting one
 * can never leave it wrong:
 *
 *   opening stock + received - sent back to suppliers - sold + brought back
 *     + made in production - used in production
 */
export async function getStock(products: Countable[], client: Tx = db) {
  const productId = { in: products.map((product) => product.id) };
  const _sum = { quantity: true, returnedQuantity: true } as const;
  const [bought, sold, made, used] = await Promise.all([
    client.purchaseItem.groupBy({
      by: ["productId"],
      where: { productId, purchase: { status: "RECEIVED" } },
      _sum,
    }),
    client.saleItem.groupBy({
      by: ["productId"],
      where: { productId, sale: { cancelledAt: null } },
      _sum,
    }),
    client.production.groupBy({
      by: ["productId"],
      where: { productId, cancelledAt: null },
      _sum: { made: true },
    }),
    client.productionMaterial.groupBy({
      by: ["productId"],
      where: { productId, production: { cancelledAt: null } },
      _sum: { quantity: true },
    }),
  ]);
  const net = (groups: typeof bought | typeof sold) =>
    new Map(
      groups.map((group) => [
        group.productId,
        (group._sum.quantity ?? 0) - (group._sum.returnedQuantity ?? 0),
      ]),
    );
  const [received, taken] = [net(bought), net(sold)];
  const output = new Map(made.map((group) => [group.productId, group._sum.made]));
  const spent = new Map(
    used.map((group) => [group.productId, group._sum.quantity]),
  );
  return new Map(
    products.map(({ id, openingStock }) => [
      id,
      openingStock +
        (received.get(id) ?? 0) -
        (taken.get(id) ?? 0) +
        (output.get(id) ?? 0) -
        (spent.get(id) ?? 0),
    ]),
  );
}

/** What the shop can still promise: the stock, less orders on their way. */
export async function getAvailable(products: Countable[], client: Tx = db) {
  const [stock, waiting] = await Promise.all([
    getStock(products, client),
    client.order.groupBy({
      by: ["productId"],
      where: {
        productId: { in: products.map((product) => product.id) },
        status: { in: ["PENDING", "PROCESSING"] },
      },
      _sum: { quantity: true },
    }),
  ]);
  const promised = new Map(
    waiting.map((group) => [group.productId, group._sum.quantity ?? 0]),
  );
  return new Map(
    products.map(({ id }) => [
      id,
      Math.max(0, (stock.get(id) ?? 0) - (promised.get(id) ?? 0)),
    ]),
  );
}

// Anything that locks rows does it in this order, so two changes never wait for
// each other: the order, its bill or the production, the products by ID, then the sale number.

/** Makes everyone else who changes the stock of these products wait. */
export async function lockProducts(tx: Tx, ids: (string | null)[]) {
  const wanted = [...new Set(ids)].filter((id) => id !== null);
  if (wanted.length === 0) return [];
  await tx.$queryRaw`
    SELECT "id" FROM "Product" WHERE "id" = ANY(${wanted})
    ORDER BY "id" FOR NO KEY UPDATE`;
  return tx.product.findMany({
    where: { id: { in: wanted } },
    select: { id: true, name: true, openingStock: true },
  });
}

/**
 * Runs a change, and undoes it if it takes more of these products than there
 * are. Stock that was already below zero may still go up.
 */
export async function keepStock<T>(
  tx: Tx,
  productIds: (string | null)[],
  change: () => Promise<T>,
) {
  const products = await lockProducts(tx, productIds);
  if (products.length === 0) return change();
  const before = await getStock(products, tx);
  const result = await change();
  const after = await getStock(
    await tx.product.findMany({
      where: { id: { in: products.map(({ id }) => id) } },
      select: { id: true, openingStock: true },
    }),
    tx,
  );
  for (const { id, name } of products) {
    const [had, has] = [before.get(id) ?? 0, after.get(id) ?? 0];
    if (has < 0 && has < had) {
      const count = (value: number) => value.toLocaleString("en-AE");
      throw new ApiError(
        409,
        `This takes ${count(had - has)} × ${name}, but only ${count(Math.max(0, had))} in stock.`,
      );
    }
  }
  return result;
}
