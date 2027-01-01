import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";

import { SESSION_COOKIE_NAME } from "../auth/constants";
import { resolveSafeNextPath } from "../auth/redirect";
import { config, PROTECTED_MATCHERS, proxy } from "../../proxy";

describe("resolveSafeNextPath", () => {
  it("allows safe internal paths with query and hash", () => {
    expect(resolveSafeNextPath("/studio?campaignId=abc#top")).toBe(
      "/studio?campaignId=abc#top",
    );
    expect(resolveSafeNextPath("/onboarding")).toBe("/onboarding");
  });

  it("blocks open redirects, backslashes, and auth-page loops", () => {
    expect(resolveSafeNextPath("//evil.example.com/phish")).toBe("/dashboard");
    expect(resolveSafeNextPath("/\\evil.example.com")).toBe("/dashboard");
    expect(resolveSafeNextPath("https://evil.example.com")).toBe("/dashboard");
    expect(resolveSafeNextPath("/login?next=/dashboard")).toBe("/dashboard");
    expect(resolveSafeNextPath("/register")).toBe("/dashboard");
    expect(resolveSafeNextPath(null)).toBe("/dashboard");
  });
});

describe("Next.js 16 proxy middleware", () => {
  it("redirects unauthenticated requests to /login preserving next target", () => {
    const request = new NextRequest(
      "http://localhost:3000/inbox/urgent?filter=escalation",
    );
    const response = proxy(request);

    expect(response.status).toBe(307);
    const location = response.headers.get("location");
    expect(location).toBeTruthy();

    const redirectUrl = new URL(location!);
    expect(redirectUrl.pathname).toBe("/login");
    expect(redirectUrl.searchParams.get("next")).toBe(
      "/inbox/urgent?filter=escalation",
    );
  });

  it("passes requests through when session cookie is present", () => {
    const request = new NextRequest("http://localhost:3000/dashboard", {
      headers: {
        cookie: `${SESSION_COOKIE_NAME}=sample-session-token`,
      },
    });
    const response = proxy(request);

    expect(response.status).toBe(200);
    expect(response.headers.get("x-middleware-next")).toBe("1");
    expect(response.headers.get("location")).toBeNull();
  });

  it("keeps matcher synchronized with protected workspace prefixes", () => {
    expect(config.matcher).toEqual([...PROTECTED_MATCHERS]);
    expect(config.matcher).toContain("/onboarding/:path*");
    expect(config.matcher).toContain("/dashboard/:path*");
  });
});

