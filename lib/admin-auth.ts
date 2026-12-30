import "server-only";
import { randomUUID } from "node:crypto";
import { io } from "next/cache";
import { cookies } from "next/headers";
import {
  CODE_MS,
  codeMatches,
  fail,
  fromNow,
  hashCode,
  hashToken,
  LIMIT_WINDOW_MS,
  maskEmail,
  MAX_CHALLENGES,
  MAX_CODE_ATTEMPTS,
  MAX_SENDS,
  MINUTE,
  newCode,
  newToken,
  type Result,
  secondsUntilResend,
  RESEND_WAIT_MS,
  setCookie,
  SIGN_IN_BUSY,
  TOO_MANY_SIGN_INS,
} from "./auth-tools";
import { db } from "./db";
import { rememberDevice, takePasswordTurn } from "./known-device";
import { adminCodeRecipient, sendLoginCode } from "./mail";
import { checkPassword, maySignIn } from "./password";
import { createSession } from "./session";

const CHALLENGE_COOKIE = "mv_admin_challenge";

/** Step 1: check the password, then email a code. */
export async function startLogin(
  email: string,
  password: string,
): Promise<Result> {
  // One message for every failure, so it never reveals which emails exist.
  const rejected = fail(
    "Email or password is incorrect. After 5 wrong tries, sign-in pauses for 15 minutes.",
  );

  if (!(await maySignIn())) return TOO_MANY_SIGN_INS;

  const admin = await db.adminUser.findUnique({ where: { email } });
  if (!admin) {
    const checked = await checkPassword(password);
    return checked === null ? SIGN_IN_BUSY : rejected;
  }

  // Count the attempt before checking it, so parallel guesses can't slip past.
  const { allowed, clear } = await takePasswordTurn("admin", admin.id);
  const matches = await checkPassword(password, admin.passwordHash);
  if (matches === null) return SIGN_IN_BUSY;
  if (!allowed || !matches) return rejected;

  await clear();

  await db.loginChallenge.deleteMany({
    where: { adminId: admin.id, createdAt: { lt: fromNow(-24 * 60 * MINUTE) } },
  });
  const recent = await db.loginChallenge.count({
    where: { adminId: admin.id, createdAt: { gt: fromNow(-LIMIT_WINDOW_MS) } },
  });
  if (recent >= MAX_CHALLENGES) {
    return fail("Too many codes requested. Try again in 15 minutes.");
  }

  const id = randomUUID();
  const token = newToken();
  const code = newCode();
  await db.loginChallenge.create({
    data: {
      id,
      adminId: admin.id,
      tokenHash: hashToken(token),
      codeHash: hashCode(id, code),
      expiresAt: fromNow(CODE_MS),
    },
  });

  try {
    await sendLoginCode(admin.email, code, CODE_MS / MINUTE);
  } catch (error) {
    console.error("Could not send the sign-in code:", error);
    await db.loginChallenge.delete({ where: { id } });
    return fail("We couldn't send your code. Try again in a moment.");
  }

  await setCookie(CHALLENGE_COOKIE, token, CODE_MS);
  return { ok: true };
}

async function findChallenge() {
  const token = (await cookies()).get(CHALLENGE_COOKIE)?.value;
  if (!token) return null;
  await io(); // Expiry depends on the clock, so never prerender past here.
  return db.loginChallenge.findFirst({
    where: {
      tokenHash: hashToken(token),
      consumedAt: null,
      expiresAt: { gt: new Date() },
    },
    include: { admin: true },
  });
}

/** What the login page needs to show the code step, or null for step 1. */
export async function getPendingLogin() {
  const challenge = await findChallenge();
  if (!challenge) return null;
  return {
    email: maskEmail(adminCodeRecipient(challenge.admin.email)),
    sentAt: challenge.lastSentAt.getTime(),
    resendIn: secondsUntilResend(challenge.lastSentAt),
  };
}

export type PendingLogin = NonNullable<
  Awaited<ReturnType<typeof getPendingLogin>>
>;

/** Step 2: check the emailed code, then start a session. */
export async function finishLogin(code: string): Promise<Result> {
  const challenge = await findChallenge();
  if (!challenge) return fail("This code has expired. Start again.");

  const allowed = await db.loginChallenge.updateMany({
    where: { id: challenge.id, attempts: { lt: MAX_CODE_ATTEMPTS } },
    data: { attempts: { increment: 1 } },
  });
  if (allowed.count === 0) {
    return fail("Too many wrong codes. Start again to get a new one.");
  }

  // Read the hash after counting, in case a resend just replaced it.
  const { codeHash } = await db.loginChallenge.findUniqueOrThrow({
    where: { id: challenge.id },
  });
  if (!codeMatches(codeHash, challenge.id, code)) {
    return fail("That code isn't right. Check the latest email and try again.");
  }

  // Only one request can consume a code.
  const consumed = await db.loginChallenge.updateMany({
    where: { id: challenge.id, consumedAt: null },
    data: { consumedAt: new Date() },
  });
  if (consumed.count === 0) return fail("This code was already used.");

  await createSession(challenge.admin);
  await rememberDevice("admin", challenge.adminId);
  (await cookies()).delete(CHALLENGE_COOKIE);
  return { ok: true };
}

export async function resendCode(): Promise<Result> {
  const challenge = await findChallenge();
  if (!challenge) return fail("This sign-in has expired. Start again.");

  const code = newCode();
  const updated = await db.loginChallenge.updateMany({
    where: {
      id: challenge.id,
      sendCount: { lt: MAX_SENDS },
      lastSentAt: { lte: fromNow(-RESEND_WAIT_MS) },
    },
    data: {
      codeHash: hashCode(challenge.id, code),
      sendCount: { increment: 1 },
      lastSentAt: new Date(),
      expiresAt: fromNow(CODE_MS),
    },
  });
  if (updated.count === 0) {
    return fail("You can't request another code right now. Wait a minute, or start again.");
  }

  try {
    await sendLoginCode(challenge.admin.email, code, CODE_MS / MINUTE);
  } catch (error) {
    console.error("Could not resend the sign-in code:", error);
    // The one they already have keeps working.
    await db.loginChallenge.updateMany({
      where: { id: challenge.id, codeHash: hashCode(challenge.id, code) },
      data: { codeHash: challenge.codeHash, expiresAt: challenge.expiresAt },
    });
    return fail("We couldn't send your code. Try again in a minute.");
  }

  // The code's lifetime restarted, so the cookie's must too.
  const token = (await cookies()).get(CHALLENGE_COOKIE)!.value;
  await setCookie(CHALLENGE_COOKIE, token, CODE_MS);
  return { ok: true };
}

export async function cancelLogin() {
  (await cookies()).delete(CHALLENGE_COOKIE);
}
