import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";

import { getDbTx } from "@/db";
import { executionTraces } from "@/db/schema";
import { extractBrandFromScrapedPage } from "@/lib/agents/brand-extractor";
import {
  getActiveBrand,
  getCurrentSession,
  verifyBrandOwnershipInDb,
} from "@/lib/auth/session";
import {
  checkGuestQuota,
  checkRateLimit,
  rateLimitResponse,
} from "@/lib/rate-limit";
import { scrapeBrandUrlViaService } from "@/lib/scraper-client";
import { isValidHttpUrl } from "@/lib/validations/onboarding";

const extractUrlSchema = z.object({
  websiteUrl: z
    .string()
    .trim()
    .min(8, "Masukkan URL situs perusahaan yang valid.")
    .max(300, "URL maksimal 300 karakter.")
    .refine(
      (value) => isValidHttpUrl(value),
      "URL harus diawali http:// atau https://.",
    ),
});

export async function POST(request: Request) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Belum masuk." }, { status: 401 });
  }

  const activeBrand = getActiveBrand(session);
  if (!activeBrand) {
    return NextResponse.json(
      { error: "Brand aktif tidak ditemukan." },
      { status: 404 },
    );
  }

  const hasAccess = await verifyBrandOwnershipInDb(session, activeBrand.id);
  if (!hasAccess) {
    return NextResponse.json(
      { error: "Brand tidak dapat diakses." },
      { status: 403 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Body JSON tidak valid." },
      { status: 400 },
    );
  }

  const parsed = extractUrlSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ?? "Validasi URL situs gagal.",
      },
      { status: 400 },
    );
  }

  const rate = await checkRateLimit({
    key: `brand:extract-url:${activeBrand.id}`,
    limit: 6,
    windowMs: 5 * 60 * 1000,
  });
  if (!rate.allowed) {
    return rateLimitResponse(
      rate,
      "Terlalu banyak permintaan ekstrak situs. Tunggu sebentar sebelum mencoba lagi.",
    );
  }

  if (session.isGuest) {
    const quota = await checkGuestQuota(session.sessionId, "url_extract");
    if (!quota.allowed) {
      return rateLimitResponse(
        quota,
        "Kuota harian impor URL sesi tamu telah tercapai.",
      );
    }
  }

  const startedAt = Date.now();
  const scraped = await scrapeBrandUrlViaService({
    websiteUrl: parsed.data.websiteUrl,
    brandId: activeBrand.id,
  });

  if (!scraped.outcome.ok) {
    return NextResponse.json(
      {
        error:
          scraped.outcome.skipReason ??
          "Situs tidak dapat diakses atau ditolak oleh kebijakan keamanan anti-SSRF.",
        scraperSource: scraped.scraperSource,
      },
      { status: 422 },
    );
  }

  const extracted = await extractBrandFromScrapedPage({
    sourceUrl: scraped.outcome.sourceUrl,
    title: scraped.outcome.title ?? parsed.data.websiteUrl,
    description: scraped.outcome.description ?? null,
    contactEmail: scraped.outcome.contactEmail ?? null,
    contactPhone: scraped.outcome.contactPhone ?? null,
    pageExcerpts: scraped.outcome.pageExcerpts ?? [],
  });

  const db = getDbTx();
  await db.insert(executionTraces).values({
    brandId: activeBrand.id,
    runId: `url-${randomBytes(4).toString("hex")}`,
    toolName: "extract_brand_from_url",
    inputJson: {
      websiteUrl: parsed.data.websiteUrl,
      scraperSource: scraped.scraperSource,
    },
    outputJson: {
      factsExtracted: extracted.facts.length,
      mode: extracted.mode,
      model: extracted.model,
    },
    latencyMs: Date.now() - startedAt,
  });

  return NextResponse.json({
    profile: extracted.profile,
    facts: extracted.facts,
    mode: extracted.mode,
    scraperSource: scraped.scraperSource,
    model: extracted.model,
  });
}

