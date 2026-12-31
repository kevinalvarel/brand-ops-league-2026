import "server-only";

import { randomBytes } from "node:crypto";
import { and, desc, eq, sql } from "drizzle-orm";

import { getDb, type AppDatabase, type AppTransaction } from "@/db";
import { brandRules, executionTraces } from "@/db/schema";
import { defaultRuleLearnerAgent } from "@/lib/agents/rule-learner";
import { ConflictError, NotFoundError } from "@/lib/server/errors";
import { defaultExecutionTracer } from "@/lib/server/execution-tracer";

export interface BrandRuleItem {
  id: string;
  ruleText: string;
  evidence: string[];
  status: "proposed" | "active" | "dismissed";
}

export interface Correction {
  source: "approval" | "inbox" | "outreach" | "studio";
  before?: string;
  after?: string;
  reason?: string;
}

const CORRECTION_TOOL = "user_correction";

/** Stores an edit or rejection so the rule learner can summarize it later. */
export async function recordCorrection(
  executor: AppDatabase | AppTransaction,
  brandId: string,
  correction: Correction,
): Promise<void> {
  const { source, before, after, reason } = correction;
  if (!reason && (after === undefined || (before ?? "").trim() === after.trim())) {
    return;
  }
  await executor.insert(executionTraces).values({
    brandId,
    runId: `corr-${randomBytes(4).toString("hex")}`,
    toolName: CORRECTION_TOOL,
    inputJson: { source, before: before?.slice(0, 2200) },
    outputJson: { after: after?.slice(0, 2200), reason },
    latencyMs: 0,
  });
}

export async function listCorrections(
  brandId: string,
  limit = 30,
): Promise<Correction[]> {
  const rows = await getDb()
    .select({
      input: executionTraces.inputJson,
      output: executionTraces.outputJson,
    })
    .from(executionTraces)
    .where(
      and(
        eq(executionTraces.brandId, brandId),
        eq(executionTraces.toolName, CORRECTION_TOOL),
      ),
    )
    .orderBy(desc(executionTraces.createdAt))
    .limit(limit);

  return rows.map((row) => ({
    ...(row.input as Pick<Correction, "source" | "before">),
    ...(row.output as Pick<Correction, "after" | "reason">),
  }));
}

export function listRules(brandId: string): Promise<BrandRuleItem[]> {
  return getDb()
    .select({
      id: brandRules.id,
      ruleText: brandRules.ruleText,
      evidence: brandRules.evidence,
      status: brandRules.status,
    })
    .from(brandRules)
    .where(eq(brandRules.brandId, brandId))
    .orderBy(desc(brandRules.createdAt));
}

/** Summarizes recorded corrections into new rules. They stay inactive until approved. */
export async function proposeRules(brandId: string) {
  const startedAtMs = Date.now();
  const [corrections, existing] = await Promise.all([
    listCorrections(brandId),
    listRules(brandId),
  ]);
  if (corrections.length === 0) {
    throw new ConflictError(
      "Belum ada suntingan atau penolakan yang bisa dipelajari.",
    );
  }
  // Dismissed rules count as existing so they are not proposed again.
  const result = await defaultRuleLearnerAgent.run({
    corrections,
    existingRules: existing.map((rule) => rule.ruleText),
  });
  if (result.rules.length > 0) {
    await getDb()
      .insert(brandRules)
      .values(result.rules.map((rule) => ({ brandId, ...rule })));
  }
  await defaultExecutionTracer.record({
    brandId,
    runPrefix: "rule",
    toolName: "propose_brand_rule",
    inputJson: { correctionCount: corrections.length },
    outputJson: {
      proposed: result.rules.length,
      mode: result.mode,
      model: result.model,
    },
    startedAtMs,
  });
  return { added: result.rules.length, mode: result.mode };
}

export async function decideRule(
  brandId: string,
  ruleId: string,
  status: "active" | "dismissed",
): Promise<void> {
  const [updated] = await getDb()
    .update(brandRules)
    .set({ status, decidedAt: sql`now()` })
    .where(and(eq(brandRules.id, ruleId), eq(brandRules.brandId, brandId)))
    .returning({ id: brandRules.id });
  if (!updated) {
    throw new NotFoundError("Aturan tidak ditemukan.");
  }
}

/** Rules the owner approved. Agents add them to their prompts. */
export async function getActiveRules(brandId: string): Promise<string[]> {
  const rows = await getDb()
    .select({ ruleText: brandRules.ruleText })
    .from(brandRules)
    .where(and(eq(brandRules.brandId, brandId), eq(brandRules.status, "active")))
    .orderBy(desc(brandRules.decidedAt))
    .limit(12);
  return rows.map((row) => row.ruleText);
}
