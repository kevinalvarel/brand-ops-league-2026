import { randomBytes } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";

import { getDbTx } from "@/db";
import { approvalRequests, contentDrafts, executionTraces } from "@/db/schema";
import {
  getActiveBrand,
  getCurrentSession,
  verifyBrandOwnershipInDb,
} from "@/lib/auth/session";
import { getContentStudioData } from "@/lib/content/queries";

const draftIdSchema = z.uuid();

export async function POST(
  _request: Request,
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

  const hasAccess = await verifyBrandOwnershipInDb(session, activeBrand.id);
  if (!hasAccess) {
    return NextResponse.json(
      { error: "Brand tidak dapat diakses." },
      { status: 403 }
    );
  }

  const db = getDbTx();
  const [draft] = await db
    .select()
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

  if (draft.claimStatus !== "bersumber") {
    return NextResponse.json(
      {
        error:
          "Klaim Lock aktif: draf masih memiliki klaim kedaluwarsa atau tanpa sumber. Perbaiki atau sahkan klaim pada tab Cek Klaim terlebih dahulu.",
      },
      { status: 409 }
    );
  }

  const startedAt = Date.now();
  await db.transaction(async (tx) => {
    const [approval] = await tx
      .insert(approvalRequests)
      .values({
        brandId: activeBrand.id,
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

    await tx.insert(executionTraces).values({
      brandId: activeBrand.id,
      runId: `studio-${randomBytes(4).toString("hex")}`,
      toolName: "submit_draft_approval",
      approvalId: approval.id,
      inputJson: { draftId: draft.id, channel: draft.channel },
      outputJson: { status: "pending" },
      latencyMs: Date.now() - startedAt,
    });
  });

  const data = await getContentStudioData(activeBrand.id);
  const updatedDraft = data.drafts.find((item) => item.id === draftId) ?? null;
  return NextResponse.json({ draft: updatedDraft }, { status: 201 });
}

