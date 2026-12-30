"use client";

import Link from "next/link";
import { DeleteDialog } from "@/app/_ui/delete-dialog";
import { FormDialog } from "@/app/_ui/form-dialog";
import { Pager } from "@/app/_ui/pager";
import { SearchBox } from "@/app/_ui/search-box";
import { TableBox } from "@/app/_ui/table-box";
import styles from "@/app/_ui/ui.module.css";
import { useOpen } from "@/app/_ui/use-open";
import { useSearch } from "@/app/_ui/use-search";
import { formatMoney } from "@/lib/format";
import { type PartyRow, type Side, SIDES } from "@/lib/trade-kinds";
import { Balance } from "./balance";

type Open = { mode: "add" } | { mode: "edit" | "delete"; row: PartyRow };

/** The list of customers or suppliers, with what each still has to be paid. */
export function PartyManager({
  side,
  linked,
  ...all
}: {
  side: Side;
  /** Open for editing, because the address asks for it. */
  linked: PartyRow | null;
  rows: PartyRow[];
  count: number;
  due: number;
  page: number;
  pages: number;
}) {
  const { list, text, onPage, box } = useSearch(side === "sales" ? "customers" : "suppliers", all);
  const { rows, count, due, page, pages } = list;
  const { open, setOpen, close } = useOpen<Open>(
    linked && { mode: "edit", row: linked },
  );
  const { partyTitle, partyNoun, partyUrl, partyPath, traded, owes } =
    SIDES[side];
  const editing = open?.mode === "edit" ? open.row : undefined;

  return (
    <>
      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>{partyTitle}</h1>
          <p className={styles.note}>
            {count.toLocaleString("en-AE")}{" "}
            {count === 1 ? partyNoun : partyTitle.toLowerCase()}. {owes}:{" "}
            {formatMoney(due)}
          </p>
        </div>
        <button
          className={styles.primary}
          onClick={() => setOpen({ mode: "add" })}
        >
          Add {partyNoun}
        </button>
      </div>

      <SearchBox label="Search by name or phone" {...box} />

      <div className={`${styles.card} p-2!`}>
        {rows.length === 0 && text ? (
          <p className={styles.empty}>Nothing matches “{text}”.</p>
        ) : rows.length === 0 ? (
          <p className={styles.empty}>
            {side === "sales"
              ? "No customers yet. Add one here. People who order online are added with their first delivery."
              : "No suppliers yet. Add one, then choose it when you add a purchase."}
          </p>
        ) : (
          <TableBox key={`${page} ${text}`} label={`${partyTitle} table`}>
            <thead>
              <tr>
                <th>Name</th>
                <th className={styles.number}>{traded}</th>
                <th className={styles.number}>Paid</th>
                <th className={styles.number}>Balance</th>
                <th>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td className={styles.name}>
                    <Link
                      className="font-semibold hover:underline"
                      href={`${partyPath}/${row.id}`}
                    >
                      {row.name}
                    </Link>
                    {row.phone && (
                      <span className={`${styles.note} block`}>
                        {row.phone}
                      </span>
                    )}
                  </td>
                  <td className={styles.number}>{formatMoney(row.traded)}</td>
                  <td className={styles.number}>{formatMoney(row.paid)}</td>
                  <td className={styles.number}>
                    <Balance side={side} amount={row.balance} />
                  </td>
                  <td>
                    <div className={styles.actions}>
                      <Link
                        aria-label={`Account of ${row.name}`}
                        href={`${partyPath}/${row.id}`}
                      >
                        Account
                      </Link>
                      <button
                        aria-label={`Edit ${row.name}`}
                        onClick={() => setOpen({ mode: "edit", row })}
                      >
                        Edit
                      </button>
                      <button
                        className={styles.danger}
                        aria-label={`Delete ${row.name}`}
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
          title={`Delete ${partyNoun}?`}
          url={`${partyUrl}/${open.row.id}`}
          success={`${partyTitle.slice(0, -1)} deleted`}
          onClose={close}
        >
          {open.row.name} will be deleted. You can&apos;t undo this.
        </DeleteDialog>
      )}
      {(open?.mode === "add" || open?.mode === "edit") && (
        <FormDialog
          title={editing ? `Edit ${partyNoun}` : `Add ${partyNoun}`}
          url={editing ? `${partyUrl}/${editing.id}` : partyUrl}
          method={editing ? "PUT" : "POST"}
          submit={editing ? "Save changes" : `Add ${partyNoun}`}
          success={
            editing ? "Changes saved" : `${partyTitle.slice(0, -1)} added`
          }
          onClose={close}
        >
          <label className={styles.wide}>
            Name
            <input
              name="name"
              required
              maxLength={100}
              defaultValue={editing?.name}
              className={styles.input}
              autoFocus
            />
          </label>
          <label className={styles.wide}>
            Phone (optional)
            <input
              name="phone"
              type="tel"
              maxLength={20}
              defaultValue={editing?.phone}
              className={styles.input}
            />
          </label>
          <label className={styles.wide}>
            Address (optional)
            <textarea
              name="address"
              rows={2}
              maxLength={300}
              defaultValue={editing?.address}
              className={styles.input}
            />
          </label>
        </FormDialog>
      )}
    </>
  );
}
