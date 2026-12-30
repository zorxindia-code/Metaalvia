import "server-only";
import bcrypt from "bcryptjs";
import { LIMIT_WINDOW_MS, newToken } from "./auth-tools";
import { getVisitor, takeTurn } from "./rate-limit";

// Checking a password keeps the processor busy for a moment, on purpose. Too
// many at once would stop the whole site, so they go one at a time.

const MAX_WAITING = 10;
const MAX_SIGN_INS_PER_VISITOR = 30;

let waiting = 0;
let last: Promise<unknown> = Promise.resolve();

/** Runs `work` after the ones before it. Null when the line is too long. */
async function inLine<T>(work: () => Promise<T>): Promise<T | null> {
  if (waiting >= MAX_WAITING) return null;
  waiting++;
  const turn = last.then(work);
  last = turn.catch(() => {});
  try {
    return await turn;
  } finally {
    waiting--;
  }
}

/** Null when too many people are waiting. */
export const hashPassword = (password: string) =>
  inLine(() => bcrypt.hash(password, 12));

// Compared against when the email is unknown, so both cases take equally long.
let dummyHash: Promise<string> | undefined;

/** Without a hash it's never right. Null when too many people are waiting. */
export const checkPassword = (password: string, hash?: string) =>
  inLine(async () => {
    const matches = await bcrypt.compare(
      password,
      hash ?? (await (dummyHash ??= bcrypt.hash(newToken(), 12))),
    );
    return matches && hash !== undefined;
  });

/** Counts a sign-in try, right or wrong, on any account. */
export async function maySignIn() {
  const visitor = await getVisitor();
  return (
    !visitor ||
    takeTurn(`signin:${visitor}`, MAX_SIGN_INS_PER_VISITOR, LIMIT_WINDOW_MS)
  );
}
