import "server-only";
import { Prisma } from "@prisma/client";
import { fromDay, toDay, today } from "./format";
import { clean } from "./text";
import { VAT_RATES } from "./vat";
import { ApiError } from "./verify-token";

// Checks what people send to the API. Every message is safe to show them.

export type Body = Record<string, unknown>;

/** The most one bill can come to: far below what the database can hold. */
export const MAX_TOTAL = 1_000_000_000_000;

export async function readBody(request: Request) {
  const text = await request.text();
  let body: unknown;
  try {
    body = JSON.parse(text, (key, value) => {
      // With these replaced, String() and Number() would crash on the object.
      if (key === "toString" || key === "valueOf") return undefined;
      return typeof value === "string" ? clean(value) : value;
    });
  } catch {}
  if (typeof body !== "object" || !body) {
    throw new ApiError(400, "Send the details as JSON.");
  }
  return body as Body;
}

export function readText(value: unknown, label: string, max = 100) {
  const text = readOptionalText(value, label, max);
  if (!text) throw new ApiError(400, `Enter the ${label}.`);
  return text;
}

export function readOptionalText(value: unknown, label: string, max = 100) {
  if (value != null && typeof value !== "string") {
    throw new ApiError(400, `Enter the ${label} as text.`);
  }
  const text = value?.trim() ?? "";
  if (text.length > max) {
    throw new ApiError(400, `Keep the ${label} to ${max} characters or fewer.`);
  }
  return text;
}

/** The ID of something they chose, or null when they chose nothing. */
export function readId(value: unknown, noun: string) {
  if (value == null || value === "") return null;
  if (typeof value !== "string" || !/^[\w-]{1,100}$/.test(value)) {
    throw new ApiError(400, `Choose the ${noun} again.`);
  }
  return value;
}

/** A number as it was typed. Anything else, such as true or a list, is empty. */
const readTyped = (value: unknown) =>
  typeof value === "string" || typeof value === "number" ? String(value).trim() : "";

export function readPhone(value: unknown) {
  const phone = String(value ?? "").trim();
  const digits = phone.replace(/\D/g, "").length;
  if (!/^\+?[\d\s-]{10,20}$/.test(phone) || digits < 10 || digits > 15) {
    throw new ApiError(400, "Enter a phone number with at least 10 digits.");
  }
  return phone;
}

export function readPrice(value: unknown, label = "price") {
  const price = readTyped(value);
  if (!/^\d{1,16}(\.\d{1,2})?$/.test(price)) {
    throw new ApiError(400, `Enter the ${label} like 250 or 249.50.`);
  }
  return new Prisma.Decimal(price);
}

/** An amount of money that can't be more than `max`. */
export function readAmount(
  value: unknown,
  label: string,
  max: Prisma.Decimal,
) {
  const amount = readPrice(value, label);
  if (amount.greaterThan(max)) {
    throw new ApiError(400, `The ${label} can't be more than AED ${max}.`);
  }
  return amount;
}

export function readQuantity(value: unknown, max = 1_000_000) {
  const typed = readTyped(value);
  const quantity = Number(typed);
  if (!/^\d+$/.test(typed) || quantity < 1) {
    throw new ApiError(400, "Enter a whole quantity of 1 or more.");
  }
  if (quantity > max) {
    throw new ApiError(
      400,
      `Keep the quantity to ${max.toLocaleString("en-AE")} or fewer.`,
    );
  }
  return quantity;
}

export function readDate(value: unknown) {
  const date = String(value ?? "");
  const time = /^\d{4}-\d{2}-\d{2}$/.test(date) ? fromDay(date) : null;
  if (!time || Number.isNaN(time.getTime()) || toDay(time) !== date) {
    throw new ApiError(400, "Enter a valid date.");
  }
  if (date < "2000-01-01" || date > today()) {
    throw new ApiError(400, "The date can't be in the future.");
  }
  return time;
}

export function readStatus<T extends string>(
  value: unknown,
  statuses: readonly T[],
) {
  const status = statuses.find((option) => option === value);
  if (!status) throw new ApiError(400, "Choose a status.");
  return status;
}

/** VAT on an amount, rounded to fils. */
export const vatOn = (amount: Prisma.Decimal, rate: Prisma.Decimal | number) =>
  amount.times(rate).dividedBy(100).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);

function readVatRate(value: unknown) {
  const rate = VAT_RATES.find((option) => String(option) === String(value));
  if (rate === undefined) throw new ApiError(400, "Choose a VAT rate.");
  return rate;
}

/** Item name, quantity, price, VAT and total: one line of an order or a bill. */
export function readItem(body: Body) {
  const quantity = readQuantity(body.quantity);
  const unitPrice = readPrice(body.unitPrice);
  if (unitPrice.greaterThanOrEqualTo(1_000_000_000)) {
    throw new ApiError(400, "Enter a smaller price.");
  }
  const vatRate = readVatRate(body.vatRate);
  const net = unitPrice.times(quantity);
  const vat = vatOn(net, vatRate);
  const total = net.plus(vat);
  if (total.greaterThan(MAX_TOTAL)) {
    throw new ApiError(400, "Enter a smaller price or quantity.");
  }
  return {
    itemName: readText(body.itemName, "item name"),
    quantity,
    unitPrice,
    vatRate,
    vat,
    total,
  };
}

/** Turns Prisma's "no such row" error into a 404. */
export async function orNotFound<T>(change: Promise<T>, noun: string) {
  try {
    return await change;
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025"
    ) {
      throw new ApiError(404, `This ${noun} no longer exists.`);
    }
    throw error;
  }
}
