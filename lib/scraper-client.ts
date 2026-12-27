import { randomUUID } from "node:crypto";
import { z } from "zod";

import {
  safeScrapeBrandUrl,
  safeScrapePublicUrl,
  type SafeBrandScrapeOutcome,
  type SafeScrapeOutcome,
} from "@/lib/leads/safe-scraper";

const pythonLeadItemSchema = z.object({
  source_url: z.string(),
  company_name: z.string(),
  contact_email: z.string().nullable().optional(),
  contact_phone: z.string().nullable().optional(),
  excerpt: z.string().optional().default(""),
});

const pythonLeadsResponseSchema = z.object({
  results: z.array(pythonLeadItemSchema),
  skipped: z.array(
    z.object({
      url: z.string(),
      reason: z.string(),
    }),
  ),
});

const pythonBrandUrlResponseSchema = z.object({
  ok: z.boolean(),
  source_url: z.string(),
  title: z.string().nullable().optional(),
  description: z.string().nullable().optional(),
  contact_email: z.string().nullable().optional(),
  contact_phone: z.string().nullable().optional(),
  page_excerpts: z.array(z.string()).optional().default([]),
  skip_reason: z.string().nullable().optional(),
});

export interface LeadsScrapeServiceResult {
  outcomes: SafeScrapeOutcome[];
  scraperSource: "python_service" | "local_fallback";
}

export interface BrandUrlScrapeServiceResult {
  outcome: SafeBrandScrapeOutcome;
  scraperSource: "python_service" | "local_fallback";
}

function getScraperConfig(): { baseUrl: string; secret: string } | null {
  const baseUrl = process.env.SCRAPER_SERVICE_URL?.trim();
  const secret = process.env.SCRAPER_INTERNAL_SECRET?.trim();
  if (!baseUrl || !secret) {
    return null;
  }
  return { baseUrl: baseUrl.replace(/\/+$/, ""), secret };
}

export async function scrapeLeadsViaService(params: {
  urls: string[];
  brandId: string;
  requestId?: string;
}): Promise<LeadsScrapeServiceResult> {
  const config = getScraperConfig();
  if (config) {
    try {
      const response = await fetch(`${config.baseUrl}/internal/scrape/leads`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Internal-Secret": config.secret,
          "X-Brand-Id": params.brandId,
          "X-Request-Id": params.requestId ?? randomUUID(),
        },
        body: JSON.stringify({
          target_urls: params.urls.slice(0, 5),
          respect_robots: true,
        }),
        signal: AbortSignal.timeout(15_000),
      });

      if (response.ok) {
        const json = (await response.json()) as unknown;
        const parsed = pythonLeadsResponseSchema.safeParse(json);
        if (parsed.success) {
          const outcomes: SafeScrapeOutcome[] = [
            ...parsed.data.results.map((item) => ({
              ok: true,
              sourceUrl: item.source_url,
              companyName: item.company_name,
              contactEmail: item.contact_email ?? null,
              contactPhone: item.contact_phone ?? null,
              excerpt: item.excerpt,
            })),
            ...parsed.data.skipped.map((item) => ({
              ok: false,
              sourceUrl: item.url,
              skipReason: item.reason,
            })),
          ];
          return { outcomes, scraperSource: "python_service" };
        }
      }
    } catch {
      // Fall back to local safe scraper when Python /scraper is unavailable.
    }
  }

  const outcomes = await Promise.all(
    params.urls.slice(0, 5).map((url) => safeScrapePublicUrl(url)),
  );
  return { outcomes, scraperSource: "local_fallback" };
}

export async function scrapeBrandUrlViaService(params: {
  websiteUrl: string;
  brandId: string;
  requestId?: string;
}): Promise<BrandUrlScrapeServiceResult> {
  const config = getScraperConfig();
  if (config) {
    try {
      const response = await fetch(
        `${config.baseUrl}/internal/scrape/brand-url`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Internal-Secret": config.secret,
            "X-Brand-Id": params.brandId,
            "X-Request-Id": params.requestId ?? randomUUID(),
          },
          body: JSON.stringify({
            website_url: params.websiteUrl,
          }),
          signal: AbortSignal.timeout(12_000),
        },
      );

      if (response.ok) {
        const json = (await response.json()) as unknown;
        const parsed = pythonBrandUrlResponseSchema.safeParse(json);
        if (parsed.success) {
          return {
            outcome: {
              ok: parsed.data.ok,
              sourceUrl: parsed.data.source_url,
              title: parsed.data.title ?? undefined,
              description: parsed.data.description ?? null,
              contactEmail: parsed.data.contact_email ?? null,
              contactPhone: parsed.data.contact_phone ?? null,
              pageExcerpts: parsed.data.page_excerpts,
              skipReason: parsed.data.skip_reason ?? undefined,
            },
            scraperSource: "python_service",
          };
        }
      }
    } catch {
      // Fall back to local safe scraper.
    }
  }

  const outcome = await safeScrapeBrandUrl(params.websiteUrl);
  return { outcome, scraperSource: "local_fallback" };
}

