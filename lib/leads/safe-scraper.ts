import "server-only";

import dns from "node:dns/promises";
import net from "node:net";

import { isForbiddenIp, isPathAllowedByRobotsTxt } from "./scoring";

export interface SafeScrapeOutcome {
  ok: boolean;
  sourceUrl: string;
  companyName?: string;
  contactEmail?: string | null;
  contactPhone?: string | null;
  excerpt?: string;
  skipReason?: string;
}

export interface SafeBrandScrapeOutcome {
  ok: boolean;
  sourceUrl: string;
  title?: string;
  description?: string | null;
  contactEmail?: string | null;
  contactPhone?: string | null;
  pageExcerpts?: string[];
  skipReason?: string;
}

interface ExtractedHtmlContacts {
  companyName: string;
  contactEmail: string | null;
  contactPhone: string | null;
  plainText: string;
}

type FetchPageSuccess = {
  ok: true;
  parsedUrl: URL;
  html: string;
  extracted: ExtractedHtmlContacts;
};

type FetchPageFailure = {
  ok: false;
  sourceUrl: string;
  skipReason: string;
};

/**
 * Local anti-SSRF and robots.txt-compliant scraper used as a deterministic
 * fallback when the external Python `/scraper` service is not configured.
 */
export class LocalSafeScraper {
  private async assertSafePublicHost(rawUrl: string): Promise<URL> {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      throw new Error("Hanya skema http:// dan https:// yang diizinkan.");
    }
    if (parsed.username || parsed.password) {
      throw new Error("URL tidak boleh mengandung kredensial.");
    }

    const hostname = parsed.hostname.toLowerCase();
    if (
      hostname === "localhost" ||
      hostname.endsWith(".local") ||
      hostname.endsWith(".internal")
    ) {
      throw new Error(
        "Host lokal atau internal ditolak oleh kebijakan anti-SSRF.",
      );
    }

    if (net.isIP(hostname)) {
      if (isForbiddenIp(hostname)) {
        throw new Error(
          "Alamat IP privat/loopback ditolak oleh kebijakan anti-SSRF.",
        );
      }
      return parsed;
    }

    const records = await dns.lookup(hostname, { all: true });
    if (records.length === 0) {
      throw new Error("Domain tidak dapat di-resolve melalui DNS.");
    }
    for (const record of records) {
      if (isForbiddenIp(record.address)) {
        throw new Error(
          `Domain mengarah ke alamat IP terlarang (${record.address}).`,
        );
      }
    }

