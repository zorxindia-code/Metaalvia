import type { Metadata } from "next";
import { Suspense } from "react";
import styles from "@/app/_ui/ui.module.css";
import { Parties } from "../_trade/trade-page";

export const metadata: Metadata = {
  title: "Customers | Metaalvia",
  robots: { index: false },
};

export default function Page(props: PageProps<"/Admin/customers">) {
  return (
    <Suspense fallback={<p className={styles.note}>Loading…</p>}>
      <Parties side="sales" {...props} />
    </Suspense>
  );
}
