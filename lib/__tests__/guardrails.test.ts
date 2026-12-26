import { describe, expect, it } from "vitest";

import {
  computeMediaJobProgress,
  evaluateClaimLock,
  evaluateCrisisLock,
  evaluateOptOutLock,
  evaluatePublishRetryPolicy,
  evaluateWhatsappReplyPolicy,
} from "../guardrails/policy";

describe("Server-side guardrail policy engine", () => {
  it("enforces Crisis Lock, Claim Lock, and Opt-out Lock", () => {
    expect(evaluateCrisisLock(false).allowed).toBe(true);
    expect(evaluateCrisisLock(true).allowed).toBe(false);

    expect(evaluateClaimLock("bersumber").allowed).toBe(true);
    expect(evaluateClaimLock("kedaluwarsa").allowed).toBe(false);
    expect(evaluateClaimLock("tanpa_sumber").allowed).toBe(false);

    expect(evaluateOptOutLock(false).allowed).toBe(true);
    expect(evaluateOptOutLock(true).allowed).toBe(false);
  });

  it("enforces WhatsApp 24-hour window with approved template exception", () => {
    const now = new Date("2026-12-26T12:00:00.000Z");
    const withinWindow = new Date("2026-12-25T20:00:00.000Z");
    const expiredWindow = new Date("2026-12-25T08:00:00.000Z");

    const open = evaluateWhatsappReplyPolicy({
      lastInboundAt: withinWindow,
      now,
    });
    expect(open.allowed).toBe(true);
    expect(open.mode).toBe("freeform_24h");

    const blocked = evaluateWhatsappReplyPolicy({
      lastInboundAt: expiredWindow,
      now,
    });
    expect(blocked.allowed).toBe(false);
    expect(blocked.mode).toBe("blocked");

    const templated = evaluateWhatsappReplyPolicy({
      lastInboundAt: expiredWindow,
      templateName: "konfirmasi_jadwal_b2b",
      now,
    });
    expect(templated.allowed).toBe(true);
    expect(templated.mode).toBe("approved_template");
  });

  it("enforces publish retry max limit and exponential backoff", () => {
    const now = new Date("2026-12-26T12:01:00.000Z");

    const maxReached = evaluatePublishRetryPolicy({
      status: "failed",
      retryCount: 3,
      lastUpdatedAt: new Date("2026-12-26T11:00:00.000Z"),
      maxRetries: 3,
      now,
    });
    expect(maxReached.allowed).toBe(false);

    // Attempt 1 failed 5s ago, base delay 15s -> must wait 10s
    const tooSoon = evaluatePublishRetryPolicy({
      status: "failed",
      retryCount: 1,
      lastUpdatedAt: new Date("2026-12-26T12:00:55.000Z"),
      baseDelayMs: 15_000,
      now,
    });
    expect(tooSoon.allowed).toBe(false);
    expect(tooSoon.waitSeconds).toBe(10);

    // Attempt 2 failed 40s ago, required backoff = 15 * 2^(2-1) = 30s -> allowed
    const readyRetry = evaluatePublishRetryPolicy({
      status: "failed",
      retryCount: 2,
      lastUpdatedAt: new Date("2026-12-26T12:00:20.000Z"),
      baseDelayMs: 15_000,
      now,
    });
    expect(readyRetry.allowed).toBe(true);
  });

  it("computes deterministic media job progress stages", () => {
    const createdAt = new Date("2026-12-26T12:00:00.000Z");
    expect(
      computeMediaJobProgress({
        jobId: "sim-1",
        createdAt,
        now: new Date("2026-12-26T12:00:01.000Z"),
      }).status,
    ).toBe("queued");

    expect(
      computeMediaJobProgress({
        jobId: "sim-1",
        createdAt,
        now: new Date("2026-12-26T12:00:03.000Z"),
      }).status,
    ).toBe("processing");

    expect(
      computeMediaJobProgress({
        jobId: "sim-1",
        createdAt,
        now: new Date("2026-12-26T12:00:06.000Z"),
      }).status,
    ).toBe("completed");
  });
});