    return parsed;
  }

  private async fetchBoundedText(
    url: string,
    timeoutMs: number,
    maxBytes: number,
  ): Promise<{ status: number; contentType: string; text: string }> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(url, {
        method: "GET",
        redirect: "manual",
        signal: controller.signal,
        headers: {
          "User-Agent": "BrandOpsBot/1.0 (+https://brandops.local/safe-scraper)",
          Accept: "text/html,text/plain;q=0.8",
        },
      });

      if (response.status >= 300 && response.status < 400) {
        throw new Error(
          `Redirect (${response.status}) ditolak demi mencegah pengalihan ke host internal.`,
        );
      }

      const contentType = response.headers.get("content-type") ?? "";
      const buffer = await response.arrayBuffer();
      const sliced =
        buffer.byteLength > maxBytes ? buffer.slice(0, maxBytes) : buffer;
      const text = new TextDecoder("utf-8", { fatal: false }).decode(sliced);

      return { status: response.status, contentType, text };
    } finally {
      clearTimeout(timer);
    }
  }

  private extractContactsFromHtml(
    html: string,
    hostname: string,
  ): ExtractedHtmlContacts {
    const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const rawTitle = titleMatch?.[1]?.replace(/\s+/g, " ").trim() ?? "";
    const cleanedTitle = rawTitle.split(/\s+[|\-–]\s+/)[0]?.trim() ?? "";

    const withoutScripts = html
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ");

    const mailtoMatches = Array.from(
      withoutScripts.matchAll(
        /mailto:([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/gi,
      ),
    ).map((m) => m[1].toLowerCase());

    const plainText = withoutScripts
      .replace(/<[^>]+>/g, " ")
      .replace(/&nbsp;/gi, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 6000);

    const inlineEmailMatches = Array.from(
      plainText.matchAll(/\b([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})\b/g),
    )
      .map((m) => m[1].toLowerCase())
      .filter(
        (email) =>
          !email.endsWith(".png") &&
          !email.endsWith(".jpg") &&
          !email.includes("sentry"),
      );

    const contactEmail = mailtoMatches[0] ?? inlineEmailMatches[0] ?? null;

    const phoneMatch = plainText.match(/(?:\+62|62|08)[\d\s()-]{7,16}\d/);
    const contactPhone = phoneMatch
      ? phoneMatch[0].replace(/\s+/g, " ").trim()
      : null;

    const fallbackName =
      hostname.replace(/^www\./, "").split(".")[0] ?? hostname;
    const companyName =
      cleanedTitle.length >= 2 && cleanedTitle.length <= 100
        ? cleanedTitle
        : fallbackName.toUpperCase();

    return {
      companyName,
      contactEmail,
      contactPhone,
      plainText,
    };
  }

  private async validateAndFetchPage(
    rawUrl: string,
  ): Promise<FetchPageSuccess | FetchPageFailure> {
    let parsedUrl: URL;
    try {
      parsedUrl = await this.assertSafePublicHost(rawUrl);
    } catch (error) {
      return {
        ok: false,
        sourceUrl: rawUrl,
        skipReason:
          error instanceof Error ? error.message : "URL gagal divalidasi.",
      };
    }

    const origin = parsedUrl.origin;
    const targetPath = `${parsedUrl.pathname}${parsedUrl.search}`;

    try {
      const robots = await this.fetchBoundedText(
        `${origin}/robots.txt`,
        3000,
        64_000,
      );
      if (
        robots.status >= 200 &&
        robots.status < 300 &&
        !isPathAllowedByRobotsTxt(robots.text, targetPath)
      ) {
        return {
          ok: false,
          sourceUrl: rawUrl,
          skipReason: "Dilewati: akses dilarang oleh robots.txt situs tujuan.",
        };
      }
    } catch {
      // Missing or unreachable robots.txt is treated neutrally.
    }

    try {
      const page = await this.fetchBoundedText(
        parsedUrl.toString(),
        5000,
        512_000,
      );
      if (page.status < 200 || page.status >= 400) {
        return {
          ok: false,
          sourceUrl: rawUrl,
          skipReason: `Situs mengembalikan status HTTP ${page.status}.`,
        };
      }

      return {
        ok: true,
        parsedUrl,
        html: page.text,
        extracted: this.extractContactsFromHtml(page.text, parsedUrl.hostname),
      };
    } catch (error) {
      return {
        ok: false,
        sourceUrl: rawUrl,
        skipReason:
          error instanceof Error
            ? `Gagal mengambil halaman: ${error.message}`
            : "Gagal menghubungi situs tujuan.",
      };
    }
  }

  public async scrapeBrandUrl(rawUrl: string): Promise<SafeBrandScrapeOutcome> {
    const fetched = await this.validateAndFetchPage(rawUrl);
    if (!fetched.ok) {
      return fetched;
    }

    const metaDescMatch = fetched.html.match(
      /<meta[^>]+name=["']description["'][^>]+content=["']([^"']{5,400})["']/i,
    );
    const description = metaDescMatch?.[1]?.trim() ?? null;

    const pageExcerpts = fetched.extracted.plainText
      .split(/(?<=[.!?])\s+/)
      .map((chunk) => chunk.trim())
      .filter((chunk) => chunk.length >= 25)
      .slice(0, 8);

    return {
      ok: true,
      sourceUrl: fetched.parsedUrl.toString(),
      title: fetched.extracted.companyName,
      description,
      contactEmail: fetched.extracted.contactEmail,
      contactPhone: fetched.extracted.contactPhone,
      pageExcerpts,
    };
  }

  public async scrapePublicUrl(rawUrl: string): Promise<SafeScrapeOutcome> {
    const fetched = await this.validateAndFetchPage(rawUrl);
    if (!fetched.ok) {
      return fetched;
    }

    return {
      ok: true,
      sourceUrl: fetched.parsedUrl.toString(),
      companyName: fetched.extracted.companyName,
      contactEmail: fetched.extracted.contactEmail,
      contactPhone: fetched.extracted.contactPhone,
      excerpt: fetched.extracted.plainText.slice(0, 600),
    };
  }
}

export const defaultLocalSafeScraper = new LocalSafeScraper();

export async function safeScrapeBrandUrl(
  rawUrl: string,
): Promise<SafeBrandScrapeOutcome> {
  return defaultLocalSafeScraper.scrapeBrandUrl(rawUrl);
}

export async function safeScrapePublicUrl(
  rawUrl: string,
): Promise<SafeScrapeOutcome> {
  return defaultLocalSafeScraper.scrapePublicUrl(rawUrl);
}
