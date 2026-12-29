import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE } from "@/lib/admin-cookie";

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // The NUL character is never in a real address, and Postgres rejects it.
  if (/%00/.test(request.url)) {
    return NextResponse.json(
      { error: "That address isn't valid." },
      { status: 400 },
    );
  }

  // The folders are "Admin" and "User", so /admin would be a 404. Fix the case.
  for (const folder of ["/Admin", "/User"]) {
    const start = pathname.slice(0, folder.length);
    const end = pathname.slice(folder.length);
    if (
      start !== folder &&
      start.toLowerCase() === folder.toLowerCase() &&
      (end === "" || end.startsWith("/"))
    ) {
      const url = request.nextUrl.clone();
      url.pathname = folder + end;
      return NextResponse.redirect(url);
    }
  }

  // A quick redirect only. Pages still verify the session with getCurrentAdmin().
  if (
    /^\/Admin(\/|$)/.test(pathname) &&
    pathname !== "/Admin/login" &&
    !request.cookies.has(SESSION_COOKIE)
  ) {
    return NextResponse.redirect(new URL("/Admin/login", request.url));
  }
}

export const config = {
  matcher: ["/((?!_next/|favicon.ico).*)"],
};
