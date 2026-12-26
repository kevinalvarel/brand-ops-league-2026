import { randomBytes } from "node:crypto";
import { and, asc, eq, ne } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";

import { getDb, getDbTx } from "@/db";
import { brands, executionTraces, sessions } from "@/db/schema";
import {
  getCurrentSession,
  verifyBrandOwnershipInDb,
} from "@/lib/auth/session";
import { brandProfileUpdateSchema } from "@/lib/validations/brand";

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

  const [brand] = await getDb()
    .select()
    .from(brands)
    .where(eq(brands.id, id))
    .limit(1);

  if (!brand) {
    return NextResponse.json(
      { error: "Brand tidak ditemukan." },
      { status: 404 }
    );
  }

  return NextResponse.json({ brand });
}

export async function PATCH(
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

  const parsed = brandProfileUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Validasi profil brand gagal.",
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

  const data = parsed.data;
  const startedAt = Date.now();
  const now = new Date();

  const updated = await getDbTx().transaction(async (tx) => {
    const [existing] = await tx
      .select({
        colors: brands.colors,
        onboardingCompletedAt: brands.onboardingCompletedAt,
      })
      .from(brands)
      .where(eq(brands.id, id))
      .limit(1);

    const [brand] = await tx
      .update(brands)
      .set({
        name: data.name,
        industry: data.industry,
        companySize: data.companySize,
        websiteUrl: data.websiteUrl || null,
        location: data.location || null,
        bio: data.bio,
        targetAudience: data.targetAudience,
        toneOfVoice: data.toneOfVoice,
        primaryChannels: data.primaryChannels,
        businessEmail: data.businessEmail || null,
        businessPhone: data.businessPhone || null,
        colors: {
          primary: data.primaryColor || "#171717",
          secondary: existing?.colors?.secondary ?? "#525252",
          accent: data.accentColor || "#b91c1c",
        },
        onboardingCompletedAt: existing?.onboardingCompletedAt ?? now,
        updatedAt: now,
      })
      .where(eq(brands.id, id))
      .returning();

    await tx.insert(executionTraces).values({
      brandId: id,
      runId: `brand-${randomBytes(4).toString("hex")}`,
      toolName: "update_brand_profile",
      inputJson: {
        industry: data.industry,
        channelCount: data.primaryChannels.length,
      },
      outputJson: {
        brandId: brand.id,
        name: brand.name,
      },
      latencyMs: Date.now() - startedAt,
    });

    return brand;
  });

  return NextResponse.json({
    brand: {
      ...updated,
      onboardingCompletedAt: updated.onboardingCompletedAt
        ? updated.onboardingCompletedAt.toISOString()
        : null,
    },
  });
}

export async function DELETE(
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
      { error: "Brand tidak ditemukan atau tidak dapat diakses." },
      { status: 404 }
    );
  }

  const result = await getDbTx().transaction(async (tx) => {
    const ownerClause = session.isGuest
      ? eq(brands.guestSessionId, session.sessionId)
      : session.user
        ? eq(brands.ownerUserId, session.user.id)
        : null;

    let nextActiveBrandId: string | null = null;
    if (ownerClause) {
      const [fallbackBrand] = await tx
        .select({ id: brands.id })
        .from(brands)
        .where(and(ownerClause, ne(brands.id, id)))
        .orderBy(asc(brands.createdAt))
        .limit(1);
      nextActiveBrandId = fallbackBrand?.id ?? null;
    }

    await tx
      .update(sessions)
      .set({ activeBrandId: nextActiveBrandId })
      .where(eq(sessions.id, session.sessionId));

    await tx.delete(brands).where(eq(brands.id, id));

    return { deletedBrandId: id, nextActiveBrandId };
  });

  return NextResponse.json(result);
}

