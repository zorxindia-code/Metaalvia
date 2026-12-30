import type { Metadata } from "next";
import { io } from "next/cache";
import { Suspense } from "react";
import styles from "@/app/_ui/ui.module.css";
import { today } from "@/lib/format";
import { getProductionChoices } from "@/lib/productions";
import { requireAdmin } from "@/lib/session";
import { ProductionForm } from "../production-form";

export const metadata: Metadata = {
  title: "New production | Metaalvia",
  robots: { index: false },
};

export default function Page() {
  return (
    <Suspense fallback={<p className={styles.note}>Loading…</p>}>
      <NewProduction />
    </Suspense>
  );
}

async function NewProduction() {
  await requireAdmin();
  await io();
  return <ProductionForm today={today()} {...(await getProductionChoices())} />;
}
