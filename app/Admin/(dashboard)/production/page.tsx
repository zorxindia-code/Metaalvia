import type { Metadata } from "next";
import { Suspense } from "react";
import styles from "@/app/_ui/ui.module.css";
import { readPageNumber } from "@/lib/paging";
import { listProductions } from "@/lib/productions";
import { requireAdmin } from "@/lib/session";
import { ProductionList } from "./production-list";

export const metadata: Metadata = {
  title: "Production | Metaalvia",
  robots: { index: false },
};

type Props = PageProps<"/Admin/production">;

export default function ProductionPage({ searchParams }: Props) {
  return (
    <Suspense fallback={<p className={styles.note}>Loading…</p>}>
      <Productions searchParams={searchParams} />
    </Suspense>
  );
}

async function Productions({ searchParams }: Pick<Props, "searchParams">) {
  await requireAdmin();
  const requested = readPageNumber((await searchParams).page);
  return <ProductionList {...(await listProductions(requested))} />;
}
