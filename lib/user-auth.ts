import "server-only";
import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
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
  RESEND_WAIT_MS,
  type Result,
  secondsUntilResend,
  setCookie,
  SIGN_IN_BUSY,
  TOO_MANY_SIGN_INS,
} from "./auth-tools";
import { db } from "./db";
import { rememberDevice, takePasswordTurn } from "./known-device";
import { codeRecipient, sendSignupCode } from "./mail";
import { checkPassword, hashPassword, maySignIn } from "./password";
import { getVisitor, takeTurn } from "./rate-limit";
import { createUserSession } from "./user-session";

const SIGNUP_COOKIE = "mv_user_signup";
const HOUR = 60 * MINUTE;
const MAX_CODES_PER_VISITOR = 20;
// So one visitor can't use up the day for everybody.
const MAX_CODES_PER_VISITOR_DAY = 40;
// Mail services block an account that sends too much, and the admins' codes go
// through the same one. Gmail allows 500 a day.
const MAX_CODES_PER_DAY = 300;
const BUSY = fail("Too many sign-ups right now. Try again later.");

/** Stops anyone from using sign-up to send mail to lots of addresses. */
async function maySendCode() {
  const visitor = await getVisitor();
  if (
    visitor &&
    !(
      (await takeTurn(`signup:${visitor}`, MAX_CODES_PER_VISITOR, HOUR)) &&
      (await takeTurn(
        `signup-day:${visitor}`,
        MAX_CODES_PER_VISITOR_DAY,
        24 * HOUR,
      ))
    )
  ) {
    return false;
  }
  return takeTurn("signup", MAX_CODES_PER_DAY, 24 * HOUR);
}

const EMAIL_TAKEN = "This email already has an account. Sign in instead.";

/** Users sign in with a password. Their email was checked at sign-up. */
export async function signIn(email: string, password: string): Promise<Result> {
  const rejected = fail(
    "Email or password is incorrect. After 5 wrong tries, sign-in pauses for 15 minutes.",
  );

  if (!(await maySignIn())) return TOO_MANY_SIGN_INS;

  const user = await db.user.findUnique({ where: { email } });
  if (!user) {
    const checked = await checkPassword(password);
    return checked === null ? SIGN_IN_BUSY : rejected;
  }

  // Count the attempt before checking it, so parallel guesses can't slip past.
  const { allowed, clear } = await takePasswordTurn("user", user.id);
  const matches = await checkPassword(password, user.passwordHash);
  if (matches === null) return SIGN_IN_BUSY;
  if (!allowed || !matches) return rejected;

  await clear();
  await createUserSession(user);
  await rememberDevice("user", user.id);
  return { ok: true };
}

/** Sign-up step 1: hold the details and email a code. */
export async function startSignup(
  name: string,
  email: string,
  password: string,
): Promise<Result> {
  if (await db.user.findUnique({ where: { email } })) return fail(EMAIL_TAKEN);

  await db.userSignup.deleteMany({
    where: { createdAt: { lt: fromNow(-24 * 60 * MINUTE) } },
  });
  const recent = await db.userSignup.count({
    where: { email, createdAt: { gt: fromNow(-LIMIT_WINDOW_MS) } },
  });
  if (recent >= MAX_CHALLENGES) {
    return fail("Too many codes requested. Try again in 15 minutes.");
  }

  if (!(await maySendCode())) return BUSY;
  const passwordHash = await hashPassword(password);
  if (!passwordHash) return BUSY;

  const id = randomUUID();
  const token = newToken();
  const code = newCode();
  await db.userSignup.create({
    data: {
      id,
      name,
      email,
      passwordHash,
      tokenHash: hashToken(token),
      codeHash: hashCode(id, code),
      expiresAt: fromNow(CODE_MS),
    },
  });

  try {
    await sendSignupCode(email, code, CODE_MS / MINUTE);
  } catch (error) {
    console.error("Could not send the sign-up code:", error);
    await db.userSignup.delete({ where: { id } });
    return fail("We couldn't send your code. Try again in a moment.");
  }

  await setCookie(SIGNUP_COOKIE, token, CODE_MS);
  return { ok: true };
}

