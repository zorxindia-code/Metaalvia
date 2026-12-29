"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import styles from "@/app/_ui/ui.module.css";

const groups = [
  {
    links: [
      { href: "/Admin", label: "Overview" },
      { href: "/Admin/activity", label: "Activity" },
    ],
  },
  {
    title: "Selling",
    links: [
      { href: "/Admin/orders", label: "Orders" },
      { href: "/Admin/sales", label: "Sales" },
      { href: "/Admin/sales-returns", label: "Sales returns" },
      { href: "/Admin/customers", label: "Customers" },
    ],
  },
  {
    title: "Buying",
    links: [
      { href: "/Admin/purchases", label: "Purchases" },
      { href: "/Admin/purchase-returns", label: "Purchase returns" },
      { href: "/Admin/suppliers", label: "Suppliers" },
    ],
  },
  {
    title: "Making",
    links: [{ href: "/Admin/production", label: "Production" }],
  },
  {
    title: "Catalogue",
    links: [
      { href: "/Admin/products", label: "Products" },
      { href: "/Admin/categories", label: "Categories" },
    ],
  },
];

/** The links show at once; the current one is marked when the path is known. */
export function NavLinks() {
  return (
    <Suspense fallback={<Links />}>
      <CurrentLinks />
    </Suspense>
  );
}

const CurrentLinks = () => <Links pathname={usePathname()} />;

function Links({ pathname = "" }: { pathname?: string }) {
  return (
    <nav className={styles.nav} aria-label="Admin">
      {groups.map(({ title, links }) => (
        <div
          key={title ?? "top"}
          className={styles.navGroup}
          role={title && "group"}
          aria-label={title}
        >
          {title && (
            <p className={styles.navTitle} aria-hidden="true">
              {title}
            </p>
          )}
          {links.map(({ href, label }) => (
            <Link
              key={href}
              href={href}
              className={styles.navLink}
              aria-current={
                pathname === href ||
                (href !== "/Admin" && pathname.startsWith(`${href}/`))
                  ? "page"
                  : undefined
              }
            >
              <svg className={styles.navCell} viewBox="0 0 18 20" aria-hidden="true">
                <path d="M9 1.2 16.8 5.6v8.8L9 18.8 1.2 14.4V5.6Z" />
              </svg>
              {label}
            </Link>
          ))}
        </div>
      ))}
    </nav>
  );
}
