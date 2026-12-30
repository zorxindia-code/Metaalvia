import type { Metadata } from "next";
import { Suspense } from "react";
import styles from "@/app/_ui/ui.module.css";
import { Account } from "../../_trade/trade-page";

export const metadata: Metadata = {
  title: "Supplier account | Metaalvia",
  robots: { index: false },
};

export default function Page(props: PageProps<"/Admin/suppliers/[id]">) {
  return (
    <Suspense fallback={<p className={styles.note}>Loading…</p>}>
      <Account side="purchases" {...props} />
    </Suspense>
  );
}
