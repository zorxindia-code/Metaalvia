import type { Metadata } from "next";
import { Suspense } from "react";
import styles from "@/app/_ui/ui.module.css";
import { today } from "@/lib/format";
import { getOrderRow, listOrders } from "@/lib/orders";
import { readEditId, readPageNumber } from "@/lib/paging";
import { listPartyOptions } from "@/lib/parties";
import { requireAdmin } from "@/lib/session";
import { listProductOptions } from "@/lib/trades";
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
  const { page, edit } = await searchParams;
  const id = readEditId(edit);
  const [list, linked, products, customers] = await Promise.all([
    listOrders(readPageNumber(page)),
    getOrderRow(id),
    listProductOptions(),
    listPartyOptions("sales"),
  ]);
  return (
    <OrdersManager
      key={id}
      today={today()}
      {...list}
      products={products}
      customers={customers}
      linked={linked}
      isNew={id === "new"}
    />
  );
}
