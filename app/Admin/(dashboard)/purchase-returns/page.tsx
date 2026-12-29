import type { Metadata } from "next";
import { Suspense } from "react";
import styles from "@/app/_ui/ui.module.css";
import { Returns } from "../_trade/trade-page";

export const metadata: Metadata = {
  title: "Purchase returns | Metaalvia",
  robots: { index: false },
};

export default function Page(props: PageProps<"/Admin/purchase-returns">) {
  return (
    <Suspense fallback={<p className={styles.note}>Loading…</p>}>
      <Returns side="purchases" {...props} />
    </Suspense>
  );
}
