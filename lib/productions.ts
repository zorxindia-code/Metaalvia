import "server-only";
import type { Production, ProductionStep } from "@prisma/client";
import { record, type Tx } from "./activity";
import { db } from "./db";
import { toDay } from "./format";
import {
  type Body,
  readDate,
  readOptionalText,
  readQuantity,
  readText,
} from "./inputs";
import { getPage } from "./paging";
import {
  formatQuantity,
  type MakeOption,
  MAX_MATERIALS,
  MAX_STEPS,
  type ProductionMap,
  type ProductionRow,
  type Recipe,
} from "./production-kinds";
import type { ProductionStatus } from "./record-kinds";
import { productionSearch } from "./search";
import type { Admin } from "./session";
import { getStock, keepStock } from "./stock";
import { ApiError } from "./verify-token";

const inOrder = { orderBy: { position: "asc" as const } };

function toRow(
  production: Production & { steps: ProductionStep[] },
): ProductionRow {
  const { steps, made, cancelledAt } = production;
  return {
    id: production.id,
    number: production.number,
    date: toDay(production.date),
    productName: production.productName,
    quantity: production.quantity,
    made,
    status: cancelledAt
      ? "CANCELLED"
      : made === null
        ? "PROCESSING"
        : "FINISHED",
    steps: steps.map((step) => ({
      id: step.id,
      name: step.name,
      startedAt: step.startedAt?.toISOString() ?? null,
      finishedAt: step.finishedAt?.toISOString() ?? null,
    })),
    current: steps.filter((step) => step.finishedAt).length,
  };
}

function withStatus(status: ProductionStatus | null) {
  if (!status) return {};
  if (status === "CANCELLED") return { cancelledAt: { not: null } };
  const made = status === "FINISHED" ? { not: null } : null;
  return { cancelledAt: null, made };
}

/** One page of productions, latest first. */
export async function listProductions(
  requestedPage: number,
  text = "",
  status: ProductionStatus | null = null,
) {
  const where = { ...productionSearch(text), ...withStatus(status) };
  const count = await db.production.count({ where });
  const { page, pages, skip, take } = getPage(requestedPage, count);
  const found = await db.production.findMany({
    where,
    include: { steps: inOrder },
    orderBy: { number: "desc" },
    skip,
    take,
  });
  return { rows: found.map(toRow), count, page, pages };
}

/** Everything on the map of one production, or null. */
export async function getProduction(id: string): Promise<ProductionMap | null> {
  const production = await db.production.findUnique({
    where: { id },
    include: { steps: inOrder, materials: inOrder, product: true },
  });
  if (!production) return null;
  const { product, date } = production;
  const [stock, materials] = await Promise.all([
    product && getStock([product]),
    Promise.all(
      production.materials.map(async (material) => ({
        id: material.id,
        itemName: material.itemName,
        unit: material.unit,
        quantity: material.quantity,
        unitCost: material.unitCost && Number(material.unitCost),
        sources: material.productId
          ? await listSources(material.productId, date)
          : [],
      })),
    ),
  ]);
  return {
    ...toRow(production),
    productId: production.productId,
    note: production.note,
    materials,
    stock: (product && stock?.get(product.id)) ?? null,
    unit: product?.unit ?? "",
  };
}

const latestPurchase = [
  { purchase: { date: "desc" as const } },
  { purchase: { number: "desc" as const } },
];

/** The last three purchases that brought in a material by that day. */
async function listSources(productId: string, date: Date) {
  const items = await db.purchaseItem.findMany({
    where: { productId, purchase: { status: "RECEIVED", date: { lte: date } } },
    include: { purchase: { include: { supplier: true } } },
    orderBy: latestPurchase,
    take: 3,
  });
  return items.map(({ purchase, quantity, returnedQuantity }) => ({
    purchaseId: purchase.id,
    number: purchase.number,
    date: toDay(purchase.date),
    supplierName: purchase.supplier.name,
    quantity: quantity - returnedQuantity,
  }));
}

