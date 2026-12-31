import "server-only";

import { randomBytes } from "node:crypto";
import { and, asc, eq } from "drizzle-orm";

import { getDb, getDbTx, type AppDatabase } from "@/db";
import {
  approvalRequests,
  brandFacts,
  contentDrafts,
  draftFactLinks,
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
import { defaultDraftReviewAgent } from "@/lib/agents/draft-reviewer";
import type { AccessibleBrand } from "@/lib/auth/types";
import { numericTokens, textContainsToken } from "@/lib/claims/claim-text";
import {
  loadDraftClaimLinks,
  loadStudioFacts,
  mergeClaims,
  replaceDraftClaimLinks,
} from "@/lib/claims/draft-claims";
import {
  getContentDraftById,
  type StudioDraftItem,
} from "@/lib/content/queries";
import { getActiveRules, recordCorrection } from "@/lib/rules/corrections";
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

      await replaceDraftClaimLinks(tx, brandId, inserted.id, extracted);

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

    const captionChanged =
      input.caption !== undefined && input.caption !== existing.caption;
    const channelChanged =
      input.channel !== undefined && input.channel !== existing.channel;
    if (existing.status === "published" && (captionChanged || channelChanged)) {
      throw new ConflictError(
        "Konten sudah terbit dan tidak bisa diubah. Buat draf baru.",
      );
    }

    const caption = input.caption ?? existing.caption;
    const parsedSchedule = parseScheduledDate(input.scheduledAt);
    const scheduledAt =
      parsedSchedule !== undefined ? parsedSchedule : existing.scheduledAt;
    const startedAt = Date.now();

    // New text must pass the claim check again. Run it before opening the transaction.
    const recheck = captionChanged
      ? await this.recheckClaims(brandId, draftId, caption)
      : null;

    await db.transaction(async (tx) => {
      let claimStatus = existing.claimStatus;
      if (recheck) {
        claimStatus = await replaceDraftClaimLinks(
          tx,
          brandId,
          draftId,
          recheck.claims,
        );
      }

      const needsNewApproval = captionChanged || channelChanged;
      const approvalStatus = needsNewApproval
        ? "pending"
        : existing.approvalStatus;
      let status = input.status ?? existing.status;
      if (existing.status === "published") {
        status = "published";
      } else if (claimStatus !== "bersumber") {
        status = "on_hold";
      } else if (needsNewApproval || parsedSchedule !== undefined) {
        status = scheduledAt
          ? "scheduled"
          : approvalStatus === "approved"
            ? "ready"
            : "draft";
      }

      await tx
        .update(contentDrafts)
        .set({
          channel: input.channel ?? existing.channel,
          caption,
          scheduledAt,
          status,
          claimStatus,
          approvalStatus,
          updatedAt: new Date(),
        })
        .where(eq(contentDrafts.id, draftId));

      // Only agent-planned drafts: edits to hand-written text are not corrections.
      if (captionChanged && existing.campaignId) {
        await recordCorrection(tx, brandId, {
          source: "studio",
          before: existing.caption,
          after: caption,
        });
      }

      await this.tracer.record(
        {
          brandId,
          runPrefix: "studio",
          toolName: "update_content_draft",
          inputJson: { draftId },
          outputJson: { updated: true, claimStatus, approvalStatus },
          startedAtMs: startedAt,
        },
        tx,
      );
    });

    return getContentDraftById(brandId, draftId);
  }

  private async recheckClaims(
    brandId: string,
    draftId: string,
    caption: string,
  ) {
    const db = this.txDbProvider();
    const [facts, previous] = await Promise.all([
      loadStudioFacts(db, brandId),
      loadDraftClaimLinks(db, brandId, draftId),
    ]);
    const outcome = await this.claimChecker.run({ caption, facts });
    return {
      claims: mergeClaims(caption, outcome.claims, previous, {
        keepNarrative: outcome.mode === "deterministic_fallback",
      }),
      mode: outcome.mode,
      model: outcome.model,
      factCount: facts.length,
    };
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

    const startedAt = Date.now();
    const recheck = await this.recheckClaims(brandId, draft.id, draft.caption);

    await db.transaction(async (tx) => {
      const claimStatus = await replaceDraftClaimLinks(
        tx,
        brandId,
        draft.id,
        recheck.claims,
      );

      const nextDraftStatus =
        draft.status === "published"
          ? draft.status
          : claimStatus !== "bersumber"
            ? "on_hold"
            : draft.status === "on_hold"
              ? "ready"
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
            factsChecked: recheck.factCount,
          },
          outputJson: {
            claimCount: recheck.claims.length,
            overallStatus: claimStatus,
            checkerMode: recheck.mode,
            model: recheck.model,
          },
          startedAtMs: startedAt,
        },
        tx,
      );
    });

    const updatedDraft = await getContentDraftById(brandId, draftId);
    return {
      draft: updatedDraft,
      checkerMode: recheck.mode,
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

    const fact = link.factId
      ? (await loadStudioFacts(db, params.brandId)).find(
          (item) => item.id === link.factId,
        )
      : undefined;

    if (params.action === "sync_version") {
      if (!fact) {
        throw new ConflictError(
          "Klaim ini tidak punya fakta sumber. Ubah teksnya atau sahkan secara manual.",
        );
      }
      const outdated = numericTokens(link.claimText).filter(
        (token) => !textContainsToken(fact.value, token),
      );
      if (outdated.length > 0) {
        throw new ConflictError(
          `Teks klaim masih memuat nilai lama (${outdated.join(", ")}). Perbarui caption lalu jalankan Cek Klaim.`,
        );
      }
    }

    const startedAt = Date.now();
    await db.transaction(async (tx) => {
      await tx
        .update(draftFactLinks)
        .set(
          params.action === "sync_version" && fact
            ? { status: "bersumber", factVersionUsed: fact.version }
            : // An endorsement is the user's word, so it stops pointing at a fact.
              { status: "bersumber", factId: null, factVersionUsed: 0 },
        )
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

    if (draft.status === "published") {
      throw new ConflictError("Konten ini sudah terbit.");
    }

    const pending = await db
      .select({ payloadJson: approvalRequests.payloadJson })
      .from(approvalRequests)
      .where(
        and(
          eq(approvalRequests.brandId, brandId),
          eq(approvalRequests.actionType, "publish_post"),
          eq(approvalRequests.status, "pending"),
        ),
      );
    if (pending.some((row) => row.payloadJson.draftId === draft.id)) {
      return getContentDraftById(brandId, draftId);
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
      rules: await getActiveRules(brand.id),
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

  /** Suggestions on the text in the editor. Nothing is changed until the user saves. */
  public async reviewDraft(
    brand: AccessibleBrand,
    input: { caption: string; channel: string },
  ) {
    const startedAt = Date.now();
    const [facts, rules] = await Promise.all([
      loadStudioFacts(this.txDbProvider(), brand.id),
      getActiveRules(brand.id),
    ]);
    const result = await defaultDraftReviewAgent.run({
      ...input,
      toneOfVoice: brand.toneOfVoice,
      targetAudience: brand.targetAudience,
      facts,
      rules,
    });
    await this.tracer.record({
      brandId: brand.id,
      runPrefix: "review",
      toolName: "review_draft",
      inputJson: { channel: input.channel },
      outputJson: {
        suggestionCount: result.suggestions.length,
        mode: result.mode,
        model: result.model,
      },
      startedAtMs: startedAt,
    });
    return { suggestions: result.suggestions, mode: result.mode };
  }

  public async getMediaJobStatus(brandId: string, draftId: string) {
    const db = this.readDbProvider();
    const [draft] = await db
      .select({
        mediaJobId: contentDrafts.mediaJobId,
        mediaUrl: contentDrafts.mediaUrl,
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
    const resolveState = async () =>
      (await this.mediaGenerator.getJobState(mediaJobId)) ?? {
        jobId: mediaJobId,
        draftId,
        status: draft.mediaUrl ? ("completed" as const) : ("failed" as const),
        progress: draft.mediaUrl ? 100 : 0,
        message: draft.mediaUrl
          ? "Gambar sudah tersimpan di draf."
          : "Status job sudah kedaluwarsa. Buat gambar lagi.",
        mediaUrl: draft.mediaUrl,
      };

    return { hasJob: true as const, resolveState };
  }

  /** Registers an image job. The caller runs `run` after the response is sent. */
  public async queueMediaJob(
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
    const job = await this.mediaGenerator.queueJob(jobId, draft.id);
    await db
      .update(contentDrafts)
      .set({ mediaJobId: jobId, updatedAt: new Date() })
      .where(eq(contentDrafts.id, draft.id));

    const run = async () => {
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
        // A newer job for the same draft wins.
        await tx
          .update(contentDrafts)
          .set({ mediaUrl: jobState.mediaUrl, updatedAt: new Date() })
          .where(
            and(
              eq(contentDrafts.id, draft.id),
              eq(contentDrafts.mediaJobId, jobId),
            ),
          );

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
    };

    return {
      jobId,
      job,
      draft: await getContentDraftById(brand.id, draftId),
      run,
    };
  }
}

export const defaultContentStudioService = new ContentStudioService();
