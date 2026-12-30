import "server-only";
import {
  createHash,
  createHmac,
  randomBytes,
  randomInt,
  timingSafeEqual,
} from "node:crypto";
import { cookies } from "next/headers";

// Shared by the admin login and the user login.

export const MINUTE = 60_000;
export const CODE_MS = 10 * MINUTE;
export const LIMIT_WINDOW_MS = 15 * MINUTE;
export const RESEND_WAIT_MS = MINUTE;

export const MAX_PASSWORD_ATTEMPTS = 5;
export const MAX_CODE_ATTEMPTS = 5;
export const MAX_SENDS = 5;
export const MAX_CHALLENGES = 5;

export type Result = { ok: true } | { ok: false; error: string };

export const fail = (error: string): Result => ({ ok: false, error });
export const TOO_MANY_SIGN_INS = fail(
  "Too many sign-in tries. Try again in 15 minutes.",
);
export const SIGN_IN_BUSY = fail(
  "Lots of people are signing in right now. Try again in a moment.",
);
export const fromNow = (ms: number) => new Date(Date.now() + ms);

export const hashToken = (token: string) =>
  createHash("sha256").update(token).digest("hex");
export const newToken = () => randomBytes(32).toString("base64url");
export const newCode = () =>
  randomInt(0, 1_000_000).toString().padStart(6, "0");

export function authSecret() {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("AUTH_SECRET must be set to at least 32 characters.");
  }
  return secret;
}

/** `id` ties the hash to one challenge, so a code works nowhere else. */
export const hashCode = (id: string, code: string) =>
  createHmac("sha256", authSecret()).update(`${id}:${code}`).digest("hex");

export const codeMatches = (codeHash: string, id: string, code: string) =>
  timingSafeEqual(
    Buffer.from(codeHash, "hex"),
    Buffer.from(hashCode(id, code), "hex"),
  );

export const secondsUntilResend = (lastSentAt: Date) =>
  Math.max(
    0,
    Math.ceil((lastSentAt.getTime() + RESEND_WAIT_MS - Date.now()) / 1000),
  );

export async function setCookie(name: string, value: string, maxAgeMs: number) {
  (await cookies()).set(name, value, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: Math.floor(maxAgeMs / 1000),
  });
}

export function maskEmail(email: string) {
  const [local, domain] = email.split("@");
  return `${local.slice(0, 1)}•••@${domain}`;
}
