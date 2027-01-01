import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

import { SESSION_COOKIE_NAME } from "@/lib/auth/constants";
import { resolveSafeNextPath } from "@/lib/auth/redirect";

export const PROTECTED_MATCHERS = [
  "/onboarding/:path*",
  "/dashboard/:path*",
  "/brand-hub/:path*",
  "/campaigns/:path*",
  "/studio/:path*",
  "/approvals/:path*",
  "/publisher/:path*",
  "/leads/:path*",
  "/inbox/:path*",
  "/analytics/:path*",
  "/settings/:path*",
];

export function proxy(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!token) {
    const loginUrl = new URL("/login", request.url);
    const nextPath = resolveSafeNextPath(
      `${request.nextUrl.pathname}${request.nextUrl.search}`,
      "/",
    );
    if (nextPath !== "/") {
      loginUrl.searchParams.set("next", nextPath);
    }
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/onboarding/:path*",
    "/dashboard/:path*",
    "/brand-hub/:path*",
    "/campaigns/:path*",
    "/studio/:path*",
    "/approvals/:path*",
    "/publisher/:path*",
    "/leads/:path*",
    "/inbox/:path*",
    "/analytics/:path*",
    "/settings/:path*",
  ],
};
