import { z } from "zod";

import {
  claimTokenRegex,
  textContainsToken,
} from "@/lib/claims/claim-text";

export const CONTENT_CHANNELS = [
  { value: "linkedin", label: "LinkedIn (OAuth)" },
  { value: "instagram", label: "Instagram Graph" },
  { value: "x", label: "X (Twitter)" },
  { value: "email", label: "Email (Google OAuth)" },
  { value: "whatsapp", label: "WhatsApp Business (Meta OAuth)" },
] as const;

export const CONTENT_CHANNEL_VALUES = [
  "linkedin",
  "instagram",
  "x",
  "whatsapp",
  "email",
] as const;

// Published platform limits for a single post or message.
export const CHANNEL_CHARACTER_LIMITS: Record<string, number> = {
  linkedin: 3000,
  instagram: 2200,
  x: 280,
  whatsapp: 4096,
};

export const REVIEW_CATEGORIES = [
  "gaya_bahasa",
  "klaim_berisiko",
  "format_kanal",
  "keberatan_pembeli",
] as const;

export interface ReviewSuggestion {
  id: string;
  category: (typeof REVIEW_CATEGORIES)[number];
  issue: string;
  suggestion: string;
  find: string | null;
  replacement: string | null;
}

export const DRAFT_STATUS_VALUES = [
  "draft",
  "on_hold",
  "ready",
  "scheduled",
  "published",
] as const;

export type ContentChannelValue = (typeof CONTENT_CHANNEL_VALUES)[number];
export type DraftStatusValue = (typeof DRAFT_STATUS_VALUES)[number];
export type ClaimStatusValue = "bersumber" | "kedaluwarsa" | "tanpa_sumber";

export const createDraftSchema = z.object({
  channel: z.enum(CONTENT_CHANNEL_VALUES),
  caption: z
    .string()
    .trim()
    .min(10, "Caption minimal 10 karakter.")
    .max(2200, "Caption maksimal 2200 karakter."),
  scheduledAt: z.string().trim().optional(),
  campaignId: z.uuid("ID kampanye tidak valid.").optional().or(z.literal("")),
});

export const updateDraftSchema = z.object({
  channel: z.enum(CONTENT_CHANNEL_VALUES).optional(),
  caption: z
    .string()
    .trim()
    .min(10, "Caption minimal 10 karakter.")
    .max(2200, "Caption maksimal 2200 karakter.")
    .optional(),
  scheduledAt: z.string().trim().nullable().optional(),
  status: z.enum(["draft", "ready", "scheduled"]).optional(),
});

export const claimActionSchema = z.object({
  action: z.enum(["sync_version", "approve_manual"]),
});

export const mediaJobSchema = z.object({
  brief: z
    .string()
    .trim()
    .max(400, "Arahan visual maksimal 400 karakter.")
    .optional(),
});

export const videoRequestSchema = z.object({
  brief: z
    .string()
    .trim()
    .max(400, "Arahan visual maksimal 400 karakter.")
    .optional(),
  aspectRatio: z.enum(["16:9", "9:16"]).default("16:9"),
});

export const draftReviewSchema = z.object({
  channel: z.enum(CONTENT_CHANNEL_VALUES),
  caption: z
    .string()
    .trim()
    .min(10, "Caption minimal 10 karakter.")
    .max(2200, "Caption maksimal 2200 karakter."),
});

/** Applies the suggestions the user picked. Advice without a replacement is skipped. */
export function applySuggestions(
  caption: string,
  chosen: ReviewSuggestion[],
): string {
  return chosen.reduce((text, { find, replacement }) => {
    if (replacement === null) return text;
    if (find === null) return `${text.trimEnd()}\n\n${replacement}`;
    return text.replace(find, () => replacement);
  }, caption);
}

export interface StudioFactRef {
  id: string;
  category: string;
  key: string;
  value: string;
  version: number;
  sourceUrl: string | null;
}

export interface ExtractedClaim {
  claimText: string;
  status: ClaimStatusValue;
  factId: string | null;
  factVersionUsed: number;
}

export interface FactLinkForHighlight {
  id: string;
  claimText: string;
  status: ClaimStatusValue;
  factId: string | null;
  factKey: string;
  factVersionUsed: number;
  currentVersion: number;
}

export interface CaptionSegment {
  text: string;
  link: FactLinkForHighlight | null;
}

/**
 * Deterministic claim extraction: every number+unit phrase must appear in a brand fact.
 * Also the fallback when Gemini is unavailable.
 */
