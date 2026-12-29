import "server-only";
import type { Category, Product } from "@prisma/client";
import { record, type Tx } from "./activity";
import { db } from "./db";
import { formatMoney } from "./format";
import { readOptionalText, readPrice, readText } from "./inputs";
import { getPage } from "./paging";
import { MAX_ORDER_QUANTITY } from "./record-kinds";
import type { Admin } from "./session";
import { getAvailable, getStock } from "./stock";
import { ApiError } from "./verify-token";

export type ProductRow = {
  id: string;
  name: string;
  description: string;
  price: number;
  imageUrl: string;
  available: boolean;
  isMaterial: boolean;
  /** What it's counted in, such as kg. Often empty. */
  unit: string;
  category: { id: string; name: string } | null;
};

/** What admins see on top. */
export type AdminProductRow = ProductRow & {
  openingStock: number;
  stock: number;
};

/** What users see on top. */
export type ShopProductRow = ProductRow & {
  /** How many they can order at most. 0 when it's out of stock. */
  left: number;
};

/** Pass to Prisma's `include` wherever a product becomes a ProductRow. */
export const withCategory = { category: true } as const;

export const toProductRow = (
  product: Product & { category: Category | null },
): ProductRow => ({
  id: product.id,
  name: product.name,
  description: product.description,
  price: Number(product.price),
  imageUrl: product.imageUrl,
  available: product.available,
  isMaterial: product.isMaterial,
  unit: product.unit,
  category: product.category && {
    id: product.category.id,
    name: product.category.name,
  },
});

// The ID settles ties, so a product never shows up on two pages.
const newestFirst = [{ createdAt: "desc" as const }, { id: "asc" as const }];

/** What users can order, newest first. */
export async function listShopProducts(categoryId?: string) {
  const products = await db.product.findMany({
    where: { available: true, categoryId },
    include: withCategory,
    orderBy: newestFirst,
  });
  return withLeft(products);
}

/** One product users can order, or null. */
export async function getShopProduct(id: string) {
  const product = await db.product.findFirst({
    where: { id, available: true },
    include: withCategory,
  });
  return product && (await withLeft([product]))[0];
}

async function withLeft(
  products: (Product & { category: Category | null })[],
): Promise<ShopProductRow[]> {
  const available = await getAvailable(products);
  return products.map((product) => ({
    ...toProductRow(product),
    left: Math.min(MAX_ORDER_QUANTITY, available.get(product.id) ?? 0),
  }));
}

const describe = (product: Product) =>
  [
    formatMoney(Number(product.price)),
    `opening stock ${product.openingStock}`,
    product.isMaterial
      ? "raw material"
      : product.available
        ? "in the shop"
        : "hidden",
  ].join(", ");

/** Notes a new, changed or deleted product in the activity list. */
export const recordProduct = (
  tx: Tx,
  admin: Admin,
  action: "Added" | "Changed" | "Deleted",
  product: Product,
  before?: Product,
) =>
  record(
    tx,
    admin,
    action,
    `Product ${product.name}`,
    before
      ? `Before: ${before.name}, ${describe(before)}. After: ${product.name}, ${describe(product)}.`
      : describe(product),
  );

/** One page of every product, for admins. */
export async function listProductPage(requestedPage: number) {
  const count = await db.product.count();
  const { page, pages, skip, take } = getPage(requestedPage, count);
  const products = await db.product.findMany({
    include: withCategory,
    orderBy: newestFirst,
    skip,
    take,
  });
  const stock = await getStock(products);
  const rows: AdminProductRow[] = products.map((product) => ({
    ...toProductRow(product),
    openingStock: product.openingStock,
    stock: stock.get(product.id) ?? 0,
  }));
  return { products: rows, count, page, pages };
}

/** Checks the text fields of the product form. */
export async function readProduct(fields: Record<string, unknown>) {
  const description = String(fields.description ?? "").trim();
  if (description.length > 1000) {
    throw new ApiError(400, "Keep the description to 1000 characters or fewer.");
  }
  const isMaterial = fields.isMaterial === "yes";
  const price = readPrice(fields.price || (isMaterial ? 0 : ""));
  if ((price.isZero() && !isMaterial) || price.greaterThanOrEqualTo(1_000_000_000)) {
    throw new ApiError(400, "Enter a price above 0.");
  }
  const openingStock = Number(fields.openingStock ?? 0);
  if (
    !Number.isInteger(openingStock) ||
    openingStock < 0 ||
    openingStock > 1_000_000
  ) {
    throw new ApiError(400, "Enter the opening stock as a whole number.");
  }
  const categoryId = String(fields.categoryId ?? "") || null;
  if (
    categoryId &&
    !(await db.category.findUnique({ where: { id: categoryId } }))
  ) {
    throw new ApiError(400, "That category no longer exists. Choose another.");
  }
  return {
    categoryId,
    openingStock,
    name: readText(fields.name, "product name"),
    description,
    price,
    isMaterial,
    unit: readOptionalText(fields.unit, "unit", 20),
    available: !isMaterial && fields.available === "yes",
  };
}
