import { randomBytes } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";

import { getDbTx } from "@/db";
import { brandFacts, executionTraces } from "@/db/schema";
import {
  getCurrentSession,
  verifyBrandOwnershipInDb,
} from "@/lib/auth/session";
import { invalidateOutdatedFactLinks } from "@/lib/brand-hub/fact-invalidation";
import { updateBrandFactSchema } from "@/lib/validations/brand";
import { slugifyFactKey } from "@/lib/validations/onboarding";

const paramsSchema = z.object({
  id: z.uuid(),
  factId: z.uuid(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string; factId: string }> }
) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Belum masuk." }, { status: 401 });
  }

  const rawParams = await context.params;
  const parsedParams = paramsSchema.safeParse(rawParams);
  if (!parsedParams.success) {
    return NextResponse.json(
      { error: "Parameter brand atau fakta tidak valid." },
      { status: 400 }
    );
  }

  const { id: brandId, factId } = parsedParams.data;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Body JSON tidak valid." },
      { status: 400 }
    );
  }

  const parsed = updateBrandFactSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Validasi fakta gagal.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }

  const hasAccess = await verifyBrandOwnershipInDb(session, brandId);
  if (!hasAccess) {
    return NextResponse.json(
      { error: "Brand tidak ditemukan atau tidak dapat diakses." },
      { status: 404 }
    );
  }

  const normalizedKey = slugifyFactKey(parsed.data.key);
  const nextSourceUrl = parsed.data.sourceUrl || null;
  const startedAt = Date.now();
  const db = getDbTx();

  const [existing] = await db
    .select()
    .from(brandFacts)
    .where(and(eq(brandFacts.id, factId), eq(brandFacts.brandId, brandId)))
    .limit(1);

  if (!existing) {
    return NextResponse.json(
      { error: "Fakta tidak ditemukan." },
      { status: 404 }
    );
  }

  const valueChanged = existing.value !== parsed.data.value;
  const metaChanged =
    existing.category !== parsed.data.category ||
    existing.key !== normalizedKey ||
    existing.sourceUrl !== nextSourceUrl;

  if (!valueChanged && !metaChanged) {
    return NextResponse.json({
      fact: {
        id: existing.id,
        category: existing.category,
        key: existing.key,
        value: existing.value,
        sourceUrl: existing.sourceUrl,
        version: existing.version,
        updatedAt: existing.updatedAt.toISOString(),
      },
      invalidatedDraftCount: 0,
      approvalCreatedCount: 0,
    });
  }

  const nextVersion = existing.version + 1;
  const now = new Date();

  const result = await db.transaction(async (tx) => {
    const [updated] = await tx
      .update(brandFacts)
      .set({
        category: parsed.data.category,
        key: normalizedKey,
        value: parsed.data.value,
        sourceUrl: nextSourceUrl,
        version: nextVersion,
        updatedAt: now,
      })
      .where(and(eq(brandFacts.id, factId), eq(brandFacts.brandId, brandId)))
      .returning();

    const invalidation = valueChanged
      ? await invalidateOutdatedFactLinks(tx, {
          brandId,
          factId,
          factKey: updated.key,
          oldVersion: existing.version,
          newVersion: nextVersion,
          previousValue: existing.value,
          newValue: updated.value,
        })
      : { invalidatedDraftCount: 0, approvalCreatedCount: 0 };

    await tx.insert(executionTraces).values({
      brandId,
      runId: `fact-${randomBytes(4).toString("hex")}`,
      toolName: "update_brand_fact",
      inputJson: {
        factId,
        key: updated.key,
        oldVersion: existing.version,
      },
      outputJson: {
        newVersion: updated.version,
        invalidatedDraftCount: invalidation.invalidatedDraftCount,
        approvalCreatedCount: invalidation.approvalCreatedCount,
      },
      latencyMs: Date.now() - startedAt,
    });

    return {
      fact: updated,
      ...invalidation,
    };
  });

  return NextResponse.json({
    fact: {
      id: result.fact.id,
      category: result.fact.category,
      key: result.fact.key,
      value: result.fact.value,
      sourceUrl: result.fact.sourceUrl,
      version: result.fact.version,
      updatedAt: result.fact.updatedAt.toISOString(),
    },
    invalidatedDraftCount: result.invalidatedDraftCount,
    approvalCreatedCount: result.approvalCreatedCount,
  });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string; factId: string }> }
) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Belum masuk." }, { status: 401 });
  }

  const rawParams = await context.params;
  const parsedParams = paramsSchema.safeParse(rawParams);
  if (!parsedParams.success) {
    return NextResponse.json(
      { error: "Parameter brand atau fakta tidak valid." },
      { status: 400 }
    );
  }

  const { id: brandId, factId } = parsedParams.data;

  const hasAccess = await verifyBrandOwnershipInDb(session, brandId);
  if (!hasAccess) {
    return NextResponse.json(
      { error: "Brand tidak ditemukan atau tidak dapat diakses." },
      { status: 404 }
    );
  }

  const startedAt = Date.now();
  const deleted = await getDbTx().transaction(async (tx) => {
    const [removed] = await tx
      .delete(brandFacts)
      .where(and(eq(brandFacts.id, factId), eq(brandFacts.brandId, brandId)))
      .returning({
        id: brandFacts.id,
        key: brandFacts.key,
      });

    if (!removed) {
      return null;
    }

    await tx.insert(executionTraces).values({
      brandId,
      runId: `fact-${randomBytes(4).toString("hex")}`,
      toolName: "delete_brand_fact",
      inputJson: { factId },
      outputJson: { deletedKey: removed.key },
      latencyMs: Date.now() - startedAt,
    });

    return removed;
  });

  if (!deleted) {
    return NextResponse.json(
      { error: "Fakta tidak ditemukan." },
      { status: 404 }
    );
  }

  return NextResponse.json({ deletedFactId: deleted.id });
}

