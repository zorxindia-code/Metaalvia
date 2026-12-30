import Link from "next/link";
import ui from "@/app/_ui/ui.module.css";
import { BUSINESS } from "@/lib/business";
import { formatDay } from "@/lib/format";
import { STATUS_LABELS } from "@/lib/record-kinds";
import { getDue, type Side, SIDES, type TradeRow } from "@/lib/trade-kinds";
import { getAmounts } from "@/lib/vat";
import { PrintButton } from "./print-button";
import styles from "./print.module.css";

const money = (amount: number) =>
  amount.toLocaleString("en-AE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

/** A bill as it looks on paper. */
export function PrintedBill({
  side,
  row,
  contact,
}: {
  side: Side;
  row: TradeRow;
  contact: { phone: string | null; address: string | null } | null;
}) {
  const { noun, path, title } = SIDES[side];
  const isSale = side === "sales";
  const kind = isSale
    ? BUSINESS.trn
      ? "Tax invoice"
      : "Invoice"
    : "Purchase bill";
  const lines = row.items.map((item) => ({
    ...item,
    ...getAmounts(item.unitPrice, item.quantity, item.vatRate),
  }));
  const due = getDue(row);

  return (
    <>
      <div className={styles.toolbar}>
        <Link className={ui.textLink} href={path}>
          All {title.toLowerCase()}
        </Link>
        <PrintButton fileName={`${BUSINESS.name} ${noun} ${row.number}`} />
      </div>

      <article className={styles.paper}>
        <header className={styles.top}>
          <div>
            <p className={styles.business}>{BUSINESS.name}</p>
            {BUSINESS.address && <p>{BUSINESS.address}</p>}
            {BUSINESS.phone && <p>{BUSINESS.phone}</p>}
            {BUSINESS.trn && <p>TRN {BUSINESS.trn}</p>}
          </div>
          <div>
            <h1 className={styles.kind}>{kind}</h1>
            <p>No. {row.number}</p>
            <p>{formatDay(row.date, true)}</p>
            {row.status && (
              <p className={row.status === "CANCELLED" ? "font-bold" : ""}>
                {STATUS_LABELS[row.status]}
              </p>
            )}
          </div>
        </header>

        <section className={styles.parties}>
          <div>
            <h2 className={styles.muted}>{isSale ? "Bill to" : "Supplier"}</h2>
            <p className="font-semibold">{row.partyName}</p>
            {contact?.phone && <p>{contact.phone}</p>}
            {contact?.address && (
              <p className="whitespace-pre-line">{contact.address}</p>
            )}
          </div>
          {row.orderNumber && <p>Order #{row.orderNumber}</p>}
        </section>

        <table>
          <thead>
            <tr>
              <th>Item</th>
              <th className={styles.number}>Quantity</th>
              <th className={styles.number}>Price</th>
              <th className={styles.number}>VAT</th>
              <th className={styles.number}>Amount (AED)</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((line) => (
              <tr key={line.id}>
                <td>
                  {line.itemName}
                  {line.returnedQuantity > 0 && (
                    <span className={`${styles.muted} block`}>
                      {line.returnedQuantity.toLocaleString("en-AE")} returned
                    </span>
                  )}
                </td>
                <td className={styles.number}>
                  {line.quantity.toLocaleString("en-AE")}
                </td>
                <td className={styles.number}>{money(line.unitPrice)}</td>
                <td className={styles.number}>
                  {money(line.vat)}
                  <span className={`${styles.muted} block`}>
                    {line.vatRate}%
                  </span>
                </td>
                <td className={styles.number}>{money(line.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <dl className={styles.totals}>
          <div>
            <dt>Before VAT</dt>
            <dd>{money(row.total - row.vat)}</dd>
          </div>
          <div>
            <dt>VAT</dt>
            <dd>{money(row.vat)}</dd>
          </div>
          <div className={styles.grand}>
            <dt>Total</dt>
            <dd>AED {money(row.total)}</dd>
          </div>
          {row.returnedTotal > 0 && (
            <div>
              <dt>Returned</dt>
              <dd>{money(-row.returnedTotal)}</dd>
            </div>
          )}
          <div>
            <dt>Paid with this bill</dt>
            <dd>{money(row.paid)}</dd>
          </div>
          {row.refunded > 0 && (
            <div>
              <dt>Money given back</dt>
              <dd>{money(row.refunded)}</dd>
            </div>
          )}
          {due > 0 && row.status !== "CANCELLED" && (
            <div className="font-semibold">
              <dt>Left on this bill</dt>
              <dd>{money(due)}</dd>
            </div>
          )}
        </dl>
      </article>
    </>
  );
}
