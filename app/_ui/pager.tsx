import Link from "next/link";
import styles from "./ui.module.css";

export function Pager({
  page,
  pages,
  always = false,
  onPage,
}: {
  page: number;
  pages: number;
  /** Show it even when there's only one page. */
  always?: boolean;
  /** Called instead of following a link, for lists that load in place. */
  onPage?: (page: number) => void;
}) {
  if (pages <= 1 && !always) return null;
  return (
    <nav className={styles.pager} aria-label="Pages">
      <PageLink page={page - 1} pages={pages} onPage={onPage}>
        Previous
      </PageLink>
      <span className={styles.note}>
        Page {page} of {pages}
      </span>
      <PageLink page={page + 1} pages={pages} onPage={onPage}>
        Next
      </PageLink>
    </nav>
  );
}

function PageLink({
  page,
  pages,
  onPage,
  children,
}: {
  page: number;
  pages: number;
  onPage?: (page: number) => void;
  children: string;
}) {
  if (page < 1 || page > pages) {
    return (
      <span className={`${styles.button} ${styles.off}`} aria-disabled="true">
        {children}
      </span>
    );
  }
  if (onPage) {
    return (
      <button className={styles.button} onClick={() => onPage(page)}>
        {children}
      </button>
    );
  }
  return (
    <Link className={styles.button} href={`?page=${page}`}>
      {children}
    </Link>
  );
}
