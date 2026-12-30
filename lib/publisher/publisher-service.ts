import "server-only";

import { randomBytes } from "node:crypto";
import { and, desc, eq, isNull } from "drizzle-orm";

import { getDbTx, type AppDatabase } from "@/db";
import {
  attributionLinks,
  brands,
  contentDrafts,
  oauthTokens,
  publishJobs,
} from "@/db/schema";
import { defaultTokenCipher, type TokenCipher } from "@/lib/crypto";
import { getServerEnv } from "@/lib/env";
import { defaultGuardrails, type GuardrailEngine } from "@/lib/guardrails/policy";
import {
  defaultLinkedInPublisher,
  type LinkedInChannelPublisher,
} from "@/lib/publisher/linkedin-client";
import {
  getPublisherData,
  type PublisherDraftItem,
  type PublisherJobItem,
} from "@/lib/publisher/queries";
import {
  BadGatewayError,
  BadRequestError,
  ConflictError,
  NotFoundError,
} from "@/lib/server/errors";
import {
  defaultExecutionTracer,
  type ExecutionTracer,
} from "@/lib/server/execution-tracer";
import {
  buildPublishIdempotencyKey,
  type PublishDraftInput,
} from "@/lib/validations/publisher-analytics";

export interface PublishServiceResponse {
  deduplicated: boolean;
  drafts: PublisherDraftItem[];
  jobs: PublisherJobItem[];
}

interface ChannelDispatchResult {
  status: "published" | "failed";
  externalPostId: string | null;
  errorMessage: string | null;
  mode: "demo_simulation" | "linkedin_live";
}

/**
 * Coordinates idempotent content publishing, attribution link generation,
 * Crisis/Claim Lock verification, live LinkedIn dispatch, and exponential backoff retries.
 */
export class PublisherService {
  constructor(
    private readonly dbProvider: () => AppDatabase = getDbTx,
    private readonly guardrails: GuardrailEngine = defaultGuardrails,
    private readonly cipher: TokenCipher = defaultTokenCipher,
    private readonly linkedIn: LinkedInChannelPublisher = defaultLinkedInPublisher,
    private readonly tracer: ExecutionTracer = defaultExecutionTracer,
  ) {}

  private async dispatchLiveChannel(params: {
    brandId: string;
    channel: string;
    caption: string;
    attributionCode: string | null;
  }): Promise<ChannelDispatchResult> {
    if (params.channel !== "linkedin") {
      return {
        status: "published",
        externalPostId: `sim-post-${randomBytes(4).toString("hex")}`,
        errorMessage: null,
        mode: "demo_simulation",
      };
    }

    const db = this.dbProvider();
    const [realLinkedinToken] = await db
      .select({
        encryptedAccessToken: oauthTokens.encryptedAccessToken,
      })
      .from(oauthTokens)
      .where(
        and(
          eq(oauthTokens.brandId, params.brandId),
          eq(oauthTokens.provider, "linkedin"),
          isNull(oauthTokens.revokedAt),
        ),
      )
      .orderBy(desc(oauthTokens.createdAt))
      .limit(1);

    if (!realLinkedinToken?.encryptedAccessToken) {
      return {
        status: "published",
        externalPostId: `sim-post-${randomBytes(4).toString("hex")}`,
        errorMessage: null,
        mode: "demo_simulation",
      };
    }

    const accessToken = this.cipher.decrypt(
      realLinkedinToken.encryptedAccessToken,
    );
    const { appUrl } = getServerEnv();
    const attributionUrl = params.attributionCode
      ? `${appUrl.replace(/\/+$/, "")}/r/${params.attributionCode}`
      : null;

    const liveResult = await this.linkedIn.publish({
      accessToken,
      caption: params.caption,
      attributionUrl,
    });

    if (liveResult.ok) {
      return {
        status: "published",
        externalPostId: liveResult.externalPostId ?? null,
        errorMessage: null,
        mode: "linkedin_live",
      };
    }

    return {
      status: "failed",
      externalPostId: null,
      errorMessage: liveResult.errorMessage ?? "Publikasi ke LinkedIn gagal.",
      mode: "linkedin_live",
    };
  }

  private assertGuardrailsForDraft(
    automationPaused: boolean,
    claimStatus: string,
  ): void {
    const crisisDecision = this.guardrails.evaluateCrisisLock(automationPaused);
    if (!crisisDecision.allowed) {
      throw new ConflictError(crisisDecision.reason ?? "Crisis Lock aktif.");
    }

    const claimDecision = this.guardrails.evaluateClaimLock(claimStatus);
    if (!claimDecision.allowed) {
      throw new ConflictError(claimDecision.reason ?? "Claim Lock aktif.");
    }
  }

