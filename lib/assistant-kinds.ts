// What the assistant sends to the browser. Safe to import in client code.

import type { Rates } from "./trade-kinds";

export type ChatMessage = { role: "user" | "assistant"; text: string };

export type ChatAnswer = {
  text: string;
  /** An admin page to open, if they asked for one. */
  open?: string;
};

/** The most that one question can hold. */
export const MAX_QUESTION = 2000;
export const MAX_BILL_MB = 8;
export const BILL_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
];

export type DraftLine = {
  /** Null when it isn't in Products. */
  productId: string | null;
  itemName: string;
  quantity: string;
  price: string;
  vatRate: number;
};

/** A price that isn't what it was the last time. */
export type PriceChange = {
  itemName: string;
  before: number;
  now: number;
  /** Above zero when it went up. */
  percent: number;
  supplierName: string;
  date: string;
  number: number;
};

/** A supplier's bill as it was read. Nothing is saved until an admin does. */
export type BillDraft = {
  supplierId: string | null;
  /** As printed on the bill. */
  supplierName: string;
  supplierPhone: string;
  billNumber: string;
  date: string;
  paid: string;
  lines: DraftLine[];
  rates: Rates;
  changes: PriceChange[];
  /** What to check before saving. */
  warnings: string[];
};
