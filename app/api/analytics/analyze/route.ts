import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";

import { getDbTx } from "@/db";
import { executionTraces } from "@/db/schema";
import { analyzePerformanceWithAgent } from "@/lib/agents/analyst";
import { getAnalyticsData } from "@/lib/analytics/queries";
import {
  getActiveBrand,
  getCurrentSession,
  verifyBrandOwnershipInDb,
} from "@/lib/auth/session";
import { checkGuestQuota, rateLimitResponse } from "@/lib/rate-limit";

export async function POST() {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Belum masuk." }, { status: 401 });
  }

  const activeBrand = getActiveBrand(session);
  if (!activeBrand) {
    return NextResponse.json(
      { error: "Brand aktif tidak ditemukan." },
      { status: 404 },
    );
  }

  const hasAccess = await verifyBrandOwnershipInDb(session, activeBrand.id);
  if (!hasAccess) {
    return NextResponse.json(
      { error: "Brand tidak dapat diakses." },
      { status: 403 },
    );
  }

  if (session.isGuest) {
    const quota = await checkGuestQuota(session.sessionId, "ai_agent");
    if (!quota.allowed) {
      return rateLimitResponse(
        quota,
        "Kuota harian analisis performa AI sesi tamu telah tercapai.",
      );
    }
  }

  const startedAt = Date.now();
  const analyticsData = await getAnalyticsData(activeBrand.id);
  const analysis = await analyzePerformanceWithAgent(
    activeBrand.name,
    analyticsData,
  );

  const db = getDbTx();
  await db.insert(executionTraces).values({
    brandId: activeBrand.id,
    runId: `anl-${randomBytes(4).toString("hex")}`,
    toolName: "analyze_performance",
    inputJson: {
      totalClicks: analyticsData.summary.totalClicks,
      leadsTotal: analyticsData.summary.leadsTotal,
      dealsOpen: analyticsData.summary.dealsOpen,
      dealsWon: analyticsData.summary.dealsWon,
    },
    outputJson: {
      suggestionCount: analysis.suggestions.length,
      mode: analysis.mode,
      model: analysis.model,
    },
    latencyMs: Date.now() - startedAt,
  });

  return NextResponse.json({
    suggestions: analysis.suggestions,
    mode: analysis.mode,
    model: analysis.model,
    analytics: {
      ...analyticsData,
      suggestions: analysis.suggestions,
    },
  });
}