  public async publishDraft(
    brandId: string,
    input: PublishDraftInput,
  ): Promise<PublishServiceResponse> {
    const db = this.dbProvider();
    const [[brandRow], [draft]] = await Promise.all([
      db
        .select({
          id: brands.id,
          automationPaused: brands.automationPaused,
          websiteUrl: brands.websiteUrl,
        })
        .from(brands)
        .where(eq(brands.id, brandId))
        .limit(1),
      db
        .select()
        .from(contentDrafts)
        .where(
          and(
            eq(contentDrafts.id, input.draftId),
            eq(contentDrafts.brandId, brandId),
          ),
        )
        .limit(1),
    ]);

    if (!brandRow || !draft) {
      throw new NotFoundError("Draf tidak ditemukan.");
    }

    this.assertGuardrailsForDraft(brandRow.automationPaused, draft.claimStatus);

    const idempotencyKey = buildPublishIdempotencyKey(draft.id);
    const now = new Date();
    const startedAt = Date.now();
    const scheduledDate =
      input.mode === "schedule" && input.scheduledAt
        ? new Date(input.scheduledAt)
        : null;

    if (
      input.mode === "schedule" &&
      (!scheduledDate || Number.isNaN(scheduledDate.getTime()))
    ) {
      throw new BadRequestError("Pilih tanggal dan waktu jadwal yang valid.");
    }

    const [existingPublishedJob] = await db
      .select({ id: publishJobs.id, status: publishJobs.status })
      .from(publishJobs)
      .where(eq(publishJobs.idempotencyKey, idempotencyKey))
      .limit(1);

    if (existingPublishedJob?.status === "published") {
      const data = await getPublisherData(brandId);
      return { deduplicated: true, ...data };
    }

    let [attrRow] = await db
      .select({ id: attributionLinks.id, code: attributionLinks.code })
      .from(attributionLinks)
      .where(
        and(
          eq(attributionLinks.brandId, brandId),
          eq(attributionLinks.draftId, draft.id),
        ),
      )
      .limit(1);

    if (!attrRow) {
      [attrRow] = await db
        .insert(attributionLinks)
        .values({
          brandId,
          draftId: draft.id,
          code: `${draft.channel.slice(0, 2)}-${randomBytes(3).toString("hex")}`,
          targetUrl: brandRow.websiteUrl ?? "https://contoh.brandops.invalid",
          clicks: 0,
        })
        .returning({ id: attributionLinks.id, code: attributionLinks.code });
    }

    let jobStatus: "queued" | "published" | "failed" = "queued";
    let externalPostId: string | null = null;
    let errorMessage: string | null = null;
    let publishMode: "demo_simulation" | "linkedin_live" | "scheduled" =
      "scheduled";

    if (input.mode === "now") {
      const dispatch = await this.dispatchLiveChannel({
        brandId,
        channel: draft.channel,
        caption: draft.caption,
        attributionCode: attrRow.code,
      });
      jobStatus = dispatch.status;
      externalPostId = dispatch.externalPostId;
      errorMessage = dispatch.errorMessage;
      publishMode = dispatch.mode;
    }

    await db.transaction(async (tx) => {
      const [existingJob] = await tx
        .select()
        .from(publishJobs)
        .where(eq(publishJobs.idempotencyKey, idempotencyKey))
        .limit(1);

      if (existingJob) {
        await tx
          .update(publishJobs)
          .set({
            status: jobStatus,
            externalPostId: existingJob.externalPostId ?? externalPostId,
            errorMessage,
            updatedAt: now,
          })
          .where(eq(publishJobs.id, existingJob.id));
      } else {
        await tx.insert(publishJobs).values({
          brandId,
          draftId: draft.id,
          idempotencyKey,
          status: jobStatus,
          retryCount: 0,
          externalPostId,
          errorMessage,
        });
      }

      await tx
        .update(contentDrafts)
        .set({
          status:
            jobStatus === "published"
              ? "published"
              : input.mode === "schedule"
                ? "scheduled"
                : draft.status,
          scheduledAt:
            input.mode === "schedule" ? scheduledDate : draft.scheduledAt,
          updatedAt: now,
        })
        .where(eq(contentDrafts.id, draft.id));

      await this.tracer.record(
        {
          brandId,
          runPrefix: "pub",
          toolName: "publish_post",
          inputJson: {
            draftId: draft.id,
            channel: draft.channel,
            mode: input.mode,
            idempotencyKey,
          },
          outputJson: {
            status: jobStatus,
            externalPostId,
            errorMessage,
            mode: publishMode,
          },
          startedAtMs: startedAt,
        },
        tx,
      );
    });

    const data = await getPublisherData(brandId);
    if (jobStatus === "failed") {
      throw new BadGatewayError(
        errorMessage ?? "Publikasi ke kanal gagal.",
        { deduplicated: false, ...data },
      );
    }

    return { deduplicated: false, ...data };
  }

