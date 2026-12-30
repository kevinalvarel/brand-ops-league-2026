import { NextResponse } from "next/server";

import { defaultPerformanceAnalystAgent } from "@/lib/agents/analyst";
import { getAnalyticsData } from "@/lib/analytics/queries";
import { ApiController } from "@/lib/server/api-handler";
import { defaultExecutionTracer } from "@/lib/server/execution-tracer";

export async function POST() {
  return ApiController.handle(async () => {
    const { brand } = await ApiController.requireActiveBrand({
      guestQuota: {
        action: "ai_agent",
        message:
          "Kuota harian analisis performa AI sesi tamu telah tercapai.",
      },
    });

    const startedAt = Date.now();
    const analyticsData = await getAnalyticsData(brand.id);
    const analysis = await defaultPerformanceAnalystAgent.run({
      brandName: brand.name,
      analyticsData,
    });

    await defaultExecutionTracer.record({
      brandId: brand.id,
      runPrefix: "anl",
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
      startedAtMs: startedAt,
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
  });
}
