import "server-only";

import { and, asc, eq } from "drizzle-orm";

import { getDbTx, type AppDatabase } from "@/db";
import {
  approvalRequests,
  brandFacts,
  brands,
  campaigns,
  contentDrafts,
  draftFactLinks,
} from "@/db/schema";
import {
  defaultCampaignPlannerAgent,
  type CampaignPlannerAgent,
} from "@/lib/agents/campaign-planner";
import type { AccessibleBrand, SessionContext } from "@/lib/auth/types";
import {
  getCampaignItemById,
  type CampaignItem,
} from "@/lib/campaigns/queries";
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
} from "@/lib/server/errors";
import {
  defaultExecutionTracer,
  type ExecutionTracer,
} from "@/lib/server/execution-tracer";
import {
  normalizeCampaignPlanJson,
  type CampaignActionInput,
  type CampaignBriefInput,
} from "@/lib/validations/campaigns";
import {
  computeOverallClaimStatus,
  extractClaimChecks,
} from "@/lib/validations/content";

/**
 * Coordinates campaign planning with Gemini, approval transitions, and
 * converting campaign content outlines into claim-checked Content Studio drafts.
 */
export class CampaignService {
  constructor(
    private readonly dbProvider: () => AppDatabase = getDbTx,
    private readonly plannerAgent: CampaignPlannerAgent = defaultCampaignPlannerAgent,
    private readonly tracer: ExecutionTracer = defaultExecutionTracer,
  ) {}

  public async createPlan(
    brand: AccessibleBrand,
    input: CampaignBriefInput,
  ): Promise<CampaignItem | null> {
    const db = this.dbProvider();
    const facts = await db
      .select({
        id: brandFacts.id,
        category: brandFacts.category,
        key: brandFacts.key,
        value: brandFacts.value,
        version: brandFacts.version,
      })
      .from(brandFacts)
      .where(eq(brandFacts.brandId, brand.id))
      .orderBy(asc(brandFacts.category));

    const startedAt = Date.now();
    const agentOutcome = await this.plannerAgent.run({
      brief: input,
      brand: {
        name: brand.name,
        targetAudience: brand.targetAudience,
        toneOfVoice: brand.toneOfVoice,
      },
      facts,
    });
    const plan = agentOutcome.plan;

    const createdCampaignId = await db.transaction(async (tx) => {
      const [inserted] = await tx
        .insert(campaigns)
        .values({
          brandId: brand.id,
          prompt: input.prompt,
          planJson: plan as unknown as Record<string, unknown>,
          status: "pending_approval",
        })
        .returning({ id: campaigns.id });

      const [approval] = await tx
        .insert(approvalRequests)
        .values({
          brandId: brand.id,
          actionType: "plan_campaign",
          payloadJson: {
            campaignId: inserted.id,
            targetIndustry: plan.targetIndustry,
            durationDays: plan.durationDays,
            summary: `Persetujuan rencana kampanye ${plan.durationDays} hari untuk ${plan.targetIndustry}.`,
          },
          status: "pending",
        })
        .returning({ id: approvalRequests.id });

      await this.tracer.record(
        {
          brandId: brand.id,
          runPrefix: "plan",
          toolName: "plan_campaign",
          approvalId: approval.id,
          inputJson: {
            durationDays: plan.durationDays,
            targetIndustry: plan.targetIndustry,
            channels: plan.channels,
          },
          outputJson: {
            campaignId: inserted.id,
            stepCount: plan.steps.length,
            outlineCount: plan.contentOutline.length,
            plannerMode: plan.plannerMode,
            model: agentOutcome.model,
            ...(agentOutcome.fallbackReason
              ? { fallbackReason: agentOutcome.fallbackReason }
              : {}),
          },
          startedAtMs: startedAt,
        },
        tx,
      );

      return inserted.id;
    });

    return getCampaignItemById(brand.id, createdCampaignId);
  }

