"use client";

import type { ReactNode } from "react";
import { Dialog } from "./dialog";
import styles from "./ui.module.css";
import { useSave } from "./use-save";

/** A form in a dialog. Sends its fields as JSON, then closes. */
export function FormDialog({
  title,
  url,
  method,
  extra,
  submit,
  success,
  onClose,
  children,
}: {
  title: string;
  url: string;
  method: "POST" | "PUT";
  /** Values to send that aren't fields. */
  extra?: Record<string, string>;
  submit: string;
  success: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const { busy, save } = useSave();
  return (
    <Dialog label={title} onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          const fields = Object.fromEntries(new FormData(event.currentTarget));
          const body = JSON.stringify({ ...fields, ...extra });
          save({ url, method, body }, success, onClose);
        }}
      >
        <div className={styles.fields}>{children}</div>
        <div className={styles.dialogActions}>
          <button type="button" className={styles.button} onClick={onClose}>
            Cancel
          </button>
          <button className={styles.primary} disabled={busy}>
            {busy ? "Saving…" : submit}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
