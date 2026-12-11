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
    return NextResponse.redirect(new URL("/admin", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/admin", "/admin/:path*"],
};
