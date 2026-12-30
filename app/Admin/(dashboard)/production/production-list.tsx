"use client";

import Link from "next/link";
import { Pager } from "@/app/_ui/pager";
import { SearchBox } from "@/app/_ui/search-box";
import { StatusLabel } from "@/app/_ui/status-label";
import { TableBox } from "@/app/_ui/table-box";
import ui from "@/app/_ui/ui.module.css";
import { useSearch } from "@/app/_ui/use-search";
import { formatDay } from "@/lib/format";
import type { ProductionRow } from "@/lib/production-kinds";
import styles from "./production.module.css";

const PATH = "/Admin/production";

export function ProductionList(all: {
  rows: ProductionRow[];
  count: number;
  page: number;
  pages: number;
}) {
  const { list, text, onPage, box } = useSearch("productions", all);
  const { rows, count, page, pages } = list;

  return (
    <>
      <div className={ui.header}>
        <div>
          <h1 className={ui.title}>Production</h1>
          <p className={ui.note}>
            {count.toLocaleString("en-AE")}{" "}
            {count === 1 ? "production" : "productions"}, from raw material to
            product
          </p>
        </div>
        <Link className={ui.primary} href={`${PATH}/new`}>
          Start production
        </Link>
      </div>

      <SearchBox label="Search by number or product" {...box} />

      <div className={`${ui.card} p-2!`}>
        {rows.length === 0 ? (
          <p className={ui.empty}>
            {text
              ? `Nothing matches “${text}”.`
              : "Nothing in production yet. Add your raw materials in Products, purchase them, then start a production here."}
          </p>
        ) : (
          <TableBox key={`${page} ${text}`} label="Production table">
            <thead>
              <tr>
                <th>No.</th>
                <th>Started</th>
                <th>Product</th>
                <th>Progress</th>
                <th>Status</th>
                <th>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td className="font-semibold">#{row.number}</td>
                  <td className={ui.nowrap}>{formatDay(row.date, true)}</td>
                  <td className={ui.name}>
                    <span className="font-semibold">{row.productName}</span>
                    <br />
                    <span className={ui.note}>
                      {row.made === null
                        ? `${row.quantity.toLocaleString("en-AE")} planned`
                        : `${row.made.toLocaleString("en-AE")} made of ${row.quantity.toLocaleString("en-AE")}`}
                    </span>
                  </td>
                  <td>
                    <Progress row={row} />
                  </td>
                  <td>
                    <StatusLabel status={row.status} />
                  </td>
                  <td>
                    <div className={ui.actions}>
                      <Link
                        href={`${PATH}/${row.id}`}
                        aria-label={`Map of production ${row.number}`}
                      >
                        Map
                      </Link>
                    </div>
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

function Progress({ row }: { row: ProductionRow }) {
  const { steps, current } = row;
  return (
    <>
      <span className={styles.progress} aria-hidden="true">
        {steps.map((step, index) => (
          <span
            key={index}
            data-state={
              index < current ? "done" : index === current ? "now" : "next"
            }
          />
        ))}
      </span>
      <span className={ui.note}>
        {current === steps.length
          ? "All steps finished"
          : `Step ${current + 1} of ${steps.length}: ${steps[current].name}`}
      </span>
    </>
  );
}