async function findSignup() {
  const token = (await cookies()).get(SIGNUP_COOKIE)?.value;
  if (!token) return null;
  await io(); // Expiry depends on the clock, so never prerender past here.
  return db.userSignup.findFirst({
    where: { tokenHash: hashToken(token), expiresAt: { gt: new Date() } },
  });
}

/** What the sign-up page needs to show the code step, or null for step 1. */
export async function getPendingSignup() {
  const signup = await findSignup();
  if (!signup) return null;
  return {
    email: maskEmail(codeRecipient(signup.email)),
    sentAt: signup.lastSentAt.getTime(),
    resendIn: secondsUntilResend(signup.lastSentAt),
  };
}

export type PendingSignup = NonNullable<
  Awaited<ReturnType<typeof getPendingSignup>>
>;

/** Sign-up step 2: check the code, create the user and sign them in. */
export async function finishSignup(code: string): Promise<Result> {
  const signup = await findSignup();
  if (!signup) return fail("This code has expired. Start again.");

  const allowed = await db.userSignup.updateMany({
    where: { id: signup.id, attempts: { lt: MAX_CODE_ATTEMPTS } },
    data: { attempts: { increment: 1 } },
  });
  if (allowed.count === 0) {
    return fail("Too many wrong codes. Start again to get a new one.");
  }

  // Read the hash after counting, in case a resend just replaced it.
  const latest = await db.userSignup.findUnique({ where: { id: signup.id } });
  if (!latest) return fail("This code was already used.");
  if (!codeMatches(latest.codeHash, signup.id, code)) {
    return fail("That code isn't right. Check the latest email and try again.");
  }

  let user;
  try {
    // The email is unique, so only one request can create the user.
    [user] = await db.$transaction([
      db.user.create({
        data: {
          email: signup.email,
          name: signup.name,
          passwordHash: signup.passwordHash,
        },
      }),
      db.userSignup.deleteMany({ where: { email: signup.email } }),
    ]);
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return fail(EMAIL_TAKEN);
    }
    throw error;
  }

  await createUserSession(user);
  await rememberDevice("user", user.id);
  (await cookies()).delete(SIGNUP_COOKIE);
  return { ok: true };
}

export async function resendSignupCode(): Promise<Result> {
  const signup = await findSignup();
  if (!signup) return fail("This sign-up has expired. Start again.");

  const code = newCode();
  const updated = await db.userSignup.updateMany({
    where: {
      id: signup.id,
      sendCount: { lt: MAX_SENDS },
      lastSentAt: { lte: fromNow(-RESEND_WAIT_MS) },
    },
    data: {
      codeHash: hashCode(signup.id, code),
      sendCount: { increment: 1 },
      lastSentAt: new Date(),
      expiresAt: fromNow(CODE_MS),
    },
  });
  if (updated.count === 0) {
    return fail(
      "You can't request another code right now. Wait a minute, or start again.",
    );
  }
  if (!(await maySendCode())) return BUSY;

  try {
    await sendSignupCode(signup.email, code, CODE_MS / MINUTE);
  } catch (error) {
    console.error("Could not resend the sign-up code:", error);
    // The one they already have keeps working.
    await db.userSignup.updateMany({
      where: { id: signup.id, codeHash: hashCode(signup.id, code) },
      data: { codeHash: signup.codeHash, expiresAt: signup.expiresAt },
    });
    return fail("We couldn't send your code. Try again in a minute.");
  }

  // The code's lifetime restarted, so the cookie's must too.
  const token = (await cookies()).get(SIGNUP_COOKIE)!.value;
  await setCookie(SIGNUP_COOKIE, token, CODE_MS);
  return { ok: true };
}

export async function cancelSignup() {
  (await cookies()).delete(SIGNUP_COOKIE);
}