export function extractClaimChecks(
  caption: string,
  facts: StudioFactRef[]
): ExtractedClaim[] {
  const results: ExtractedClaim[] = [];
  const seenClaims = new Set<string>();
  const matches = caption.match(claimTokenRegex()) ?? [];
  const sentences = caption
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  for (const rawMatch of matches) {
    const normalizedMatch = rawMatch.toLowerCase().replace(/\s+/g, " ").trim();
    if (seenClaims.has(normalizedMatch)) {
      continue;
    }
    seenClaims.add(normalizedMatch);

    const matchedFact = facts.find((fact) =>
      textContainsToken(fact.value, rawMatch)
    );

    if (matchedFact) {
      results.push({
        claimText: rawMatch,
        status: "bersumber",
        factId: matchedFact.id,
        factVersionUsed: matchedFact.version,
      });
      continue;
    }

    const containingPhrase =
      sentences
        .find((s) => s.toLowerCase().includes(normalizedMatch))
        ?.slice(0, 120) ?? rawMatch;
    results.push({
      claimText: containingPhrase.length <= 60 ? containingPhrase : rawMatch,
      status: "tanpa_sumber",
      factId: null,
      factVersionUsed: 0,
    });
  }

  return results;
}

/** True when every number in the text appears in a brand fact. */
export function isGroundedText(
  text: string,
  facts: Array<{ id: string; value: string; version: number }>
): boolean {
  return extractClaimChecks(
    text,
    facts.map((fact) => ({
      ...fact,
      category: "",
      key: "",
      sourceUrl: null,
    }))
  ).every((claim) => claim.status === "bersumber");
}

export function computeOverallClaimStatus(
  links: Array<{ status: ClaimStatusValue }>
): ClaimStatusValue {
  if (links.length === 0) {
    return "bersumber";
  }
  if (links.some((link) => link.status === "tanpa_sumber")) {
    return "tanpa_sumber";
  }
  if (links.some((link) => link.status === "kedaluwarsa")) {
    return "kedaluwarsa";
  }
  return "bersumber";
}

/**
 * Splits caption text into safe React segments with inline claim metadata
 * so we never rely on dangerouslySetInnerHTML.
 */
export function highlightCaptionSegments(
  caption: string,
  links: FactLinkForHighlight[]
): CaptionSegment[] {
  if (!caption || links.length === 0) {
    return [{ text: caption, link: null }];
  }

  const lowerCaption = caption.toLowerCase();
  const spans: Array<{
    start: number;
    end: number;
    link: FactLinkForHighlight;
  }> = [];

  for (const link of links) {
    const needle = link.claimText.trim().toLowerCase();
    if (!needle) {
      continue;
    }
    const idx = lowerCaption.indexOf(needle);
    if (idx === -1) {
      continue;
    }
    const end = idx + needle.length;
    const overlaps = spans.some(
      (span) => !(end <= span.start || idx >= span.end)
    );
    if (!overlaps) {
      spans.push({ start: idx, end, link });
    }
  }

  if (spans.length === 0) {
    return [{ text: caption, link: null }];
  }

  spans.sort((a, b) => a.start - b.start);

  const segments: CaptionSegment[] = [];
  let cursor = 0;

  for (const span of spans) {
    if (span.start > cursor) {
      segments.push({ text: caption.slice(cursor, span.start), link: null });
    }
    segments.push({
      text: caption.slice(span.start, span.end),
      link: span.link,
    });
    cursor = span.end;
  }

  if (cursor < caption.length) {
    segments.push({ text: caption.slice(cursor), link: null });
  }

  return segments;
}

export function getChannelDisplayLabel(channel: string): string {
  return (
    CONTENT_CHANNELS.find((item) => item.value === channel)?.label ?? channel
  );
}

export function getDraftStatusLabel(status: string): string {
  switch (status) {
    case "on_hold":
      return "Ditahan (on_hold)";
    case "ready":
      return "Siap";
    case "scheduled":
      return "Terjadwal";
    case "published":
      return "Terbit";
    default:
      return "Draf";
  }
}

export function getClaimStatusLabel(status: ClaimStatusValue): string {
  switch (status) {
    case "kedaluwarsa":
      return "Kedaluwarsa";
    case "tanpa_sumber":
      return "Tanpa Sumber";
    default:
      return "Bersumber";
  }
}

export type CreateDraftInput = z.infer<typeof createDraftSchema>;
export type UpdateDraftInput = z.infer<typeof updateDraftSchema>;
export type MediaJobInput = z.infer<typeof mediaJobSchema>;

