import { and, eq, lt, inArray } from "drizzle-orm";

import type { AppTransaction } from "@/db";
import { approvalRequests, contentDrafts, draftFactLinks } from "@/db/schema";

export interface FactInvalidationResult {
  invalidatedDraftCount: number;
  approvalCreatedCount: number;
}

/**
 * Marks older draft_fact_links referencing a changed fact as outdated,
 * places affected content_drafts on hold, and creates approval_requests.
 */
export async function invalidateOutdatedFactLinks(
  tx: AppTransaction,
  params: {
    brandId: string;
    factId: string;
    factKey: string;
    oldVersion: number;
    newVersion: number;
    previousValue: string;
    newValue: string;
  }
): Promise<FactInvalidationResult> {
  const outdatedLinks = await tx
    .select({
      id: draftFactLinks.id,
      draftId: draftFactLinks.draftId,
    })
    .from(draftFactLinks)
    .where(
      and(
        eq(draftFactLinks.brandId, params.brandId),
        eq(draftFactLinks.factId, params.factId),
        lt(draftFactLinks.factVersionUsed, params.newVersion)
      )
    );

  if (outdatedLinks.length === 0) {
    return { invalidatedDraftCount: 0, approvalCreatedCount: 0 };
  }

  const linkIds = outdatedLinks.map((link) => link.id);
  const affectedDraftIds = Array.from(
    new Set(outdatedLinks.map((link) => link.draftId))
  );

  await tx
    .update(draftFactLinks)
    .set({ status: "kedaluwarsa" })
    .where(inArray(draftFactLinks.id, linkIds));

  await tx
    .update(contentDrafts)
    .set({
      status: "on_hold",
      claimStatus: "kedaluwarsa",
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(contentDrafts.brandId, params.brandId),
        inArray(contentDrafts.id, affectedDraftIds)
      )
    );

  await tx.insert(approvalRequests).values(
    affectedDraftIds.map((draftId) => ({
      brandId: params.brandId,
      actionType: "review_outdated_claims",
      payloadJson: {
        draftId,
        factId: params.factId,
        factKey: params.factKey,
        oldVersion: params.oldVersion,
        newVersion: params.newVersion,
        previousValue: params.previousValue,
        newValue: params.newValue,
        summary: `Fakta ${params.factKey} berubah (v${params.oldVersion} ke v${params.newVersion}). Tinjau ulang klaim pada draf sebelum diterbitkan.`,
      },
      status: "pending" as const,
    }))
  );

  return {
    invalidatedDraftCount: affectedDraftIds.length,
    approvalCreatedCount: affectedDraftIds.length,
  };
}

