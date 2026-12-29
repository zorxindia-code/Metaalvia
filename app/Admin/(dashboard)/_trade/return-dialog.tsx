"use client";

import { useState } from "react";
import { FormDialog } from "@/app/_ui/form-dialog";
import { SearchBox } from "@/app/_ui/search-box";
import styles from "@/app/_ui/ui.module.css";
import { useSearch } from "@/app/_ui/use-search";
import { formatMoney } from "@/lib/format";
import {
  describeItems,
  getDue,
  getReturnAmounts,
  roundMoney,
  type Side,
  SIDES,
  type TradeRow,
} from "@/lib/trade-kinds";

/** Records a return against one of `choices`. */
export function ReturnDialog({
  side,
  today,
  choices: latest,
  canSearch = false,
  onClose,
}: {
  side: Side;
  today: string;
  choices: TradeRow[];
  /** Lets them find any other bill too. */
  canSearch?: boolean;
  onClose: () => void;
}) {
  const { noun, returnNoun, returnUrl, refundLabel, partyNoun } = SIDES[side];
  const { list, text, box } = useSearch(`returnable-${side}`, {
    rows: latest,
    page: 1,
    pages: 1,
  });
  const choices = list.rows;
  const [tradeId, setTradeId] = useState("");
  const [itemId, setItemId] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [refunded, setRefunded] = useState<string | null>(null);

  /** Every bill starts with nothing filled in. */
  function choose(id: string) {
    setTradeId(id);
    setItemId("");
    setQuantity("1");
    setRefunded(null);
  }

  // With only one bill to choose from, or found, it's chosen already.
  const trade =
    choices.length === 1 && !box.busy
      ? choices[0]
      : choices.find(({ id }) => id === tradeId);
  const items = (trade?.items ?? []).filter(
    (item) => item.quantity > item.returnedQuantity,
  );
  // With only one thing left on the bill, there is nothing to choose.
  const item =
    items.length === 1 ? items[0] : items.find(({ id }) => id === itemId);
  const left = item ? item.quantity - item.returnedQuantity : 1;
  const { vat, total } = item
    ? getReturnAmounts(item, Number(quantity) || 0)
    : { vat: 0, total: 0 };
  const isWalkIn = side === "sales" && trade !== undefined && !trade.partyId;
  // Whatever is still unpaid comes off first; only the rest is handed back.
  const suggested = trade
    ? Math.min(total, Math.max(0, roundMoney(total - Math.max(0, getDue(trade)))))
    : 0;
  const back = isWalkIn ? total : Number(refunded ?? suggested);

  return (
    <FormDialog
      title={`Add ${returnNoun}`}
      url={returnUrl}
      method="POST"
      submit="Add return"
      success="Return added"
      onClose={onClose}
    >
      {canSearch && (
        <SearchBox
          label={`Search by invoice number or ${partyNoun} name`}
          {...box}
          onChange={(value) => {
            choose("");
            box.onChange(value);
          }}
        />
      )}
      <label className={styles.wide}>
        {noun[0].toUpperCase() + noun.slice(1)}
        <select
          required
          value={trade?.id ?? ""}
          onChange={(event) => choose(event.target.value)}
          className={`${styles.input} ${styles.picker}`}
        >
          <option value="" disabled>
            Choose a {noun}
          </option>
          {choices.map((choice) => (
            <option key={choice.id} value={choice.id}>
              #{choice.number} {choice.partyName}: {describeItems(choice.items)}
            </option>
          ))}
        </select>
        {choices.length === 0 && (
          <span className={styles.hint}>
            No {noun} with something left to return matches “{text}”.
          </span>
        )}
        {choices.length >= 200 && (
          <span className={styles.hint}>
            These are the latest 200. Search to find an older one.
          </span>
        )}
      </label>
      <label className={styles.wide}>
        Item
        <select
          name="itemId"
          required
          value={item?.id ?? ""}
          onChange={(event) => {
            setItemId(event.target.value);
            setQuantity("1");
            setRefunded(null);
          }}
          className={`${styles.input} ${styles.picker}`}
        >
          <option value="" disabled>
            Choose an item
          </option>
          {items.map(({ id, itemName, quantity: count, returnedQuantity }) => (
            <option key={id} value={id}>
              {itemName} ({count - returnedQuantity} can be returned)
            </option>
          ))}
        </select>
      </label>
      <label>
        Quantity (up to {left.toLocaleString("en-AE")})
        <input
          name="quantity"
          type="number"
          required
          min={1}
          max={left}
          value={quantity}
          onChange={(event) => setQuantity(event.target.value)}
          className={styles.input}
        />
      </label>
      <label>
        Date
        <input
          name="date"
          type="date"
          required
          min={trade?.date}
          max={today}
          defaultValue={today}
          className={styles.input}
        />
      </label>
      {!isWalkIn && (
        <label className={styles.wide}>
          {refundLabel} (AED)
          <input
            name="refunded"
            type="number"
            required
            min={0}
            max={total}
            step="0.01"
            value={refunded ?? suggested}
            onChange={(event) => setRefunded(event.target.value)}
            className={styles.input}
          />
        </label>
      )}
      <label className={styles.wide}>
        Note (optional)
        <input name="note" maxLength={200} className={styles.input} />
      </label>
      <p className={styles.sum}>
        <strong>Return worth {formatMoney(total)}</strong>
        <span>VAT in it: {formatMoney(vat)}</span>
        <span className="w-full">
          {isWalkIn
            ? "All of it goes back to the walk-in customer"
            : `${formatMoney(Math.max(0, roundMoney(total - back)))} comes off the account`}
        </span>
      </p>
    </FormDialog>
  );
}
