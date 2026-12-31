import { isValidHttpUrl } from "@/lib/validations/onboarding";

export interface CompanyCandidate {
  url: string;
  name: string;
  reason: string;
}

// Directories and social networks are not the company's own site.
const BLOCKED_HOSTS =
  /(^|\.)(linkedin|facebook|instagram|wikipedia|youtube|twitter|x|tiktok|google|tokopedia|shopee|indeed|jobstreet|glassdoor|kompas|detik)\.(com|org|co\.id|id)$|\.invalid$/i;

// IP literals and single-label hosts are never a company's public site.
const NOT_A_SITE = /^\d+(\.\d+){3}$|^\[|^[^.]+$/;

export function hostOf(url: string): string | null {
  try {
    return new URL(url).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return null;
  }
}

/** Reads "URL | Name | reason" lines. The text is model output, so every URL is checked. */
export function parseCompanyCandidates(
  text: string,
  knownHosts: Set<string>,
): CompanyCandidate[] {
  const seen = new Set(knownHosts);
  const candidates: CompanyCandidate[] = [];

  for (const line of text.split(/\r?\n/)) {
    const raw = line.match(/https?:\/\/[^\s|<>()[\]"']+/i)?.[0];
    if (!raw) continue;
    const host = hostOf(raw);
    if (
      !host ||
      !isValidHttpUrl(raw) ||
      BLOCKED_HOSTS.test(host) ||
      NOT_A_SITE.test(host)
    ) {
      continue;
    }
    if (seen.has(host)) continue;
    seen.add(host);

    const [, name, reason] = line.split("|").map((part) => part.trim());
    candidates.push({
      url: new URL(raw).origin,
      name: name?.replace(/[*_`]/g, "").slice(0, 120) || host,
      reason: reason?.replace(/[*_`]/g, "").slice(0, 240) ?? "",
    });
    if (candidates.length === 8) break;
  }

  return candidates;
}
