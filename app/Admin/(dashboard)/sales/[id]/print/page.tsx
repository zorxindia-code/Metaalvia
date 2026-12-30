import type { Metadata } from "next";
import { Suspense } from "react";
import styles from "@/app/_ui/ui.module.css";
import { PrintBill } from "../../../_trade/trade-page";

export const metadata: Metadata = {
  title: "Print sale | Metaalvia",
  robots: { index: false },
};

export default function Page({
  params,
}: PageProps<"/Admin/sales/[id]/print">) {
  return (
    <Suspense fallback={<p className={styles.note}>Loading…</p>}>
      <PrintBill side="sales" params={params} />
    </Suspense>
  );
}
