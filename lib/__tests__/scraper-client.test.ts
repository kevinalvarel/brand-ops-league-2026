import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  scrapeBrandUrlViaService,
  scrapeLeadsViaService,
} from "@/lib/scraper-client";

describe("lib/scraper-client (Python /scraper + local fallback)", () => {
  const originalUrl = process.env.SCRAPER_SERVICE_URL;
  const originalSecret = process.env.SCRAPER_INTERNAL_SECRET;

  afterEach(() => {
    vi.restoreAllMocks();
    if (originalUrl === undefined) {
      delete process.env.SCRAPER_SERVICE_URL;
    } else {
      process.env.SCRAPER_SERVICE_URL = originalUrl;
    }
    if (originalSecret === undefined) {
      delete process.env.SCRAPER_INTERNAL_SECRET;
    } else {
      process.env.SCRAPER_INTERNAL_SECRET = originalSecret;
    }
  });

  it("calls Python /scraper service with X-Internal-Secret when configured", async () => {
    process.env.SCRAPER_SERVICE_URL = "http://scraper.internal:8000";
    process.env.SCRAPER_INTERNAL_SECRET = "super-secret-xyz";

    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          results: [
            {
              source_url: "https://ptcontoh.co.id",
              company_name: "PT Contoh Logistik",
              contact_email: "sales@ptcontoh.co.id",
              contact_phone: "+62215000999",
              excerpt: "Distributor B2B Pulau Jawa",
            },
          ],
          skipped: [],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    const res = await scrapeLeadsViaService({
      urls: ["https://ptcontoh.co.id"],
      brandId: "brand-123",
      requestId: "req-abc",
    });

    expect(res.scraperSource).toBe("python_service");
    expect(res.outcomes).toHaveLength(1);
    expect(res.outcomes[0]?.ok).toBe(true);
    expect(res.outcomes[0]?.companyName).toBe("PT Contoh Logistik");

    const callInit = fetchSpy.mock.calls[0]?.[1];
    const headers = callInit?.headers as Record<string, string>;
    expect(headers["X-Internal-Secret"]).toBe("super-secret-xyz");
    expect(headers["X-Brand-Id"]).toBe("brand-123");
    expect(headers["X-Request-Id"]).toBe("req-abc");
  });

  it("falls back to local anti-SSRF safe scraper when SCRAPER_SERVICE_URL is unset", async () => {
    delete process.env.SCRAPER_SERVICE_URL;
    delete process.env.SCRAPER_INTERNAL_SECRET;

    const leadsRes = await scrapeLeadsViaService({
      urls: ["http://127.0.0.1:3000/internal"],
      brandId: "brand-123",
    });

    expect(leadsRes.scraperSource).toBe("local_fallback");
    expect(leadsRes.outcomes[0]?.ok).toBe(false);
    expect(leadsRes.outcomes[0]?.skipReason).toContain("anti-SSRF");

    const brandRes = await scrapeBrandUrlViaService({
      websiteUrl: "http://169.254.169.254/latest/meta-data",
      brandId: "brand-123",
    });

    expect(brandRes.scraperSource).toBe("local_fallback");
    expect(brandRes.outcome.ok).toBe(false);
    expect(brandRes.outcome.skipReason).toContain("anti-SSRF");
  });
});
