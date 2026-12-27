import { randomBytes } from "node:crypto";
import { asc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";

import { getDbTx } from "@/db";
import { brandFacts, executionTraces, leads } from "@/db/schema";
import { scoreLeadWithAgent } from "@/lib/agents/lead-scorer";
import {
  getActiveBrand,
  getCurrentSession,
  verifyBrandOwnershipInDb,
} from "@/lib/auth/session";
import { normalizeEmailKey, normalizePhoneDigits } from "@/lib/leads/csv-parser";
import { getLeadsForBrand } from "@/lib/leads/queries";
import {
  checkGuestQuota,
  checkRateLimit,
  rateLimitResponse,
} from "@/lib/rate-limit";
import { scrapeLeadsViaService } from "@/lib/scraper-client";
import {
  parseTargetUrlsInput,
  scrapeLeadsSchema,
} from "@/lib/validations/leads";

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

  const parsed = scrapeLeadsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Validasi URL target gagal.",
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

  const brandRate = await checkRateLimit({
    key: `leads:scrape:${activeBrand.id}`,
    limit: 5,
    windowMs: 5 * 60 * 1000,
  });
  if (!brandRate.allowed) {
    return rateLimitResponse(
      brandRate,
      "Batas permintaan ekstrak situs tercapai. Tunggu sebentar sebelum mencoba lagi."
    );
  }

  if (session.isGuest) {
    const quota = await checkGuestQuota(session.sessionId, "scrape");
    if (!quota.allowed) {
      return rateLimitResponse(
        quota,
        "Kuota harian ekstrak situs untuk sesi tamu telah tercapai."
      );
    }
  }

  const { validUrls, invalidEntries } = parseTargetUrlsInput(
    parsed.data.urlsText
  );
  const skipped: Array<{ url: string; reason: string }> = invalidEntries.map(
    (entry) => ({ url: entry.input, reason: entry.reason })
  );

  if (validUrls.length === 0) {
    return NextResponse.json(
      {
        error: "Tidak ada URL valid yang dapat diproses.",
        skipped,
      },
      { status: 400 }
    );
  }

  const db = getDbTx();
  const [existingLeads, facts] = await Promise.all([
    db
      .select({
        contactEmail: leads.contactEmail,
        contactPhone: leads.contactPhone,
        sourceUrl: leads.sourceUrl,
      })
      .from(leads)
      .where(eq(leads.brandId, activeBrand.id)),
    db
      .select({
        id: brandFacts.id,
        category: brandFacts.category,
        key: brandFacts.key,
        value: brandFacts.value,
        version: brandFacts.version,
      })
      .from(brandFacts)
      .where(eq(brandFacts.brandId, activeBrand.id))
      .orderBy(asc(brandFacts.category)),
  ]);

  const seenEmails = new Set(
    existingLeads.map((l) => normalizeEmailKey(l.contactEmail)).filter(Boolean)
  );
  const seenPhones = new Set(
    existingLeads
      .map((l) => normalizePhoneDigits(l.contactPhone))
      .filter((p) => p.length >= 6)
  );
  const seenUrls = new Set(
    existingLeads.map((l) => l.sourceUrl?.trim()).filter(Boolean)
  );

  const startedAt = Date.now();
  const { outcomes: scrapeOutcomes, scraperSource } =
    await scrapeLeadsViaService({
      urls: validUrls,
      brandId: activeBrand.id,
    });
  let scorerMode: "agent_gemini" | "deterministic_fallback" =
    "deterministic_fallback";

  const toInsert: Array<{
    brandId: string;
    companyName: string;
    contactEmail: string | null;
    contactPhone: string | null;
    sourceUrl: string;
    score: number;
    scoreReason: string;
  }> = [];

  for (const outcome of scrapeOutcomes) {
    if (!outcome.ok || !outcome.companyName) {
      skipped.push({
        url: outcome.sourceUrl,
        reason: outcome.skipReason ?? "Gagal mengekstrak kontak dari situs.",
      });
      continue;
    }

    const emailKey = normalizeEmailKey(outcome.contactEmail);
    const phoneKey = normalizePhoneDigits(outcome.contactPhone);

    if (
      seenUrls.has(outcome.sourceUrl) ||
      (emailKey && seenEmails.has(emailKey)) ||
      (phoneKey.length >= 6 && seenPhones.has(phoneKey))
    ) {
      skipped.push({
        url: outcome.sourceUrl,
        reason: "Dilewati: prospek atau kontak sudah tersimpan sebelumnya.",
      });
      continue;
    }

    if (emailKey) {
      seenEmails.add(emailKey);
    }
    if (phoneKey.length >= 6) {
      seenPhones.add(phoneKey);
    }
    seenUrls.add(outcome.sourceUrl);

    const scored = await scoreLeadWithAgent(
      {
        companyName: outcome.companyName,
        contactEmail: outcome.contactEmail ?? null,
        contactPhone: outcome.contactPhone ?? null,
        sourceUrl: outcome.sourceUrl,
        contextText: outcome.excerpt,
      },
      {
        brandName: activeBrand.name,
        industry: activeBrand.industry,
        targetAudience: activeBrand.targetAudience,
        toneOfVoice: activeBrand.toneOfVoice,
        facts,
      },
      parsed.data.icpKeywords
    );
    scorerMode = scored.mode;

    toInsert.push({
      brandId: activeBrand.id,
      companyName: outcome.companyName,
      contactEmail: outcome.contactEmail ?? null,
      contactPhone: outcome.contactPhone ?? null,
      sourceUrl: outcome.sourceUrl,
      score: scored.score,
      scoreReason: scored.reason,
    });
  }

  let createdCount = 0;
  await db.transaction(async (tx) => {
    if (toInsert.length > 0) {
      const inserted = await tx
        .insert(leads)
        .values(toInsert)
        .returning({ id: leads.id });
      createdCount = inserted.length;
    }

    await tx.insert(executionTraces).values({
      brandId: activeBrand.id,
      runId: `scrape-${randomBytes(4).toString("hex")}`,
      toolName: "find_leads",
      inputJson: {
        urlCount: validUrls.length,
        icpKeywords: parsed.data.icpKeywords ?? null,
      },
      outputJson: {
        createdCount,
        skippedCount: skipped.length,
        scraperSource,
        scorerMode,
      },
      latencyMs: Date.now() - startedAt,
    });
  });

  const data = await getLeadsForBrand(activeBrand.id);

  return NextResponse.json({
    createdCount,
    skipped,
    scraperSource,
    scorerMode,
    leads: data.leads,
  });
}
