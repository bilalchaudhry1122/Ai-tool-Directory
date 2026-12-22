import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { SESSION_COOKIE } from "@/lib/admin-session";

// Optimistic gate only: the API verifies the token on every call (401 -> /admin/login).
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const hasSession = request.cookies.has(SESSION_COOKIE);
  const onLogin = pathname === "/admin/login";

  if (!hasSession && !onLogin) {
    return NextResponse.redirect(new URL("/admin/login", request.url));
  }
  if (hasSession && onLogin) {
    // The API refused the token (expired or signed out elsewhere): drop the stale cookie and show the
    // sign-in form. Sending it back to /admin would bounce between the two pages forever.
    if (request.nextUrl.searchParams.has("expired")) {
      const res = NextResponse.next();
      res.cookies.delete(SESSION_COOKIE);
      return res;
    }
    return NextResponse.redirect(new URL("/admin", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/admin", "/admin/:path*"],
};
