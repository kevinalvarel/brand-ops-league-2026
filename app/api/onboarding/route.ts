import { randomBytes } from "node:crypto";
import { and, asc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";

import { getDb, getDbTx } from "@/db";
import { brandFacts, brands, executionTraces } from "@/db/schema";
import {
  getActiveBrand,
  getCurrentSession,
  verifyBrandOwnershipInDb,
} from "@/lib/auth/session";
import { invalidateOutdatedFactLinks } from "@/lib/brand-hub/fact-invalidation";
import { onboardingSchema, slugifyFactKey } from "@/lib/validations/onboarding";

export async function GET() {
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

  const facts = await getDb()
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
    .where(eq(brandFacts.brandId, activeBrand.id))
    .orderBy(asc(brandFacts.createdAt));

  return NextResponse.json({
    isGuest: session.isGuest,
    brand: activeBrand,
    facts: facts.map((fact) => ({
      ...fact,
      updatedAt: fact.updatedAt.toISOString(),
    })),
  });
}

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

  const hasAccess = await verifyBrandOwnershipInDb(session, activeBrand.id);
  if (!hasAccess) {
    return NextResponse.json(
      { error: "Brand tidak dapat diakses." },
      { status: 403 }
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

  const parsed = onboardingSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Validasi data perusahaan gagal.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const startedAt = Date.now();
  const now = new Date();
  const sourceUrl = data.websiteUrl || null;

  const coreFacts: Array<{ category: string; key: string; value: string }> = [
    {
      category: "layanan",
      key: "layanan_utama",
      value: data.primaryProduct,
    },
  ];

  if (data.pricingInfo) {
    coreFacts.push({
      category: "harga",
      key: "daftar_harga_utama",
      value: data.pricingInfo,
    });
  }

  if (data.operationalHours) {
    coreFacts.push({
      category: "operasional",
      key: "jam_operasional",
      value: data.operationalHours,
    });
  }

  if (data.businessEmail) {
    coreFacts.push({
      category: "kontak",
      key: "email_bisnis",
      value: data.businessEmail,
    });
  }

  if (data.businessPhone) {
    coreFacts.push({
      category: "kontak",
      key: "whatsapp_bisnis",
      value: data.businessPhone,
    });
  }

  for (const extra of data.additionalFacts) {
    coreFacts.push({
      category: extra.category,
      key: slugifyFactKey(extra.key),
      value: extra.value,
    });
  }

  const deduplicatedFacts = Array.from(
    new Map(
      coreFacts.map((fact) => [`${fact.category}:${fact.key}`, fact])
    ).values()
  );

  const result = await getDbTx().transaction(async (tx) => {
    const [updatedBrand] = await tx
      .update(brands)
      .set({
        name: data.name,
        industry: data.industry,
        companySize: data.companySize,
        websiteUrl: data.websiteUrl || null,
        businessEmail: data.businessEmail || null,
        businessPhone: data.businessPhone || null,
        location: data.location || null,
        targetAudience: data.targetAudience,
        bio: data.bio,
        toneOfVoice: data.toneOfVoice,
        primaryChannels: data.primaryChannels,
        colors: {
          primary: data.primaryColor || "#171717",
          secondary: activeBrand.colors.secondary ?? "#525252",
          accent: data.accentColor || "#b91c1c",
        },
        onboardingCompletedAt: now,
        updatedAt: now,
      })
      .where(eq(brands.id, activeBrand.id))
      .returning({
        id: brands.id,
        name: brands.name,
        onboardingCompletedAt: brands.onboardingCompletedAt,
      });

    let factsSaved = 0;
    let invalidatedDraftCount = 0;

    for (const item of deduplicatedFacts) {
      const [existing] = await tx
        .select({
          id: brandFacts.id,
          value: brandFacts.value,
          sourceUrl: brandFacts.sourceUrl,
          version: brandFacts.version,
        })
        .from(brandFacts)
        .where(
          and(
            eq(brandFacts.brandId, activeBrand.id),
            eq(brandFacts.category, item.category),
            eq(brandFacts.key, item.key)
          )
        )
        .limit(1);

      if (!existing) {
        await tx.insert(brandFacts).values({
          brandId: activeBrand.id,
          category: item.category,
          key: item.key,
          value: item.value,
          sourceUrl,
          version: 1,
          updatedAt: now,
        });
        factsSaved += 1;
        continue;
      }

      const valueChanged = existing.value !== item.value;
      const sourceChanged = existing.sourceUrl !== sourceUrl;
      if (valueChanged || sourceChanged) {
        const nextVersion = existing.version + 1;
        await tx
          .update(brandFacts)
          .set({
            value: item.value,
            sourceUrl,
            version: nextVersion,
            updatedAt: now,
          })
          .where(eq(brandFacts.id, existing.id));

        if (valueChanged) {
          const invalidation = await invalidateOutdatedFactLinks(tx, {
            brandId: activeBrand.id,
            factId: existing.id,
            factKey: item.key,
            oldVersion: existing.version,
            newVersion: nextVersion,
            previousValue: existing.value,
            newValue: item.value,
          });
          invalidatedDraftCount += invalidation.invalidatedDraftCount;
        }
        factsSaved += 1;
      }
    }

    await tx.insert(executionTraces).values({
      brandId: activeBrand.id,
      runId: `onb-${randomBytes(4).toString("hex")}`,
      toolName: "complete_onboarding",
      inputJson: {
        isGuest: session.isGuest,
        industry: data.industry,
        channelCount: data.primaryChannels.length,
      },
      outputJson: {
        brandId: updatedBrand.id,
        factsSaved,
        invalidatedDraftCount,
      },
      latencyMs: Date.now() - startedAt,
    });

    return {
      brandId: updatedBrand.id,
      name: updatedBrand.name,
      factsSaved,
      invalidatedDraftCount,
    };
  });

  return NextResponse.json(result);
}

