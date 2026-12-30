import "server-only";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { hashToken, setCookie } from "./auth-tools";
import { db } from "./db";
import { issueSession, isValidToken } from "./session-token";

const SESSION_COOKIE = "mv_user_session";
const SESSION_MS = 7 * 24 * 60 * 60_000;
const AUDIENCE = "metaalvia-user";

export type CurrentUser = { id: string; name: string; email: string };

/** Saves a JWT and the user's details, and gives the browser the session ID. */
export async function createUserSession(user: CurrentUser) {
  const { sessionId, ...session } = await issueSession(
    user,
    AUDIENCE,
    SESSION_MS,
  );
  await db.userSession.deleteMany({ where: { expiresAt: { lt: new Date() } } });
  await db.userSession.create({
    data: {
      ...session,
      userId: user.id,
      userName: user.name,
      userEmail: user.email,
    },
  });
  await setCookie(SESSION_COOKIE, sessionId, SESSION_MS);
}

/** The signed-in user, or null. */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  const sessionId = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!sessionId) return null;
  await io(); // Expiry depends on the clock, so never prerender past here.

  const session = await db.userSession.findUnique({
    where: { sessionIdHash: hashToken(sessionId) },
  });
  if (!session || session.expiresAt <= new Date()) return null;
  if (!(await isValidToken(session.token, AUDIENCE, session.userId))) {
    return null;
  }
  return {
    id: session.userId,
    name: session.userName,
    email: session.userEmail,
  };
}

export async function endUserSession() {
  const store = await cookies();
  const sessionId = store.get(SESSION_COOKIE)?.value;
  if (sessionId) {
    await db.userSession.deleteMany({
      where: { sessionIdHash: hashToken(sessionId) },
    });
  }
  store.delete(SESSION_COOKIE);
}
