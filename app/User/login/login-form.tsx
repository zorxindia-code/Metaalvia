"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import {
  ErrorMessage,
  type FormState,
  notify,
  PasswordInput,
} from "@/app/_ui/auth-fields";
import styles from "@/app/_ui/auth.module.css";
import { AuthShell } from "@/app/_ui/auth-shell";
import { signInAction } from "../actions";

export function LoginForm({ next }: { next: string }) {
  const [email, setEmail] = useState("");
  const [state, submit, busy] = useActionState(
    async (previous: FormState, formData: FormData) =>
      notify(await signInAction(previous, formData), "Signed in"),
    { at: 0 },
  );
  const describedBy = state.error ? "login-error" : undefined;

  return (
    <AuthShell alertAt={state.error ? state.at : 0}>
      <section className={styles.step}>
        <h1 className={styles.title}>Sign in</h1>
        <p className={styles.lead}>Sign in to order and to see your orders.</p>
        <form action={submit}>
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
          <PasswordInput describedBy={describedBy} />
          <ErrorMessage id="login-error" text={state.error} at={state.at} />
          <button className={styles.primary} disabled={busy}>
            {busy ? "Signing in…" : "Sign in"}
          </button>
        </form>
        <p className={styles.switch}>
          New here?{" "}
          <Link
            className={styles.link}
            href={{ pathname: "/User/signup", query: { next } }}
          >
            Create an account
          </Link>
        </p>
      </section>
    </AuthShell>
  );
}
