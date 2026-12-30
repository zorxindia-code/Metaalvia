import type { Metadata } from "next";
import { Suspense } from "react";
import styles from "@/app/_ui/ui.module.css";
import { Bill } from "../../_trade/trade-page";

export const metadata: Metadata = {
  title: "Purchase | Metaalvia",
  robots: { index: false },
};

export default function Page({ params }: PageProps<"/Admin/purchases/[id]">) {
  return (
    <Suspense fallback={<p className={styles.note}>Loading…</p>}>
      <Bill side="purchases" params={params} />
    </Suspense>
  );
}
