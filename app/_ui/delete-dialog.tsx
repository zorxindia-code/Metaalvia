"use client";

import type { ReactNode } from "react";
import { Dialog } from "./dialog";
import styles from "./ui.module.css";
import { useSave } from "./use-save";

/** Asks before deleting. `children` says what goes and what stays. */
export function DeleteDialog({
  title,
  url,
  success,
  action = ["Delete", "Deleting…"],
  dismiss = "Cancel",
  onClose,
  children,
}: {
  title: string;
  url: string;
  success: string;
  /** The button, and what it says while it's working. */
  action?: [string, string];
  dismiss?: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const { busy, save } = useSave();
  return (
    <Dialog label={title} onClose={onClose}>
      <p className="mt-3 mb-6 wrap-anywhere">{children}</p>
      <div className={styles.dialogActions}>
        <button className={styles.button} onClick={onClose}>
          {dismiss}
        </button>
        <button
          className={`${styles.button} ${styles.danger}`}
          disabled={busy}
          onClick={() => save({ url, method: "DELETE" }, success, onClose)}
        >
          {action[busy ? 1 : 0]}
        </button>
      </div>
    </Dialog>
  );
}
