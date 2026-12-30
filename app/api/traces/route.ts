import { desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";

import { getDb } from "@/db";
import { approvalRequests, executionTraces } from "@/db/schema";
import { verifyBrandOwnershipInDb } from "@/lib/auth/session";
import { ApiController } from "@/lib/server/api-handler";
import { ForbiddenError } from "@/lib/server/errors";
import { parseTraceLimit } from "@/lib/validations/traces";

export async function GET(request: Request) {
  return ApiController.handle(async () => {
    const session = await ApiController.requireSession();
    if (!session.activeBrandId) {
      return NextResponse.json({ traces: [] });
    }

    const hasAccess = await verifyBrandOwnershipInDb(
      session,
      session.activeBrandId,
    );
    if (!hasAccess) {
      throw new ForbiddenError("Brand tidak dapat diakses.");
    }

    const url = new URL(request.url);
    const limit = parseTraceLimit(url.searchParams.get("limit"));

    const rows = await getDb()
      .select({
        id: executionTraces.id,
        runId: executionTraces.runId,
        toolName: executionTraces.toolName,
        inputJson: executionTraces.inputJson,
        outputJson: executionTraces.outputJson,
        approvalId: executionTraces.approvalId,
        approvalStatus: approvalRequests.status,
        approvalActionType: approvalRequests.actionType,
        latencyMs: executionTraces.latencyMs,
        createdAt: executionTraces.createdAt,
      })
      .from(executionTraces)
      .leftJoin(
        approvalRequests,
        eq(executionTraces.approvalId, approvalRequests.id),
      )
      .where(eq(executionTraces.brandId, session.activeBrandId))
      .orderBy(desc(executionTraces.createdAt))
      .limit(limit);

    const traces = rows.map((row) => ({
      id: row.id,
      runId: row.runId,
      toolName: row.toolName,
      inputJson: row.inputJson,
      outputJson: row.outputJson,
      approvalId: row.approvalId,
      approvalStatus: row.approvalStatus,
      approvalActionType: row.approvalActionType,
      latencyMs: row.latencyMs,
      createdAt: row.createdAt.toISOString(),
    }));

    return NextResponse.json({ traces });
  });
}
