"use client";

import Link from "next/link";
import { useState } from "react";
import { DeleteDialog } from "@/app/_ui/delete-dialog";
import { Pager } from "@/app/_ui/pager";
import { StatusLabel } from "@/app/_ui/status-label";
import { SearchBox } from "@/app/_ui/search-box";
import { TableBox } from "@/app/_ui/table-box";
import styles from "@/app/_ui/ui.module.css";
import { useSearch } from "@/app/_ui/use-search";
import { formatDay, formatMoney } from "@/lib/format";
import {
  describeItems,
  getDue,
  type Side,
  SIDES,
  type TradeRow,
} from "@/lib/trade-kinds";
import { PaidDialog } from "./paid-dialog";
import { ReturnDialog } from "./return-dialog";

type Open = { mode: "paid" | "delete" | "return"; row: TradeRow };

export function TradeManager({
  side,
  today,
  ...all
}: {
  side: Side;
  today: string;
  rows: TradeRow[];
  count: number;
  total: number;
  page: number;
  pages: number;
}) {
  const { list, text, onPage, box } = useSearch(side, all);
  const { rows, count, total, page, pages } = list;
  const [open, setOpen] = useState<Open | null>(null);
  const close = () => setOpen(null);
  const { title, noun, url, path, partyPath, partyNoun, partyTitle } = SIDES[side];

  return (
    <>
      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>{title}</h1>
          <p className={styles.note}>
            {count.toLocaleString("en-AE")}{" "}
            {count === 1 ? noun : title.toLowerCase()}, {formatMoney(total)}{" "}
            after returns
          </p>
        </div>
        <Link className={styles.primary} href={`${path}/new`}>
          Add {noun}
        </Link>
      </div>

      <SearchBox label={`Search by invoice number or ${partyNoun} name`} {...box} />

      <div className={`${styles.card} p-2!`}>
        {rows.length === 0 && text ? (
          <p className={styles.empty}>Nothing matches “{text}”.</p>
        ) : rows.length === 0 ? (
          <p className={styles.empty}>
            {side === "sales"
              ? "No sales yet. Delivered orders appear here. Use “Add sale” for anything sold without an order."
              : "No purchases yet. Use “Add purchase” to enter the first one."}
          </p>
        ) : (
          <TableBox key={`${page} ${text}`} label={`${title} table`}>
            <thead>
              <tr>
                <th>No.</th>
                <th>Date</th>
                <th>{partyTitle.slice(0, -1)} and items</th>
                <th className={styles.number}>Total</th>
                <th className={styles.number}>Paid</th>
                {side === "purchases" && <th>Status</th>}
                <th>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const due = getDue(row);
                const left =
                  row.items.reduce((sum, item) => sum + item.quantity, 0) -
                  row.returnedQuantity;
                const isCancelled = row.status === "CANCELLED";
                const canChange =
                  !row.orderNumber &&
                  row.returnedQuantity === 0 &&
                  !(side === "sales" && isCancelled);
                return (
                  <tr key={row.id}>
                    <td className={styles.nowrap}>
                      <Link
                        className="font-semibold hover:underline"
                        href={`${path}/${row.id}`}
                      >
                        #{row.number}
                      </Link>
                    </td>
                    <td className={styles.nowrap}>
                      {formatDay(row.date, true)}
                    </td>
                    <td className={styles.name}>
                      {row.partyId ? (
                        <Link
                          className="font-semibold hover:underline"
                          href={`${partyPath}/${row.partyId}`}
                        >
                          {row.partyName}
                        </Link>
                      ) : (
                        <span className="font-semibold">{row.partyName}</span>
                      )}
                      <br />
                      <span className={styles.note}>
                        {describeItems(row.items)}
                        {row.orderNumber && `, order #${row.orderNumber}`}
                      </span>
                    </td>
                    <td className={styles.number}>
                      {formatMoney(row.total)}
                      {row.vat > 0 && (
                        <span className={`${styles.note} block`}>
                          VAT {formatMoney(row.vat)}
                        </span>
                      )}
                      {row.returnedTotal > 0 && (
                        <span className={`${styles.note} block`}>
                          {formatMoney(row.returnedTotal)} returned
                        </span>
                      )}
                    </td>
                    <td className={styles.number}>
                      {side === "sales" && isCancelled ? (
                        <StatusLabel status="CANCELLED" />
                      ) : (
                        formatMoney(row.paid)
                      )}
                      {due > 0 && !isCancelled && (
                        <span className={`${styles.danger} block`}>
                          {formatMoney(due)} left
                        </span>
                      )}
                    </td>
                    {side === "purchases" && row.status && (
                      <td>
                        <StatusLabel status={row.status} />
                      </td>
                    )}
                    <td>
                      <div className={styles.actions}>
                        <Link
                          aria-label={`Print ${noun} ${row.number}`}
                          href={`${path}/${row.id}/print`}
                        >
                          Print
                        </Link>
                        {left > 0 &&
                          (!row.status || row.status === "RECEIVED") && (
                            <button
                              aria-label={`Return ${noun} ${row.number}`}
                              onClick={() => setOpen({ mode: "return", row })}
                            >
                              Return
                            </button>
                          )}
                        {row.orderNumber && row.partyId && !isCancelled && (
                          <button
                            aria-label={`Payment for ${noun} ${row.number}`}
                            onClick={() => setOpen({ mode: "paid", row })}
                          >
                            Payment
                          </button>
                        )}
                        {canChange && (
                          <Link
                            aria-label={`Edit ${noun} ${row.number}`}
                            href={`${path}/${row.id}`}
                          >
                            Edit
                          </Link>
                        )}
                        {canChange && (
                          <button
                            className={styles.danger}
                            aria-label={`${side === "sales" ? "Cancel" : "Delete"} ${noun} ${row.number}`}
                            onClick={() => setOpen({ mode: "delete", row })}
                          >
                            {side === "sales" ? "Cancel" : "Delete"}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </TableBox>
        )}
      </div>

      {rows.length > 0 && <Pager page={page} pages={pages} onPage={onPage} always />}

      {open?.mode === "delete" && side === "sales" && (
        <DeleteDialog
          title={`Cancel sale #${open.row.number}?`}
          url={`${url}/${open.row.id}`}
          success="Sale cancelled"
          action={["Cancel sale", "Cancelling…"]}
          dismiss="Keep sale"
          onClose={close}
        >
          {open.row.partyName}: {describeItems(open.row.items)},{" "}
          {formatMoney(open.row.total)}. The items go back into stock and nothing
          on this sale counts any more, so give back any money that was paid.
          Invoice number {open.row.number} stays in the list as cancelled. You
          can&apos;t undo this.
        </DeleteDialog>
      )}
      {open?.mode === "delete" && side === "purchases" && (
        <DeleteDialog
          title={`Delete ${noun} #${open.row.number}?`}
          url={`${url}/${open.row.id}`}
          success={`${noun[0].toUpperCase()}${noun.slice(1)} deleted`}
          onClose={close}
        >
          {open.row.partyName}: {describeItems(open.row.items)},{" "}
          {formatMoney(open.row.total)}. The stock and the account will change
          too. You can&apos;t undo this.
        </DeleteDialog>
      )}
      {open?.mode === "return" && (
        <ReturnDialog
          side={side}
          today={today}
          choices={[open.row]}
          onClose={close}
        />
      )}
      {open?.mode === "paid" && <PaidDialog row={open.row} onClose={close} />}
    </>
  );
}
