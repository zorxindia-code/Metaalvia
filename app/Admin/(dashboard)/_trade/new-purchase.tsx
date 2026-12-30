"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import ui from "@/app/_ui/ui.module.css";
import { useSave } from "@/app/_ui/use-save";
import { BILL_TYPES, MAX_BILL_MB, type PriceChange } from "@/lib/assistant-kinds";
import { formatDay, formatMoney } from "@/lib/format";
import type { PartyOption, ProductOption } from "@/lib/trade-kinds";
import { type OpenDraft, readBillFile, setDraft, setDraftSupplier, useDraft } from "../_assistant/bill-draft";
import { BillForm } from "./bill-form";

type Props = {
  /** Needs AI. */
  canReadBills: boolean;
  today: string;
  parties: PartyOption[];
  products: ProductOption[];
};

/** A new purchase, typed in or read from the supplier's bill. */
export function NewPurchase({ canReadBills, ...props }: Props) {
  const draft = useDraft();
  const [reading, setReading] = useState(false);

  async function read(file: File) {
    if (file.size > MAX_BILL_MB * 1024 * 1024) {
      toast.error(`Choose a file under ${MAX_BILL_MB} MB.`);
      return;
    }
    setReading(true);
    try {
      setDraft(await readBillFile(file));
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setReading(false);
    }
  }

  if (!canReadBills) return <BillForm side="purchases" {...props} />;

  return (
    <>
      <section className={`${ui.card} mb-4`} aria-label="Read a bill">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className={ui.cardTitle}>
              {draft ? "Check this bill before you save it" : "Have the supplier's bill?"}
            </h2>
            <p className={ui.note} role="status">
              {reading
                ? "Reading the bill. This can take a minute."
                : draft
                  ? `Read from ${draft.supplierName || "the bill"}${draft.billNumber && `, bill ${draft.billNumber}`}. Compare every line with the bill.`
                  : "Choose the PDF or a photo, and the form below is filled in for you."}
            </p>
          </div>
          <div className="flex gap-3">
            {draft && (
              <button type="button" className={ui.button} onClick={() => setDraft(null)}>
                Clear
              </button>
            )}
            <label
              className={`${ui.button} focus-within:outline-2`}
              aria-disabled={reading}
            >
              {reading ? "Reading…" : draft ? "Read another" : "Read a bill"}
              <input
                type="file"
                className="sr-only"
                accept={BILL_TYPES.join()}
                disabled={reading}
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  // So the same file can be chosen again.
                  event.target.value = "";
                  if (file) read(file);
                }}
              />
            </label>
          </div>
        </div>
        {draft && <Findings draft={draft} />}
      </section>
      <BillForm
        // Another bill starts the form over.
        key={draft?.key ?? "empty"}
        side="purchases"
        draft={draft ?? undefined}
        onSaved={() => setDraft(null)}
        {...props}
      />
    </>
  );
}

function Findings({ draft }: { draft: OpenDraft }) {
  return (
    <>
      {!draft.supplierId && draft.supplierName && <AddSupplier draft={draft} />}
      {draft.warnings.length > 0 && (
        <ul className="mt-4 grid list-disc gap-1 pl-5">
          {draft.warnings.map((warning) => (
            <li key={warning} className="wrap-anywhere">
              {warning}
            </li>
          ))}
        </ul>
      )}
      {draft.changes.length > 0 ? (
        <Changes changes={draft.changes} />
      ) : (
        <p className={`${ui.note} mt-4`}>No price changes were found.</p>
      )}
    </>
  );
}

function AddSupplier({ draft }: { draft: OpenDraft }) {
  const router = useRouter();
  const { busy, save } = useSave();
  const phone = draft.supplierPhone;
  // Bills print phones in many ways. A wrong one shouldn't stop this.
  const digits = phone.replace(/\D/g, "").length;
  const isPhone = /^\+?[\d\s-]{10,20}$/.test(phone) && digits >= 10 && digits <= 15;
  return (
    <p className="mt-4 flex flex-wrap items-center gap-3">
      <span>{draft.supplierName} isn&apos;t in Suppliers yet. Choose one below, or</span>
      <button
        type="button"
        className={ui.button}
        disabled={busy}
        onClick={() =>
          save(
            {
              url: "/api/suppliers",
              method: "POST",
              body: JSON.stringify({
                name: draft.supplierName,
                phone: isPhone ? phone : "",
              }),
            },
            "Supplier added",
            ({ id }) => {
              if (id) setDraftSupplier(id);
              router.refresh();
            },
          )
        }
      >
        {busy ? "Adding…" : "Add as a new supplier"}
      </button>
    </p>
  );
}

const Changes = ({ changes }: { changes: PriceChange[] }) => (
  <div className={`${ui.scroll} mt-4`}>
    <table className={ui.table}>
      <caption className="text-left font-semibold">
        Price changes, before VAT
      </caption>
      <thead>
        <tr>
          <th>Item</th>
          <th className={ui.number}>Previous</th>
          <th className={ui.number}>Now</th>
          <th className={ui.number}>Change</th>
          <th>Previous purchase</th>
        </tr>
      </thead>
      <tbody>
        {changes.map((change, index) => (
          <tr key={index}>
            <td className={ui.name}>{change.itemName}</td>
            <td className={ui.number}>{formatMoney(change.before)}</td>
            <td className={ui.number}>{formatMoney(change.now)}</td>
            <td className={`${ui.number} ${change.percent > 0 ? ui.danger : ""}`}>
              {change.percent > 0 ? "Up" : "Down"} {Math.abs(change.percent)}%
            </td>
            <td>
              #{change.number}, {change.supplierName},{" "}
              {formatDay(change.date, true)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);
