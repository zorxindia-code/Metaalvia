import { db } from "@/lib/db";
import { fromDay, today } from "@/lib/format";
import { VAT_RATE } from "@/lib/vat";
import { readBody, readPhone, readText, vatOn } from "@/lib/inputs";
import { once } from "@/lib/once";
import { toOrderRow } from "@/lib/orders";
import { takeTurn } from "@/lib/rate-limit";
import { MAX_ORDER_QUANTITY, MAX_ORDERS_PER_HOUR } from "@/lib/record-kinds";
import { getAvailable, lockProducts } from "@/lib/stock";
import { ApiError, verifyUser } from "@/lib/verify-token";

const HOUR = 60 * 60_000;

/** Signed-in users: order a product. */
export const POST = verifyUser(async (request, _context, user) => {
  const body = await readBody(request);

  const quantity = Number(body.quantity);
  if (
    !Number.isInteger(quantity) ||
    quantity < 1 ||
    quantity > MAX_ORDER_QUANTITY
  ) {
    throw new ApiError(400, `Order between 1 and ${MAX_ORDER_QUANTITY}.`);
  }
  const phone = readPhone(body.phone);
  const address = readText(body.address, "delivery address", 300);
  const productId = String(body.productId ?? "");

  return once(request, user.id, async () => {
    if (!(await takeTurn(`order:${user.id}`, MAX_ORDERS_PER_HOUR, HOUR))) {
      throw new ApiError(429, "That's a lot of orders. Try again in an hour.");
    }
    const order = await db.$transaction(async (tx) => {
      // Two people can't both order the last one: the second waits here.
      const locked = await lockProducts(tx, [productId]);
      const product = await tx.product.findFirst({
        where: { id: productId, available: true },
      });
      if (!product) {
        throw new ApiError(404, "This product is no longer available.");
      }

      // The price always comes from the database. The one sent is only what the
      // user saw, so they never pay a price that changed while the page was open.
      if (!product.price.equals(Number(body.price) || 0)) {
        throw new ApiError(
          409,
          "The price has changed. Reload the page to see it.",
        );
      }
      const left = (await getAvailable(locked, tx)).get(productId) ?? 0;
      if (quantity > left) {
        throw new ApiError(
          409,
          left === 0 ? "This is out of stock." : `Only ${left} left in stock.`,
        );
      }

      const net = product.price.times(quantity);
      const vat = vatOn(net, VAT_RATE);
      return tx.order.create({
        data: {
          userId: user.id,
          productId: product.id,
          customerName: user.name,
          itemName: product.name,
          quantity,
          unitPrice: product.price,
          vatRate: VAT_RATE,
          vat,
          total: net.plus(vat),
          date: fromDay(today()),
          phone,
          address,
        },
      });
    });
    return { order: toOrderRow(order) };
  });
});