  public async applyAction(params: {
    session: SessionContext;
    brandId: string;
    campaignId: string;
    input: CampaignActionInput;
  }): Promise<{ campaign: CampaignItem | null; createdDraftCount: number }> {
    const db = this.dbProvider();
    const [[brandRow], [campaign]] = await Promise.all([
      db
        .select({ id: brands.id, automationPaused: brands.automationPaused })
        .from(brands)
        .where(eq(brands.id, params.brandId))
        .limit(1),
      db
        .select()
        .from(campaigns)
        .where(
          and(
            eq(campaigns.id, params.campaignId),
            eq(campaigns.brandId, params.brandId),
          ),
        )
        .limit(1),
    ]);

    if (!brandRow || !campaign) {
      throw new NotFoundError("Kampanye tidak ditemukan.");
    }

    const now = new Date();
    const startedAt = Date.now();
    let createdDraftCount = 0;

    if (params.input.action === "approve") {
      if (brandRow.automationPaused) {
        throw new ConflictError(
          "Tombol Krisis sedang aktif. Nonaktifkan Tombol Krisis di header sebelum mengaktifkan rencana kampanye.",
        );
      }

      await db.transaction(async (tx) => {
        await tx
          .update(campaigns)
          .set({ status: "active", updatedAt: now })
          .where(eq(campaigns.id, campaign.id));

        if (params.input.approvalId) {
          await tx
            .update(approvalRequests)
            .set({
              status: "approved",
              reviewedBy: params.session.user?.id ?? null,
              reviewedAt: now,
            })
            .where(
              and(
                eq(approvalRequests.id, params.input.approvalId),
                eq(approvalRequests.brandId, params.brandId),
              ),
            );
        }

        await this.tracer.record(
          {
            brandId: params.brandId,
            runPrefix: "camp",
            toolName: "approve_campaign_plan",
            approvalId: params.input.approvalId ?? null,
            inputJson: { campaignId: campaign.id },
            outputJson: { status: "active" },
            startedAtMs: startedAt,
          },
          tx,
        );
      });
    } else if (params.input.action === "reject") {
      await db.transaction(async (tx) => {
        await tx
          .update(campaigns)
          .set({ status: "rejected", updatedAt: now })
          .where(eq(campaigns.id, campaign.id));

        if (params.input.approvalId) {
          await tx
            .update(approvalRequests)
            .set({
              status: "rejected",
              reviewedBy: params.session.user?.id ?? null,
              reviewedAt: now,
            })
            .where(
              and(
                eq(approvalRequests.id, params.input.approvalId),
                eq(approvalRequests.brandId, params.brandId),
              ),
            );
        }

        await this.tracer.record(
          {
            brandId: params.brandId,
            runPrefix: "camp",
            toolName: "reject_campaign_plan",
            approvalId: params.input.approvalId ?? null,
            inputJson: { campaignId: campaign.id },
            outputJson: { status: "rejected" },
            startedAtMs: startedAt,
          },
          tx,
        );
      });
    } else if (params.input.action === "complete") {
      await db
        .update(campaigns)
        .set({ status: "completed", updatedAt: now })
        .where(eq(campaigns.id, campaign.id));
    } else if (params.input.action === "create_drafts") {
      const plan = normalizeCampaignPlanJson(campaign.planJson);
      if (plan.contentOutline.length === 0) {
        throw new BadRequestError(
          "Rencana kampanye ini belum memiliki outline konten.",
        );
      }

      const facts = await db
        .select({
          id: brandFacts.id,
          category: brandFacts.category,
          key: brandFacts.key,
          value: brandFacts.value,
          version: brandFacts.version,
          sourceUrl: brandFacts.sourceUrl,
        })
        .from(brandFacts)
        .where(eq(brandFacts.brandId, params.brandId))
        .orderBy(asc(brandFacts.category));

      await db.transaction(async (tx) => {
        for (const item of plan.contentOutline) {
          const extracted = extractClaimChecks(item.caption, facts);
          const claimStatus = computeOverallClaimStatus(extracted);
          const scheduledAt = new Date(
            now.getTime() + item.dayOffset * 24 * 60 * 60 * 1000,
          );

          const [insertedDraft] = await tx
            .insert(contentDrafts)
            .values({
              brandId: params.brandId,
              campaignId: campaign.id,
              channel: item.channel,
              caption: item.caption,
              scheduledAt,
              status: claimStatus === "bersumber" ? "scheduled" : "draft",
              claimStatus,
              approvalStatus: "pending",
            })
            .returning({ id: contentDrafts.id });

          const linkable = extracted.filter(
            (c): c is typeof c & { factId: string } => Boolean(c.factId),
          );
          if (linkable.length > 0) {
            await tx.insert(draftFactLinks).values(
              linkable.map((claim) => ({
                brandId: params.brandId,
                draftId: insertedDraft.id,
                factId: claim.factId,
                factVersionUsed: claim.factVersionUsed,
                claimText: claim.claimText,
                status: claim.status,
              })),
            );
          }
          createdDraftCount += 1;
        }

        await this.tracer.record(
          {
            brandId: params.brandId,
            runPrefix: "camp",
            toolName: "generate_campaign_drafts",
            inputJson: { campaignId: campaign.id },
            outputJson: { createdDraftCount },
            startedAtMs: startedAt,
          },
          tx,
        );
      });
    }

    const updatedCampaign = await getCampaignItemById(
      params.brandId,
      campaign.id,
    );

    return {
      campaign: updatedCampaign,
      createdDraftCount,
    };
  }

  public async deleteCampaign(brandId: string, campaignId: string) {
    const deleted = await this.dbProvider()
      .delete(campaigns)
      .where(
        and(eq(campaigns.id, campaignId), eq(campaigns.brandId, brandId)),
      )
      .returning({ id: campaigns.id });

    if (deleted.length === 0) {
      throw new NotFoundError("Kampanye tidak ditemukan.");
    }

    return { deletedCampaignId: campaignId };
  }
}

export const defaultCampaignService = new CampaignService();
