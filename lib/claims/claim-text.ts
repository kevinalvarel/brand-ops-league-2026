// Numbers with units are the claims that go stale when a fact changes (price, SLA, weight).
const CLAIM_TOKEN_SOURCE =
  "(?:rp\\s?\\d+(?:[.,]\\d+)*(?:\\s?\\/\\s?[a-z]+)?|(?<![\\d.,])\\d+(?:[.,]\\d+)*\\s?(?:%|ton|kg|jam|hari|bulan|tahun|gudang|menit|orang))";

export function claimTokenRegex(): RegExp {
  return new RegExp(CLAIM_TOKEN_SOURCE, "gi");
}

export function normalizeClaimToken(token: string): string {
  return token.toLowerCase().replace(/\s+/g, "");
}

export function numericTokens(text: string): string[] {
  return (text.match(claimTokenRegex()) ?? []).map(normalizeClaimToken);
}

/** Substring match that never matches inside a longer number ("4 gudang" vs "14 gudang"). */
export function textContainsToken(text: string, token: string): boolean {
  const escaped = normalizeClaimToken(token).replace(
    /[.*+?^${}()|[\]\\]/g,
    "\\$&",
  );
  return new RegExp(`(?<![\\d.,])${escaped}(?!\\d)`).test(
    text.toLowerCase().replace(/\s+/g, ""),
  );
}

/** Tokens that appear in the old values but in none of the current ones. */
export function staleTokens(
  previousValues: string[],
  currentValues: string[],
): string[] {
  const current = new Set(currentValues.flatMap(numericTokens));
  return Array.from(new Set(previousValues.flatMap(numericTokens))).filter(
    (token) => !current.has(token),
  );
}

export function findStaleTokens(text: string, stale: string[]): string[] {
  const present = new Set(numericTokens(text));
  return stale.filter((token) => present.has(token));
}

function unitOf(token: string): string {
  return normalizeClaimToken(token).replace(/[\d.,]+/g, "");
}

/**
 * Rewrites old numbers in a caption to the new ones, pairing by unit and order.
 * Returns the caption unchanged when nothing can be mapped safely.
 */
export function proposeCaptionUpdate(
  caption: string,
  previousValue: string,
  newValue: string,
): string {
  const oldRaw = previousValue.match(claimTokenRegex()) ?? [];
  const newRaw = newValue.match(claimTokenRegex()) ?? [];
  const replacements = new Map<string, string>();
  const seenPerUnit = new Map<string, number>();

  for (const token of oldRaw) {
    const unit = unitOf(token);
    const index = seenPerUnit.get(unit) ?? 0;
    seenPerUnit.set(unit, index + 1);
    const candidate = newRaw.filter((t) => unitOf(t) === unit)[index];
    const key = normalizeClaimToken(token);
    if (
      candidate &&
      normalizeClaimToken(candidate) !== key &&
      !newRaw.some((t) => normalizeClaimToken(t) === key)
    ) {
      replacements.set(key, candidate);
    }
  }

  return caption.replace(claimTokenRegex(), (match) => {
    const next = replacements.get(normalizeClaimToken(match));
    if (!next) return match;
    // Keep the caption's sentence casing for the "Rp" prefix.
    return /^Rp/.test(match) ? next.replace(/^rp/i, "Rp") : next;
  });
}
