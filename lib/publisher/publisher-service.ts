import "server-only";

import { randomBytes } from "node:crypto";
import { and, desc, eq, inArray, isNull, lt, or } from "drizzle-orm";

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
import { getOAuthProviderConfig } from "@/lib/oauth/providers";
import {
  defaultLinkedInPublisher,
  type LinkedInChannelPublisher,
} from "@/lib/publisher/linkedin-client";
import {
  getPublisherData,
  type PublisherDraftItem,
  type PublisherJobItem,
  type LiveChannel,
} from "@/lib/publisher/queries";
import { publishToX, refreshXToken } from "@/lib/publisher/x-client";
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
  liveChannels: LiveChannel[];
}

// A job stuck in "processing" longer than this can be claimed again by hand.
const STALE_CLAIM_MS = 5 * 60 * 1000;

interface ChannelDispatchResult {
  status: "published" | "failed";
  externalPostId: string | null;
  errorMessage: string | null;
  mode: "demo_simulation" | "linkedin_live" | "x_live";
}

// Refresh a little early so the token does not expire mid-request.
const REFRESH_MARGIN_MS = 60_000;

/**
 * Coordinates idempotent content publishing, attribution link generation,
 * Crisis/Claim Lock verification, live LinkedIn and X dispatch, and exponential backoff retries.
 */
export class PublisherService {
  constructor(
    private readonly dbProvider: () => AppDatabase = getDbTx,
    private readonly guardrails: GuardrailEngine = defaultGuardrails,
    private readonly cipher: TokenCipher = defaultTokenCipher,
    private readonly linkedIn: LinkedInChannelPublisher = defaultLinkedInPublisher,
    private readonly tracer: ExecutionTracer = defaultExecutionTracer,
  ) {}

  private async latestToken(brandId: string, provider: LiveChannel) {
    const [token] = await this.dbProvider()
      .select({
        id: oauthTokens.id,
        encryptedAccessToken: oauthTokens.encryptedAccessToken,
        encryptedRefreshToken: oauthTokens.encryptedRefreshToken,
        expiresAt: oauthTokens.expiresAt,
      })
      .from(oauthTokens)
      .where(
        and(
          eq(oauthTokens.brandId, brandId),
          eq(oauthTokens.provider, provider),
          isNull(oauthTokens.revokedAt),
        ),
      )
      .orderBy(desc(oauthTokens.createdAt))
      .limit(1);
    return token?.encryptedAccessToken ? token : null;
  }

  /** X tokens last two hours; refreshing also rotates the refresh token. */
  private async freshXAccessToken(
    token: NonNullable<Awaited<ReturnType<PublisherService["latestToken"]>>>,
  ): Promise<string | null> {
    const accessToken = this.cipher.decrypt(token.encryptedAccessToken!);
    const msLeft = token.expiresAt
      ? token.expiresAt.getTime() - Date.now()
      : Infinity;
    if (msLeft > REFRESH_MARGIN_MS) {
      return accessToken;
    }
    const { clientId, clientSecret } = getOAuthProviderConfig(
      "x",
      getServerEnv().appUrl,
    );
    const refreshed =
      clientId && token.encryptedRefreshToken
        ? await refreshXToken({
            refreshToken: this.cipher.decrypt(token.encryptedRefreshToken),
            clientId,
            clientSecret,
          })
        : null;
    if (!refreshed) return null;
    await this.dbProvider()
      .update(oauthTokens)
      .set({
        encryptedAccessToken: this.cipher.encrypt(refreshed.accessToken),
        ...(refreshed.refreshToken
          ? {
              encryptedRefreshToken: this.cipher.encrypt(
                refreshed.refreshToken,
              ),
            }
          : {}),
        expiresAt: refreshed.expiresAt,
        updatedAt: new Date(),
      })
      .where(eq(oauthTokens.id, token.id));
    return refreshed.accessToken;
  }

