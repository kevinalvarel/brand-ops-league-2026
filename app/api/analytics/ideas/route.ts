import { NextResponse } from "next/server";

import { getDb } from "@/db";
import { defaultContentIdeasAgent } from "@/lib/agents/content-ideas";
import { getAnalyticsData } from "@/lib/analytics/queries";
import { loadStudioFacts } from "@/lib/claims/draft-claims";
import { getActiveRules } from "@/lib/rules/corrections";
import { ApiController } from "@/lib/server/api-handler";
import { defaultExecutionTracer } from "@/lib/server/execution-tracer";

export async function POST() {
  return ApiController.handle(async () => {
    const { brand } = await ApiController.requireActiveBrand({
      brandRateLimit: {
        keyPrefix: "analytics:ideas",
        limit: 5,
        windowMs: 5 * 60 * 1000,
        message: "Batas permintaan ide konten tercapai. Tunggu sebentar.",
      },
      guestQuota: {
        action: "ai_agent",
        message: "Kuota harian agen untuk sesi tamu telah tercapai.",
      },
    });
    const startedAt = Date.now();
    const [analytics, facts, rules] = await Promise.all([
      getAnalyticsData(brand.id),
      loadStudioFacts(getDb(), brand.id),
      getActiveRules(brand.id),
    ]);
    const result = await defaultContentIdeasAgent.run({
      brandName: brand.name,
      toneOfVoice: brand.toneOfVoice,
      channels: brand.primaryChannels,
      performance: analytics.attributions.map((row) => ({
        code: row.code,
        channel: row.channel,
        caption: row.captionPreview,
        clicks: row.clicks,
        leads: row.leadsCount,
        won: row.wonCount,
      })),
      facts,
      rules,
    });
    await defaultExecutionTracer.record({
      brandId: brand.id,
      runPrefix: "idea",
      toolName: "suggest_content",
      inputJson: { attributionCount: analytics.attributions.length },
      outputJson: {
        ideaCount: result.ideas.length,
        mode: result.mode,
        model: result.model,
      },
      startedAtMs: startedAt,
    });
    return NextResponse.json({ ideas: result.ideas, mode: result.mode });
  });
}
