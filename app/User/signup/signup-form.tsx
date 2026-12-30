"use client";

import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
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
import styles from "@/app/_ui/auth.module.css";
import { AuthShell } from "@/app/_ui/auth-shell";
import type { PendingSignup } from "@/lib/user-auth";
import {
  cancelSignupAction,
  resendSignupAction,
  signUpAction,
  verifySignupAction,
} from "../actions";

const initial: FormState = { at: 0 };

/** `pending` comes from the server: set once a code has been sent. */
export function SignupForm({
  next,
  pending,
}: {
  next: string;
  pending: PendingSignup | null;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");

  const [signup, submitSignup, signingUp] = useActionState(
    async (previous: FormState, formData: FormData) =>
      notify(
        await signUpAction(previous, formData),
        "Code sent. Check your email.",
      ),
    initial,
  );
  const [verify, submitCode, verifying] = useActionState(
    async (previous: FormState, formData: FormData) => {
      const result = await verifySignupAction(previous, formData);
      setCode("");
      return notify(result, "Account created");
    },
    initial,
  );
  const [resend, submitResend, resending] = useActionState(
    async () =>
      notify(await resendSignupAction(), "New code sent. Check your email."),
    initial,
  );

  // Ignore errors that belong to an earlier code.
  const sentAt = pending?.sentAt ?? 0;
  const latest = verify.at > resend.at ? verify : resend;
  const codeError = latest.at > sentAt ? latest.error : undefined;
  const alertAt = Math.max(
    ...[signup, verify, resend].map((state) => (state.error ? state.at : 0)),
  );
  const describedBy = signup.error ? "signup-error" : undefined;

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
                {verifying ? "Checking code…" : "Create account"}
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
              <form action={cancelSignupAction} onSubmit={() => setCode("")}>
                <button className={styles.link}>Start again</button>
              </form>
            </div>
          </motion.section>
        ) : (
          <motion.section key="details" className={styles.step} {...stepMotion}>
            <h1 className={styles.title}>Create account</h1>
            <p className={styles.lead}>
              We&apos;ll email you a code to check your address.
            </p>
            <form action={submitSignup}>
              <label className={styles.label} htmlFor="name">
                Name
              </label>
              <input
                id="name"
                name="name"
                autoComplete="name"
                required
                maxLength={100}
                className={styles.input}
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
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
                aria-describedby={describedBy}
              />
              <PasswordInput isNew describedBy={describedBy} />
              <ErrorMessage
                id="signup-error"
                text={signup.error}
                at={signup.at}
              />
              <button className={styles.primary} disabled={signingUp}>
                {signingUp ? "Sending code…" : "Continue"}
              </button>
            </form>
            <p className={styles.switch}>
              Have an account?{" "}
              <Link
                className={styles.link}
                href={{ pathname: "/User/login", query: { next } }}
              >
                Sign in
              </Link>
            </p>
          </motion.section>
        )}
      </AnimatePresence>
    </AuthShell>
  );
}
