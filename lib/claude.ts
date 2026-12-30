import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { takeTurn } from "./rate-limit";
import type { Admin } from "./session";
import { ApiError } from "./verify-token";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
// Every request costs money, so a mistake can't run up a large bill.
const MAX_REQUESTS_PER_HOUR = 60;

/** Sent with every request. If the model declines, another one answers. */
export const CLAUDE = {
  model: "claude-opus-5-6",
  max_tokens: 16_000,
  betas: ["server-side-fallback-2026-07-01" as const],
  fallbacks: "default" as const,
};

/** Whether .env has a way to sign in to Claude. Without one there's no AI. */
export const hasClaude = () =>
  Object.entries(process.env).some(
    ([name, value]) =>
      /^ANTHROPIC_(API_KEY(_\d+)?|AUTH_TOKEN|PROFILE)$/.test(name) && value?.trim(),
  );

type Account = {
  /** The name of its setting, for the log. Never the key itself. */
  name: string;
  client: Anthropic;
  /** Used last until then, because its key hit a limit. */
  restsUntil: number;
};

let accounts: Account[] | undefined;

/**
 * One for each key in .env: ANTHROPIC_API_KEY, ANTHROPIC_API_KEY_2, and so on.
 * Without any, the SDK uses the sign-in that .env names.
 */
function getAccounts() {
  if (accounts) return accounts;
  const keys = Object.entries(process.env)
    .map(([name, value]) => ({
      name,
      apiKey: value?.trim(),
      order: Number(/^ANTHROPIC_API_KEY(?:_(\d+))?$/.exec(name)?.[1] ?? 1),
    }))
    .filter(({ name, apiKey }) => apiKey && /^ANTHROPIC_API_KEY(_\d+)?$/.test(name))
    .sort((a, b) => a.order - b.order);
  // With another key to go to, waiting to try the same one again is slower.
  const options = { timeout: 2 * MINUTE, maxRetries: keys.length > 1 ? 0 : 1 };
  accounts =
    keys.length > 0
      ? keys.map(({ name, apiKey }) => ({
          name,
          client: new Anthropic({ ...options, apiKey }),
          restsUntil: 0,
        }))
      : [{ name: "sign-in", client: new Anthropic(options), restsUntil: 0 }];
  return accounts;
}

type Problem = "busy" | "used up" | "key" | "down" | "other";

function getProblem(error: unknown): Problem {
  // No key and no sign-in at all.
  if (!(error instanceof Anthropic.APIError)) {
    return error instanceof Error &&
      /authentication|api.?key|credential/i.test(error.message)
      ? "key"
      : "other";
  }
  if (error instanceof Anthropic.RateLimitError) {
    // The monthly limit doesn't say when to come back.
    return error.errorCode === "enforced_spend_limit_reached" ||
      !error.headers?.get("retry-after")
      ? "used up"
      : "busy";
  }
  if (
    error.status === 402 ||
    (error.status === 400 && /credit balance|usage limits/i.test(error.message))
  ) {
    return "used up";
  }
  if (error.status === 401 || error.status === 403) return "key";
  // A timeout already took two minutes, so it isn't tried again.
  if (error instanceof Anthropic.APIConnectionTimeoutError) return "other";
  if (error instanceof Anthropic.APIConnectionError || error.status! >= 500) {
    return "down";
  }
  return "other";
}

function getRest(problem: Problem, error: unknown) {
  if (problem === "used up" || problem === "key") return HOUR;
  if (problem !== "busy") return 0;
  const seconds = Number((error as Anthropic.APIError).headers?.get("retry-after"));
  return seconds > 0 ? Math.min(seconds * 1000, HOUR) : MINUTE;
}

const MESSAGES: Record<Problem, [status: number, message: string]> = {
  busy: [503, "The assistant is busy. Try again in a minute."],
  "used up": [
    503,
    "The Claude account has no credit left, or reached its monthly limit.",
  ],
  key: [
    503,
    "The assistant isn't set up yet. Check ANTHROPIC_API_KEY in .env.",
  ],
  down: [502, "The assistant couldn't answer. Try again."],
  other: [502, "The assistant couldn't answer. Try again."],
};
/** With several keys, the problem that says most about what to do. */
const TELL_FIRST: Problem[] = ["busy", "used up", "down", "key", "other"];

/**
 * Runs `ask` with a client, and turns failures into messages for the admin. When
 * a key reaches its limit, `ask` starts over with the next one, so it must not
 * change any data.
 */
export async function withClaude<T>(
  admin: Admin,
  ask: (client: Anthropic) => Promise<T>,
) {
  if (!(await takeTurn(`assistant:${admin.id}`, MAX_REQUESTS_PER_HOUR, HOUR))) {
    throw new ApiError(429, "That's a lot of questions. Try again in an hour.");
  }
  const now = Date.now();
  const rest = ({ restsUntil }: Account) => Math.max(0, restsUntil - now);
  // Resting ones come last, not never: someone may have just added credit.
  const order = [...getAccounts()].sort((a, b) => rest(a) - rest(b));

  const problems: Problem[] = [];
  for (const account of order) {
    try {
      const result = await ask(account.client);
      account.restsUntil = 0;
      return result;
    } catch (error) {
      if (error instanceof ApiError) throw error;
      const problem = getProblem(error);
      console.error(`Claude request failed with ${account.name} (${problem}):`, error);
      account.restsUntil = Date.now() + getRest(problem, error);
      problems.push(problem);
      // Another key would fail the same way.
      if (problem === "other") break;
    }
  }
  const [status, message] =
    MESSAGES[TELL_FIRST.find((problem) => problems.includes(problem))!];
  throw new ApiError(status, message);
}