  public async retryJob(
    brandId: string,
    jobId: string,
  ): Promise<PublishServiceResponse> {
    const db = this.dbProvider();
    const [[brandRow], [job]] = await Promise.all([
      db
        .select({ automationPaused: brands.automationPaused })
        .from(brands)
        .where(eq(brands.id, brandId))
        .limit(1),
      db
        .select()
        .from(publishJobs)
        .where(and(eq(publishJobs.id, jobId), eq(publishJobs.brandId, brandId)))
        .limit(1),
    ]);

    if (!brandRow || !job) {
      throw new NotFoundError("Job publikasi tidak ditemukan.");
    }

    const crisisDecision = this.guardrails.evaluateCrisisLock(
      brandRow.automationPaused,
    );
    if (!crisisDecision.allowed) {
      throw new ConflictError(crisisDecision.reason ?? "Crisis Lock aktif.");
    }

    if (job.status === "published") {
      const data = await getPublisherData(brandId);
      return { deduplicated: true, ...data };
    }

    const retryDecision = this.guardrails.evaluatePublishRetryPolicy({
      status: job.status,
      retryCount: job.retryCount,
      lastUpdatedAt: job.updatedAt,
      maxRetries: 3,
      baseDelayMs: 15_000,
    });

    if (!retryDecision.allowed) {
      if (retryDecision.waitSeconds > 0) {
        throw new ConflictError(
          retryDecision.reason ?? "Jeda backoff aktif.",
          { waitSeconds: retryDecision.waitSeconds },
          { "Retry-After": String(retryDecision.waitSeconds) },
        );
      }
      throw new ConflictError(
        retryDecision.reason ?? "Batas percobaan ulang tercapai.",
        { waitSeconds: 0 },
      );
    }

    const [draft] = await db
      .select()
      .from(contentDrafts)
      .where(
        and(
          eq(contentDrafts.id, job.draftId),
          eq(contentDrafts.brandId, brandId),
        ),
      )
      .limit(1);

    if (!draft) {
      throw new NotFoundError("Draf terkait tidak ditemukan.");
    }

    const claimDecision = this.guardrails.evaluateClaimLock(draft.claimStatus);
    if (!claimDecision.allowed) {
      throw new ConflictError(claimDecision.reason ?? "Claim Lock aktif.");
    }

    const [attrRow] =
      draft.channel === "linkedin"
        ? await db
            .select({ code: attributionLinks.code })
            .from(attributionLinks)
            .where(
              and(
                eq(attributionLinks.brandId, brandId),
                eq(attributionLinks.draftId, draft.id),
              ),
            )
            .limit(1)
        : [undefined];

    const startedAt = Date.now();
    const now = new Date();
    const dispatch = await this.dispatchLiveChannel({
      brandId,
      channel: draft.channel,
      caption: draft.caption,
      attributionCode: attrRow?.code ?? null,
    });

    await db.transaction(async (tx) => {
      await tx
        .update(publishJobs)
        .set({
          status: dispatch.status,
          retryCount: job.retryCount + 1,
          externalPostId: dispatch.externalPostId,
          errorMessage: dispatch.errorMessage,
          updatedAt: now,
        })
        .where(eq(publishJobs.id, job.id));

      if (dispatch.status === "published") {
        await tx
          .update(contentDrafts)
          .set({
            status: "published",
            updatedAt: now,
          })
          .where(eq(contentDrafts.id, job.draftId));
      }

      await this.tracer.record(
        {
          brandId,
          runPrefix: "pub",
          toolName: "retry_publish_post",
          inputJson: {
            jobId: job.id,
            idempotencyKey: job.idempotencyKey,
            attempt: job.retryCount + 1,
          },
          outputJson: {
            status: dispatch.status,
            externalPostId: dispatch.externalPostId,
            errorMessage: dispatch.errorMessage,
          },
          startedAtMs: startedAt,
        },
        tx,
      );
    });

    const data = await getPublisherData(brandId);
    if (dispatch.status === "failed") {
      throw new BadGatewayError(
        dispatch.errorMessage ?? "Percobaan ulang publikasi gagal.",
        { deduplicated: false, ...data },
      );
    }

    return { deduplicated: false, ...data };
  }
}

export const defaultPublisherService = new PublisherService();
