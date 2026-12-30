import "server-only";

import { randomBytes } from "node:crypto";
import { and, asc, desc, eq } from "drizzle-orm";

import { getDb, getDbTx, type AppDatabase } from "@/db";
import {
  approvalRequests,
  brandFacts,
  contentDrafts,
  draftFactLinks,
  executionTraces,
} from "@/db/schema";
import {
  defaultCaptionVariationAgent,
  defaultMediaAssetGenerator,
  type CaptionVariationAgent,
  type MediaAssetGenerator,
} from "@/lib/agents/asset-generator";
import {
  defaultClaimCheckerAgent,
  type ClaimCheckerAgent,
} from "@/lib/agents/claim-checker";
import type { AccessibleBrand } from "@/lib/auth/types";
import {
  getContentDraftById,
  type StudioDraftItem,
} from "@/lib/content/queries";
import { defaultGuardrails, type GuardrailEngine } from "@/lib/guardrails/policy";
import { ConflictError, NotFoundError } from "@/lib/server/errors";
import {
  defaultExecutionTracer,
  type ExecutionTracer,
} from "@/lib/server/execution-tracer";
import {
  computeOverallClaimStatus,
  extractClaimChecks,
  type CreateDraftInput,
  type UpdateDraftInput,
} from "@/lib/validations/content";

