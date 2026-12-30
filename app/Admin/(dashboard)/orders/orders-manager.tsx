"use client";

import { DeleteDialog } from "@/app/_ui/delete-dialog";
import { Pager } from "@/app/_ui/pager";
import { formatDay, formatMoney } from "@/lib/format";
import {
  ORDER_STATUSES,
  type OrderRow,
  type OrderStatus,
  STATUS_LABELS,
} from "@/lib/record-kinds";
import { SearchBox } from "@/app/_ui/search-box";
import { TableBox } from "@/app/_ui/table-box";
import styles from "@/app/_ui/ui.module.css";
import { useOpen } from "@/app/_ui/use-open";
import { useSearch } from "@/app/_ui/use-search";
import { useSave } from "@/app/_ui/use-save";
import type { PartyOption, ProductOption } from "@/lib/trade-kinds";
import { NewOrderDialog } from "./new-order-dialog";
import { OrderDialog } from "./order-dialog";

type Open = { mode: "add" } | { mode: "edit" | "delete"; row: OrderRow };

/** What users ordered, and orders admins add. Admins change the status, edit and delete. */
export function OrdersManager({
  today,
  products,
  customers,
  linked,
  isNew,
  ...all
}: {
  today: string;
  /** What can be ordered, and by which accounts. */
  products: ProductOption[];
  customers: PartyOption[];
  /** Open for editing, because the address asks for it. */
  linked: OrderRow | null;
  /** Open the form for a new one, because the address asks for it. */
  isNew: boolean;
  rows: OrderRow[];
  count: number;
  page: number;
  pages: number;
}) {
  const { list, text, onPage, box } = useSearch("orders", all);
  const { rows, count, page, pages } = list;
  const { open, setOpen, close } = useOpen<Open>(
    linked ? { mode: "edit", row: linked } : isNew ? { mode: "add" } : null,
  );

  return (
    <>
      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>Orders</h1>
          <p className={styles.note}>
            {count.toLocaleString("en-AE")} {count === 1 ? "order" : "orders"}
          </p>
        </div>
        <button
          className={styles.primary}
          onClick={() => setOpen({ mode: "add" })}
        >
          Add order
        </button>
      </div>

      <SearchBox label="Search by order number or customer name" {...box} />

      <div className={`${styles.card} p-2!`}>
        {rows.length === 0 && text ? (
          <p className={styles.empty}>Nothing matches “{text}”.</p>
        ) : rows.length === 0 ? (
          <p className={styles.empty}>
            No orders yet. Orders from users will appear here, and you can add one.
          </p>
        ) : (
          <TableBox key={`${page} ${text}`} label="Orders table">
            <thead>
              <tr>
                <th>No.</th>
                <th>Date</th>
                <th>Customer and item</th>
                <th className={styles.number}>Quantity</th>
                <th className={styles.number}>Total</th>
                <th>Status</th>
                <th>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td className={styles.nowrap}>#{row.number}</td>
                  <td className={styles.nowrap}>{formatDay(row.date, true)}</td>
                  <td className={styles.name}>
                    <span className="font-semibold">{row.name}</span>
                    <br />
                    <span className={styles.note}>{row.itemName}</span>
                    {(row.phone || row.address) && (
                      <span className={`${styles.note} block`}>
                        {[row.phone, row.address].filter(Boolean).join(", ")}
                      </span>
                    )}
                  </td>
                  <td className={styles.number}>
                    {row.quantity.toLocaleString("en-AE")}
                  </td>
                  <td className={styles.number}>
                      {formatMoney(row.total)}
                      {row.vat > 0 && (
                        <span className={`${styles.note} block`}>
                          VAT {formatMoney(row.vat)}
                        </span>
                      )}
                    </td>
                  <td>
                    <QuickStatus row={row} />
                  </td>
                  <td>
                    <div className={styles.actions}>
                      <button
                        aria-label={`Edit order ${row.number}`}
                        onClick={() => setOpen({ mode: "edit", row })}
                      >
                        Edit
                      </button>
                      <button
                        className={styles.danger}
                        aria-label={`Delete order ${row.number}`}
                        onClick={() => setOpen({ mode: "delete", row })}
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </TableBox>
        )}
      </div>

      {rows.length > 0 && <Pager page={page} pages={pages} onPage={onPage} always />}

      {open?.mode === "delete" && (
        <DeleteDialog
          title={`Delete order #${open.row.number}?`}
          url={`/api/orders/${open.row.id}`}
          success="Order deleted"
          onClose={close}
        >
          {open.row.name}: {open.row.itemName}, {formatMoney(open.row.total)}.{" "}
          {open.row.status === "DELIVERED" && "Its sale stays in Sales. "}
          You can&apos;t undo this.
        </DeleteDialog>
      )}
      {open?.mode === "add" && (
        <NewOrderDialog
          today={today}
          products={products}
          customers={customers}
          onClose={close}
        />
      )}
      {open?.mode === "edit" && (
        <OrderDialog today={today} row={open.row} onClose={close} />
      )}
    </>
  );
}

/** Changes an order's status straight from the table. */
function QuickStatus({ row }: { row: OrderRow }) {
  const { busy, save } = useSave();
  return (
    <select
      className={`${styles.input} ${styles.quickStatus}`}
      aria-label={`Status of order ${row.number}`}
      value={row.status}
      disabled={busy}
      onChange={(event) =>
        save(
          {
            url: `/api/orders/${row.id}`,
            method: "PATCH",
            body: JSON.stringify({ status: event.target.value }),
          },
          event.target.value === "DELIVERED"
            ? `Order #${row.number} is delivered and added to Sales`
            : `Order #${row.number} is now ${STATUS_LABELS[event.target.value as OrderStatus].toLowerCase()}`,
        )
      }
    >
      {ORDER_STATUSES.map((status) => (
        <option key={status} value={status}>
          {STATUS_LABELS[status]}
        </option>
      ))}
    </select>
  );
}
