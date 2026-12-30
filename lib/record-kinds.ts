// Statuses and rows for orders and purchases. Safe to import in client code.

export const ORDER_STATUSES = [
  "PENDING",
  "PROCESSING",
  "DELIVERED",
  "CANCELLED",
] as const;
export const PURCHASE_STATUSES = ["ORDERED", "RECEIVED", "CANCELLED"] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];
export type PurchaseStatus = (typeof PURCHASE_STATUSES)[number];
export type ProductionStatus = "PROCESSING" | "FINISHED" | "CANCELLED";
export type Status = OrderStatus | PurchaseStatus | ProductionStatus;

/** What an order can start as. */
export const NEW_ORDER_STATUSES = ORDER_STATUSES.filter(
  (status) => status !== "CANCELLED",
);

export const STATUS_LABELS: Record<Status, string> = {
  PENDING: "Pending",
  PROCESSING: "Processing",
  DELIVERED: "Delivered",
  ORDERED: "Ordered",
  RECEIVED: "Received",
  FINISHED: "Finished",
  CANCELLED: "Cancelled",
};

/** An order, as shown in the tables. */
export type OrderRow = {
  id: string;
  number: number;
  name: string;
  itemName: string;
  /** An admin chose their account, so the name can't change. */
  hasAccount: boolean;
  /** From Products, so its name can't change. */
  isProduct: boolean;
  quantity: number;
  unitPrice: number;
  /** In percent. */
  vatRate: number;
  vat: number;
  /** VAT included. */
  total: number;
  status: OrderStatus;
  date: string;
  phone?: string;
  address?: string;
};

/** The most a user can order at once. */
export const MAX_ORDER_QUANTITY = 100;

/** The most orders a user can place in an hour. */
export const MAX_ORDERS_PER_HOUR = 20;
