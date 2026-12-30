import styles from "./ui.module.css";
import { VAT_RATES } from "@/lib/vat";

export function VatField({
  rate,
  onChange,
}: {
  rate: number;
  onChange: (rate: number) => void;
}) {
  return (
    <label>
      VAT
      <select
        name="vatRate"
        value={rate}
        onChange={(event) => onChange(Number(event.target.value))}
        className={`${styles.input} ${styles.picker}`}
      >
        {VAT_RATES.map((option) => (
          <option key={option} value={option}>
            {option === 0 ? "No VAT (0%)" : `${option}%`}
          </option>
        ))}
      </select>
    </label>
  );
}
