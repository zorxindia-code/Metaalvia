"use client";

import Link from "next/link";
import { useState } from "react";
import { DeleteDialog } from "@/app/_ui/delete-dialog";
import { Dialog } from "@/app/_ui/dialog";
import { Pager } from "@/app/_ui/pager";
import { SearchBox } from "@/app/_ui/search-box";
import { TableBox } from "@/app/_ui/table-box";
import styles from "@/app/_ui/ui.module.css";
import { useSearch } from "@/app/_ui/use-search";
import { formatDay, formatMoney } from "@/lib/format";
import {
  type ReturnRow,
  type Side,
  SIDES,
  type TradeRow,
} from "@/lib/trade-kinds";
import { ReturnDialog } from "./return-dialog";

type Open = { mode: "add" } | { mode: "delete"; row: ReturnRow };

export function ReturnsManager({
  side,
  today,
  choices,
  ...all
}: {
  side: Side;
  today: string;
  choices: TradeRow[];
  rows: ReturnRow[];
  count: number;
  total: number;
  page: number;
  pages: number;
}) {
  const { list, text, onPage, box } = useSearch(side === "sales" ? "sales-returns" : "purchase-returns", all);
  const { rows, count, total, page, pages } = list;
  const [open, setOpen] = useState<Open | null>(null);
  const close = () => setOpen(null);
  const { title, noun, path, returnTitle, returnNoun, returnUrl, refundLabel, partyNoun, partyTitle } =
    SIDES[side];

  return (
    <>
      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>{returnTitle}</h1>
          <p className={styles.note}>
            {count.toLocaleString("en-AE")} {count === 1 ? "return" : "returns"}
            , {formatMoney(total)} in total
          </p>
        </div>
        <button
          className={styles.primary}
          onClick={() => setOpen({ mode: "add" })}
        >
          Add {returnNoun}
        </button>
      </div>

      <SearchBox label={`Search by ${noun} invoice number or ${partyNoun} name`} {...box} />

      <div className={`${styles.card} p-2!`}>
        {rows.length === 0 && text ? (
          <p className={styles.empty}>Nothing matches “{text}”.</p>
        ) : rows.length === 0 ? (
          <p className={styles.empty}>
            {choices.length > 0
              ? "No returns yet."
              : side === "sales"
                ? "No returns yet. You can add one after your first sale."
                : "No returns yet. You can add one after a purchase is received."}
          </p>
        ) : (
          <TableBox key={`${page} ${text}`} label={`${returnTitle} table`}>
            <thead>
              <tr>
                <th>Return no.</th>
                <th>Date</th>
                <th>{partyTitle.slice(0, -1)} and item</th>
                <th>{title.slice(0, -1)} invoice</th>
                <th className={styles.number}>Quantity</th>
                <th className={styles.number}>Amount</th>
                <th className={styles.number}>{refundLabel}</th>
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
                    <span className="font-semibold">{row.partyName}</span>
                    <br />
                    <span className={styles.note}>
                      {row.itemName}
                      {row.note && ` (${row.note})`}
                    </span>
                  </td>
                  <td className={styles.nowrap}>#{row.tradeNumber}</td>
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
                  <td className={styles.number}>{formatMoney(row.refunded)}</td>
                  <td>
                    <div className={styles.actions}>
                      <button
                        className={styles.danger}
                        aria-label={`Delete return ${row.number}`}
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
          title={`Delete return #${open.row.number}?`}
          url={`${returnUrl}/${open.row.id}`}
          success="Return deleted"
          onClose={close}
        >
          {open.row.itemName} × {open.row.quantity} goes back onto {noun} #
          {open.row.tradeNumber}. The stock and the account will change too.
        </DeleteDialog>
      )}
      {open?.mode === "add" && choices.length === 0 && (
        <Dialog label={`Add ${returnNoun}`} onClose={close}>
          <p className="mt-3 mb-6">
            {side === "sales"
              ? "There is nothing to return yet. Add a sale first, then return its items here."
              : "There is nothing to return yet. Add a purchase and mark it as received, then return its items here."}
          </p>
          <div className={styles.dialogActions}>
            <button className={styles.button} onClick={close}>
              Close
            </button>
            <Link className={styles.primary} href={`${path}/new`}>
              Add {noun}
            </Link>
          </div>
        </Dialog>
      )}
      {open?.mode === "add" && choices.length > 0 && (
        <ReturnDialog
          side={side}
          today={today}
          choices={choices}
          canSearch
          onClose={close}
        />
      )}
    </>
  );
}
