import type { Metadata } from "next";
import { Suspense } from "react";
import styles from "@/app/_ui/ui.module.css";
import { listActivity } from "@/lib/activity";
import { readPageNumber } from "@/lib/paging";
import { requireAdmin } from "@/lib/session";
import { ActivityList } from "./activity-list";

export const metadata: Metadata = {
  title: "Activity | Metaalvia",
  robots: { index: false },
};

type Props = PageProps<"/Admin/activity">;

export default function ActivityPage({ searchParams }: Props) {
  return (
    <Suspense fallback={<p className={styles.note}>Loading…</p>}>
      <Activity searchParams={searchParams} />
    </Suspense>
  );
}

async function Activity({ searchParams }: Pick<Props, "searchParams">) {
  await requireAdmin();
  const requested = readPageNumber((await searchParams).page);
  return <ActivityList {...(await listActivity(requested))} />;
}
