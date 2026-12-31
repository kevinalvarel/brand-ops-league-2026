import { and, asc, eq } from "drizzle-orm";

import type { AppDatabase, AppTransaction } from "@/db";
import { brandFacts, draftFactLinks } from "@/db/schema";
import {
  computeOverallClaimStatus,
  type ClaimStatusValue,
  type ExtractedClaim,
  type StudioFactRef,
} from "@/lib/validations/content";
import { numericTokens } from "./claim-text";

export interface PreviousClaimLink {
  claimText: string;
  status: ClaimStatusValue;
  factId: string | null;
  factVersionUsed: number;
}

export async function loadStudioFacts(
  db: AppDatabase | AppTransaction,
  brandId: string,
): Promise<StudioFactRef[]> {
  return db
    .select({
      id: brandFacts.id,
      category: brandFacts.category,
      key: brandFacts.key,
      value: brandFacts.value,
      version: brandFacts.version,
      sourceUrl: brandFacts.sourceUrl,
    })
    .from(brandFacts)
    .where(eq(brandFacts.brandId, brandId))
    .orderBy(asc(brandFacts.category));
}

export async function loadDraftClaimLinks(
  db: AppDatabase | AppTransaction,
  brandId: string,
  draftId: string,
): Promise<PreviousClaimLink[]> {
  return db
    .select({
      claimText: draftFactLinks.claimText,
      status: draftFactLinks.status,
      factId: draftFactLinks.factId,
      factVersionUsed: draftFactLinks.factVersionUsed,
    })
    .from(draftFactLinks)
    .where(
      and(
        eq(draftFactLinks.draftId, draftId),
        eq(draftFactLinks.brandId, brandId),
      ),
    );
}

/**
 * Applies decisions already made on old links to a fresh check: user endorsements
 * (bersumber without a fact) and, when only numbers were checked, narrative claims.
 */
export function mergeClaims(
  caption: string,
  fresh: ExtractedClaim[],
  previous: PreviousClaimLink[],
  options: { keepNarrative: boolean },
): ExtractedClaim[] {
  const lower = caption.toLowerCase();
  const key = (text: string) => text.trim().toLowerCase();
  const endorsed = previous.filter(
    (link) => link.status === "bersumber" && !link.factId,
  );
  // Covered only while the endorsed phrase is still there and contains the new one.
  const isEndorsed = (claimText: string) =>
    endorsed.some(
      (link) =>
        lower.includes(key(link.claimText)) &&
        key(link.claimText).includes(key(claimText)),
    );

  const result = fresh.map((claim) =>
    claim.status !== "bersumber" && isEndorsed(claim.claimText)
      ? {
          ...claim,
          status: "bersumber" as const,
          factId: null,
          factVersionUsed: 0,
        }
      : claim,
  );

  const seen = new Set(result.map((claim) => key(claim.claimText)));
  const carried = [
    ...endorsed,
    ...(options.keepNarrative
      ? previous.filter((link) => numericTokens(link.claimText).length === 0)
      : []),
  ];
  for (const link of carried) {
    const claimKey = key(link.claimText);
    if (!seen.has(claimKey) && lower.includes(claimKey)) {
      seen.add(claimKey);
      result.push({ ...link });
    }
  }

  return result;
}

export async function replaceDraftClaimLinks(
  tx: AppTransaction,
  brandId: string,
  draftId: string,
  claims: ExtractedClaim[],
): Promise<ClaimStatusValue> {
  await tx
    .delete(draftFactLinks)
    .where(
      and(
        eq(draftFactLinks.draftId, draftId),
        eq(draftFactLinks.brandId, brandId),
      ),
    );

  if (claims.length > 0) {
    await tx.insert(draftFactLinks).values(
      claims.map((claim) => ({
        brandId,
        draftId,
        factId: claim.factId,
        factVersionUsed: claim.factVersionUsed,
        claimText: claim.claimText,
        status: claim.status,
      })),
    );
  }

  return computeOverallClaimStatus(claims);
}
