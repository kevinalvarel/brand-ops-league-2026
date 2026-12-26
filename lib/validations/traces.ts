export interface ExecutionTraceItem {
  id: string;
  runId: string;
  toolName: string;
  inputJson: Record<string, unknown>;
  outputJson: Record<string, unknown>;
  approvalId: string | null;
  approvalStatus: "pending" | "approved" | "rejected" | null;
  approvalActionType: string | null;
  latencyMs: number;
  createdAt: string;
}

export function parseTraceLimit(raw: string | null, fallback = 50): number {
  if (!raw) {
    return fallback;
  }
  const parsed = Number.parseInt(raw, 10);
  if (Number.isNaN(parsed) || parsed < 1) {
    return fallback;
  }
  return Math.min(parsed, 100);
}

export function filterExecutionTraces(
  traces: readonly ExecutionTraceItem[],
  query: string,
): ExecutionTraceItem[] {
  const needle = query.trim().toLowerCase();
  if (!needle) {
    return [...traces];
  }
  return traces.filter(
    (trace) =>
      trace.toolName.toLowerCase().includes(needle) ||
      trace.runId.toLowerCase().includes(needle) ||
      (trace.approvalActionType ?? "").toLowerCase().includes(needle),
  );
}

export function getTraceApprovalLabel(
  status: ExecutionTraceItem["approvalStatus"],
): string | null {
  switch (status) {
    case "pending":
      return "Menunggu Persetujuan";
    case "approved":
      return "Disetujui";
    case "rejected":
      return "Ditolak";
    default:
      return null;
  }
}

export function formatTraceJson(payload: Record<string, unknown>): string {
  try {
    return JSON.stringify(payload, null, 2);
  } catch {
    return "{}";
  }
}

