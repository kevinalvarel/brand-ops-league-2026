import { randomBytes } from "node:crypto";
import { and, desc, eq, isNull } from "drizzle-orm";
import { NextResponse } from "next/server";

import { getDbTx } from "@/db";
import {
  attributionLinks,
  brands,
  contentDrafts,
  executionTraces,
  oauthTokens,
  publishJobs,
} from "@/db/schema";
import {
  getActiveBrand,
  getCurrentSession,
  verifyBrandOwnershipInDb,
} from "@/lib/auth/session";
import { decryptToken } from "@/lib/crypto";
import { getServerEnv } from "@/lib/env";
import {
  evaluateClaimLock,
  evaluateCrisisLock,
  evaluatePublishRetryPolicy,
} from "@/lib/guardrails/policy";
import { publishToLinkedIn } from "@/lib/publisher/linkedin-client";
import { getPublisherData } from "@/lib/publisher/queries";
import { checkGuestQuota, rateLimitResponse } from "@/lib/rate-limit";
import { retryPublishJobSchema } from "@/lib/validations/publisher-analytics";

export async function POST(request: Request) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Belum masuk." }, { status: 401 });
  }

  const activeBrand = getActiveBrand(session);
  if (!activeBrand) {
    return NextResponse.json(
      { error: "Brand aktif tidak ditemukan." },
      { status: 404 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Body JSON tidak valid." },
      { status: 400 },
    );
  }

  const parsed = retryPublishJobSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "ID job tidak valid." }, { status: 400 });
  }

  const hasAccess = await verifyBrandOwnershipInDb(session, activeBrand.id);
  if (!hasAccess) {
    return NextResponse.json(
      { error: "Brand tidak dapat diakses." },
      { status: 403 },
    );
  }

  if (session.isGuest) {
    const quota = await checkGuestQuota(session.sessionId, "publish");
    if (!quota.allowed) {
      return rateLimitResponse(
        quota,
        "Kuota harian publikasi sesi tamu telah tercapai.",
      );
    }
  }

  const db = getDbTx();
  const [[brandRow], [job]] = await Promise.all([
    db
      .select({ automationPaused: brands.automationPaused })
      .from(brands)
      .where(eq(brands.id, activeBrand.id))
      .limit(1),
    db
      .select()
      .from(publishJobs)
      .where(
        and(
          eq(publishJobs.id, parsed.data.jobId),
          eq(publishJobs.brandId, activeBrand.id),
        ),
      )
      .limit(1),
  ]);

  if (!brandRow || !job) {
    return NextResponse.json(
      { error: "Job publikasi tidak ditemukan." },
      { status: 404 },
    );
  }

  const crisisDecision = evaluateCrisisLock(brandRow.automationPaused);
  if (!crisisDecision.allowed) {
    return NextResponse.json({ error: crisisDecision.reason }, { status: 409 });
  }

  if (job.status === "published") {
    const data = await getPublisherData(activeBrand.id);
    return NextResponse.json({ deduplicated: true, ...data });
  }

  const retryDecision = evaluatePublishRetryPolicy({
    status: job.status,
    retryCount: job.retryCount,
    lastUpdatedAt: job.updatedAt,
    maxRetries: 3,
    baseDelayMs: 15_000,
  });

  if (!retryDecision.allowed) {
    const statusCode = retryDecision.waitSeconds > 0 ? 429 : 409;
    return NextResponse.json(
      {
        error: retryDecision.reason,
        waitSeconds: retryDecision.waitSeconds,
      },
      {
        status: statusCode,
        headers:
          retryDecision.waitSeconds > 0
            ? { "Retry-After": String(retryDecision.waitSeconds) }
            : undefined,
      },
    );
  }

  const [draft] = await db
    .select()
    .from(contentDrafts)
    .where(
      and(
        eq(contentDrafts.id, job.draftId),
        eq(contentDrafts.brandId, activeBrand.id),
      ),
    )
    .limit(1);

  if (!draft) {
    return NextResponse.json(
      { error: "Draf terkait tidak ditemukan." },
      { status: 404 },
    );
  }

  const claimDecision = evaluateClaimLock(draft.claimStatus);
  if (!claimDecision.allowed) {
    return NextResponse.json({ error: claimDecision.reason }, { status: 409 });
  }

  const startedAt = Date.now();
  const now = new Date();
  let nextStatus: "published" | "failed" = "published";
  let externalPostId: string | null = `sim-post-${randomBytes(4).toString("hex")}`;
  let errorMessage: string | null = null;

  if (draft.channel === "linkedin") {
    const [realLinkedinToken] = await db
      .select({
        encryptedAccessToken: oauthTokens.encryptedAccessToken,
      })
      .from(oauthTokens)
      .where(
        and(
          eq(oauthTokens.brandId, activeBrand.id),
          eq(oauthTokens.provider, "linkedin"),
          isNull(oauthTokens.revokedAt),
        ),
      )
      .orderBy(desc(oauthTokens.createdAt))
      .limit(1);

    if (realLinkedinToken?.encryptedAccessToken) {
      const [attrRow] = await db
        .select({ code: attributionLinks.code })
        .from(attributionLinks)
        .where(
          and(
            eq(attributionLinks.brandId, activeBrand.id),
            eq(attributionLinks.draftId, draft.id),
          ),
        )
        .limit(1);

      const { appUrl } = getServerEnv();
      const attributionUrl = attrRow
        ? `${appUrl.replace(/\/+$/, "")}/r/${attrRow.code}`
        : null;
      const accessToken = decryptToken(realLinkedinToken.encryptedAccessToken);

      const liveResult = await publishToLinkedIn({
        accessToken,
        caption: draft.caption,
        attributionUrl,
      });

      if (liveResult.ok) {
        nextStatus = "published";
        externalPostId = liveResult.externalPostId ?? null;
      } else {
        nextStatus = "failed";
        externalPostId = null;
        errorMessage =
          liveResult.errorMessage ?? "Percobaan ulang LinkedIn gagal.";
      }
    }
  }

  await db.transaction(async (tx) => {
    await tx
      .update(publishJobs)
      .set({
        status: nextStatus,
        retryCount: job.retryCount + 1,
        externalPostId,
        errorMessage,
        updatedAt: now,
      })
      .where(eq(publishJobs.id, job.id));

    if (nextStatus === "published") {
      await tx
        .update(contentDrafts)
        .set({
          status: "published",
          updatedAt: now,
        })
        .where(eq(contentDrafts.id, job.draftId));
    }

    await tx.insert(executionTraces).values({
      brandId: activeBrand.id,
      runId: `pub-${randomBytes(4).toString("hex")}`,
      toolName: "retry_publish_post",
      inputJson: {
        jobId: job.id,
        idempotencyKey: job.idempotencyKey,
        attempt: job.retryCount + 1,
      },
      outputJson: {
        status: nextStatus,
        externalPostId,
        errorMessage,
      },
      latencyMs: Date.now() - startedAt,
    });
  });

  const data = await getPublisherData(activeBrand.id);
  if (nextStatus === "failed") {
    return NextResponse.json(
      {
        error: errorMessage ?? "Percobaan ulang publikasi gagal.",
        deduplicated: false,
        ...data,
      },
      { status: 502 },
    );
  }

  return NextResponse.json({ deduplicated: false, ...data });
}
