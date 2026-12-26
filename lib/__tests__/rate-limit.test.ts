import { beforeEach, describe, expect, it } from "vitest";

import {
  checkGuestQuota,
  checkMemoryRateLimit,
  resetInMemoryRateLimitStore,
} from "../rate-limit";

describe("Rate limiter & guest quota", () => {
  beforeEach(() => {
    resetInMemoryRateLimitStore();
  });

  it("allows requests within window and blocks above limit", () => {
    const key = "auth:login:1.2.3.4";
    const t0 = 1_700_000_000_000;

    expect(
      checkMemoryRateLimit({ key, limit: 2, windowMs: 60_000 }, t0).allowed,
    ).toBe(true);
    expect(
      checkMemoryRateLimit({ key, limit: 2, windowMs: 60_000 }, t0 + 1000)
        .allowed,
    ).toBe(true);

    const blocked = checkMemoryRateLimit(
      { key, limit: 2, windowMs: 60_000 },
      t0 + 2000,
    );
    expect(blocked.allowed).toBe(false);
    expect(blocked.remaining).toBe(0);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);

    // Sliding window expires after 60s
    const afterWindow = checkMemoryRateLimit(
      { key, limit: 2, windowMs: 60_000 },
      t0 + 61_000,
    );
    expect(afterWindow.allowed).toBe(true);
  });

  it("enforces guest daily quota per action", async () => {
    const sessionId = "guest-session-test";
    for (let i = 0; i < 10; i++) {
      const res = await checkGuestQuota(sessionId, "scrape");
      expect(res.allowed).toBe(true);
    }
    const exceeded = await checkGuestQuota(sessionId, "scrape");
    expect(exceeded.allowed).toBe(false);
  });
});

