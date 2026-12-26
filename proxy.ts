import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const SESSION_COOKIE_NAME = "brandops_session";

const PROTECTED_PREFIXES = [
  "/dashboard",
  "/brand-hub",
  "/campaigns",
  "/studio",
  "/approvals",
  "/publisher",
  "/leads",
  "/inbox",
  "/analytics",
];

// Optimistic check only. Authoritative session and ownership checks run
// in the server DAL (lib/auth/session.ts) and inside every Route Handler.
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const requiresAuth = PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );

  if (!requiresAuth) {
    return NextResponse.next();
  }

  const sessionCookie = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!sessionCookie) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/brand-hub/:path*",
    "/campaigns/:path*",
    "/studio/:path*",
    "/approvals/:path*",
    "/publisher/:path*",
    "/leads/:path*",
    "/inbox/:path*",
    "/analytics/:path*",
  ],
};

