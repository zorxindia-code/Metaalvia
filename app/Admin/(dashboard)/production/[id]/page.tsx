import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import styles from "@/app/_ui/ui.module.css";
import { getProduction, listMakeOptions } from "@/lib/productions";
import { requireAdmin } from "@/lib/session";
import { ProcessMap } from "../process-map";

export const metadata: Metadata = {
  title: "Production map | Metaalvia",
  robots: { index: false },
};

type Props = PageProps<"/Admin/production/[id]">;

export default function Page({ params }: Props) {
  return (
    <Suspense fallback={<p className={styles.note}>Loading…</p>}>
      <Production params={params} />
    </Suspense>
  );
}

async function Production({ params }: Pick<Props, "params">) {
  await requireAdmin();
  const row = await getProduction((await params).id);
  if (!row) notFound();
  const options = row.status === "PROCESSING" ? await listMakeOptions() : [];
  return <ProcessMap row={row} options={options} />;
}
