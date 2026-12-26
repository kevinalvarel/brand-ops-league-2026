import net from "node:net";

import type { BrandFactSummary } from "@/lib/validations/inbox";

export interface BrandScoringContext {
  brandName: string;
  industry: string | null;
  targetAudience: string | null;
  toneOfVoice: string | null;
  facts: BrandFactSummary[];
}

export interface LeadScoreResult {
  score: number;
  reason: string;
}

function ipv4ToInt(ip: string): number {
  const parts = ip.split(".").map((n) => Number.parseInt(n, 10));
  return (
    ((parts[0] << 24) >>> 0) +
    ((parts[1] << 16) >>> 0) +
    ((parts[2] << 8) >>> 0) +
    (parts[3] >>> 0)
  );
}

function inIpv4Range(ipInt: number, start: string, prefixLen: number): boolean {
  const mask = prefixLen === 0 ? 0 : (~0 << (32 - prefixLen)) >>> 0;
  return (ipInt & mask) === (ipv4ToInt(start) & mask);
}

/**
 * Blocks loopback, RFC1918 private, CGNAT, link-local / cloud metadata,
 * multicast, and reserved IPv4/IPv6 addresses to prevent SSRF.
 */
export function isForbiddenIp(rawIp: string): boolean {
  const ip = rawIp.trim().toLowerCase();
  if (!ip) {
    return true;
  }

  if (net.isIPv4(ip)) {
    const ipInt = ipv4ToInt(ip);
    const blockedRanges: Array<[string, number]> = [
      ["0.0.0.0", 8],
      ["10.0.0.0", 8],
      ["100.64.0.0", 10],
      ["127.0.0.0", 8],
      ["169.254.0.0", 16],
      ["172.16.0.0", 12],
      ["192.0.0.0", 24],
      ["192.168.0.0", 16],
      ["198.18.0.0", 15],
      ["224.0.0.0", 4],
      ["240.0.0.0", 4],
    ];
    return blockedRanges.some(([cidr, bits]) => inIpv4Range(ipInt, cidr, bits));
  }

  if (net.isIPv6(ip)) {
    const clean = ip.split("%")[0];
    if (clean === "::" || clean === "::1") {
      return true;
    }
    if (clean.startsWith("::ffff:")) {
      const mapped = clean.slice("::ffff:".length);
      if (net.isIPv4(mapped)) {
        return isForbiddenIp(mapped);
      }
    }
    if (
      clean.startsWith("fc") ||
      clean.startsWith("fd") ||
      clean.startsWith("fe8") ||
      clean.startsWith("fe9") ||
      clean.startsWith("fea") ||
      clean.startsWith("feb") ||
      clean.startsWith("ff")
    ) {
      return true;
    }
    return false;
  }

  return true;
}

export function isPathAllowedByRobotsTxt(
  robotsTxt: string,
  targetPath: string
): boolean {
  const lines = robotsTxt.split(/\r?\n/);
  let currentAgents: string[] = [];
  const rules: Array<{ agent: string; allow: boolean; path: string }> = [];

  for (const rawLine of lines) {
    const line = rawLine.split("#")[0]?.trim();
    if (!line) {
      currentAgents = [];
      continue;
    }
    const colonIdx = line.indexOf(":");
    if (colonIdx === -1) {
      continue;
    }
    const directive = line.slice(0, colonIdx).trim().toLowerCase();
    const value = line.slice(colonIdx + 1).trim();

    if (directive === "user-agent") {
      currentAgents.push(value.toLowerCase());
    } else if (
      (directive === "disallow" || directive === "allow") &&
      currentAgents.length > 0
    ) {
      for (const agent of currentAgents) {
        if (agent === "*" || agent === "brandopsbot") {
          rules.push({
            agent,
            allow: directive === "allow",
            path: value,
          });
        }
      }
    }
  }

  const applicable = rules
    .filter((rule) => rule.path !== "" && targetPath.startsWith(rule.path))
    .sort((a, b) => b.path.length - a.path.length);

  if (applicable.length === 0) {
    return true;
  }

  return applicable[0].allow;
}

