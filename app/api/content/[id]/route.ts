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
import { updateDraftSchema } from "@/lib/validations/content";

const draftIdSchema = z.uuid();

function parseScheduledDate(raw: string | null | undefined): Date | null | undefined {
  if (raw === undefined) {
    return undefined;
  }
  if (raw === null || raw.trim() === "") {
    return null;
  }
  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? null : date;
}

export async function PATCH(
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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Body JSON tidak valid." },
      { status: 400 }
    );
  }

  const parsed = updateDraftSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Validasi pembaruan draf gagal.",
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
  const [existing] = await db
    .select()
    .from(contentDrafts)
    .where(
      and(
        eq(contentDrafts.id, draftId),
        eq(contentDrafts.brandId, activeBrand.id)
      )
    )
    .limit(1);

  if (!existing) {
    return NextResponse.json(
      { error: "Draf tidak ditemukan." },
      { status: 404 }
    );
  }

  const nextScheduledAt = parseScheduledDate(parsed.data.scheduledAt);
  const startedAt = Date.now();

  await db.transaction(async (tx) => {
    await tx
      .update(contentDrafts)
      .set({
        channel: parsed.data.channel ?? existing.channel,
        caption: parsed.data.caption ?? existing.caption,
        scheduledAt:
          nextScheduledAt !== undefined ? nextScheduledAt : existing.scheduledAt,
        status: parsed.data.status ?? existing.status,
        updatedAt: new Date(),
      })
      .where(eq(contentDrafts.id, draftId));

    await tx.insert(executionTraces).values({
      brandId: activeBrand.id,
      runId: `studio-${randomBytes(4).toString("hex")}`,
      toolName: "update_content_draft",
      inputJson: { draftId },
      outputJson: { updated: true },
      latencyMs: Date.now() - startedAt,
    });
  });

  const data = await getContentStudioData(activeBrand.id);
  const draft = data.drafts.find((item) => item.id === draftId) ?? null;
  return NextResponse.json({ draft });
}

export async function DELETE(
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

  const deleted = await getDbTx()
    .delete(contentDrafts)
    .where(
      and(
        eq(contentDrafts.id, draftId),
        eq(contentDrafts.brandId, activeBrand.id)
      )
    )
    .returning({ id: contentDrafts.id });

  if (deleted.length === 0) {
    return NextResponse.json(
      { error: "Draf tidak ditemukan." },
      { status: 404 }
    );
  }

  return NextResponse.json({ deletedDraftId: draftId });
}

