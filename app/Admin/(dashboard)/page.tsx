import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { formatDay, formatMoney } from "@/lib/format";
import { getOverview, RANGES } from "@/lib/overview";
import type { Status } from "@/lib/record-kinds";
import { requireAdmin } from "@/lib/session";
import styles from "@/app/_ui/ui.module.css";
import { MoneyChart } from "./money-chart";
import { StatusLabel } from "@/app/_ui/status-label";

export const metadata: Metadata = {
  title: "Overview | Metaalvia",
  robots: { index: false },
};

export default function OverviewPage({ searchParams }: PageProps<"/Admin">) {
  return (
    <Suspense fallback={<p className={styles.note}>Loading…</p>}>
      <Overview searchParams={searchParams} />
    </Suspense>
  );
}

async function Overview({
  searchParams,
}: Pick<PageProps<"/Admin">, "searchParams">) {
  await requireAdmin();
  const asked = Number((await searchParams).days);
  const days = RANGES.find((range) => range === asked) ?? 30;
  const data = await getOverview(days);
  const { current, previous } = data;
  const isEmpty = data.recentOrders.length + data.recentPurchases.length === 0 &&
    current.sales === 0;
  const mostOrders = Math.max(1, ...data.statuses.map((group) => group.count));
  const topTotal = Math.max(1, ...data.topItems.map((item) => item.total));

  return (
    <>
      <div className={styles.header}>
        <h1 className={styles.title}>Overview</h1>
        <nav className={styles.range} aria-label="Date range">
          {RANGES.map((range) => (
            <Link
              key={range}
              href={`/Admin?days=${range}`}
              aria-current={range === days ? "true" : undefined}
              scroll={false}
            >
              {range} days
            </Link>
          ))}
        </nav>
      </div>

      {isEmpty && (
        <p className={`${styles.card} mb-4`}>
          Nothing to show yet. Orders from users will appear here, along with the{" "}
          <Link className={styles.textLink} href="/Admin/purchases">
            purchases
          </Link>{" "}
          you add.
        </p>
      )}

      <section className={styles.stats} aria-label={`Last ${days} days`}>
        <Stat
          label="Sales, before VAT"
          value={formatMoney(current.sales)}
          note={compare(current.sales, previous.sales, days)}
        />
        <Stat
          label="Purchases, before VAT"
          value={formatMoney(current.purchases)}
          note={compare(current.purchases, previous.purchases, days)}
        />
        <Stat
          label="Sales minus purchases"
          value={formatMoney(current.sales - current.purchases)}
          note={`Previous ${days} days: ${formatMoney(previous.sales - previous.purchases)}`}
        />
        <Stat
          label={current.vat < 0 ? "VAT to get back" : "VAT to pay"}
          value={formatMoney(Math.abs(current.vat))}
          note="VAT on sales minus VAT on purchases"
        />
        <Stat
          label="Orders"
          value={current.orders.toLocaleString("en-AE")}
          note={compare(current.orders, previous.orders, days)}
        />
      </section>

      <section className={`${styles.card} mt-4`}>
        <div className={styles.cardHead}>
          <h2 className={styles.cardTitle}>Sales and purchases per day</h2>
          <p className={styles.note}>In AED, before VAT and after returns. Cancelled ones aren&apos;t
            counted</p>
        </div>
        <MoneyChart days={data.daily} />
      </section>

      <div className={styles.split}>
        <section className={styles.card}>
          <div className={styles.cardHead}>
            <h2 className={styles.cardTitle}>Orders by status</h2>
            <p className={styles.note}>Last {days} days</p>
          </div>
          <ul className={styles.bars}>
            {data.statuses.map(({ status, count }) => (
              <li key={status}>
                <div className={styles.barHead}>
                  <StatusLabel status={status} />
                  <strong>{count.toLocaleString("en-AE")}</strong>
                </div>
                {count > 0 && (
                  <div
                    className={styles.bar}
                    style={{ width: `${(count / mostOrders) * 100}%` }}
                  />
                )}
              </li>
            ))}
          </ul>
        </section>

        <section className={styles.card}>
          <div className={styles.cardHead}>
            <h2 className={styles.cardTitle}>Best-selling items</h2>
            <p className={styles.note}>Last {days} days, before VAT</p>
          </div>
          {data.topItems.length === 0 ? (
            <p className={styles.empty}>No sales in this period.</p>
          ) : (
            <ul className={styles.bars}>
              {data.topItems.map((item) => (
                <li key={item.name}>
                  <div className={styles.barHead}>
                    <span>
                      {item.name}{" "}
                      <span className={styles.note}>
                        {item.quantity.toLocaleString("en-AE")} sold
                      </span>
                    </span>
                    <strong>{formatMoney(item.total)}</strong>
                  </div>
                  <div
                    className={styles.bar}
                    style={{ width: `${(item.total / topTotal) * 100}%` }}
                  />
                </li>
              ))}
            </ul>
          )}
        </section>

        <Recent
          title="Latest orders"
          href="/Admin/orders"
          rows={data.recentOrders}
          empty="No orders yet."
        />
        <Recent
          title="Latest purchases"
          href="/Admin/purchases"
          rows={data.recentPurchases}
          empty="No purchases yet."
        />
      </div>
    </>
  );
}

function compare(now: number, before: number, days: number) {
  if (before === 0) return `None in the previous ${days} days`;
  const change = Math.round(((now - before) / before) * 100);
  if (change === 0) return `Same as the previous ${days} days`;
  const direction = change > 0 ? "▲" : "▼";
  return `${direction} ${Math.abs(change).toLocaleString("en-AE")}% vs previous ${days} days`;
}

function Stat({
  label,
  value,
  note,
}: {
  label: string;
  value: string;
  note: string;
}) {
  return (
    <div className={styles.card}>
      <h2 className="font-semibold">{label}</h2>
      <p className={styles.statValue}>{value}</p>
      <p className={styles.note}>{note}</p>
    </div>
  );
}

function Recent({
  title,
  href,
  rows,
  empty,
}: {
  title: string;
  href: string;
  rows: {
    id: string;
    name: string;
    itemName: string;
    date: string;
    status: Status;
    total: number;
  }[];
  empty: string;
}) {
  return (
    <section className={styles.card}>
      <div className={styles.cardHead}>
        <h2 className={styles.cardTitle}>{title}</h2>
        <Link className={styles.textLink} href={href}>
          View all
        </Link>
      </div>
      {rows.length === 0 ? (
        <p className={styles.empty}>{empty}</p>
      ) : (
        <div className={styles.scroll}>
          <table className={styles.table}>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td className={styles.name}>
                    <span className="font-semibold">{row.name}</span>
                    <br />
                    <span className={styles.note}>
                      {row.itemName}, {formatDay(row.date)}
                    </span>
                  </td>
                  <td>
                    <StatusLabel status={row.status} />
                  </td>
                  <td className={styles.number}>{formatMoney(row.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
