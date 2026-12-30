"use server";

import { redirect } from "next/navigation";
import { clean } from "@/lib/text";
import {
  cancelLogin,
  finishLogin,
  resendCode,
  startLogin,
} from "@/lib/admin-auth";
import type { FormState } from "@/app/_ui/auth-fields";
import { endSession } from "@/lib/session";

export async function loginAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const email = clean(formData.get("email")).trim().toLowerCase();
  const password = clean(formData.get("password"));
  if (!email || !password || email.length > 254 || password.length > 200) {
    return { error: "Enter your email and password.", at: Date.now() };
  }
  const result = await startLogin(email, password);
  return { error: result.ok ? undefined : result.error, at: Date.now() };
}

export async function verifyAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const code = clean(formData.get("code")).replace(/\D/g, "");
  if (!/^\d{6}$/.test(code)) {
    return { error: "Enter the 6-digit code from your email.", at: Date.now() };
  }
  const result = await finishLogin(code);
  // Setting the session cookie re-renders the login page, which redirects.
  return { error: result.ok ? undefined : result.error, at: Date.now() };
}

export async function resendAction(): Promise<FormState> {
  const result = await resendCode();
  return { error: result.ok ? undefined : result.error, at: Date.now() };
}

export async function cancelAction() {
  await cancelLogin();
  redirect("/Admin/login");
}

export async function logoutAction() {
  // Deleting the session cookie re-renders the admin page, which redirects.
  await endSession();
}
