import type { Metadata } from "next";
import { Suspense } from "react";
import styles from "@/app/_ui/ui.module.css";
import { NewBill } from "../../_trade/trade-page";

export const metadata: Metadata = {
  title: "New purchase | Metaalvia",
  robots: { index: false },
};

export default function Page() {
  return (
    <Suspense fallback={<p className={styles.note}>Loading…</p>}>
      <NewBill side="purchases" />
    </Suspense>
  );
}
