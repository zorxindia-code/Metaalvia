"use client";

import { useState } from "react";
import { FormDialog } from "@/app/_ui/form-dialog";
import styles from "@/app/_ui/ui.module.css";
import { VatField } from "@/app/_ui/vat-field";
import { formatMoney } from "@/lib/format";
import {
  ORDER_STATUSES,
  type OrderRow,
  STATUS_LABELS,
} from "@/lib/record-kinds";
import { getAmounts } from "@/lib/vat";

export function OrderDialog({
  row,
  today,
  onClose,
}: {
  row: OrderRow;
  today: string;
  onClose: () => void;
}) {
  const [quantity, setQuantity] = useState(String(row.quantity));
  const [price, setPrice] = useState(String(row.unitPrice));
  const [vatRate, setVatRate] = useState(row.vatRate);
  const { vat, total } = getAmounts(Number(price), Number(quantity), vatRate);

  return (
    <FormDialog
      title={`Edit order #${row.number}`}
      url={`/api/orders/${row.id}`}
      method="PUT"
      submit="Save changes"
      success="Changes saved"
      onClose={onClose}
    >
      <label className={styles.wide}>
        Customer
        <input
          name="name"
          required
          maxLength={100}
          defaultValue={row.name}
          readOnly={row.hasAccount}
          className={styles.input}
          autoFocus
        />
        {row.hasAccount && (
          <span className={styles.hint}>
            Its sale goes to this customer&apos;s account, so the name can&apos;t
            be changed. For someone else, cancel this order and add another.
          </span>
        )}
      </label>
      <label className={styles.wide}>
        Item
        <input
          name="itemName"
          required
          maxLength={100}
          defaultValue={row.itemName}
          readOnly={row.isProduct}
          className={styles.input}
        />
        {row.isProduct && (
          <span className={styles.hint}>
            The stock follows this product, so it can&apos;t be changed. For
            another item, cancel this order and add a sale.
          </span>
        )}
      </label>
      <label>
        Quantity
        <input
          name="quantity"
          type="number"
          required
          min={1}
          max={1_000_000}
          value={quantity}
          onChange={(event) => setQuantity(event.target.value)}
          className={styles.input}
        />
      </label>
      <label>
        Price each before VAT (AED)
        <input
          name="unitPrice"
          type="number"
          required
          min={0}
          max={999_999_999}
          step="0.01"
          value={price}
          onChange={(event) => setPrice(event.target.value)}
          className={styles.input}
        />
      </label>
      <VatField rate={vatRate} onChange={setVatRate} />
      <label>
        Date
        <input
          name="date"
          type="date"
          required
          max={today}
          defaultValue={row.date}
          className={styles.input}
        />
      </label>
      <label>
        Status
        <select
          name="status"
          defaultValue={row.status}
          className={`${styles.input} ${styles.picker}`}
        >
          {ORDER_STATUSES.map((status) => (
            <option key={status} value={status}>
              {STATUS_LABELS[status]}
            </option>
          ))}
        </select>
      </label>
      <p className={styles.sum}>
        <strong>Total {formatMoney(total)}</strong>
        <span>VAT {formatMoney(vat)}</span>
      </p>
    </FormDialog>
  );
}