  private async dispatchLiveChannel(params: {
    brandId: string;
    channel: string;
    caption: string;
    mediaUrl: string | null;
    attributionCode: string | null;
  }): Promise<ChannelDispatchResult> {
    const simulated: ChannelDispatchResult = {
      status: "published",
      externalPostId: `sim-post-${randomBytes(4).toString("hex")}`,
      errorMessage: null,
      mode: "demo_simulation",
    };
    if (params.channel !== "linkedin" && params.channel !== "x") {
      return simulated;
    }

    const token = await this.latestToken(params.brandId, params.channel);
    if (!token) {
      return simulated;
    }

    const { appUrl } = getServerEnv();
    const attributionUrl = params.attributionCode
      ? `${appUrl.replace(/\/+$/, "")}/r/${params.attributionCode}`
      : null;

    if (params.channel === "x") {
      const accessToken = await this.freshXAccessToken(token);
      const result = accessToken
        ? await publishToX({
            accessToken,
            caption: params.caption,
            attributionUrl,
          })
        : {
            ok: false,
            errorMessage:
              "Token X kedaluwarsa dan tidak bisa diperbarui. Sambungkan ulang akun X di Pengaturan.",
          };
      return {
        status: result.ok ? "published" : "failed",
        externalPostId: result.ok ? (result.externalPostId ?? null) : null,
        errorMessage: result.ok
          ? null
          : (result.errorMessage ?? "Publikasi ke X gagal."),
        mode: "x_live",
      };
    }

    const accessToken = this.cipher.decrypt(token.encryptedAccessToken!);

    const liveResult = await this.linkedIn.publish({
      accessToken,
      caption: params.caption,
      mediaUrl: params.mediaUrl,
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

  /**
   * Takes ownership of a draft's publish job before calling the channel API, so two
   * concurrent requests cannot both post. Returns null when it is already published.
   */
  private async claimJob(
    brandId: string,
    draftId: string,
    idempotencyKey: string,
  ): Promise<string | null> {
    const db = this.dbProvider();
    const [inserted] = await db
      .insert(publishJobs)
      .values({ brandId, draftId, idempotencyKey, status: "processing" })
      .onConflictDoNothing({ target: publishJobs.idempotencyKey })
      .returning({ id: publishJobs.id });
    if (inserted) return inserted.id;

    const [claimed] = await db
      .update(publishJobs)
      .set({ status: "processing", updatedAt: new Date() })
      .where(
        and(
          eq(publishJobs.idempotencyKey, idempotencyKey),
          or(
            inArray(publishJobs.status, ["queued", "failed"]),
            and(
              eq(publishJobs.status, "processing"),
              lt(publishJobs.updatedAt, new Date(Date.now() - STALE_CLAIM_MS)),
            ),
          ),
        ),
      )
      .returning({ id: publishJobs.id });
    if (claimed) return claimed.id;

    const [existing] = await db
      .select({ status: publishJobs.status })
      .from(publishJobs)
      .where(eq(publishJobs.idempotencyKey, idempotencyKey))
      .limit(1);
    if (existing?.status === "published") return null;
    throw new ConflictError("Publikasi draf ini sedang diproses.");
  }

  private assertGuardrailsForDraft(
    automationPaused: boolean,
    claimStatus: string,
    approvalStatus: string,
  ): void {
    const crisisDecision = this.guardrails.evaluateCrisisLock(automationPaused);
    if (!crisisDecision.allowed) {
      throw new ConflictError(crisisDecision.reason ?? "Crisis Lock aktif.");
    }

    const claimDecision = this.guardrails.evaluateClaimLock(claimStatus);
    if (!claimDecision.allowed) {
      throw new ConflictError(claimDecision.reason ?? "Claim Lock aktif.");
    }

    if (approvalStatus !== "approved") {
      throw new ConflictError(
        "Draf belum disetujui. Ajukan ke Panel Persetujuan sebelum menerbitkan atau menjadwalkan.",
      );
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

    this.assertGuardrailsForDraft(
      brandRow.automationPaused,
      draft.claimStatus,
      draft.approvalStatus,
    );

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

    let jobId: string | null = null;
    if (input.mode === "now") {
      jobId = await this.claimJob(brandId, draft.id, idempotencyKey);
      if (!jobId) {
        const data = await getPublisherData(brandId);
        return { deduplicated: true, ...data };
      }
    }

    let jobStatus: "queued" | "published" | "failed" = "queued";
    let externalPostId: string | null = null;
    let errorMessage: string | null = null;
    let publishMode: ChannelDispatchResult["mode"] | "scheduled" = "scheduled";

    if (input.mode === "now") {
      const dispatch = await this.dispatchLiveChannel({
        brandId,
        channel: draft.channel,
        caption: draft.caption,
        mediaUrl: draft.mediaUrl,
        attributionCode: attrRow.code,
      });
      jobStatus = dispatch.status;
      externalPostId = dispatch.externalPostId;
      errorMessage = dispatch.errorMessage;
      publishMode = dispatch.mode;
    }

    await db.transaction(async (tx) => {
      if (jobId) {
        await tx
          .update(publishJobs)
          .set({
            status: jobStatus,
            externalPostId,
            errorMessage,
            updatedAt: now,
          })
          .where(eq(publishJobs.id, jobId));
      } else {
        await tx
          .insert(publishJobs)
          .values({
            brandId,
            draftId: draft.id,
            idempotencyKey,
            status: "queued",
          })
          .onConflictDoUpdate({
            target: publishJobs.idempotencyKey,
            set: {
              status: "queued",
              retryCount: 0,
              errorMessage: null,
              updatedAt: now,
            },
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

    this.assertGuardrailsForDraft(
      brandRow.automationPaused,
      draft.claimStatus,
      draft.approvalStatus,
    );

    const [attrRow] = await db
      .select({ code: attributionLinks.code })
      .from(attributionLinks)
      .where(
        and(
          eq(attributionLinks.brandId, brandId),
          eq(attributionLinks.draftId, draft.id),
        ),
      )
      .limit(1);

    if (!(await this.claimJob(brandId, draft.id, job.idempotencyKey))) {
      const data = await getPublisherData(brandId);
      return { deduplicated: true, ...data };
    }

    const startedAt = Date.now();
    const now = new Date();
    const dispatch = await this.dispatchLiveChannel({
      brandId,
      channel: draft.channel,
      caption: draft.caption,
      mediaUrl: draft.mediaUrl,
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