export function scoreLeadCandidate(
  candidate: {
    companyName: string;
    contactEmail: string | null;
    contactPhone: string | null;
    sourceUrl: string | null;
    contextText?: string;
  },
  context: BrandScoringContext,
  extraKeywords?: string
): LeadScoreResult {
  let score = 20;
  const reasons: string[] = [];

  if (candidate.contactEmail) {
    score += 25;
    reasons.push("email bisnis tersedia");
  }
  if (candidate.contactPhone) {
    score += 20;
    reasons.push("nomor telepon/WhatsApp tersedia");
  }
  if (candidate.sourceUrl) {
    score += 10;
    reasons.push("URL sumber tercatat");
  }

  const brandTokensSource = [
    context.industry?.replace(/_/g, " ") ?? "",
    context.targetAudience ?? "",
    extraKeywords ?? "",
    ...context.facts.slice(0, 4).map((f) => f.value),
  ]
    .join(" ")
    .toLowerCase();

  const keywords = Array.from(
    new Set(
      brandTokensSource
        .split(/[^a-z0-9]+/)
        .filter((word) => word.length >= 4)
        .filter(
          (word) =>
            ![
              "yang",
              "untuk",
              "dengan",
              "atau",
              "dari",
              "pada",
              "dalam",
              "kami",
              "anda",
              "sampai",
            ].includes(word)
        )
    )
  ).slice(0, 18);

  const haystack =
    `${candidate.companyName} ${candidate.contextText ?? ""}`.toLowerCase();
  const matched = keywords.filter((kw) => haystack.includes(kw));

  if (matched.length > 0) {
    const bonus = Math.min(25, matched.length * 8);
    score += bonus;
    reasons.push(`cocok dengan profil ICP (${matched.slice(0, 3).join(", ")})`);
  } else {
    reasons.push("perlu verifikasi kesesuaian kebutuhan industri");
  }

  const finalScore = Math.min(100, score);
  return {
    score: finalScore,
    reason: `Skor ${finalScore}: ${reasons.join(", ")}.`,
  };
}

export function buildGroundedOutreachDraft(params: {
  companyName: string;
  channel: "email" | "whatsapp";
  brandName: string;
  toneOfVoice: string | null;
  facts: BrandFactSummary[];
  attributionCode: string | null;
}): {
  subject: string;
  body: string;
  citedFacts: BrandFactSummary[];
} {
  const offerFact =
    params.facts.find((f) => f.category === "layanan" || f.category === "produk") ??
    params.facts[0];
  const priceOrSlaFact =
    params.facts.find((f) => f.category === "harga") ??
    params.facts.find((f) => f.id !== offerFact?.id);

  const citedFacts = [offerFact, priceOrSlaFact].filter(
    (f): f is BrandFactSummary => Boolean(f)
  );

  const linkLine = params.attributionCode
    ? `Rincian layanan dapat ditinjau di tautan /r/${params.attributionCode}.`
    : "Bila relevan, kami siap menjadwalkan diskusi singkat 15 menit minggu ini.";

  const factLine =
    citedFacts.length > 0
      ? citedFacts.map((f) => f.value).join(" ")
      : `Kami dari ${params.brandName} menyediakan solusi layanan B2B yang terukur.`;

  const subject = `Perkenalan ${params.brandName} untuk ${params.companyName}`;
  const body =
    params.channel === "whatsapp"
      ? `Halo tim ${params.companyName}, perkenalkan kami dari ${params.brandName}. ${factLine} ${linkLine}`
      : `Halo tim ${params.companyName},\n\nPerkenalkan kami dari ${params.brandName}. ${factLine}\n\n${linkLine}\n\nSalam hormat,\nTim ${params.brandName}`;

  return {
    subject,
    body,
    citedFacts,
  };
}

