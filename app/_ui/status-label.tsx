import { type Status, STATUS_LABELS } from "@/lib/record-kinds";
import styles from "@/app/_ui/ui.module.css";

/** The circle fills up as the order, purchase or production progresses. */
export function StatusLabel({ status }: { status: Status }) {
  return (
    <span className={styles.status}>
      <svg viewBox="0 0 14 14" fill="none" stroke="currentColor" aria-hidden="true">
        <circle cx="7" cy="7" r="5.5" strokeWidth="1.5" />
        {status === "PROCESSING" && (
          <path d="M7 3.5a3.5 3.5 0 0 1 0 7Z" fill="currentColor" stroke="none" />
        )}
        {(status === "DELIVERED" ||
          status === "RECEIVED" ||
          status === "FINISHED") && (
          <circle cx="7" cy="7" r="5.5" fill="currentColor" />
        )}
        {status === "CANCELLED" && (
          <path d="m5 5 4 4m0-4-4 4" strokeWidth="1.5" strokeLinecap="round" />
        )}
      </svg>
      {STATUS_LABELS[status]}
    </span>
  );
}
