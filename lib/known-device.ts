import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import {
  authSecret,
  LIMIT_WINDOW_MS,
  MAX_PASSWORD_ATTEMPTS,
  newToken,
  setCookie,
} from "./auth-tools";
import { clearTurns, takeTurn } from "./rate-limit";

// Wrong passwords pause sign-in for an account. If that were one pause for
// everybody, a stranger could keep the owner out. So a browser that signed in
// before counts its own tries, and strangers share the count for new browsers.

type Kind = "admin" | "user";

const YEAR = 365 * 24 * 60 * 60_000;
const cookieName = (kind: Kind) => `mv_${kind}_device`;

const sign = (kind: Kind, personId: string, device: string) =>
  createHmac("sha256", authSecret())
    .update(`device:${kind}:${personId}:${device}`)
    .digest("base64url");

async function findDevice(kind: Kind, personId: string) {
  const cookie = (await cookies()).get(cookieName(kind))?.value ?? "";
  const [device, signature = ""] = cookie.split(".");
  const given = Buffer.from(signature);
  const expected = Buffer.from(sign(kind, personId, device));
  return given.length === expected.length && timingSafeEqual(given, expected)
    ? device
    : null;
}

/** Call only after they proved who they are. */
export async function rememberDevice(kind: Kind, personId: string) {
  if (await findDevice(kind, personId)) return;
  const device = newToken();
  await setCookie(
    cookieName(kind),
    `${device}.${sign(kind, personId, device)}`,
    YEAR,
  );
}

/** Counts a password try. `clear` starts over after the right password. */
export async function takePasswordTurn(kind: Kind, personId: string) {
  const device = (await findDevice(kind, personId)) ?? "new";
  const name = `login:${kind}:${personId}:${device}`;
  return {
    allowed: await takeTurn(name, MAX_PASSWORD_ATTEMPTS, LIMIT_WINDOW_MS),
    clear: () => clearTurns(name),
  };
}
