import "server-only";
import { Prisma } from "@prisma/client";
import { connection } from "next/server";
import { getCurrentAdmin } from "./session";
import { getCurrentUser } from "./user-session";

/** An error whose message is safe to show to the user. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

/**
 * Browsers send our cookies with every request to us, whichever page made it, so
 * changes must come from our own pages.
 */
function isFromOurPages(request: Request) {
  if (request.method === "GET") return true;
  const site = request.headers.get("sec-fetch-site");
  if (site) return site === "same-origin" || site === "none";
  // Older browsers, and pages without https.
  const origin = request.headers.get("origin");
  if (!origin) return true;
  const host =
    request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  return URL.canParse(origin) && new URL(origin).host === host;
}

/** Two changes that got in each other's way. Nothing was saved. */
const isClash = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError &&
  // A row that's gone, one still in use, a deadlock, or too long a wait.
  (["P2025", "P2003", "P2034", "P2028"].includes(error.code) ||
    /40P01/.test(JSON.stringify(error.meta) ?? ""));

/** Builds middleware that runs a route only for the person `find` returns. */
function guard<Person>(find: () => Promise<Person | null>, message: string) {
  return <Context>(
      handler: (
        request: Request,
        context: Context,
        person: Person,
      ) => Promise<Response>,
    ) =>
    async (request: Request, context: Context): Promise<Response> => {
      // Never answer at build time. Outside the try, so Next.js sees it stop here.
      await connection();
      try {
        if (!isFromOurPages(request)) {
          throw new ApiError(403, "This request came from another website.");
        }
        const person = await find();
        if (!person) throw new ApiError(401, message);
        return await handler(request, context, person);
      } catch (error) {
        if (error instanceof ApiError) {
          return Response.json(
            { error: error.message },
            { status: error.status },
          );
        }
        console.error(error);
        if (isClash(error)) {
          return Response.json(
            { error: "Someone else just changed this. Try again." },
            { status: 409 },
          );
        }
        return Response.json(
          { error: "Something went wrong. Try again." },
          { status: 500 },
        );
      }
    };
}

/**
 * Middleware for admin-only API routes. The handler runs only when the session
 * and its JWT are valid; otherwise the caller gets a 401.
 *
 *   export const POST = verifyToken(async (request, context, admin) => { ... });
 */
export const verifyToken = guard(
  getCurrentAdmin,
  "Sign in as an admin to do this.",
);

/** The same check for signed-in users (customers). */
export const verifyUser = guard(getCurrentUser, "Sign in to do this.");