function parseScheduledDate(
  raw: string | null | undefined,
): Date | null | undefined {
  if (raw === undefined) {
    return undefined;
  }
  if (raw === null || raw.trim() === "") {
    return null;
  }
  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * Coordinates Content Studio workflows: draft lifecycle, AI claim checking,
 * manual/version claim resolution, approval submission, caption variations,
 * and media generation jobs.
 */
export class ContentStudioService {
  constructor(
    private readonly readDbProvider: () => AppDatabase = getDb,
    private readonly txDbProvider: () => AppDatabase = getDbTx,
    private readonly claimChecker: ClaimCheckerAgent = defaultClaimCheckerAgent,
    private readonly captionAgent: CaptionVariationAgent = defaultCaptionVariationAgent,
    private readonly mediaGenerator: MediaAssetGenerator = defaultMediaAssetGenerator,
    private readonly guardrails: GuardrailEngine = defaultGuardrails,
    private readonly tracer: ExecutionTracer = defaultExecutionTracer,
  ) {}

  public async createDraft(
    brandId: string,
    input: CreateDraftInput,
  ): Promise<StudioDraftItem | null> {
    const db = this.txDbProvider();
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
      .where(eq(brandFacts.brandId, brandId))
      .orderBy(asc(brandFacts.category));

    const extracted = extractClaimChecks(input.caption, facts);
    const claimStatus = computeOverallClaimStatus(extracted);
    const scheduledAt = parseScheduledDate(input.scheduledAt) ?? null;
    const startedAt = Date.now();

    const createdDraftId = await db.transaction(async (tx) => {
      const [inserted] = await tx
        .insert(contentDrafts)
        .values({
          brandId,
          campaignId: input.campaignId || null,
          channel: input.channel,
          caption: input.caption,
          scheduledAt,
          status:
            claimStatus === "bersumber"
              ? scheduledAt
                ? "scheduled"
                : "draft"
              : "draft",
          claimStatus,
          approvalStatus: "pending",
        })
        .returning({ id: contentDrafts.id });

      const linkableClaims = extracted.filter(
        (claim): claim is typeof claim & { factId: string } =>
          Boolean(claim.factId),
      );

      if (linkableClaims.length > 0) {
        await tx.insert(draftFactLinks).values(
          linkableClaims.map((claim) => ({
            brandId,
            draftId: inserted.id,
            factId: claim.factId,
            factVersionUsed: claim.factVersionUsed,
            claimText: claim.claimText,
            status: claim.status,
          })),
        );
      }

      await this.tracer.record(
        {
          brandId,
          runPrefix: "studio",
          toolName: "create_content_draft",
          inputJson: {
            channel: input.channel,
            claimCount: extracted.length,
          },
          outputJson: {
            draftId: inserted.id,
            claimStatus,
          },
          startedAtMs: startedAt,
        },
        tx,
      );

      return inserted.id;
    });

    return getContentDraftById(brandId, createdDraftId);
  }

  public async updateDraft(
    brandId: string,
    draftId: string,
    input: UpdateDraftInput,
  ): Promise<StudioDraftItem | null> {
    const db = this.txDbProvider();
    const [existing] = await db
      .select()
      .from(contentDrafts)
      .where(
        and(eq(contentDrafts.id, draftId), eq(contentDrafts.brandId, brandId)),
      )
      .limit(1);

    if (!existing) {
      throw new NotFoundError("Draf tidak ditemukan.");
    }

    const nextScheduledAt = parseScheduledDate(input.scheduledAt);
    const startedAt = Date.now();

    await db.transaction(async (tx) => {
      await tx
        .update(contentDrafts)
        .set({
          channel: input.channel ?? existing.channel,
          caption: input.caption ?? existing.caption,
          scheduledAt:
            nextScheduledAt !== undefined
              ? nextScheduledAt
              : existing.scheduledAt,
          status: input.status ?? existing.status,
          updatedAt: new Date(),
        })
        .where(eq(contentDrafts.id, draftId));

      await this.tracer.record(
        {
          brandId,
          runPrefix: "studio",
          toolName: "update_content_draft",
          inputJson: { draftId },
          outputJson: { updated: true },
          startedAtMs: startedAt,
        },
        tx,
      );
    });

    return getContentDraftById(brandId, draftId);
  }

  public async deleteDraft(brandId: string, draftId: string) {
    const deleted = await this.txDbProvider()
      .delete(contentDrafts)
      .where(
        and(eq(contentDrafts.id, draftId), eq(contentDrafts.brandId, brandId)),
      )
      .returning({ id: contentDrafts.id });

    if (deleted.length === 0) {
      throw new NotFoundError("Draf tidak ditemukan.");
    }

    return { deletedDraftId: draftId };
  }

  public async checkClaims(brandId: string, draftId: string) {
    const db = this.txDbProvider();
    const [[draft], facts] = await Promise.all([
      db
        .select()
        .from(contentDrafts)
        .where(
          and(
            eq(contentDrafts.id, draftId),
            eq(contentDrafts.brandId, brandId),
          ),
        )
        .limit(1),
      db
        .select({
          id: brandFacts.id,
          category: brandFacts.category,
          key: brandFacts.key,
          value: brandFacts.value,
          version: brandFacts.version,
          sourceUrl: brandFacts.sourceUrl,
        })
        .from(brandFacts)
        .where(eq(brandFacts.brandId, brandId))
        .orderBy(asc(brandFacts.category)),
    ]);

    if (!draft) {
      throw new NotFoundError("Draf tidak ditemukan.");
    }

    const startedAt = Date.now();
    const checkOutcome = await this.claimChecker.run({
      caption: draft.caption,
      facts,
    });
    const extracted = checkOutcome.claims;
    const claimStatus = checkOutcome.overallStatus;

    await db.transaction(async (tx) => {
      await tx
        .delete(draftFactLinks)
        .where(
          and(
            eq(draftFactLinks.draftId, draft.id),
            eq(draftFactLinks.brandId, brandId),
          ),
        );

      const linkableClaims = extracted.filter(
        (claim): claim is typeof claim & { factId: string } =>
          Boolean(claim.factId),
      );

      if (linkableClaims.length > 0) {
        await tx.insert(draftFactLinks).values(
          linkableClaims.map((claim) => ({
            brandId,
            draftId: draft.id,
            factId: claim.factId,
            factVersionUsed: claim.factVersionUsed,
            claimText: claim.claimText,
            status: claim.status,
          })),
        );
      }

      const nextDraftStatus =
        claimStatus === "bersumber" && draft.status === "on_hold"
          ? "ready"
          : claimStatus !== "bersumber"
            ? "on_hold"
            : draft.status;

      await tx
        .update(contentDrafts)
        .set({
          claimStatus,
          status: nextDraftStatus,
          updatedAt: new Date(),
        })
        .where(eq(contentDrafts.id, draft.id));

      await this.tracer.record(
        {
          brandId,
          runPrefix: "claims",
          toolName: "check_claims",
          inputJson: {
            draftId: draft.id,
            factsChecked: facts.length,
          },
          outputJson: {
            claimCount: extracted.length,
            overallStatus: claimStatus,
            checkerMode: checkOutcome.mode,
            model: checkOutcome.model,
          },
          startedAtMs: startedAt,
        },
        tx,
      );
    });

    const updatedDraft = await getContentDraftById(brandId, draftId);
    return {
      draft: updatedDraft,
      checkerMode: checkOutcome.mode,
    };
  }

  public async resolveClaimLink(params: {
    brandId: string;
    draftId: string;
    linkId: string;
    action: "sync_version" | "approve_manual";
  }): Promise<StudioDraftItem | null> {
    const db = this.txDbProvider();
    const [link] = await db
      .select()
      .from(draftFactLinks)
      .where(
        and(
          eq(draftFactLinks.id, params.linkId),
          eq(draftFactLinks.draftId, params.draftId),
          eq(draftFactLinks.brandId, params.brandId),
        ),
      )
      .limit(1);

    if (!link) {
      throw new NotFoundError("Tautan klaim tidak ditemukan.");
    }

    const [fact] = await db
      .select({ id: brandFacts.id, version: brandFacts.version })
      .from(brandFacts)
      .where(eq(brandFacts.id, link.factId))
      .limit(1);

    const startedAt = Date.now();
    await db.transaction(async (tx) => {
      await tx
        .update(draftFactLinks)
        .set({
          status: "bersumber",
          factVersionUsed:
            params.action === "sync_version" && fact
              ? fact.version
              : link.factVersionUsed,
        })
        .where(eq(draftFactLinks.id, link.id));

      const allLinks = await tx
        .select({ status: draftFactLinks.status })
        .from(draftFactLinks)
        .where(
          and(
            eq(draftFactLinks.draftId, params.draftId),
            eq(draftFactLinks.brandId, params.brandId),
          ),
        );

      const overallStatus = computeOverallClaimStatus(allLinks);
      const [currentDraft] = await tx
        .select({ status: contentDrafts.status })
        .from(contentDrafts)
        .where(eq(contentDrafts.id, params.draftId))
        .limit(1);

      await tx
        .update(contentDrafts)
        .set({
          claimStatus: overallStatus,
          status:
            overallStatus === "bersumber" && currentDraft?.status === "on_hold"
              ? "ready"
              : currentDraft?.status,
          updatedAt: new Date(),
        })
        .where(eq(contentDrafts.id, params.draftId));

      await this.tracer.record(
        {
          brandId: params.brandId,
          runPrefix: "claims",
          toolName:
            params.action === "sync_version"
              ? "sync_claim_fact_version"
              : "approve_claim_manual",
          inputJson: { draftId: params.draftId, linkId: params.linkId },
          outputJson: { overallStatus },
          startedAtMs: startedAt,
        },
        tx,
      );
    });

    return getContentDraftById(params.brandId, params.draftId);
  }

  public async submitForApproval(
    brandId: string,
    draftId: string,
  ): Promise<StudioDraftItem | null> {
    const db = this.txDbProvider();
    const [draft] = await db
      .select()
      .from(contentDrafts)
      .where(
        and(eq(contentDrafts.id, draftId), eq(contentDrafts.brandId, brandId)),
      )
      .limit(1);

    if (!draft) {
      throw new NotFoundError("Draf tidak ditemukan.");
    }

    if (draft.claimStatus !== "bersumber") {
      throw new ConflictError(
        "Klaim Lock aktif: draf masih memiliki klaim kedaluwarsa atau tanpa sumber. Perbaiki atau sahkan klaim pada tab Cek Klaim terlebih dahulu.",
      );
    }

    const startedAt = Date.now();
    await db.transaction(async (tx) => {
      const [approval] = await tx
        .insert(approvalRequests)
        .values({
          brandId,
          actionType: "publish_post",
          payloadJson: {
            draftId: draft.id,
            channel: draft.channel,
            summary: `Pengajuan persetujuan terbit draf ${draft.channel}.`,
          },
          status: "pending",
        })
        .returning({ id: approvalRequests.id });

      await tx
        .update(contentDrafts)
        .set({
          status: "ready",
          approvalStatus: "pending",
          updatedAt: new Date(),
        })
        .where(eq(contentDrafts.id, draft.id));

      await this.tracer.record(
        {
          brandId,
          runPrefix: "studio",
          toolName: "submit_draft_approval",
          approvalId: approval.id,
          inputJson: { draftId: draft.id, channel: draft.channel },
          outputJson: { status: "pending" },
          startedAtMs: startedAt,
        },
        tx,
      );
    });

    return getContentDraftById(brandId, draftId);
  }

  public async generateVariations(
    brand: AccessibleBrand,
    draftId: string,
    angle?: string,
  ) {
    const db = this.txDbProvider();
    const [[draft], facts] = await Promise.all([
      db
        .select({
          id: contentDrafts.id,
          channel: contentDrafts.channel,
          caption: contentDrafts.caption,
        })
        .from(contentDrafts)
        .where(
          and(
            eq(contentDrafts.id, draftId),
            eq(contentDrafts.brandId, brand.id),
          ),
        )
        .limit(1),
      db
        .select({
          id: brandFacts.id,
          category: brandFacts.category,
          key: brandFacts.key,
          value: brandFacts.value,
          version: brandFacts.version,
          sourceUrl: brandFacts.sourceUrl,
        })
        .from(brandFacts)
        .where(eq(brandFacts.brandId, brand.id))
        .orderBy(asc(brandFacts.category)),
    ]);

    if (!draft) {
      throw new NotFoundError("Draf tidak ditemukan.");
    }

    const startedAt = Date.now();
    const result = await this.captionAgent.run({
      brandName: brand.name,
      toneOfVoice: brand.toneOfVoice,
      channel: draft.channel,
      currentCaption: draft.caption,
      facts,
      angle,
    });

    await this.tracer.record({
      brandId: brand.id,
      runPrefix: "var",
      toolName: "generate_asset",
      inputJson: {
        draftId: draft.id,
        assetType: "caption_variations",
        angle: angle ?? null,
      },
      outputJson: {
        variationCount: result.variations.length,
        mode: result.mode,
        model: result.model,
      },
      startedAtMs: startedAt,
    });

    return {
      variations: result.variations,
      mode: result.mode,
      model: result.model,
    };
  }

  public async getMediaJobStatus(brandId: string, draftId: string) {
    const db = this.readDbProvider();
    const [draft] = await db
      .select({
        id: contentDrafts.id,
        mediaJobId: contentDrafts.mediaJobId,
        mediaUrl: contentDrafts.mediaUrl,
        updatedAt: contentDrafts.updatedAt,
      })
      .from(contentDrafts)
      .where(
        and(eq(contentDrafts.id, draftId), eq(contentDrafts.brandId, brandId)),
      )
      .limit(1);

    if (!draft) {
      throw new NotFoundError("Draf tidak ditemukan.");
    }

    if (!draft.mediaJobId) {
      return { hasJob: false as const, resolveState: null };
    }

    const mediaJobId = draft.mediaJobId;
    const storedJob = await this.mediaGenerator.getJobState(mediaJobId);
    const [trace] = storedJob
      ? [null]
      : await db
          .select({ createdAt: executionTraces.createdAt })
          .from(executionTraces)
          .where(
            and(
              eq(executionTraces.brandId, brandId),
              eq(executionTraces.toolName, "generate_asset"),
            ),
          )
          .orderBy(desc(executionTraces.createdAt))
          .limit(1);

    const createdAt = trace?.createdAt ?? draft.updatedAt;

    const resolveState = async () => {
      const latest = await this.mediaGenerator.getJobState(mediaJobId);
      if (latest) {
        return latest;
      }
      const fallback = this.guardrails.computeMediaJobProgress({
        jobId: mediaJobId,
        createdAt,
      });
      return {
        ...fallback,
        mediaUrl: draft.mediaUrl ?? null,
      };
    };

    return { hasJob: true as const, resolveState };
  }

  public async triggerMediaJob(
    brand: AccessibleBrand,
    draftId: string,
    brief?: string,
  ) {
    const db = this.txDbProvider();
    const [draft] = await db
      .select({
        id: contentDrafts.id,
        channel: contentDrafts.channel,
        caption: contentDrafts.caption,
      })
      .from(contentDrafts)
      .where(
        and(
          eq(contentDrafts.id, draftId),
          eq(contentDrafts.brandId, brand.id),
        ),
      )
      .limit(1);

    if (!draft) {
      throw new NotFoundError("Draf tidak ditemukan.");
    }

    const jobId = `img-${randomBytes(4).toString("hex")}`;
    const startedAt = Date.now();

    const jobState = await this.mediaGenerator.executeJob({
      jobId,
      draftId: draft.id,
      brandName: brand.name,
      channel: draft.channel,
      caption: draft.caption,
      brief,
      primaryColor: brand.colors.primary,
      accentColor: brand.colors.accent,
    });

    await db.transaction(async (tx) => {
      await tx
        .update(contentDrafts)
        .set({
          mediaJobId: jobId,
          mediaUrl: jobState.mediaUrl,
          updatedAt: new Date(),
        })
        .where(eq(contentDrafts.id, draft.id));

      await this.tracer.record(
        {
          brandId: brand.id,
          runPrefix: "media",
          toolName: "generate_asset",
          inputJson: {
            draftId: draft.id,
            assetType: "image",
            brief: brief ?? null,
          },
          outputJson: {
            jobId,
            status: jobState.status,
            mode: jobState.mode,
            model: jobState.model,
            hasMediaUrl: Boolean(jobState.mediaUrl),
          },
          startedAtMs: startedAt,
        },
        tx,
      );
    });

    const updatedDraft = await getContentDraftById(brand.id, draftId);
    return {
      jobId,
      job: jobState,
      draft: updatedDraft,
    };
  }
}

export const defaultContentStudioService = new ContentStudioService();
