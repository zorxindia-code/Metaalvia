"use server";

import { redirect } from "next/navigation";
import { clean } from "@/lib/text";
import type { FormState } from "@/app/_ui/auth-fields";
import type { Result } from "@/lib/auth-tools";
import {
  cancelSignup,
  finishSignup,
  resendSignupCode,
  signIn,
  startSignup,
} from "@/lib/user-auth";
import { endUserSession } from "@/lib/user-session";

const failed = (error: string): FormState => ({ error, at: Date.now() });
const toState = (result: Result): FormState => ({
  error: result.ok ? undefined : result.error,
  at: Date.now(),
});

const readEmail = (formData: FormData) =>
  clean(formData.get("email")).trim().toLowerCase();

// Setting the session cookie re-renders the page, which then redirects.
export async function signInAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const email = readEmail(formData);
  const password = clean(formData.get("password"));
  if (!email || !password || email.length > 254 || password.length > 200) {
    return failed("Enter your email and password.");
  }
  return toState(await signIn(email, password));
}

export async function signUpAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const name = clean(formData.get("name")).trim();
  const email = readEmail(formData);
  const password = clean(formData.get("password"));
  if (!name || name.length > 100) return failed("Enter your name.");
  if (email.length > 254 || !/^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/.test(email)) {
    return failed("Enter a valid email address.");
  }
  if (password.length < 8) {
    return failed("Choose a password with 8 characters or more.");
  }
  // bcrypt ignores everything after 72 bytes.
  if (Buffer.byteLength(password) > 72) {
    return failed("Choose a shorter password.");
  }
  return toState(await startSignup(name, email, password));
}

export async function verifySignupAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const code = clean(formData.get("code")).replace(/\D/g, "");
  if (!/^\d{6}$/.test(code)) {
    return failed("Enter the 6-digit code from your email.");
  }
  return toState(await finishSignup(code));
}

export async function resendSignupAction(): Promise<FormState> {
  return toState(await resendSignupCode());
}

export async function cancelSignupAction() {
  await cancelSignup();
  redirect("/User/signup");
}

export async function signOutAction() {
  await endUserSession();
}
