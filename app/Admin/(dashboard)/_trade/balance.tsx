import styles from "@/app/_ui/ui.module.css";
import { formatMoney } from "@/lib/format";
import { type Side, SIDES } from "@/lib/trade-kinds";

/** Says in words who owes whom. */
export function Balance({ side, amount }: { side: Side; amount: number }) {
  if (amount === 0) return <span className={styles.note}>Settled</span>;
  const { owes, owed } = SIDES[side];
  return (
    <>
      {formatMoney(Math.abs(amount))}
      <span className={`${styles.note} block`}>{amount > 0 ? owes : owed}</span>
    </>
  );
}
