"use client";

import { AnimatePresence, motion } from "motion/react";
import { useActionState, useState } from "react";
import {
  CODE_LENGTH,
  CodeInput,
  ErrorMessage,
  type FormState,
  notify,
  PasswordInput,
  ResendButton,
  stepMotion,
} from "@/app/_ui/auth-fields";
import type { PendingLogin } from "@/lib/admin-auth";
import {
  cancelAction,
  loginAction,
  resendAction,
  verifyAction,
} from "../actions";
import styles from "@/app/_ui/auth.module.css";
import { AuthShell } from "@/app/_ui/auth-shell";

const initial: FormState = { at: 0 };

/** `pending` comes from the server: set once the password has been accepted. */
export function LoginScreen({ pending }: { pending: PendingLogin | null }) {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");

  const [login, submitLogin, loggingIn] = useActionState(
    async (previous: FormState, formData: FormData) =>
      notify(
        await loginAction(previous, formData),
        "Code sent. Check your email.",
      ),
    initial,
  );
  const [verify, submitCode, verifying] = useActionState(
    async (previous: FormState, formData: FormData) => {
      const next = await verifyAction(previous, formData);
      setCode("");
      return notify(next, "Signed in");
    },
    initial,
  );
  const [resend, submitResend, resending] = useActionState(
    async () => notify(await resendAction(), "New code sent. Check your email."),
    initial,
  );

  // Ignore errors that belong to an earlier code.
  const sentAt = pending?.sentAt ?? 0;
  const latest = verify.at > resend.at ? verify : resend;
  const codeError = latest.at > sentAt ? latest.error : undefined;
  const alertAt = Math.max(
    login.error ? login.at : 0,
    verify.error ? verify.at : 0,
    resend.error ? resend.at : 0,
  );

  return (
    <AuthShell
      codeStep={pending !== null}
      lit={verifying ? CODE_LENGTH : code.length}
      alertAt={alertAt}
    >
      <AnimatePresence mode="wait" initial={false}>
        {pending ? (
          <motion.section key="code" className={styles.step} {...stepMotion}>
            <h1 className={styles.title}>Check your email</h1>
            <p className={styles.lead}>
              We sent a 6-digit code to <strong>{pending.email}</strong>. It
              expires in 10 minutes.
            </p>

            <form action={submitCode}>
              <CodeInput
                code={code}
                onChange={setCode}
                busy={verifying}
                invalid={Boolean(codeError)}
              />
              <ErrorMessage id="code-error" text={codeError} at={latest.at} />
              <button className={styles.primary} disabled={verifying}>
                {verifying ? "Checking code…" : "Sign in"}
              </button>
            </form>

            <div className={styles.secondaryRow}>
              <form action={submitResend}>
                <ResendButton
                  key={sentAt}
                  seconds={pending.resendIn}
                  busy={resending}
                />
              </form>
              <form action={cancelAction} onSubmit={() => setCode("")}>
                <button className={styles.link}>Start again</button>
              </form>
            </div>
          </motion.section>
        ) : (
          <motion.section
            key="password"
            className={styles.step}
            {...stepMotion}
          >
            <h1 className={styles.title}>Admin sign in</h1>
            <p className={styles.lead}>
              Enter your password and we&apos;ll email you a code.
            </p>

            <form action={submitLogin}>
              <label className={styles.label} htmlFor="email">
                Email
              </label>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="username"
                required
                maxLength={254}
                className={styles.input}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                aria-describedby={login.error ? "login-error" : undefined}
              />
              <PasswordInput
                describedBy={login.error ? "login-error" : undefined}
              />
              <ErrorMessage
                id="login-error"
                text={login.error}
                at={login.at}
              />
              <button className={styles.primary} disabled={loggingIn}>
                {loggingIn ? "Sending code…" : "Continue"}
              </button>
            </form>
          </motion.section>
        )}
      </AnimatePresence>
    </AuthShell>
  );
}
