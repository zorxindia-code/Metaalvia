// Productions: raw materials being made into a product, step by step. Safe to
// import in client code.

import type { ProductionStatus } from "./record-kinds";

/** Steps to start from until the first production is saved. */
export const FIRST_STEPS = [
  "Cutting",
  "Shaping",
  "Finishing",
  "Quality check",
];
/** What a product can be counted in: what is saved, and how the form shows it. */
export const UNITS = [
  ["pcs", "pcs (pieces)"],
  ["kg", "kg (kilograms)"],
  ["g", "g (grams)"],
  ["tons", "tons"],
  ["m", "m (metres)"],
  ["cm", "cm (centimetres)"],
  ["mm", "mm (millimetres)"],
  ["ft", "ft (feet)"],
  ["m²", "m² (square metres)"],
  ["sheets", "sheets"],
  ["bars", "bars"],
  ["rolls", "rolls"],
  ["boxes", "boxes"],
  ["litres", "litres"],
] as const;
export const MAX_MATERIALS = 50;
export const MAX_STEPS = 20;

export type StepRow = {
  id: string;
  name: string;
  /** Moments in ISO form. Null until it happens. */
  startedAt: string | null;
  finishedAt: string | null;
};

/** One production, as shown in the list. */
export type ProductionRow = {
  id: string;
  number: number;
  date: string;
  productName: string;
  /** How many are planned, and how many came out. */
  quantity: number;
  made: number | null;
  status: ProductionStatus;
  steps: StepRow[];
  /** The step being worked on. As many as there are steps once it's finished. */
  current: number;
};

/** A purchase that brought in a material. */
export type SourceRow = {
  purchaseId: string;
  number: number;
  date: string;
  supplierName: string;
  quantity: number;
};

export type MaterialRow = {
  id: string;
  itemName: string;
  unit: string;
  quantity: number;
  /** Before VAT. Null if it was never purchased. */
  unitCost: number | null;
  /** The last purchases up to the day it started, latest first. */
  sources: SourceRow[];
};

/** One production with everything on its map. */
export type ProductionMap = ProductionRow & {
  /** Null once the product is deleted. */
  productId: string | null;
  note: string;
  materials: MaterialRow[];
  /** What the product has in stock now. Null once it's deleted. */
  stock: number | null;
  unit: string;
};

/** What was used the last time a product was made. */
export type Recipe = {
  quantity: number;
  materials: { productId: string; quantity: number }[];
  steps: string[];
};

export type MakeOption = {
  id: string;
  name: string;
  unit: string;
  isMaterial: boolean;
  stock: number;
};

/** "20 kg", or just "20" for things counted in pieces. */
export const formatQuantity = (quantity: number, unit = "") =>
  `${quantity.toLocaleString("en-AE")}${unit && ` ${unit}`}`;
