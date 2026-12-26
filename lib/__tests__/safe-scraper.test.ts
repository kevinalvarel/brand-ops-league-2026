import { describe, expect, it } from "vitest";

import { isForbiddenIp, isPathAllowedByRobotsTxt } from "../leads/scoring";

describe("Safe scraper SSRF & robots.txt guards", () => {
  it("blocks private, loopback, link-local, metadata, and reserved IPs", () => {
    expect(isForbiddenIp("127.0.0.1")).toBe(true);
    expect(isForbiddenIp("10.0.0.5")).toBe(true);
    expect(isForbiddenIp("172.16.10.2")).toBe(true);
    expect(isForbiddenIp("192.168.1.1")).toBe(true);
    expect(isForbiddenIp("169.254.169.254")).toBe(true);
    expect(isForbiddenIp("::1")).toBe(true);
    expect(isForbiddenIp("fe80::1")).toBe(true);
    expect(isForbiddenIp("fc00::1")).toBe(true);

    expect(isForbiddenIp("8.8.8.8")).toBe(false);
    expect(isForbiddenIp("104.21.40.10")).toBe(false);
  });

  it("enforces robots.txt Disallow and Allow rules cleanly", () => {
    const robots = [
      "User-agent: *",
      "Disallow: /admin",
      "Disallow: /private/",
      "Allow: /private/public-contact",
    ].join("\n");

    expect(isPathAllowedByRobotsTxt(robots, "/")).toBe(true);
    expect(isPathAllowedByRobotsTxt(robots, "/kontak")).toBe(true);
    expect(isPathAllowedByRobotsTxt(robots, "/admin/users")).toBe(false);
    expect(isPathAllowedByRobotsTxt(robots, "/private/secret")).toBe(false);
    expect(isPathAllowedByRobotsTxt(robots, "/private/public-contact")).toBe(
      true,
    );
  });
});

