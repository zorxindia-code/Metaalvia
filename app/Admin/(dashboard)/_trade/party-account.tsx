"use client";

import Link from "next/link";
import { useState } from "react";
import { DeleteDialog } from "@/app/_ui/delete-dialog";
import { FormDialog } from "@/app/_ui/form-dialog";
import { Pager } from "@/app/_ui/pager";
import { TableBox } from "@/app/_ui/table-box";
import styles from "@/app/_ui/ui.module.css";
import { formatDay, formatMoney } from "@/lib/format";
import {
  type AccountEntry,
  type PartyRow,
  type Side,
  SIDES,
} from "@/lib/trade-kinds";
import { Balance } from "./balance";

type Open = { mode: "add" } | { mode: "delete"; entry: AccountEntry };

/** One customer's or supplier's account: every sale, return and payment. */
export function PartyAccount({
  side,
  today,
  party,
  entries,
  page,
  pages,
}: {
  side: Side;
  today: string;
  party: PartyRow;
  entries: AccountEntry[];
  page: number;
  pages: number;
}) {
  const [open, setOpen] = useState<Open | null>(null);
  const close = () => setOpen(null);
  const { partyTitle, partyPath, paymentUrl, payments, traded, owes, owed } =
    SIDES[side];
  const contact = [party.phone, party.address].filter(Boolean).join(", ");

  return (
    <>
      <Link className={styles.textLink} href={partyPath}>
        All {partyTitle.toLowerCase()}
      </Link>
      <div className={`${styles.header} mt-2`}>
        <div>
          <h1 className={`${styles.title} wrap-anywhere`}>{party.name}</h1>
          {contact && <p className={styles.note}>{contact}</p>}
        </div>
        <button
          className={styles.primary}
          onClick={() => setOpen({ mode: "add" })}
        >
          Add payment
        </button>
      </div>

      <section className={`${styles.stats} mb-4`} aria-label="Account totals">
        <Stat label={`${traded}, after returns`} amount={party.traded} />
        <Stat label="Paid" amount={party.paid} />
        <Stat
          label={party.balance < 0 ? owed : owes}
          amount={Math.abs(party.balance)}
        />
      </section>

      <div className={`${styles.card} p-2!`}>
        {entries.length === 0 ? (
          <p className={styles.empty}>Nothing on this account yet.</p>
        ) : (
          <TableBox key={page} label="Account table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Details</th>
                <th className={styles.number}>Amount</th>
                <th className={styles.number}>Paid</th>
                <th className={styles.number}>Balance</th>
                <th>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {entries.map((entry) => (
                <tr key={entry.id}>
                  <td className={styles.nowrap}>
                    {formatDay(entry.date, true)}
                  </td>
                  <td className={styles.name}>{entry.text}</td>
                  <td className={styles.number}>
                    {entry.kind !== "payment" && formatMoney(entry.amount)}
                  </td>
                  <td className={styles.number}>{formatMoney(entry.paid)}</td>
                  <td className={styles.number}>
                    <Balance side={side} amount={entry.balance} />
                  </td>
                  <td>
                    {entry.kind === "payment" && (
                      <div className={styles.actions}>
                        <button
                          className={styles.danger}
                          aria-label={`Delete payment of ${formatMoney(Math.abs(entry.paid))}`}
                          onClick={() => setOpen({ mode: "delete", entry })}
                        >
                          Delete
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </TableBox>
        )}
      </div>

      {entries.length > 0 && <Pager page={page} pages={pages} always />}

      {open?.mode === "delete" && (
        <DeleteDialog
          title="Delete payment?"
          url={`${paymentUrl}/${open.entry.id}`}
          success="Payment deleted"
          onClose={close}
        >
          {open.entry.text}, {formatMoney(Math.abs(open.entry.paid))} on{" "}
          {formatDay(open.entry.date, true)}. The balance will change. You
          can&apos;t undo this.
        </DeleteDialog>
      )}
      {open?.mode === "add" && (
        <FormDialog
          title="Add payment"
          url={paymentUrl}
          method="POST"
          extra={{ partyId: party.id }}
          submit="Add payment"
          success="Payment added"
          onClose={close}
        >
          <label className={styles.wide}>
            Payment
            <select
              name="direction"
              defaultValue={party.balance < 0 ? "back" : "paid"}
              className={`${styles.input} ${styles.picker}`}
            >
              <option value="paid">{payments[0]}</option>
              <option value="back">{payments[1]}</option>
            </select>
          </label>
          <label>
            Amount (AED)
            <input
              name="amount"
              type="number"
              required
              min={0.01}
              step="0.01"
              defaultValue={Math.abs(party.balance) || undefined}
              className={styles.input}
            />
          </label>
          <label>
            Date
            <input
              name="date"
              type="date"
              required
              max={today}
              defaultValue={today}
              className={styles.input}
            />
          </label>
          <label className={styles.wide}>
            Note (optional)
            <input name="note" maxLength={200} className={styles.input} />
          </label>
        </FormDialog>
      )}
    </>
  );
}

function Stat({ label, amount }: { label: string; amount: number }) {
  return (
    <div className={styles.card}>
      <h2 className="font-semibold">{label}</h2>
      <p className={styles.statValue}>{formatMoney(amount)}</p>
    </div>
  );
}
