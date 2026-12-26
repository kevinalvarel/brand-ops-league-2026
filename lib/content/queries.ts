import "server-only";

import { asc, desc, eq } from "drizzle-orm";

import { getDb } from "@/db";
import {
  approvalRequests,
  brandFacts,
  campaigns,
  contentDrafts,
  draftFactLinks,
} from "@/db/schema";
import type {
  ClaimStatusValue,
  ContentChannelValue,
  DraftStatusValue,
  StudioFactRef,
} from "@/lib/validations/content";

export interface StudioDraftFactLink {
  id: string;
  draftId: string;
  factId: string;
  factCategory: string;
  factKey: string;
  factValue: string;
  factSourceUrl: string | null;
  factVersionUsed: number;
  currentVersion: number;
  claimText: string;
  status: ClaimStatusValue;
}

export interface StudioDraftItem {
  id: string;
  campaignId: string | null;
  campaignPrompt: string | null;
  channel: ContentChannelValue;
  caption: string;
  mediaJobId: string | null;
  mediaUrl: string | null;
  status: DraftStatusValue;
  claimStatus: ClaimStatusValue;
  approvalStatus: "pending" | "approved" | "rejected";
  pendingApprovalId: string | null;
  scheduledAt: string | null;
  updatedAt: string;
  factLinks: StudioDraftFactLink[];
}

export interface StudioCampaignRef {
  id: string;
  prompt: string;
  status: string;
}

export async function getContentStudioData(brandId: string): Promise<{
  drafts: StudioDraftItem[];
  facts: StudioFactRef[];
  campaigns: StudioCampaignRef[];
}> {
  const db = getDb();

  const [draftRows, linkRows, factRows, campaignRows, approvalRows] =
    await Promise.all([
      db
        .select()
        .from(contentDrafts)
        .where(eq(contentDrafts.brandId, brandId))
        .orderBy(desc(contentDrafts.updatedAt)),
      db
        .select()
        .from(draftFactLinks)
        .where(eq(draftFactLinks.brandId, brandId))
        .orderBy(asc(draftFactLinks.createdAt)),
      db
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
        .orderBy(asc(brandFacts.category), asc(brandFacts.key)),
      db
        .select({
          id: campaigns.id,
          prompt: campaigns.prompt,
          status: campaigns.status,
        })
        .from(campaigns)
        .where(eq(campaigns.brandId, brandId))
        .orderBy(desc(campaigns.createdAt)),
      db
        .select({
          id: approvalRequests.id,
          actionType: approvalRequests.actionType,
          payloadJson: approvalRequests.payloadJson,
          status: approvalRequests.status,
        })
        .from(approvalRequests)
        .where(eq(approvalRequests.brandId, brandId)),
    ]);

  const factMap = new Map(factRows.map((f) => [f.id, f]));
  const campaignMap = new Map(campaignRows.map((c) => [c.id, c.prompt]));

  const pendingApprovalByDraft = new Map<string, string>();
  for (const approval of approvalRows) {
    if (
      approval.actionType !== "publish_post" ||
      approval.status !== "pending"
    ) {
      continue;
    }
    const payload = approval.payloadJson as { draftId?: unknown };
    if (typeof payload.draftId === "string") {
      pendingApprovalByDraft.set(payload.draftId, approval.id);
    }
  }

  const linksByDraft = new Map<string, StudioDraftFactLink[]>();
  for (const link of linkRows) {
    const fact = factMap.get(link.factId);
    const enriched: StudioDraftFactLink = {
      id: link.id,
      draftId: link.draftId,
      factId: link.factId,
      factCategory: fact?.category ?? "umum",
      factKey: fact?.key ?? "fakta_terhapus",
      factValue: fact?.value ?? "Fakta sumber telah dihapus dari Brand Hub.",
      factSourceUrl: fact?.sourceUrl ?? null,
      factVersionUsed: link.factVersionUsed,
      currentVersion: fact?.version ?? link.factVersionUsed,
      claimText: link.claimText,
      status: link.status,
    };
    const list = linksByDraft.get(link.draftId) ?? [];
    list.push(enriched);
    linksByDraft.set(link.draftId, list);
  }

  return {
    facts: factRows,
    campaigns: campaignRows,
    drafts: draftRows.map((draft) => ({
      id: draft.id,
      campaignId: draft.campaignId,
      campaignPrompt: draft.campaignId
        ? (campaignMap.get(draft.campaignId) ?? null)
        : null,
      channel: draft.channel,
      caption: draft.caption,
      mediaJobId: draft.mediaJobId,
      mediaUrl: draft.mediaUrl,
      status: draft.status,
      claimStatus: draft.claimStatus,
      approvalStatus: draft.approvalStatus,
      pendingApprovalId: pendingApprovalByDraft.get(draft.id) ?? null,
      scheduledAt: draft.scheduledAt ? draft.scheduledAt.toISOString() : null,
      updatedAt: draft.updatedAt.toISOString(),
      factLinks: linksByDraft.get(draft.id) ?? [],
    })),
  };
}

