"use client";

import { useRef, useState } from "react";
import { toast } from "sonner";
import { FormDialog } from "@/app/_ui/form-dialog";
import styles from "@/app/_ui/ui.module.css";
import { VatField } from "@/app/_ui/vat-field";
import { formatMoney } from "@/lib/format";
import { NEW_ORDER_STATUSES, STATUS_LABELS } from "@/lib/record-kinds";
import type { PartyOption, ProductOption, Rates } from "@/lib/trade-kinds";
import { getAmounts, VAT_RATE } from "@/lib/vat";

// Not a product ID. The server gets an empty one.
const OTHER = "other";

/** An order that came by phone or in person. */
export function NewOrderDialog({
  products,
  customers,
  today,
  onClose,
}: {
  products: ProductOption[];
  customers: PartyOption[];
  today: string;
  onClose: () => void;
}) {
  const [customerId, setCustomerId] = useState("");
  const [rates, setRates] = useState<Rates>({});
  const lookup = useRef(0);
  const item = useRef<HTMLSelectElement>(null);
  const [productId, setProductId] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [price, setPrice] = useState("");
  const [vatRate, setVatRate] = useState(VAT_RATE);
  const { vat, total } = getAmounts(Number(price), Number(quantity), vatRate);
  const product = products.find(({ id }) => id === productId);

  /** The price from their last bill, or else the shop price. */
  function fillPrice(id: string, from: Rates) {
    const chosen = products.find((option) => option.id === id);
    if (!chosen) return;
    setPrice(String(from[id]?.unitPrice ?? chosen.price));
    setVatRate(from[id]?.vatRate ?? VAT_RATE);
  }

  async function chooseCustomer(id: string) {
    const current = ++lookup.current;
    setCustomerId(id);
    let found: Rates = {};
    if (id) {
      // It can't be sent with the old price while theirs loads.
      if (product) setPrice("");
      try {
        const query = new URLSearchParams({ side: "sales", partyId: id });
        const response = await fetch(`/api/rates?${query}`);
        if (!response.ok) throw new Error();
        found = (await response.json()).rates;
      } catch {
        if (current === lookup.current) {
          toast.error("Couldn't load their last prices. Check the price.");
        }
      }
      // Someone else was chosen in the meantime.
      if (current !== lookup.current) return;
    }
    setRates(found);
    // The item may have been chosen while the prices loaded.
    fillPrice(item.current?.value ?? "", found);
  }

  return (
    <FormDialog
      title="Add order"
      url="/api/orders/admin"
      method="POST"
      extra={{ productId: product?.id ?? "", customerId }}
      submit="Add order"
      success="Order added"
      onClose={onClose}
    >
      <label className={styles.wide}>
        Customer
        <select
          value={customerId}
          onChange={(event) => chooseCustomer(event.target.value)}
          className={`${styles.input} ${styles.picker}`}
          autoFocus
        >
          <option value="">No account</option>
          {customers.map(({ id, name, phone }) => (
            <option key={id} value={id}>
              {name}
              {phone && `, ${phone}`}
            </option>
          ))}
        </select>
        <span className={styles.hint}>
          {customerId
            ? "Once delivered, its sale goes to their account as paid. If they still owe some, press Payment on that sale."
            : "Once delivered, this becomes a sale paid in full."}
        </span>
      </label>
      {!customerId && (
        <label className={styles.wide}>
          Customer name
          <input
            name="name"
            required
            maxLength={100}
            className={styles.input}
          />
        </label>
      )}
      <label>
        Phone (optional)
        <input
          name="phone"
          type="tel"
          maxLength={20}
          placeholder={customerId && "From their account"}
          className={styles.input}
        />
      </label>
      <label className="min-w-0">
        Date
        <input
          name="date"
          type="date"
          required
          max={today}
          defaultValue={today}
          className={`${styles.input} min-w-0`}
        />
      </label>
      <label className={styles.wide}>
        Delivery address (optional)
        <textarea
          name="address"
          rows={2}
          placeholder={customerId && "From their account"}
          maxLength={300}
          className={styles.input}
        />
      </label>
      <label className={styles.wide}>
        Item
        <select
          ref={item}
          required
          value={productId}
          onChange={(event) => {
            setProductId(event.target.value);
            setPrice("");
            fillPrice(event.target.value, rates);
          }}
          className={`${styles.input} ${styles.picker}`}
        >
          <option value="" disabled>
            Choose an item
          </option>
          {products.map(({ id, name, stock }) => (
            <option key={id} value={id}>
              {name} ({stock.toLocaleString("en-AE")} in stock)
            </option>
          ))}
          <option value={OTHER}>Something else (no stock count)</option>
        </select>
        {product && rates[product.id] && (
          <span className={styles.hint}>
            Their last price: {formatMoney(rates[product.id].unitPrice)}, sale #
            {rates[product.id].number}.
          </span>
        )}
        {product && Number(quantity) > product.stock && (
          <span className={styles.hint}>
            More than you have. You can take the order now, and deliver it once
            there is enough stock.
          </span>
        )}
      </label>
      {productId === OTHER && (
        <label className={styles.wide}>
          Item name
          <input
            name="itemName"
            required
            maxLength={100}
            className={styles.input}
          />
        </label>
      )}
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
        Status
        <select name="status" className={`${styles.input} ${styles.picker}`}>
          {NEW_ORDER_STATUSES.map((status) => (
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
