import { randomBytes } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";

import { getDbTx } from "@/db";
import { contentDrafts, executionTraces } from "@/db/schema";
import {
  getActiveBrand,
  getCurrentSession,
  verifyBrandOwnershipInDb,
} from "@/lib/auth/session";
import { getContentStudioData } from "@/lib/content/queries";
import { mediaJobSchema } from "@/lib/validations/content";

const draftIdSchema = z.uuid();

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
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

  const { id: draftId } = await context.params;
  if (!draftIdSchema.safeParse(draftId).success) {
    return NextResponse.json({ error: "ID draf tidak valid." }, { status: 400 });
  }

  let body: unknown = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }

  const parsed = mediaJobSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validasi arahan visual gagal." },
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
  const [draft] = await db
    .select({ id: contentDrafts.id })
    .from(contentDrafts)
    .where(
      and(
        eq(contentDrafts.id, draftId),
        eq(contentDrafts.brandId, activeBrand.id)
      )
    )
    .limit(1);

  if (!draft) {
    return NextResponse.json(
      { error: "Draf tidak ditemukan." },
      { status: 404 }
    );
  }

  const jobId = `sim-img-${randomBytes(4).toString("hex")}`;
  const startedAt = Date.now();

  await db.transaction(async (tx) => {
    await tx
      .update(contentDrafts)
      .set({
        mediaJobId: jobId,
        updatedAt: new Date(),
      })
      .where(eq(contentDrafts.id, draft.id));

    await tx.insert(executionTraces).values({
      brandId: activeBrand.id,
      runId: `media-${randomBytes(4).toString("hex")}`,
      toolName: "generate_asset",
      inputJson: {
        draftId: draft.id,
        assetType: "image",
        brief: parsed.data.brief ?? null,
        mode: "demo_queue_placeholder",
      },
      outputJson: {
        jobId,
        status: "queued",
      },
      latencyMs: Date.now() - startedAt,
    });
  });

  const data = await getContentStudioData(activeBrand.id);
  const updatedDraft = data.drafts.find((item) => item.id === draftId) ?? null;
  return NextResponse.json({ jobId, draft: updatedDraft }, { status: 202 });
}

