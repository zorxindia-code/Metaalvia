"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { toast } from "sonner";
import ui from "@/app/_ui/ui.module.css";
import { useSave } from "@/app/_ui/use-save";
import type { BillDraft } from "@/lib/assistant-kinds";
import { formatDay, formatMoney } from "@/lib/format";
import { PURCHASE_STATUSES, STATUS_LABELS } from "@/lib/record-kinds";
import {
  MAX_LINES,
  type PartyOption,
  type ProductOption,
  type Rates,
  roundMoney,
  type Side,
  SIDES,
  type TradeRow,
  WALK_IN,
} from "@/lib/trade-kinds";
import { getAmounts, VAT_RATE, VAT_RATES } from "@/lib/vat";
import styles from "./bill.module.css";

const picker = `${ui.input} ${ui.picker}`;
// Not a product ID. The server gets an empty one.
const OTHER = "other";

type Line = {
  key: number;
  productId: string;
  /** Only for something that isn't in Products. */
  itemName: string;
  quantity: string;
  price: string;
  vatRate: number;
};

const emptyLine = (key: number): Line => ({
  key,
  productId: "",
  itemName: "",
  quantity: "1",
  price: "",
  vatRate: VAT_RATE,
});

/** A whole sale or purchase on one page: who, the items, and the totals. */
export function BillForm({
  side,
  today,
  parties,
  products,
  row,
  startRates = {},
  draft,
  onSaved,
}: {
  side: Side;
  today: string;
  parties: PartyOption[];
  products: ProductOption[];
  /** The bill to show. Leave it out for a new one. */
  row?: TradeRow;
  /** The last prices for the customer or supplier of `row`. */
  startRates?: Rates;
  /** A purchase read from the supplier's bill, to start from. */
  draft?: BillDraft;
  onSaved?: () => void;
}) {
  const text = SIDES[side];
  const { noun, url, path, partyNoun, partyPath, partyTitle } = text;
  const router = useRouter();
  const { busy, save } = useSave();

  const [partyId, setPartyId] = useState(
    row?.partyId ?? draft?.supplierId ?? "",
  );
  // Their supplier may be added after the bill was read.
  const [draftSupplier, setDraftSupplier] = useState(draft?.supplierId);
  if (draft && draft.supplierId !== draftSupplier) {
    setDraftSupplier(draft.supplierId);
    setPartyId(draft.supplierId ?? "");
  }
  const [rates, setRates] = useState(draft?.rates ?? startRates);
  const [loading, setLoading] = useState(false);
  const lookup = useRef(0);
  const [lines, setLines] = useState<Line[]>(
    row
      ? row.items.map((item, key) => ({
          key,
          productId: item.productId ?? OTHER,
          itemName: item.itemName,
          quantity: String(item.quantity),
          price: String(item.unitPrice),
          vatRate: item.vatRate,
        }))
      : draft
        ? draft.lines.map((line, key) => ({
            ...line,
            key,
            productId: line.productId ?? OTHER,
          }))
        : [emptyLine(0)],
  );
  const nextKey = useRef(lines.length);
  // Follows the total until someone types an amount.
  const [typedPaid, setTypedPaid] = useState<string | null>(
    row && row.paid !== row.total ? String(row.paid) : (draft?.paid ?? null),
  );

  const isWalkIn = side === "sales" && !partyId;
  const amounts = lines.map((line) =>
    getAmounts(Number(line.price), Number(line.quantity), line.vatRate),
  );
  const add = (key: "net" | "vat" | "total") =>
    roundMoney(amounts.reduce((sum, amount) => sum + amount[key], 0));
  const total = add("total");
  const paid = isWalkIn || typedPaid === null ? total : Number(typedPaid);
  const returned = row?.returnedTotal ?? 0;
  const left = roundMoney(total - returned - paid + (row?.refunded ?? 0));

  const isCancelledSale = side === "sales" && row?.status === "CANCELLED";
  const isLocked =
    isCancelledSale ||
    Boolean(row?.orderNumber) ||
    (row?.returnedQuantity ?? 0) > 0;

  const change = (key: number, values: Partial<Line>) =>
    setLines((old) =>
      old.map((line) => (line.key === key ? { ...line, ...values } : line)),
    );

  /** The price from their last bill, or else the shop price for a sale. */
  function getPrice(productId: string, from: Rates) {
    const product = products.find(({ id }) => id === productId);
    if (!product) return {};
    const rate = from[productId];
    if (rate) return { price: String(rate.unitPrice), vatRate: rate.vatRate };
    // What a supplier charges isn't known before their first bill.
    const price = side === "sales" ? String(product.price) : "";
    return { price, vatRate: VAT_RATE };
  }

  /** Every customer and supplier has their own prices, so they all change. */
  async function chooseParty(id: string) {
    const current = ++lookup.current;
    const isFirstSupplier = side === "purchases" && !partyId;
    setPartyId(id);
    let found: Rates = {};
    if (id) {
      setLoading(true);
      try {
        const query = new URLSearchParams({
          side,
          partyId: id,
          except: row?.id ?? "",
        });
        const response = await fetch(`/api/rates?${query}`);
        if (!response.ok) throw new Error();
        found = (await response.json()).rates;
      } catch {
        if (current === lookup.current) {
          toast.error("Couldn't load their last prices. Check each price.");
        }
      }
      // Someone else was chosen in the meantime.
      if (current !== lookup.current) return;
    }
    setLoading(false);
    setRates(found);
    setLines((old) =>
      old.map((line) =>
        // Keep prices typed before the first supplier was chosen, and the ones
        // on the supplier's bill.
        draft || (isFirstSupplier && !found[line.productId])
          ? line
          : { ...line, ...getPrice(line.productId, found) },
      ),
    );
  }

  /** What can still be sold, counting what this bill already took. */
  function getStock(productId: string) {
    const product = products.find(({ id }) => id === productId);
    if (!product) return Infinity;
    const own = (row?.items ?? [])
      .filter(
        (item) =>
          item.productId === productId &&
          (side === "sales" || row?.status === "RECEIVED"),
      )
      .reduce((sum, item) => sum + item.quantity, 0);
    return product.stock + own;
  }
  const getWanted = (productId: string) =>
    lines
      .filter((line) => line.productId === productId)
      .reduce((sum, line) => sum + Number(line.quantity), 0);

  /** Next.js keeps this page around, so the next bill would start with this one. */
  function reset() {
    setPartyId("");
    setRates({});
    setLines([emptyLine(nextKey.current++)]);
    setTypedPaid(null);
  }

  function submit(form: HTMLFormElement, print: boolean) {
    const fields = Object.fromEntries(new FormData(form));
    const items = lines.map((line) => ({
      productId: line.productId === OTHER ? "" : line.productId,
      itemName: line.itemName,
      quantity: line.quantity,
      unitPrice: line.price,
      vatRate: line.vatRate,
    }));
    save(
      {
        url: row ? `${url}/${row.id}` : url,
        method: row ? "PUT" : "POST",
        body: JSON.stringify({ ...fields, partyId, items }),
      },
      row
        ? "Changes saved"
        : `${noun[0].toUpperCase()}${noun.slice(1)} saved`,
      (result) => {
        if (!row) reset();
        onSaved?.();
        const id = row?.id ?? result.id;
        router.push(print && id ? `${path}/${id}/print?now` : path);
      },
    );
  }

  return (
    <>
      <Link className={ui.textLink} href={path}>
        All {text.title.toLowerCase()}
      </Link>
      <div className={`${ui.header} mt-2 mb-4!`}>
        <h1 className={ui.title}>
          {row
            ? `${noun[0].toUpperCase()}${noun.slice(1)} #${row.number}`
            : `New ${noun}`}
        </h1>
        {row && (
          <Link className={ui.button} href={`${path}/${row.id}/print`}>
            Print
          </Link>
        )}
      </div>

      {row && isLocked && (
        <p className={`${ui.card} mb-4`}>
          {isCancelledSale ? (
            "This sale was cancelled, so it counts for nothing and can't be changed."
          ) : row.orderNumber ? (
            <>
              This sale came from order #{row.orderNumber}. Change it on the{" "}
              <Link className={ui.textLink} href="/Admin/orders">
                Orders page
              </Link>
              .
            </>
          ) : (
            <>
              Something on this {noun} was returned, so it can&apos;t be
              changed. To change it, delete the return in{" "}
              <Link className={ui.textLink} href={text.returnPath}>
                {text.returnTitle}
              </Link>{" "}
              first.
            </>
          )}
        </p>
      )}

      <form
        onSubmit={(event) => {
          event.preventDefault();
          const { submitter } = event.nativeEvent as SubmitEvent;
          submit(event.currentTarget, submitter?.dataset.print !== undefined);
        }}
      >
        <fieldset disabled={isLocked} className={styles.bill}>
          <section className={`${ui.card} ${styles.sheet}`} aria-label="Items">
            <div className={styles.head}>
              <label>
                {partyTitle.slice(0, -1)}
                <select
                  required={side === "purchases"}
                  value={partyId}
                  onChange={(event) => chooseParty(event.target.value)}
                  className={picker}
                >
                  {side === "sales" ? (
                    <option value="">{WALK_IN}</option>
                  ) : (
                    <option value="" disabled>
                      Choose a supplier
                    </option>
                  )}
                  {parties.map((party) => (
                    <option key={party.id} value={party.id}>
                      {party.name}
                      {party.phone && `, ${party.phone}`}
                    </option>
                  ))}
                </select>
                {parties.length === 0 && (
                  <span className={ui.hint}>
                    No {partyTitle.toLowerCase()} yet.{" "}
                    <Link className={ui.textLink} href={partyPath}>
                      Add a {partyNoun}
                    </Link>
                  </span>
                )}
              </label>
              <label>
                Date
                <input
                  name="date"
                  type="date"
                  required
                  max={today}
                  defaultValue={row?.date ?? draft?.date ?? today}
                  className={ui.input}
                />
              </label>
              {side === "purchases" && (
                <label>
                  Status
                  <select
                    name="status"
                    defaultValue={row?.status ?? "RECEIVED"}
                    className={picker}
                  >
                    {PURCHASE_STATUSES.map((status) => (
                      <option key={status} value={status}>
                        {STATUS_LABELS[status]}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>

            <div className={styles.columns} aria-hidden="true">
              <span>Item</span>
              <span>Quantity</span>
              <span>Price (AED)</span>
              <span>VAT</span>
              <span className={styles.right}>Amount</span>
            </div>
            <ol>
              {lines.map((line, index) => {
                const rate = rates[line.productId];
                const stock = getStock(line.productId);
                const isShort =
                  side === "sales" &&
                  !isLocked &&
                  getWanted(line.productId) > stock;
                return (
                  <li key={line.key} className={styles.line}>
                    <div className={styles.item}>
                      <label>
                        <span className={styles.label}>Item {index + 1}</span>
                        <select
                          required
                          value={line.productId}
                          onChange={(event) =>
                            change(line.key, {
                              productId: event.target.value,
                              ...getPrice(event.target.value, rates),
                            })
                          }
                          className={picker}
                        >
                          <option value="" disabled>
                            Choose an item
                          </option>
                          {products.map(({ id, name, stock: count }) => (
                            <option key={id} value={id}>
                              {name} ({count.toLocaleString("en-AE")} in stock)
                            </option>
                          ))}
                          <option value={OTHER}>
                            Something else (no stock count)
                          </option>
                        </select>
                      </label>
                      {line.productId === OTHER && (
                        <input
                          aria-label={`Name of item ${index + 1}`}
                          placeholder="Item name"
                          required
                          maxLength={100}
                          value={line.itemName}
                          onChange={(event) =>
                            change(line.key, { itemName: event.target.value })
                          }
                          className={ui.input}
                        />
                      )}
                    </div>
                    <label>
                      <span className={styles.label}>Quantity</span>
                      <input
                        type="number"
                        required
                        min={1}
                        max={1_000_000}
                        value={line.quantity}
                        onChange={(event) =>
                          change(line.key, { quantity: event.target.value })
                        }
                        className={ui.input}
                      />
                    </label>
                    <label>
                      <span className={styles.label}>Price (AED)</span>
                      <input
                        type="number"
                        required
                        min={0}
                        max={999_999_999}
                        step="0.01"
                        disabled={loading}
                        value={line.price}
                        onChange={(event) =>
                          change(line.key, { price: event.target.value })
                        }
                        className={ui.input}
                      />
                    </label>
                    <label>
                      <span className={styles.label}>VAT</span>
                      <select
                        value={line.vatRate}
                        onChange={(event) =>
                          change(line.key, {
                            vatRate: Number(event.target.value),
                          })
                        }
                        className={picker}
                      >
                        {VAT_RATES.map((option) => (
                          <option key={option} value={option}>
                            {option}%
                          </option>
                        ))}
                      </select>
                    </label>
                    <p className={styles.amount}>
                      <span className={styles.label}>Amount with VAT</span>
                      {formatMoney(amounts[index].total)}
                    </p>
                    <button
                      type="button"
                      className={styles.remove}
                      aria-label={`Remove item ${index + 1}`}
                      disabled={lines.length === 1}
                      onClick={() =>
                        setLines((old) =>
                          old.filter(({ key }) => key !== line.key),
                        )
                      }
                    >
                      <svg
                        viewBox="0 0 18 18"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        aria-hidden="true"
                      >
                        <path d="m4 4 10 10M14 4 4 14" />
                      </svg>
                    </button>
                    {rate && !isLocked && (
                      <p className={styles.hint} aria-live="polite">
                        Previous price {formatMoney(rate.unitPrice)} (
                        {formatDay(rate.date, true)}, {noun} #{rate.number}).
                        {line.price !== "" &&
                          Number(line.price) !== rate.unitPrice &&
                          ` ${formatMoney(Number(line.price))} will be used next time.`}
                      </p>
                    )}
                    {isShort && (
                      <p className={`${styles.hint} ${styles.short}`}>
                        Only {Math.max(0, stock).toLocaleString("en-AE")} in
                        stock.
                      </p>
                    )}
                  </li>
                );
              })}
            </ol>
            {!isLocked && (
              <div className={styles.add}>
                <button
                  type="button"
                  className={ui.button}
                  disabled={lines.length >= MAX_LINES}
                  onClick={() => {
                    const key = nextKey.current++;
                    setLines((old) => [...old, emptyLine(key)]);
                  }}
                >
                  Add item
                </button>
              </div>
            )}
          </section>

          <section
            className={`${ui.card} ${styles.totals}`}
            aria-label="Totals"
          >
            <h2 className={ui.cardTitle}>
              {lines.length} {lines.length === 1 ? "item" : "items"}
            </h2>
            <dl>
              <div>
                <dt>Before VAT</dt>
                <dd>{formatMoney(add("net"))}</dd>
              </div>
              <div>
                <dt>VAT</dt>
                <dd>{formatMoney(add("vat"))}</dd>
              </div>
              <div className={styles.grand}>
                <dt>Total</dt>
                <dd>{formatMoney(total)}</dd>
              </div>
              {returned > 0 && (
                <div>
                  <dt>Returned</dt>
                  <dd>{formatMoney(-returned)}</dd>
                </div>
              )}
            </dl>
            {isWalkIn ? (
              <p className={`${ui.note} mb-4`}>
                Walk-in customers pay in full.
              </p>
            ) : (
              <>
                <label className={styles.paid}>
                  {text.paidLabel} (AED)
                  <input
                    name="paid"
                    type="number"
                    required
                    min={0}
                    max={total}
                    step="0.01"
                    value={typedPaid ?? total}
                    onChange={(event) => setTypedPaid(event.target.value)}
                    className={ui.input}
                  />
                </label>
                <p className={styles.left}>
                  <span>Left to pay</span>
                  <span>{formatMoney(Math.max(0, left))}</span>
                </p>
              </>
            )}
            {!isLocked && (
              <div className={styles.buttons}>
                <button className={ui.primary} disabled={busy || loading}>
                  {busy ? "Saving…" : row ? "Save changes" : `Save ${noun}`}
                </button>
                <button
                  className={ui.button}
                  data-print
                  disabled={busy || loading}
                >
                  Save and print
                </button>
                <Link className={ui.button} href={path}>
                  Cancel
                </Link>
              </div>
            )}
          </section>
        </fieldset>
      </form>
    </>
  );
}
