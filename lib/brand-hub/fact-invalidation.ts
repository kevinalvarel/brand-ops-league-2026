import { and, eq, inArray, lt, ne } from "drizzle-orm";

import type { AppTransaction } from "@/db";
import { approvalRequests, contentDrafts, draftFactLinks } from "@/db/schema";
import { proposeCaptionUpdate } from "@/lib/claims/claim-text";

export interface FactInvalidationResult {
  invalidatedDraftCount: number;
  approvalCreatedCount: number;
}

/**
 * Holds unpublished drafts that cite a changed fact, proposes the corrected caption
 * for approval, and updates pending message drafts that cite the same fact.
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

  const linkedDraftIds = Array.from(
    new Set(outdatedLinks.map((link) => link.draftId))
  );
  const drafts =
    linkedDraftIds.length === 0
      ? []
      : await tx
          .select({ id: contentDrafts.id, caption: contentDrafts.caption })
          .from(contentDrafts)
          .where(
            and(
              eq(contentDrafts.brandId, params.brandId),
              inArray(contentDrafts.id, linkedDraftIds),
              ne(contentDrafts.status, "published")
            )
          );

  const pending = await tx
    .select({
      id: approvalRequests.id,
      actionType: approvalRequests.actionType,
      payloadJson: approvalRequests.payloadJson,
    })
    .from(approvalRequests)
    .where(
      and(
        eq(approvalRequests.brandId, params.brandId),
        eq(approvalRequests.status, "pending"),
        inArray(approvalRequests.actionType, [
          "review_outdated_claims",
          "send_message",
          "send_outreach",
        ])
      )
    );

  for (const approval of pending) {
    if (approval.actionType === "review_outdated_claims") continue;
    const payload = approval.payloadJson;
    const factIds = Array.isArray(payload.factIds) ? payload.factIds : [];
    if (!factIds.includes(params.factId) || typeof payload.body !== "string") {
      continue;
    }
    await tx
      .update(approvalRequests)
      .set({
        payloadJson: {
          ...payload,
          body: proposeCaptionUpdate(
            payload.body,
            params.previousValue,
            params.newValue
          ),
          summary: `Fakta ${params.factKey} berubah. Periksa angka sebelum mengirim.`,
        },
      })
      .where(eq(approvalRequests.id, approval.id));
  }

  if (drafts.length === 0) {
    return { invalidatedDraftCount: 0, approvalCreatedCount: 0 };
  }

  const draftIds = drafts.map((draft) => draft.id);
  await tx
    .update(draftFactLinks)
    .set({ status: "kedaluwarsa" })
    .where(
      inArray(
        draftFactLinks.id,
        outdatedLinks
          .filter((link) => draftIds.includes(link.draftId))
          .map((link) => link.id)
      )
    );

  await tx
    .update(contentDrafts)
    .set({
      status: "on_hold",
      claimStatus: "kedaluwarsa",
      approvalStatus: "pending",
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(contentDrafts.brandId, params.brandId),
        inArray(contentDrafts.id, draftIds)
      )
    );

  // A newer change replaces the earlier review, keeping its proposed fixes.
  const superseded = new Map<string, string | undefined>();
  for (const approval of pending) {
    const payload = approval.payloadJson;
    if (
      approval.actionType !== "review_outdated_claims" ||
      typeof payload.draftId !== "string" ||
      !draftIds.includes(payload.draftId)
    ) {
      continue;
    }
    superseded.set(
      payload.draftId,
      typeof payload.proposedCaption === "string"
        ? payload.proposedCaption
        : undefined
    );
    await tx
      .update(approvalRequests)
      .set({
        status: "rejected",
        reviewedAt: new Date(),
        payloadJson: {
          ...payload,
          rejectionReason: "Digantikan oleh perubahan fakta berikutnya.",
        },
      })
      .where(eq(approvalRequests.id, approval.id));
  }

  await tx.insert(approvalRequests).values(
    drafts.map((draft) => ({
      brandId: params.brandId,
      actionType: "review_outdated_claims",
      payloadJson: {
        draftId: draft.id,
        factId: params.factId,
        factKey: params.factKey,
        oldVersion: params.oldVersion,
        newVersion: params.newVersion,
        previousValue: params.previousValue,
        newValue: params.newValue,
        proposedCaption: proposeCaptionUpdate(
          superseded.get(draft.id) ?? draft.caption,
          params.previousValue,
          params.newValue
        ),
        summary: `Fakta ${params.factKey} berubah (v${params.oldVersion} ke v${params.newVersion}). Tinjau perbaikan caption sebelum diterbitkan.`,
      },
      status: "pending" as const,
    }))
  );

  return {
    invalidatedDraftCount: drafts.length,
    approvalCreatedCount: drafts.length,
  };
}

/** A deleted fact can no longer back a claim, so drafts that cite it are held. */
export async function holdDraftsCitingDeletedFact(
  tx: AppTransaction,
  brandId: string,
  factId: string
): Promise<number> {
  const citing = and(
    eq(draftFactLinks.brandId, brandId),
    eq(draftFactLinks.factId, factId)
  );
  const links = await tx
    .select({ draftId: draftFactLinks.draftId })
    .from(draftFactLinks)
    .where(citing);
  if (links.length === 0) return 0;

  await tx
    .update(draftFactLinks)
    .set({ status: "tanpa_sumber", factId: null, factVersionUsed: 0 })
    .where(citing);
  const held = await tx
    .update(contentDrafts)
    .set({
      status: "on_hold",
      claimStatus: "tanpa_sumber",
      approvalStatus: "pending",
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(contentDrafts.brandId, brandId),
        inArray(
          contentDrafts.id,
          links.map((link) => link.draftId)
        ),
        ne(contentDrafts.status, "published")
      )
    )
    .returning({ id: contentDrafts.id });

  return held.length;
}
