import type { Metadata } from "next";
import { Suspense } from "react";
import styles from "@/app/_ui/ui.module.css";
import { Account } from "../../_trade/trade-page";

export const metadata: Metadata = {
  title: "Customer account | Metaalvia",
  robots: { index: false },
};

export default function Page(props: PageProps<"/Admin/customers/[id]">) {
  return (
    <Suspense fallback={<p className={styles.note}>Loading…</p>}>
      <Account side="sales" {...props} />
    </Suspense>
  );
}
