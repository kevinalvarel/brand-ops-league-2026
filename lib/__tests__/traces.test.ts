import { describe, expect, it } from "vitest";

import {
  type ExecutionTraceItem,
  filterExecutionTraces,
  formatTraceJson,
  getTraceApprovalLabel,
  parseTraceLimit,
} from "../validations/traces";

const sampleTraces: ExecutionTraceItem[] = [
  {
    id: "trace-1",
    runId: "oauth-a1b2c3",
    toolName: "connect_oauth_token",
    inputJson: { provider: "linkedin_demo" },
    outputJson: { encryptedAtRest: true },
    approvalId: null,
    approvalStatus: null,
    approvalActionType: null,
    latencyMs: 14,
    createdAt: "2026-12-26T10:00:00.000Z",
  },
  {
    id: "trace-2",
    runId: "inbox-9988",
    toolName: "send_message",
    inputJson: { channel: "whatsapp" },
    outputJson: { queued: true },
    approvalId: "approval-1",
    approvalStatus: "pending",
    approvalActionType: "send_message",
    latencyMs: 42,
    createdAt: "2026-12-26T10:05:00.000Z",
  },
];

describe("Execution trace helpers", () => {
  it("clamps trace limit safely", () => {
    expect(parseTraceLimit(null)).toBe(50);
    expect(parseTraceLimit("25")).toBe(25);
    expect(parseTraceLimit("500")).toBe(100);
    expect(parseTraceLimit("0")).toBe(50);
    expect(parseTraceLimit("abc")).toBe(50);
  });

  it("filters traces by tool name, run id, or action type", () => {
    expect(filterExecutionTraces(sampleTraces, "")).toHaveLength(2);
    expect(filterExecutionTraces(sampleTraces, "oauth")).toHaveLength(1);
    expect(filterExecutionTraces(sampleTraces, "9988")).toHaveLength(1);
    expect(filterExecutionTraces(sampleTraces, "SEND_MESSAGE")).toHaveLength(1);
    expect(filterExecutionTraces(sampleTraces, "tidak-ada")).toHaveLength(0);
  });

  it("maps approval status labels and formats json payloads", () => {
    expect(getTraceApprovalLabel("pending")).toBe("Menunggu Persetujuan");
    expect(getTraceApprovalLabel("approved")).toBe("Disetujui");
    expect(getTraceApprovalLabel("rejected")).toBe("Ditolak");
    expect(getTraceApprovalLabel(null)).toBeNull();
    expect(formatTraceJson({ ok: true })).toBe('{\n  "ok": true\n}');
  });
});

