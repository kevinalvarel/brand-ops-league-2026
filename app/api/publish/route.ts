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
} from "@/lib/guardrails/policy";
import { publishToLinkedIn } from "@/lib/publisher/linkedin-client";
import { getPublisherData } from "@/lib/publisher/queries";
import { checkGuestQuota, rateLimitResponse } from "@/lib/rate-limit";
import {
  buildPublishIdempotencyKey,
  publishDraftSchema,
} from "@/lib/validations/publisher-analytics";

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

  const parsed = publishDraftSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Validasi publikasi gagal.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
      { status: 400 },
    );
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
  const [[brandRow], [draft]] = await Promise.all([
    db
      .select({
        id: brands.id,
        automationPaused: brands.automationPaused,
        websiteUrl: brands.websiteUrl,
      })
      .from(brands)
      .where(eq(brands.id, activeBrand.id))
      .limit(1),
    db
      .select()
      .from(contentDrafts)
      .where(
        and(
          eq(contentDrafts.id, parsed.data.draftId),
          eq(contentDrafts.brandId, activeBrand.id),
        ),
      )
      .limit(1),
  ]);

  if (!brandRow || !draft) {
    return NextResponse.json(
      { error: "Draf tidak ditemukan." },
      { status: 404 },
    );
  }

  const crisisDecision = evaluateCrisisLock(brandRow.automationPaused);
  if (!crisisDecision.allowed) {
    return NextResponse.json(
      { error: crisisDecision.reason },
      { status: 409 },
    );
  }

  const claimDecision = evaluateClaimLock(draft.claimStatus);
  if (!claimDecision.allowed) {
    return NextResponse.json(
      { error: claimDecision.reason },
      { status: 409 },
    );
  }

  const idempotencyKey = buildPublishIdempotencyKey(draft.id);
  const now = new Date();
  const startedAt = Date.now();
  const scheduledDate =
    parsed.data.mode === "schedule" && parsed.data.scheduledAt
      ? new Date(parsed.data.scheduledAt)
      : null;

  if (
    parsed.data.mode === "schedule" &&
    (!scheduledDate || Number.isNaN(scheduledDate.getTime()))
  ) {
    return NextResponse.json(
      { error: "Pilih tanggal dan waktu jadwal yang valid." },
      { status: 400 },
    );
  }

  const [existingPublishedJob] = await db
    .select({ id: publishJobs.id, status: publishJobs.status })
    .from(publishJobs)
    .where(eq(publishJobs.idempotencyKey, idempotencyKey))
    .limit(1);

  if (existingPublishedJob?.status === "published") {
    const data = await getPublisherData(activeBrand.id);
    return NextResponse.json({ deduplicated: true, ...data });
  }

  // Ensure draft has a coded attribution link for /r/[code] tracking
  let [attrRow] = await db
    .select({ id: attributionLinks.id, code: attributionLinks.code })
    .from(attributionLinks)
    .where(
      and(
        eq(attributionLinks.brandId, activeBrand.id),
        eq(attributionLinks.draftId, draft.id),
      ),
    )
    .limit(1);

  if (!attrRow) {
    [attrRow] = await db
      .insert(attributionLinks)
      .values({
        brandId: activeBrand.id,
        draftId: draft.id,
        code: `${draft.channel.slice(0, 2)}-${randomBytes(3).toString("hex")}`,
        targetUrl: brandRow.websiteUrl ?? "https://contoh.brandops.invalid",
        clicks: 0,
      })
      .returning({ id: attributionLinks.id, code: attributionLinks.code });
  }

  let jobStatus: "queued" | "published" | "failed" =
    parsed.data.mode === "now" ? "published" : "queued";
  let externalPostId: string | null =
    parsed.data.mode === "now"
      ? `sim-post-${randomBytes(4).toString("hex")}`
      : null;
  let errorMessage: string | null = null;
  let publishMode: "demo_simulation" | "linkedin_live" | "scheduled" =
    parsed.data.mode === "schedule" ? "scheduled" : "demo_simulation";

  if (parsed.data.mode === "now" && draft.channel === "linkedin") {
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
      publishMode = "linkedin_live";
      const accessToken = decryptToken(realLinkedinToken.encryptedAccessToken);
      const { appUrl } = getServerEnv();
      const attributionUrl = `${appUrl.replace(/\/+$/, "")}/r/${attrRow.code}`;
      const liveResult = await publishToLinkedIn({
        accessToken,
        caption: draft.caption,
        attributionUrl,
      });

      if (liveResult.ok) {
        jobStatus = "published";
        externalPostId = liveResult.externalPostId ?? null;
      } else {
        jobStatus = "failed";
        externalPostId = null;
        errorMessage =
          liveResult.errorMessage ?? "Publikasi ke LinkedIn gagal.";
      }
    }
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
        brandId: activeBrand.id,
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
            : parsed.data.mode === "schedule"
              ? "scheduled"
              : draft.status,
        scheduledAt:
          parsed.data.mode === "schedule" ? scheduledDate : draft.scheduledAt,
        updatedAt: now,
      })
      .where(eq(contentDrafts.id, draft.id));

    await tx.insert(executionTraces).values({
      brandId: activeBrand.id,
      runId: `pub-${randomBytes(4).toString("hex")}`,
      toolName: "publish_post",
      inputJson: {
        draftId: draft.id,
        channel: draft.channel,
        mode: parsed.data.mode,
        idempotencyKey,
      },
      outputJson: {
        status: jobStatus,
        externalPostId,
        errorMessage,
        mode: publishMode,
      },
      latencyMs: Date.now() - startedAt,
    });
  });

  const data = await getPublisherData(activeBrand.id);
  if (jobStatus === "failed") {
    return NextResponse.json(
      {
        error: errorMessage ?? "Publikasi ke kanal gagal.",
        deduplicated: false,
        ...data,
      },
      { status: 502 },
    );
  }

  return NextResponse.json({
    deduplicated: false,
    ...data,
  });
}
