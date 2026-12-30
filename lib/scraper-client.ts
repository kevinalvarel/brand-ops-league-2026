import { randomUUID } from "node:crypto";
import { z } from "zod";

import {
  defaultLocalSafeScraper,
  type LocalSafeScraper,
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

/**
 * Typed HTTP client for the stateless Python `/scraper` microservice with
 * transparent fallback to `LocalSafeScraper` when unavailable.
 */
export class ScraperServiceClient {
  constructor(
    private readonly localFallback: LocalSafeScraper = defaultLocalSafeScraper,
  ) {}

  private getConfig(): { baseUrl: string; secret: string } | null {
    const baseUrl = process.env.SCRAPER_SERVICE_URL?.trim();
    const secret = process.env.SCRAPER_INTERNAL_SECRET?.trim();
    if (!baseUrl || !secret) {
      return null;
    }
    return { baseUrl: baseUrl.replace(/\/+$/, ""), secret };
  }

  private async postInternal<TSchema extends z.ZodType>(params: {
    path: string;
    body: Record<string, unknown>;
    schema: TSchema;
    brandId: string;
    requestId?: string;
    timeoutMs: number;
  }): Promise<z.infer<TSchema> | null> {
    const config = this.getConfig();
    if (!config) {
      return null;
    }

    try {
      const response = await fetch(`${config.baseUrl}${params.path}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Internal-Secret": config.secret,
          "X-Brand-Id": params.brandId,
          "X-Request-Id": params.requestId ?? randomUUID(),
        },
        body: JSON.stringify(params.body),
        signal: AbortSignal.timeout(params.timeoutMs),
      });

      if (!response.ok) {
        return null;
      }

      const json = (await response.json()) as unknown;
      const parsed = params.schema.safeParse(json);
      return parsed.success ? parsed.data : null;
    } catch {
      return null;
    }
  }

  public async scrapeLeads(params: {
    urls: string[];
    brandId: string;
    requestId?: string;
  }): Promise<LeadsScrapeServiceResult> {
    const targetUrls = params.urls.slice(0, 5);
    const remote = await this.postInternal({
      path: "/internal/scrape/leads",
      body: { target_urls: targetUrls, respect_robots: true },
      schema: pythonLeadsResponseSchema,
      brandId: params.brandId,
      requestId: params.requestId,
      timeoutMs: 15_000,
    });

    if (remote) {
      const outcomes: SafeScrapeOutcome[] = [
        ...remote.results.map((item) => ({
          ok: true,
          sourceUrl: item.source_url,
          companyName: item.company_name,
          contactEmail: item.contact_email ?? null,
          contactPhone: item.contact_phone ?? null,
          excerpt: item.excerpt,
        })),
        ...remote.skipped.map((item) => ({
          ok: false,
          sourceUrl: item.url,
          skipReason: item.reason,
        })),
      ];
      return { outcomes, scraperSource: "python_service" };
    }

    const outcomes = await Promise.all(
      targetUrls.map((url) => this.localFallback.scrapePublicUrl(url)),
    );
    return { outcomes, scraperSource: "local_fallback" };
  }

  public async scrapeBrandUrl(params: {
    websiteUrl: string;
    brandId: string;
    requestId?: string;
  }): Promise<BrandUrlScrapeServiceResult> {
    const remote = await this.postInternal({
      path: "/internal/scrape/brand-url",
      body: { website_url: params.websiteUrl },
      schema: pythonBrandUrlResponseSchema,
      brandId: params.brandId,
      requestId: params.requestId,
      timeoutMs: 12_000,
    });

    if (remote) {
      return {
        outcome: {
          ok: remote.ok,
          sourceUrl: remote.source_url,
          title: remote.title ?? undefined,
          description: remote.description ?? null,
          contactEmail: remote.contact_email ?? null,
          contactPhone: remote.contact_phone ?? null,
          pageExcerpts: remote.page_excerpts,
          skipReason: remote.skip_reason ?? undefined,
        },
        scraperSource: "python_service",
      };
    }

    const outcome = await this.localFallback.scrapeBrandUrl(params.websiteUrl);
    return { outcome, scraperSource: "local_fallback" };
  }
}

export const defaultScraperClient = new ScraperServiceClient();

export async function scrapeLeadsViaService(params: {
  urls: string[];
  brandId: string;
  requestId?: string;
}): Promise<LeadsScrapeServiceResult> {
  return defaultScraperClient.scrapeLeads(params);
}

export async function scrapeBrandUrlViaService(params: {
  websiteUrl: string;
  brandId: string;
  requestId?: string;
}): Promise<BrandUrlScrapeServiceResult> {
  return defaultScraperClient.scrapeBrandUrl(params);
}
