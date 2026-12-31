import "server-only";

import { and, asc, desc, eq } from "drizzle-orm";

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
  factId: string | null;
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

function enrichFactLink(
  link: typeof draftFactLinks.$inferSelect,
  factMap: Map<string, StudioFactRef>,
): StudioDraftFactLink {
  const fact = link.factId ? factMap.get(link.factId) : undefined;
  // Without a fact, "bersumber" can only mean the user endorsed the claim.
  const endorsed = !link.factId && link.status === "bersumber";
  return {
    id: link.id,
    draftId: link.draftId,
    factId: link.factId,
    factCategory: fact?.category ?? "umum",
    factKey: fact?.key ?? (endorsed ? "disahkan_pengguna" : "tanpa_sumber"),
    factValue:
      fact?.value ??
      (endorsed
        ? "Klaim ini disahkan manual, tanpa fakta di Brand Hub."
        : "Belum ada fakta di Brand Hub yang mendukung klaim ini."),
    factSourceUrl: fact?.sourceUrl ?? null,
    factVersionUsed: link.factVersionUsed,
    currentVersion: fact?.version ?? link.factVersionUsed,
    claimText: link.claimText,
    status: link.status,
  };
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
          payloadJson: approvalRequests.payloadJson,
        })
        .from(approvalRequests)
        .where(
          and(
            eq(approvalRequests.brandId, brandId),
            eq(approvalRequests.actionType, "publish_post"),
            eq(approvalRequests.status, "pending"),
          ),
        ),
    ]);

  const factMap = new Map(factRows.map((f) => [f.id, f]));
  const campaignMap = new Map(campaignRows.map((c) => [c.id, c.prompt]));

  const pendingApprovalByDraft = new Map<string, string>();
  for (const approval of approvalRows) {
    const payload = approval.payloadJson as { draftId?: unknown };
    if (typeof payload.draftId === "string") {
      pendingApprovalByDraft.set(payload.draftId, approval.id);
    }
  }

  const linksByDraft = new Map<string, StudioDraftFactLink[]>();
  for (const link of linkRows) {
    const enriched = enrichFactLink(link, factMap);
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

export async function getContentDraftById(
  brandId: string,
  draftId: string,
): Promise<StudioDraftItem | null> {
  const db = getDb();

  const [[draft], linkRows, factRows, approvalRows] = await Promise.all([
    db
      .select()
      .from(contentDrafts)
      .where(
        and(eq(contentDrafts.id, draftId), eq(contentDrafts.brandId, brandId)),
      )
      .limit(1),
    db
      .select()
      .from(draftFactLinks)
      .where(
        and(
          eq(draftFactLinks.draftId, draftId),
          eq(draftFactLinks.brandId, brandId),
        ),
      )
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
      .where(eq(brandFacts.brandId, brandId)),
    db
      .select({
        id: approvalRequests.id,
        payloadJson: approvalRequests.payloadJson,
      })
      .from(approvalRequests)
      .where(
        and(
          eq(approvalRequests.brandId, brandId),
          eq(approvalRequests.actionType, "publish_post"),
          eq(approvalRequests.status, "pending"),
        ),
      ),
  ]);

  if (!draft) {
    return null;
  }

  const campaignRow = draft.campaignId
    ? await db
        .select({ prompt: campaigns.prompt })
        .from(campaigns)
        .where(
          and(
            eq(campaigns.id, draft.campaignId),
            eq(campaigns.brandId, brandId),
          ),
        )
        .limit(1)
        .then((r) => r[0] ?? null)
    : null;

  const factMap = new Map(factRows.map((f) => [f.id, f]));
  const pendingApproval = approvalRows.find(
    (a) => (a.payloadJson as { draftId?: unknown }).draftId === draft.id,
  );

  return {
    id: draft.id,
    campaignId: draft.campaignId,
    campaignPrompt: campaignRow?.prompt ?? null,
    channel: draft.channel,
    caption: draft.caption,
    mediaJobId: draft.mediaJobId,
    mediaUrl: draft.mediaUrl,
    status: draft.status,
    claimStatus: draft.claimStatus,
    approvalStatus: draft.approvalStatus,
    pendingApprovalId: pendingApproval?.id ?? null,
    scheduledAt: draft.scheduledAt ? draft.scheduledAt.toISOString() : null,
    updatedAt: draft.updatedAt.toISOString(),
    factLinks: linkRows.map((link) => enrichFactLink(link, factMap)),
  };
}
