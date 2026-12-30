"use client";

import { Pager } from "@/app/_ui/pager";
import { SearchBox } from "@/app/_ui/search-box";
import { TableBox } from "@/app/_ui/table-box";
import styles from "@/app/_ui/ui.module.css";
import { useSearch } from "@/app/_ui/use-search";
import type { ActivityRow } from "@/lib/activity";
import { formatTime } from "@/lib/format";

/** Who changed what, and when. Nobody can change this list. */
export function ActivityList(all: {
  rows: ActivityRow[];
  count: number;
  page: number;
  pages: number;
}) {
  const { list, text, onPage, box } = useSearch("activity", all);
  const { rows, count, page, pages } = list;

  return (
    <>
      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>Activity</h1>
          <p className={styles.note}>
            {count.toLocaleString("en-AE")} {count === 1 ? "change" : "changes"}{" "}
            by admins
          </p>
        </div>
      </div>

      <SearchBox label="Search, such as Sale #13 or a name" {...box} />

      <div className={`${styles.card} p-2!`}>
        {rows.length === 0 ? (
          <p className={styles.empty}>
            {text
              ? `Nothing matches “${text}”.`
              : "Nothing yet. Every bill, return, payment, order, product and account that an admin adds, changes or deletes is listed here."}
          </p>
        ) : (
          <TableBox key={`${page} ${text}`} label="Activity table">
            <thead>
              <tr>
                <th>When</th>
                <th>Who</th>
                <th>What</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td className={styles.nowrap}>{formatTime(row.at)}</td>
                  <td className={styles.nowrap}>{row.adminName}</td>
                  <td className={styles.name}>
                    <span className="font-semibold">
                      {row.action}: {row.subject}
                    </span>
                    <br />
                    <span className={styles.note}>{row.detail}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </TableBox>
        )}
      </div>

      {rows.length > 0 && (
        <Pager page={page} pages={pages} onPage={onPage} always />
      )}
    </>
  );
}