/** Everything that can be made or used, with its stock. */
export async function listMakeOptions(): Promise<MakeOption[]> {
  const products = await db.product.findMany({
    orderBy: [{ name: "asc" }, { id: "asc" }],
  });
  const stock = await getStock(products);
  return products.map((product) => ({
    id: product.id,
    name: product.name,
    unit: product.unit,
    isMaterial: product.isMaterial,
    stock: stock.get(product.id) ?? 0,
  }));
}

/** What the form offers, and how each product was made the last time. */
export async function getProductionChoices() {
  const [options, last] = await Promise.all([
    listMakeOptions(),
    db.production.findMany({
      where: { productId: { not: null }, cancelledAt: null },
      distinct: ["productId"],
      orderBy: { number: "desc" },
      include: { steps: inOrder, materials: inOrder },
    }),
  ]);
  const recipes: Record<string, Recipe> = {};
  for (const { productId, quantity, materials, steps } of last) {
    recipes[productId!] = {
      quantity,
      materials: materials.flatMap((material) =>
        material.productId
          ? [{ productId: material.productId, quantity: material.quantity }]
          : [],
      ),
      steps: steps.map((step) => step.name),
    };
  }
  return { options, recipes, lastSteps: last[0]?.steps.map(({ name }) => name) };
}

function readList(value: unknown, noun: string, max: number) {
  if (!Array.isArray(value) || value.length === 0) {
    throw new ApiError(400, `Add at least one ${noun}.`);
  }
  if (value.length > max) {
    throw new ApiError(400, `Add ${max} ${noun}s at most.`);
  }
  return value as unknown[];
}

/** Starts a production: its materials leave the stock and step 1 begins. */
export async function addProduction(body: Body, admin: Admin) {
  const productId = String(body.productId ?? "");
  const quantity = readQuantity(body.quantity);
  const date = readDate(body.date);
  const note = readOptionalText(body.note, "note", 500);
  const wanted = readList(body.materials, "raw material", MAX_MATERIALS).map(
    (line) => {
      const { productId: id, quantity: used } = Object(line);
      return { productId: String(id ?? ""), quantity: readQuantity(used) };
    },
  );
  const steps = readList(body.steps, "step", MAX_STEPS).map((name) =>
    readText(name, "name of each step", 60),
  );
  const ids = [...new Set(wanted.map((line) => line.productId))];
  if (ids.includes(productId)) {
    throw new ApiError(400, "A product can't be made from itself.");
  }

  return db.$transaction((tx) =>
    keepStock(tx, ids, async () => {
      const found = new Map(
        (
          await tx.product.findMany({
            where: { id: { in: [productId, ...ids] } },
          })
        ).map((product) => [product.id, product]),
      );
      const product = found.get(productId);
      if (!product) throw new ApiError(400, "Choose the product to make.");
      const costs = await getCosts(tx, ids);
      const materials = wanted.map((line, position) => {
        const material = found.get(line.productId);
        if (!material) throw new ApiError(400, "Choose each raw material.");
        return {
          ...line,
          position,
          itemName: material.name,
          unit: material.unit,
          unitCost: costs.get(line.productId),
        };
      });
      const { id, number } = await tx.production.create({
        data: {
          date,
          productId,
          productName: product.name,
          quantity,
          note,
          materials: { create: materials },
          steps: {
            create: steps.map((name, position) => ({
              name,
              position,
              startedAt: position === 0 ? new Date() : null,
            })),
          },
        },
      });
      await record(
        tx,
        admin,
        "Added",
        `Production #${number}`,
        `${product.name} × ${quantity} from ${materials
          .map((line) => `${line.itemName} ${formatQuantity(line.quantity, line.unit)}`)
          .join(", ")}`,
      );
      return { id };
    }),
  );
}

