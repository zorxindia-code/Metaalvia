import "server-only";
import { randomUUID } from "node:crypto";
import { jwtVerify, SignJWT } from "jose";
import { fromNow, hashToken, newToken } from "./auth-tools";

const ISSUER = "metaalvia";

function jwtKey() {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("JWT_SECRET must be set to at least 32 characters.");
  }
  return new TextEncoder().encode(secret);
}

/** Makes a JWT and the session ID that stands for it in the browser. */
export async function issueSession(
  person: { id: string; name: string; email: string },
  /** Keeps a user's token from ever counting as an admin's. */
  audience: string,
  lifetimeMs: number,
) {
  const id = randomUUID();
  const sessionId = newToken();
  const expiresAt = fromNow(lifetimeMs);
  const token = await new SignJWT({ name: person.name, email: person.email })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(person.id)
    .setJti(id)
    .setIssuer(ISSUER)
    .setAudience(audience)
    .setIssuedAt()
    .setExpirationTime(expiresAt)
    .sign(jwtKey());
  return { id, sessionId, sessionIdHash: hashToken(sessionId), token, expiresAt };
}

/** False if it expired, was tampered with, or was signed with an old secret. */
export async function isValidToken(
  token: string,
  audience: string,
  subject: string,
) {
  const key = jwtKey();
  try {
    await jwtVerify(token, key, {
      algorithms: ["HS256"],
      issuer: ISSUER,
      audience,
      subject,
    });
    return true;
  } catch {
    return false;
  }
}
