import { randomBytes } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";

import { getDbTx } from "@/db";
import {
  attributionLinks,
  brands,
  contentDrafts,
  executionTraces,
  publishJobs,
} from "@/db/schema";
import {
  getActiveBrand,
  getCurrentSession,
  verifyBrandOwnershipInDb,
} from "@/lib/auth/session";
import { getPublisherData } from "@/lib/publisher/queries";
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
      { status: 404 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Body JSON tidak valid." },
      { status: 400 }
    );
  }

  const parsed = publishDraftSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Validasi publikasi gagal.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }

  const hasAccess = await verifyBrandOwnershipInDb(session, activeBrand.id);
  if (!hasAccess) {
    return NextResponse.json(
      { error: "Brand tidak dapat diakses." },
      { status: 403 }
    );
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
          eq(contentDrafts.brandId, activeBrand.id)
        )
      )
      .limit(1),
  ]);

  if (!brandRow || !draft) {
    return NextResponse.json(
      { error: "Draf tidak ditemukan." },
      { status: 404 }
    );
  }

  if (brandRow.automationPaused) {
    return NextResponse.json(
      {
        error:
          "Crisis Lock aktif: Tombol Krisis sedang menahan seluruh publikasi dan penjadwalan.",
      },
      { status: 409 }
    );
  }

  if (draft.claimStatus !== "bersumber") {
    return NextResponse.json(
      {
        error:
          "Claim Lock aktif: draf masih memiliki klaim kedaluwarsa atau tanpa sumber. Perbaiki di Content Studio Cek Klaim terlebih dahulu.",
      },
      { status: 409 }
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
      { status: 400 }
    );
  }

  const outcome = await db.transaction(async (tx) => {
    const [existingJob] = await tx
      .select()
      .from(publishJobs)
      .where(eq(publishJobs.idempotencyKey, idempotencyKey))
      .limit(1);

    if (existingJob?.status === "published") {
      return { deduplicated: true };
    }

    // Ensure draft has a coded attribution link for /r/[code] tracking
    const [existingAttr] = await tx
      .select({ id: attributionLinks.id })
      .from(attributionLinks)
      .where(
        and(
          eq(attributionLinks.brandId, activeBrand.id),
          eq(attributionLinks.draftId, draft.id)
        )
      )
      .limit(1);

    if (!existingAttr) {
      await tx.insert(attributionLinks).values({
        brandId: activeBrand.id,
        draftId: draft.id,
        code: `${draft.channel.slice(0, 2)}-${randomBytes(3).toString("hex")}`,
        targetUrl: brandRow.websiteUrl ?? "https://contoh.brandops.invalid",
        clicks: 0,
      });
    }

    const jobStatus = parsed.data.mode === "now" ? "published" : "queued";
    const externalPostId =
      parsed.data.mode === "now"
        ? `sim-post-${randomBytes(4).toString("hex")}`
        : null;

    if (existingJob) {
      await tx
        .update(publishJobs)
        .set({
          status: jobStatus,
          externalPostId: existingJob.externalPostId ?? externalPostId,
          errorMessage: null,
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
        errorMessage: null,
      });
    }

    await tx
      .update(contentDrafts)
      .set({
        status: parsed.data.mode === "now" ? "published" : "scheduled",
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
        mode: parsed.data.mode,
        idempotencyKey,
      },
      outputJson: {
        status: jobStatus,
        externalPostId,
        mode: "demo_simulation",
      },
      latencyMs: Date.now() - startedAt,
    });

    return { deduplicated: false };
  });

  const data = await getPublisherData(activeBrand.id);
  return NextResponse.json({
    deduplicated: outcome.deduplicated,
    ...data,
  });
}