/** What each material cost before VAT the last time it was purchased. */
async function getCosts(tx: Tx, ids: string[]) {
  const costs = new Map<string, string | null>();
  for (const productId of ids) {
    const item = await tx.purchaseItem.findFirst({
      where: { productId, purchase: { status: "RECEIVED" } },
      orderBy: latestPurchase,
      select: { unitPrice: true },
    });
    costs.set(productId, item && item.unitPrice.toString());
  }
  return costs;
}

/** Locks a production, so two people can't move it at once. */
async function lockProduction(tx: Tx, id: string) {
  await tx.$queryRaw`SELECT 1 FROM "Production" WHERE "id" = ${id} FOR UPDATE`;
  const production = await tx.production.findUnique({
    where: { id },
    include: { steps: inOrder, materials: inOrder },
  });
  if (!production) throw new ApiError(404, "This production no longer exists.");
  if (production.cancelledAt) {
    throw new ApiError(409, "This production was cancelled.");
  }
  return production;
}

/**
 * Moves to another step: every step before it is finished, and none after it is
 * started. `to` past the last step finishes the production, which also needs
 * `made`: that many go into stock.
 */
export async function moveProduction(id: string, body: Body, admin: Admin) {
  await db.$transaction(async (tx) => {
    const { steps, productId, number, made } = await lockProduction(tx, id);
    const current = steps.filter((step) => step.finishedAt).length;
    // A second click, or someone else was faster.
    if (body.current !== current) {
      throw new ApiError(409, "This production has already moved. Look again.");
    }
    const to = Number(body.to);
    if (!Number.isInteger(to) || to < 0 || to > steps.length || to === current) {
      throw new ApiError(400, "Choose another status.");
    }
    const isDone = to === steps.length;
    const count = isDone ? readQuantity(body.made) : null;
    const now = new Date();
    // Taking back a finished one also takes what it made out of stock.
    const ids = isDone || made !== null ? [productId] : [];
    await keepStock(tx, ids, async () => {
      for (const { id: stepId, position, startedAt, finishedAt } of steps) {
        await tx.productionStep.update({
          where: { id: stepId },
          data: {
            startedAt: position <= to ? (startedAt ?? now) : null,
            finishedAt: position < to ? (finishedAt ?? now) : null,
          },
        });
      }
      await tx.production.update({ where: { id }, data: { made: count } });
    });
    await record(
      tx,
      admin,
      "Changed",
      `Production #${number}`,
      isDone
        ? `Finished. ${count} made`
        : `${to > current ? "Moved" : "Went back"} to step ${to + 1}, ${steps[to].name}`,
    );
  });
}

/** Locks a production that can still be changed. */
async function lockUnfinished(tx: Tx, id: string) {
  const production = await lockProduction(tx, id);
  if (production.made !== null) {
    throw new ApiError(
      409,
      "This production is finished. Go back to a step to change it.",
    );
  }
  return production;
}

/** Uses more material in a production that already started. */
export async function addMaterial(id: string, body: Body, admin: Admin) {
  const productId = String(body.productId ?? "");
  const quantity = readQuantity(body.quantity);
  await db.$transaction(async (tx) => {
    const production = await lockUnfinished(tx, id);
    const { materials, number } = production;
    if (productId === production.productId) {
      throw new ApiError(400, "A product can't be made from itself.");
    }
    await keepStock(tx, [productId], async () => {
      const product = await tx.product.findUnique({ where: { id: productId } });
      if (!product) throw new ApiError(400, "Choose a raw material.");
      const unitCost = (await getCosts(tx, [productId])).get(productId);
      const same = materials.find(
        (line) =>
          line.productId === productId &&
          (line.unitCost === null ? null : Number(line.unitCost)) ===
            (unitCost ? Number(unitCost) : null),
      );
      if (same) {
        await tx.productionMaterial.update({
          where: { id: same.id },
          data: { quantity: readQuantity(same.quantity + quantity) },
        });
      } else {
        if (materials.length >= MAX_MATERIALS) {
          throw new ApiError(400, `Add ${MAX_MATERIALS} raw materials at most.`);
        }
        await tx.productionMaterial.create({
          data: {
            productionId: id,
            position: materials[materials.length - 1].position + 1,
            productId,
            itemName: product.name,
            unit: product.unit,
            quantity,
            unitCost,
          },
        });
      }
      await record(
        tx,
        admin,
        "Changed",
        `Production #${number}`,
        `Added ${product.name}, ${formatQuantity(quantity, product.unit)}`,
      );
    });
  });
}

