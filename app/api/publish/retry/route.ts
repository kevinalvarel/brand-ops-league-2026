import { randomBytes } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";

import { getDbTx } from "@/db";
import {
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

  const parsed = retryPublishJobSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "ID job tidak valid." },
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
          eq(publishJobs.brandId, activeBrand.id)
        )
      )
      .limit(1),
  ]);

  if (!brandRow || !job) {
    return NextResponse.json(
      { error: "Job publikasi tidak ditemukan." },
      { status: 404 }
    );
  }

  if (brandRow.automationPaused) {
    return NextResponse.json(
      {
        error: "Crisis Lock aktif: tidak dapat menjalankan ulang job publikasi.",
      },
      { status: 409 }
    );
  }

  if (job.status === "published") {
    const data = await getPublisherData(activeBrand.id);
    return NextResponse.json({ deduplicated: true, ...data });
  }

  const startedAt = Date.now();
  const now = new Date();
  const externalPostId = `sim-post-${randomBytes(4).toString("hex")}`;

  await db.transaction(async (tx) => {
    await tx
      .update(publishJobs)
      .set({
        status: "published",
        retryCount: job.retryCount + 1,
        externalPostId,
        errorMessage: null,
        updatedAt: now,
      })
      .where(eq(publishJobs.id, job.id));

    await tx
      .update(contentDrafts)
      .set({
        status: "published",
        updatedAt: now,
      })
      .where(eq(contentDrafts.id, job.draftId));

    await tx.insert(executionTraces).values({
      brandId: activeBrand.id,
      runId: `pub-${randomBytes(4).toString("hex")}`,
      toolName: "retry_publish_post",
      inputJson: { jobId: job.id, idempotencyKey: job.idempotencyKey },
      outputJson: { status: "published", externalPostId },
      latencyMs: Date.now() - startedAt,
    });
  });

  const data = await getPublisherData(activeBrand.id);
  return NextResponse.json({ deduplicated: false, ...data });
}

