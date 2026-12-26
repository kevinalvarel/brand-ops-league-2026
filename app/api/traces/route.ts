import { desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";

import { getDb } from "@/db";
import { approvalRequests, executionTraces } from "@/db/schema";
import {
  getCurrentSession,
  verifyBrandOwnershipInDb,
} from "@/lib/auth/session";
import { parseTraceLimit } from "@/lib/validations/traces";

export async function GET(request: Request) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Belum masuk." }, { status: 401 });
  }

  if (!session.activeBrandId) {
    return NextResponse.json({ traces: [] });
  }

  const hasAccess = await verifyBrandOwnershipInDb(
    session,
    session.activeBrandId,
  );
  if (!hasAccess) {
    return NextResponse.json(
      { error: "Brand tidak dapat diakses." },
      { status: 403 },
    );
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
}

