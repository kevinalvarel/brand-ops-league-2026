import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

export function proxy(_request: NextRequest) {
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
    "/settings/:path*",
  ],
};
