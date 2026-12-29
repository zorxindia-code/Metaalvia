"use client";

import { FormDialog } from "@/app/_ui/form-dialog";
import styles from "@/app/_ui/ui.module.css";
import { formatMoney } from "@/lib/format";
import type { TradeRow } from "@/lib/trade-kinds";

/** A sale from an order: only what was paid is changed here. */
export function PaidDialog({
  row,
  onClose,
}: {
  row: TradeRow;
  onClose: () => void;
}) {
  return (
    <FormDialog
      title={`Payment for sale #${row.number}`}
      url={`/api/sales/${row.id}`}
      method="PUT"
      submit="Save changes"
      success="Changes saved"
      onClose={onClose}
    >
      <label className={styles.wide}>
        Paid out of {formatMoney(row.total)} (AED)
        <input
          name="paid"
          type="number"
          required
          min={0}
          max={row.total}
          step="0.01"
          defaultValue={row.paid}
          className={styles.input}
          autoFocus
        />
        <span className={styles.hint}>
          Change anything else on the Orders page, in order #{row.orderNumber}.
        </span>
      </label>
    </FormDialog>
  );
}
