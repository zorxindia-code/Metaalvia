import type { ReactNode } from "react";
import styles from "./ui.module.css";

/**
 * A table with a fixed height that scrolls inside. Focusable, so the arrow
 * keys scroll it. Give it the page number as its key to start pages at the top.
 */
export function TableBox({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div
      className={styles.tableBox}
      role="region"
      aria-label={label}
      tabIndex={0}
    >
      <table className={styles.table}>{children}</table>
    </div>
  );
}
