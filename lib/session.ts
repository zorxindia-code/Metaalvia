import "server-only";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE } from "./admin-cookie";
import { hashToken, setCookie } from "./auth-tools";
import { db } from "./db";
import { issueSession, isValidToken } from "./session-token";

const SESSION_MS = 8 * 60 * 60_000;
const AUDIENCE = "metaalvia-admin";

export type Admin = { id: string; name: string; email: string };

/** Saves a JWT and the admin's details, and gives the browser the session ID. */
export async function createSession(admin: Admin) {
  const { sessionId, ...session } = await issueSession(
    admin,
    AUDIENCE,
    SESSION_MS,
  );

  await db.adminSession.deleteMany({ where: { expiresAt: { lt: new Date() } } });
  await db.adminSession.create({
    data: {
      ...session,
      adminId: admin.id,
      adminName: admin.name,
      adminEmail: admin.email,
    },
  });

  await setCookie(SESSION_COOKIE, sessionId, SESSION_MS);
}

/** The signed-in admin, or null. Call this in every admin page and action. */
export async function getCurrentAdmin(): Promise<Admin | null> {
  const sessionId = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!sessionId) return null;
  await io(); // Expiry depends on the clock, so never prerender past here.

  const session = await db.adminSession.findUnique({
    where: { sessionIdHash: hashToken(sessionId) },
  });
  if (!session || session.expiresAt <= new Date()) return null;

  if (!(await isValidToken(session.token, AUDIENCE, session.adminId))) {
    return null;
  }
  return {
    id: session.adminId,
    name: session.adminName,
    email: session.adminEmail,
  };
}

/** For pages: the signed-in admin, or a redirect to the login page. */
export async function requireAdmin(): Promise<Admin> {
  return (await getCurrentAdmin()) ?? redirect("/Admin/login");
}

export async function endSession() {
  const store = await cookies();
  const sessionId = store.get(SESSION_COOKIE)?.value;
  if (sessionId) {
    await db.adminSession.deleteMany({
      where: { sessionIdHash: hashToken(sessionId) },
    });
  }
  store.delete(SESSION_COOKIE);
}
