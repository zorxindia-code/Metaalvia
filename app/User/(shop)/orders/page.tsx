import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Pager } from "@/app/_ui/pager";
import { StatusLabel } from "@/app/_ui/status-label";
import ui from "@/app/_ui/ui.module.css";
import { formatDay, formatMoney } from "@/lib/format";
import { readPageNumber } from "@/lib/paging";
import { listOrders } from "@/lib/orders";
import { getCurrentUser } from "@/lib/user-session";

export const metadata: Metadata = {
  title: "My orders | Metaalvia",
  robots: { index: false },
};

type Props = PageProps<"/User/orders">;

export default function MyOrdersPage({ searchParams }: Props) {
  return (
    <>
      <h1 className={`${ui.title} mb-6`}>My orders</h1>
      <Suspense fallback={<p className={ui.note}>Loading…</p>}>
        <MyOrders searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function MyOrders({ searchParams }: Pick<Props, "searchParams">) {
  const user = await getCurrentUser();
  if (!user) redirect("/User/login?next=/User/orders");
  const requested = readPageNumber((await searchParams).page);
  const { rows, page, pages } = await listOrders(requested, { userId: user.id });

  if (rows.length === 0) {
    return (
      <div className={ui.empty}>
        <p className="mb-4">You haven&apos;t ordered anything yet.</p>
        <Link href="/User" className={ui.primary}>
          See products
        </Link>
      </div>
    );
  }
  return (
    <>
      <div className={`${ui.card} p-2!`}>
        <div className={ui.scroll}>
          <table className={ui.table}>
            <thead>
              <tr>
                <th>No.</th>
                <th>Date</th>
                <th>Item</th>
                <th className={ui.number}>Quantity</th>
                <th className={ui.number}>Total</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td className={ui.nowrap}>#{row.number}</td>
                  <td className={ui.nowrap}>{formatDay(row.date, true)}</td>
                  <td className={`${ui.name} font-semibold`}>{row.itemName}</td>
                  <td className={ui.number}>{row.quantity}</td>
                  <td className={ui.number}>
                    {formatMoney(row.total)}
                    {row.vat > 0 && (
                      <span className={`${ui.note} block`}>
                        VAT {formatMoney(row.vat)}
                      </span>
                    )}
                  </td>
                  <td>
                    <StatusLabel status={row.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <Pager page={page} pages={pages} />
    </>
  );
}
