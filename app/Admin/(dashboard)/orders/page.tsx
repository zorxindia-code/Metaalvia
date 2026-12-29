import type { Metadata } from "next";
import { Suspense } from "react";
import styles from "@/app/_ui/ui.module.css";
import { today } from "@/lib/format";
import { listOrders } from "@/lib/orders";
import { readPageNumber } from "@/lib/paging";
import { requireAdmin } from "@/lib/session";
import { OrdersManager } from "./orders-manager";

export const metadata: Metadata = {
  title: "Orders | Metaalvia",
  robots: { index: false },
};

export default function OrdersPage({
  searchParams,
}: PageProps<"/Admin/orders">) {
  return (
    <Suspense fallback={<p className={styles.note}>Loading…</p>}>
      <Orders searchParams={searchParams} />
    </Suspense>
  );
}

async function Orders({
  searchParams,
}: Pick<PageProps<"/Admin/orders">, "searchParams">) {
  await requireAdmin();
  const requested = readPageNumber((await searchParams).page);
  return <OrdersManager today={today()} {...(await listOrders(requested))} />;
}
