// Sales and purchases mirror each other: goods one way, money the other. This
// is what differs between the two sides. Safe to import in client code.

import type { PurchaseStatus } from "./record-kinds";
import { getAmounts } from "./vat";

export const WALK_IN = "Walk-in customer";

export const SIDES = {
  sales: {
    title: "Sales",
    noun: "sale",
    url: "/api/sales",
    path: "/Admin/sales",
    paidLabel: "Paid by customer",
    returnTitle: "Sales returns",
    returnNoun: "sales return",
    returnUrl: "/api/sales-returns",
    returnPath: "/Admin/sales-returns",
    refundLabel: "Money given back",
    partyTitle: "Customers",
    partyNoun: "customer",
    partyUrl: "/api/customers",
    partyPath: "/Admin/customers",
    paymentUrl: "/api/customer-payments",
    /** A payment that lowers the balance, and one that raises it. */
    payments: ["Customer paid us", "We gave money back"],
    traded: "Bought",
    /** What a balance above and below zero means. */
    owes: "To receive",
    owed: "To give back",
  },
  purchases: {
    title: "Purchases",
    noun: "purchase",
    url: "/api/purchases",
    path: "/Admin/purchases",
    paidLabel: "Paid to supplier",
    returnTitle: "Purchase returns",
    returnNoun: "purchase return",
    returnUrl: "/api/purchase-returns",
    returnPath: "/Admin/purchase-returns",
    refundLabel: "Money received back",
    partyTitle: "Suppliers",
    partyNoun: "supplier",
    partyUrl: "/api/suppliers",
    partyPath: "/Admin/suppliers",
    paymentUrl: "/api/supplier-payments",
    payments: ["We paid the supplier", "Supplier gave money back"],
    traded: "Purchased",
    owes: "To pay",
    owed: "To get back",
  },
} as const;

export type Side = keyof typeof SIDES;

/** One line of a sale or purchase. */
export type LineRow = {
  id: string;
  productId: string | null;
  itemName: string;
  quantity: number;
  /** Before VAT. */
  unitPrice: number;
  /** In percent. */
  vatRate: number;
  returnedQuantity: number;
  returnedVat: number;
};

/** One sale or purchase. */
export type TradeRow = {
  id: string;
  number: number;
  date: string;
  /** Null for walk-in customers. */
  partyId: string | null;
  partyName: string;
  items: LineRow[];
  vat: number;
  /** VAT included, as in every total below. */
  total: number;
  paid: number;
  returnedQuantity: number;
  returnedTotal: number;
  refunded: number;
  /** On every purchase. On a sale only once it's cancelled. */
  status?: PurchaseStatus;
  /** The order a sale came from. */
  orderNumber?: number;
};

/** An order's sale is changed through the order, and a returned bill stays as it is. */
export const canEditTrade = (side: Side, row: TradeRow) =>
  !row.orderNumber &&
  row.returnedQuantity === 0 &&
  !(side === "sales" && row.status === "CANCELLED");

/** The most lines on one bill. */
export const MAX_LINES = 100;

/** "Lamp × 2, Chair × 1 and 3 more" */
export function describeItems(items: { itemName: string; quantity: number }[]) {
  const shown = items
    .slice(0, 3)
    .map(({ itemName, quantity }) => `${itemName} × ${quantity}`)
    .join(", ");
  return items.length > 3 ? `${shown} and ${items.length - 3} more` : shown;
}

export type ReturnRow = {
  id: string;
  number: number;
  date: string;
  tradeNumber: number;
  partyName: string;
  itemName: string;
  quantity: number;
  vat: number;
  total: number;
  refunded: number;
  note: string;
};

/** Customers and suppliers. */
export type PartyRow = {
  id: string;
  name: string;
  phone: string;
  address: string;
  /** Goods traded, less returns. */
  traded: number;
  /** Money paid, less money given back. */
  paid: number;
  /** traded - paid. Above zero is still to be paid. */
  balance: number;
};

/** One line of an account. */
export type AccountEntry = {
  id: string;
  kind: "trade" | "return" | "payment";
  date: string;
  text: string;
  /** Raises or lowers what's owed. */
  amount: number;
  paid: number;
  /** The balance after this line. */
  balance: number;
};

/** What the last bill for one customer or supplier charged for a product. */
export type LastRate = {
  number: number;
  date: string;
  unitPrice: number;
  vatRate: number;
};

/** The last price of each product, by product ID. */
export type Rates = Record<string, LastRate>;

export type PartyOption = { id: string; name: string; phone: string };
export type ProductOption = {
  id: string;
  name: string;
  price: number;
  stock: number;
};

/** Avoids results like 0.30000000000000004 when adding money in code. */
export const roundMoney = (amount: number) => Math.round(amount * 100) / 100;

/** What bringing back `quantity` more is worth. Rounding never adds up to more than was sold. */
export function getReturnAmounts(line: LineRow, quantity: number) {
  const { net } = getAmounts(line.unitPrice, quantity, 0);
  const all = line.returnedQuantity + quantity;
  const vat = Math.max(
    0,
    roundMoney(
      getAmounts(line.unitPrice, all, line.vatRate).vat - line.returnedVat,
    ),
  );
  return { vat, total: roundMoney(net + vat) };
}

/** What a sale or purchase leaves unpaid, before later payments. */
export const getDue = (trade: TradeRow) =>
  roundMoney(trade.total - trade.returnedTotal - trade.paid + trade.refunded);
