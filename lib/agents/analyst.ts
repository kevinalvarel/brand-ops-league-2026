import { z } from "zod";

import type { AnalyticsData, AnalyticsSuggestion } from "@/lib/analytics/queries";
import { BaseAgent } from "./base-agent";
import type { GeminiJsonCallOptions } from "./gemini";

const ALLOWED_ACTION_HREFS = [
  "/campaigns/brief",
  "/studio/claims",
  "/studio",
  "/inbox",
  "/leads",
  "/publisher",
  "/approvals",
  "/brand-hub/facts",
] as const;

const aiAnalystOutputSchema = z.object({
  suggestions: z
    .array(
      z.object({
        id: z.string().trim().min(2).max(60),
        title: z.string().trim().min(6).max(140),
        rationale: z.string().trim().min(15).max(400),
        actionHref: z.enum(ALLOWED_ACTION_HREFS),
        actionLabel: z.string().trim().min(4).max(50),
      }),
    )
    .min(2)
    .max(4),
});

export interface AnalystAgentInput {
  brandName: string;
  analyticsData: AnalyticsData;
}

export interface AnalystAgentResult {
  suggestions: AnalyticsSuggestion[];
  mode: "agent_gemini" | "deterministic_fallback";
  model: string;
  latencyMs: number;
  fallbackReason?: string;
}

export class PerformanceAnalystAgent extends BaseAgent<
  AnalystAgentInput,
  typeof aiAnalystOutputSchema,
  AnalystAgentResult
> {
  protected buildPrompt(
    input: AnalystAgentInput,
  ): GeminiJsonCallOptions<typeof aiAnalystOutputSchema> {
    const compactMetrics = {
      brandName: input.brandName,
      summary: input.analyticsData.summary,
      topAttributions: input.analyticsData.attributions
        .slice(0, 5)
        .map((item) => ({
          code: item.code,
          channel: item.channel,
          clicks: item.clicks,
          leadsCount: item.leadsCount,
          dealsCount: item.dealsCount,
          wonCount: item.wonCount,
        })),
      deals: input.analyticsData.deals.slice(0, 6).map((deal) => ({
        companyName: deal.companyName,
        status: deal.status,
        valueAmount: deal.valueAmount,
        attributionCode: deal.attributionCode,
      })),
    };

    return {
      systemPrompt: [
        "Anda adalah Marketing & Sales Analyst Agent untuk BrandOps dalam bahasa Indonesia.",
        "Analisis data atribusi konten organik ke transaksi (funnel: konten -> klik /r/[code] -> percakapan -> prospek -> transaksi open/won/lost) dan berikan 2 sampai 4 rekomendasi revisi kampanye yang konkret.",
        "Aturan wajib:",
        "1. Setiap saran wajib menyebut angka nyata dari data yang diberikan. Dilarang mengarang metrik.",
        "2. actionHref wajib dipilih dari daftar yang diizinkan: /campaigns/brief, /studio/claims, /studio, /inbox, /leads, /publisher, /approvals, /brand-hub/facts.",
        "3. Jangan gunakan buzzword AI dan jangan gunakan karakter em-dash (—).",
        "4. Kembalikan JSON: { suggestions: [{ id, title, rationale, actionHref, actionLabel }] }.",
      ].join("\n"),
      userPrompt: `Data performa nyata brand:\n${JSON.stringify(compactMetrics)}`,
      schema: aiAnalystOutputSchema,
      timeoutMs: 12_000,
      temperature: 0.25,
    };
  }

  protected postProcess(
    _input: AnalystAgentInput,
    data: z.infer<typeof aiAnalystOutputSchema>,
    meta: { model: string; latencyMs: number },
  ): AnalystAgentResult {
    return {
      suggestions: data.suggestions,
      mode: "agent_gemini",
      model: meta.model,
      latencyMs: meta.latencyMs,
    };
  }

  protected buildFallback(
    input: AnalystAgentInput,
    meta: { model: string; latencyMs: number; error: string },
  ): AnalystAgentResult {
    return {
      suggestions: input.analyticsData.suggestions,
      mode: "deterministic_fallback",
      model: meta.model,
      latencyMs: meta.latencyMs,
      fallbackReason: meta.error,
    };
  }
}

export const defaultPerformanceAnalystAgent = new PerformanceAnalystAgent();

export async function analyzePerformanceWithAgent(
  brandName: string,
  analyticsData: AnalyticsData,
): Promise<AnalystAgentResult> {
  return defaultPerformanceAnalystAgent.run({ brandName, analyticsData });
}
