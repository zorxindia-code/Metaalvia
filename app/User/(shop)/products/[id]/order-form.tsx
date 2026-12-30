"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import ui from "@/app/_ui/ui.module.css";
import { useSave } from "@/app/_ui/use-save";
import { formatMoney } from "@/lib/format";
import { getAmounts, VAT_RATE } from "@/lib/vat";
import styles from "../../shop.module.css";

export function OrderForm({
  productId,
  price,
  max,
  phone,
  address,
}: {
  productId: string;
  /** Before VAT. */
  price: number;
  /** The most they can order. */
  max: number;
  phone: string;
  address: string;
}) {
  const router = useRouter();
  const { busy, save } = useSave();
  const [quantity, setQuantity] = useState("1");
  const { net, vat, total } = getAmounts(price, Number(quantity), VAT_RATE);

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const fields = Object.fromEntries(new FormData(event.currentTarget));
        save(
          {
            url: "/api/orders",
            method: "POST",
            body: JSON.stringify({ ...fields, productId, price }),
          },
          "Order placed",
          () => router.push("/User/orders"),
        );
      }}
    >
      <div className={ui.fields}>
        <label>
          Quantity
          <input
            name="quantity"
            type="number"
            required
            min={1}
            max={max}
            value={quantity}
            onChange={(event) => setQuantity(event.target.value)}
            className={ui.input}
          />
        </label>
        <label>
          Phone
          <input
            name="phone"
            type="tel"
            autoComplete="tel"
            required
            maxLength={20}
            defaultValue={phone}
            className={ui.input}
          />
        </label>
        <label className={ui.wide}>
          Delivery address
          <textarea
            name="address"
            autoComplete="street-address"
            required
            rows={3}
            maxLength={300}
            defaultValue={address}
            className={ui.input}
          />
        </label>
      </div>
      <p className={ui.note}>
        {formatMoney(net)} + {VAT_RATE}% VAT {formatMoney(vat)}
      </p>
      <p className={styles.total}>
        <span>Total</span>
        <span>{formatMoney(total)}</span>
      </p>
      <button className={`${ui.primary} w-full`} disabled={busy}>
        {busy ? "Placing order…" : "Place order"}
      </button>
    </form>
  );
}
