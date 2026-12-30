import "server-only";

import { randomBytes } from "node:crypto";

import { getDbTx, type AppDatabase, type AppTransaction } from "@/db";
import { executionTraces } from "@/db/schema";

export interface TraceRecordInput {
  brandId: string;
  runPrefix: string;
  toolName: string;
  approvalId?: string | null;
  inputJson: Record<string, unknown>;
  outputJson: Record<string, unknown>;
  startedAtMs?: number;
  latencyMs?: number;
}

/**
 * Centralizes `execution_traces` recording with consistent `runId` generation
 * and latency measurement across services and route handlers.
 */
export class ExecutionTracer {
  constructor(private readonly dbProvider: () => AppDatabase = getDbTx) {}

  public static generateRunId(prefix: string): string {
    return `${prefix}-${randomBytes(4).toString("hex")}`;
  }

  public async record(
    input: TraceRecordInput,
    tx?: AppTransaction | AppDatabase,
  ): Promise<void> {
    const executor = tx ?? this.dbProvider();
    const latencyMs =
      input.latencyMs ??
      (input.startedAtMs !== undefined
        ? Math.max(0, Date.now() - input.startedAtMs)
        : 0);

    await executor.insert(executionTraces).values({
      brandId: input.brandId,
      runId: ExecutionTracer.generateRunId(input.runPrefix),
      toolName: input.toolName,
      approvalId: input.approvalId ?? null,
      inputJson: input.inputJson,
      outputJson: input.outputJson,
      latencyMs,
    });
  }
}

export const defaultExecutionTracer = new ExecutionTracer();
