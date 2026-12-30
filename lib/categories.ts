import "server-only";
import { Prisma } from "@prisma/client";
import { db } from "./db";
import { readBody, readText } from "./inputs";
import { getPage } from "./paging";
import { nameSearch } from "./search";
import { ApiError } from "./verify-token";

export type CategoryRow = { id: string; name: string; productCount: number };

/** Every category by name, to choose from. */
export const listCategories = () =>
  db.category.findMany({
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });

const withCount = { _count: { select: { products: true } } } as const;
const toCategoryRow = ({
  id,
  name,
  _count,
}: {
  id: string;
  name: string;
  _count: { products: number };
}): CategoryRow => ({ id, name, productCount: _count.products });

/** One page of categories by name, with how many products each has. */
export async function listCategoryPage(requestedPage: number, text = "") {
  const where = nameSearch(text);
  const count = await db.category.count({ where });
  const { page, pages, skip, take } = getPage(requestedPage, count);
  const found = await db.category.findMany({
    where,
    orderBy: { name: "asc" },
    include: withCount,
    skip,
    take,
  });
  return { rows: found.map(toCategoryRow), count, page, pages };
}

/** One category to edit, or null. */
export async function getCategoryRow(id: string) {
  const found = await db.category.findUnique({ where: { id }, include: withCount });
  return found && toCategoryRow(found);
}

/** Only the categories that have something to order. */
export const listShopCategories = () =>
  db.category.findMany({
    where: { products: { some: { available: true } } },
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });

const nameTaken = () =>
  new ApiError(409, "There's already a category with this name.");

/** Reads the name and checks no other category has it, ignoring case. */
export async function readCategory(request: Request, id?: string) {
  const name = readText((await readBody(request)).name, "category name", 50);
  const same = await db.category.findFirst({
    where: { name: { equals: name, mode: "insensitive" }, NOT: { id } },
  });
  if (same) throw nameTaken();
  return { name };
}

/** Covers two requests saving the same name at the same moment. */
export async function orNameTaken<T>(change: Promise<T>) {
  try {
    return await change;
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      throw nameTaken();
    }
    throw error;
  }
}