/** Takes a material out of a production and puts it back in stock. */
export async function removeMaterial(
  id: string,
  materialId: string,
  admin: Admin,
) {
  await db.$transaction(async (tx) => {
    const { materials, number } = await lockUnfinished(tx, id);
    const line = materials.find((material) => material.id === materialId);
    if (!line) throw new ApiError(404, "This raw material is no longer here.");
    if (materials.length === 1) {
      throw new ApiError(
        409,
        "This is the only raw material. Add another first, or cancel the production.",
      );
    }
    await keepStock(tx, [line.productId], () =>
      tx.productionMaterial.delete({ where: { id: materialId } }),
    );
    await record(
      tx,
      admin,
      "Changed",
      `Production #${number}`,
      `Removed ${line.itemName}, ${formatQuantity(line.quantity, line.unit)}`,
    );
  });
}

/** Adds a step before one that hasn't started, or at the end. */
export async function addStep(id: string, body: Body, admin: Admin) {
  const name = readText(body.name, "name of the step", 60);
  const before = String(body.before ?? "");
  await db.$transaction(async (tx) => {
    const { steps, number } = await lockUnfinished(tx, id);
    if (steps.length >= MAX_STEPS) {
      throw new ApiError(400, `Add ${MAX_STEPS} steps at most.`);
    }
    const next = steps.find((step) => step.id === before);
    if (before && (!next || next.startedAt)) {
      throw new ApiError(409, "That step has already started. Look again.");
    }
    const position = next ? next.position : steps.length;
    // From the end, so no two steps ever share a place.
    for (const step of steps.slice(position).reverse()) {
      await tx.productionStep.update({
        where: { id: step.id },
        data: { position: step.position + 1 },
      });
    }
    await tx.productionStep.create({
      data: { productionId: id, position, name },
    });
    await record(
      tx,
      admin,
      "Changed",
      `Production #${number}`,
      `Added step ${position + 1}, ${name}`,
    );
  });
}

/** Removes a step that hasn't started. */
export async function removeStep(id: string, stepId: string, admin: Admin) {
  await db.$transaction(async (tx) => {
    const { steps, number } = await lockUnfinished(tx, id);
    const step = steps.find((one) => one.id === stepId);
    if (!step) throw new ApiError(404, "This step is no longer here.");
    if (step.startedAt) {
      throw new ApiError(409, "This step has started, so it can't be removed.");
    }
    await tx.productionStep.delete({ where: { id: stepId } });
    for (const later of steps.slice(step.position + 1)) {
      await tx.productionStep.update({
        where: { id: later.id },
        data: { position: later.position - 1 },
      });
    }
    await record(
      tx,
      admin,
      "Changed",
      `Production #${number}`,
      `Removed step ${step.position + 1}, ${step.name}`,
    );
  });
}

/** Puts the materials back in stock and takes out what was made. */
export async function cancelProduction(id: string, admin: Admin) {
  await db.$transaction(async (tx) => {
    const { materials, productId, productName, number, quantity } =
      await lockProduction(tx, id);
    const ids = [productId, ...materials.map((line) => line.productId)];
    await keepStock(tx, ids, () =>
      tx.production.update({ where: { id }, data: { cancelledAt: new Date() } }),
    );
    await record(
      tx,
      admin,
      "Cancelled",
      `Production #${number}`,
      `${productName} × ${quantity}`,
    );
  });
}
