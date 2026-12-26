import { randomBytes } from "node:crypto";
import { and, asc, eq, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";

import { getDb, getDbTx } from "@/db";
import { brandFacts, draftFactLinks, executionTraces } from "@/db/schema";
import {
  getCurrentSession,
  verifyBrandOwnershipInDb,
} from "@/lib/auth/session";
import { createBrandFactSchema } from "@/lib/validations/brand";
import { slugifyFactKey } from "@/lib/validations/onboarding";

const brandIdParamSchema = z.uuid();

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Belum masuk." }, { status: 401 });
  }

  const { id } = await context.params;
  if (!brandIdParamSchema.safeParse(id).success) {
    return NextResponse.json({ error: "ID brand tidak valid." }, { status: 400 });
  }

  const hasAccess = await verifyBrandOwnershipInDb(session, id);
  if (!hasAccess) {
    return NextResponse.json(
      { error: "Brand tidak ditemukan." },
      { status: 404 }
    );
  }

  const db = getDb();
  const [facts, linkCounts] = await Promise.all([
    db
      .select({
        id: brandFacts.id,
        category: brandFacts.category,
        key: brandFacts.key,
        value: brandFacts.value,
        sourceUrl: brandFacts.sourceUrl,
        version: brandFacts.version,
        updatedAt: brandFacts.updatedAt,
      })
      .from(brandFacts)
      .where(eq(brandFacts.brandId, id))
      .orderBy(asc(brandFacts.category), asc(brandFacts.key)),
    db
      .select({
        factId: draftFactLinks.factId,
        draftCount: sql<number>`count(distinct ${draftFactLinks.draftId})::int`,
      })
      .from(draftFactLinks)
      .where(eq(draftFactLinks.brandId, id))
      .groupBy(draftFactLinks.factId),
  ]);

  const countMap = new Map(
    linkCounts.map((row) => [row.factId, Number(row.draftCount)])
  );

  return NextResponse.json({
    facts: facts.map((fact) => ({
      ...fact,
      updatedAt: fact.updatedAt.toISOString(),
      linkedDraftCount: countMap.get(fact.id) ?? 0,
    })),
  });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Belum masuk." }, { status: 401 });
  }

  const { id } = await context.params;
  if (!brandIdParamSchema.safeParse(id).success) {
    return NextResponse.json({ error: "ID brand tidak valid." }, { status: 400 });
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

  const parsed = createBrandFactSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Validasi fakta gagal.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }

  const hasAccess = await verifyBrandOwnershipInDb(session, id);
  if (!hasAccess) {
    return NextResponse.json(
      { error: "Brand tidak ditemukan atau tidak dapat diakses." },
      { status: 404 }
    );
  }

  const normalizedKey = slugifyFactKey(parsed.data.key);
  const startedAt = Date.now();
  const db = getDbTx();

  const existingDuplicate = await db
    .select({ id: brandFacts.id })
    .from(brandFacts)
    .where(
      and(
        eq(brandFacts.brandId, id),
        eq(brandFacts.category, parsed.data.category),
        eq(brandFacts.key, normalizedKey)
      )
    )
    .limit(1);

  if (existingDuplicate.length > 0) {
    return NextResponse.json(
      {
        error: `Fakta dengan kategori "${parsed.data.category}" dan kunci "${normalizedKey}" sudah ada. Sunting fakta tersebut agar riwayat versi tetap terjaga.`,
      },
      { status: 409 }
    );
  }

  const created = await db.transaction(async (tx) => {
    const [fact] = await tx
      .insert(brandFacts)
      .values({
        brandId: id,
        category: parsed.data.category,
        key: normalizedKey,
        value: parsed.data.value,
        sourceUrl: parsed.data.sourceUrl || null,
        version: 1,
      })
      .returning();

    await tx.insert(executionTraces).values({
      brandId: id,
      runId: `fact-${randomBytes(4).toString("hex")}`,
      toolName: "create_brand_fact",
      inputJson: {
        category: fact.category,
        key: fact.key,
      },
      outputJson: {
        factId: fact.id,
        version: fact.version,
      },
      latencyMs: Date.now() - startedAt,
    });

    return fact;
  });

  return NextResponse.json(
    {
      fact: {
        id: created.id,
        category: created.category,
        key: created.key,
        value: created.value,
        sourceUrl: created.sourceUrl,
        version: created.version,
        updatedAt: created.updatedAt.toISOString(),
        linkedDraftCount: 0,
      },
    },
    { status: 201 }
  );
}

