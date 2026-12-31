import type { z } from "zod";

import {
  defaultGeminiClient,
  type GeminiClient,
  type GeminiJsonCallOptions,
} from "./gemini";

export interface AgentFactRef {
  id: string;
  category: string;
  key: string;
  value: string;
  version?: number;
}

export interface AgentCallMeta {
  model: string;
  latencyMs: number;
  error?: string;
}

/**
 * Template-method base class for BrandOps AI agents.
 * Handles timing, optional server-side pre-guards, structured Gemini JSON calls,
 * fact-ID grounding filters, and deterministic fallbacks uniformly.
 */
export abstract class BaseAgent<
  TInput,
  TSchema extends z.ZodType,
  TResult,
> {
  constructor(protected readonly gemini: GeminiClient = defaultGeminiClient) {}

  protected preGuard?(input: TInput, startedAt: number): TResult | null;

  protected abstract buildPrompt(input: TInput): GeminiJsonCallOptions<TSchema>;

  protected abstract postProcess(
    input: TInput,
    data: z.infer<TSchema>,
    meta: { model: string; latencyMs: number },
  ): TResult;

  protected abstract buildFallback(
    input: TInput,
    meta: { model: string; latencyMs: number; error: string },
  ): TResult;

  public async run(input: TInput): Promise<TResult> {
    const startedAt = Date.now();
    const guarded = this.preGuard?.(input, startedAt) ?? null;
    if (guarded !== null) {
      return guarded;
    }

    const prompt = this.buildPrompt(input);
    const aiResult = await this.gemini.callJson(prompt);

    if (!aiResult.ok) {
      return this.buildFallback(input, {
        model: aiResult.model,
        latencyMs: Date.now() - startedAt,
        error: aiResult.error,
      });
    }

    return this.postProcess(input, aiResult.data, {
      model: aiResult.model,
      latencyMs: aiResult.latencyMs,
    });
  }

  protected filterValidFactIds<TFact extends { id: string }>(
    candidateIds: string[],
    facts: TFact[],
  ): string[] {
    const validIds = new Set(facts.map((fact) => fact.id));
    return Array.from(new Set(candidateIds.filter((id) => validIds.has(id))));
  }

  protected resolveFactMap<TFact extends { id: string }>(
    candidateIds: string[],
    facts: TFact[],
  ): TFact[] {
    const factById = new Map(facts.map((fact) => [fact.id, fact]));
    return Array.from(new Set(candidateIds))
      .map((id) => factById.get(id))
      .filter((fact): fact is TFact => Boolean(fact));
  }

  protected serializeRules(rules: string[]): string {
    return rules.length
      ? `Aturan brand yang sudah disetujui pemilik, wajib diikuti:\n${JSON.stringify(rules)}`
      : "";
  }

  protected serializeFacts(
    facts: AgentFactRef[],
    includeVersion = false,
  ): string {
    return JSON.stringify(
      facts.map((f) => ({
        id: f.id,
        category: f.category,
        key: f.key,
        value: f.value,
        ...(includeVersion ? { version: f.version } : {}),
      })),
    );
  }
}
