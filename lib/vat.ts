// VAT comes on top of every price that's typed in. Safe to import in client code.

/** The rates to choose from, in percent. 0 is for zero-rated and exempt goods. */
export const VAT_RATES = [5, 0] as const;

/** Used for everything in the shop, and to start with in forms. */
export const VAT_RATE = 5;

/** The amount before VAT, the VAT, and both together, rounded to fils. */
export function getAmounts(unitPrice: number, quantity: number, rate: number) {
  // Whole fils, so the result is exactly what the server stores.
  const net = Math.round(unitPrice * 100) * quantity || 0;
  const vat = Math.round((net * rate) / 100);
  return { net: net / 100, vat: vat / 100, total: (net + vat) / 100 };
}
