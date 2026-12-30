"use client";

// The pieces the admin and user sign-in screens share.

import { motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { toast } from "sonner";
import styles from "./auth.module.css";

export const CODE_LENGTH = 6;

// `at` changes on every response, so the UI can react to repeated errors.
export type FormState = { error?: string; at: number };

/** Reports an outcome as a toast (one at a time) and passes the state through. */
export function notify(state: FormState, success: string) {
  if (state.error) toast.error(state.error, { id: "auth" });
  else toast.success(success, { id: "auth" });
  return state;
}

export const stepMotion = {
  initial: { opacity: 0, x: 32 },
  animate: { opacity: 1, x: 0 },
  exit: { opacity: 0, x: -32 },
  transition: { duration: 0.28, ease: [0.2, 0.8, 0.2, 1] as const },
};

export function PasswordInput({
  describedBy,
  isNew = false,
}: {
  describedBy?: string;
  /** Choosing a password, rather than typing an existing one. */
  isNew?: boolean;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <>
      <label className={styles.label} htmlFor="password">
        Password{isNew && " (8 characters or more)"}
      </label>
      <div className={styles.password}>
        <input
          id="password"
          name="password"
          type={visible ? "text" : "password"}
          autoComplete={isNew ? "new-password" : "current-password"}
          required
          minLength={isNew ? 8 : undefined}
          maxLength={isNew ? 72 : 200}
          className={styles.input}
          aria-describedby={describedBy}
        />
        <button
          type="button"
          className={styles.reveal}
          onClick={() => setVisible(!visible)}
          aria-label={visible ? "Hide password" : "Show password"}
        >
          {visible ? "Hide" : "Show"}
        </button>
      </div>
    </>
  );
}

/** One real input over six drawn boxes, so paste and autofill just work. */
export function CodeInput({
  code,
  onChange,
  busy,
  invalid,
}: {
  code: string;
  onChange: (code: string) => void;
  busy: boolean;
  invalid: boolean;
}) {
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => {
    ref.current?.focus();
  }, []);

  return (
    <div className={styles.code}>
      <label className={styles.label} htmlFor="code">
        6-digit code
      </label>
      <div className={styles.codeBoxes}>
        <input
          ref={ref}
          id="code"
          name="code"
          className={styles.codeInput}
          value={code}
          readOnly={busy}
          inputMode="numeric"
          autoComplete="one-time-code"
          aria-invalid={invalid}
          aria-describedby={invalid ? "code-error" : undefined}
          onChange={(event) => {
            const form = event.currentTarget.form;
            const next = event.currentTarget.value
              .replace(/\D/g, "")
              .slice(0, CODE_LENGTH);
            // The form reads the input, so render the cleaned value first.
            flushSync(() => onChange(next));
            if (next.length === CODE_LENGTH) form?.requestSubmit();
          }}
        />
        {Array.from({ length: CODE_LENGTH }, (_, index) => (
          <span
            key={index}
            aria-hidden="true"
            className={styles.codeBox}
            data-active={index === Math.min(code.length, CODE_LENGTH - 1)}
            data-filled={index < code.length}
          >
            {code[index] && (
              <motion.span
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.16 }}
              >
                {code[index]}
              </motion.span>
            )}
          </span>
        ))}
      </div>
    </div>
  );
}

export function ErrorMessage({
  id,
  text,
  at,
}: {
  id: string;
  text?: string;
  at: number;
}) {
  return (
    <div id={id}>
      {text && (
        <motion.p
          key={at}
          className={styles.error}
          initial={{ x: 0 }}
          animate={{ x: [0, -8, 7, -5, 3, 0] }}
          transition={{ duration: 0.38 }}
        >
          {text}
        </motion.p>
      )}
    </div>
  );
}

export function ResendButton({ seconds, busy }: { seconds: number; busy: boolean }) {
  const [left, setLeft] = useState(seconds);

  useEffect(() => {
    const end = Date.now() + seconds * 1000;
    const timer = setInterval(() => {
      const next = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      setLeft(next);
      if (next === 0) clearInterval(timer);
    }, 500);
    return () => clearInterval(timer);
  }, [seconds]);

  return (
    <button className={styles.link} disabled={left > 0 || busy}>
      {busy ? "Sending…" : left > 0 ? `Send a new code in ${left}s` : "Send a new code"}
    </button>
  );
}
