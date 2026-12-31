import "server-only";

import { and, desc, eq, inArray, isNull } from "drizzle-orm";

import { getDb } from "@/db";
import {
  attributionLinks,
  contentDrafts,
  oauthTokens,
  publishJobs,
} from "@/db/schema";
import type {
  ClaimStatusValue,
  ContentChannelValue,
  DraftStatusValue,
} from "@/lib/validations/content";

/** Channels that post for real. Every other channel is a labeled simulation. */
export const LIVE_CHANNELS = ["linkedin", "x"] as const;
export type LiveChannel = (typeof LIVE_CHANNELS)[number];

export interface PublisherDraftItem {
  id: string;
  channel: ContentChannelValue;
  caption: string;
  mediaUrl: string | null;
  status: DraftStatusValue;
  claimStatus: ClaimStatusValue;
  approvalStatus: "pending" | "approved" | "rejected";
  scheduledAt: string | null;
  attributionCode: string | null;
  latestJobStatus: "queued" | "processing" | "published" | "failed" | null;
}

export interface PublisherJobItem {
  id: string;
  draftId: string;
  channel: string;
  captionPreview: string;
  idempotencyKey: string;
  status: "queued" | "processing" | "published" | "failed";
  retryCount: number;
  externalPostId: string | null;
  errorMessage: string | null;
  updatedAt: string;
}

export async function getPublisherData(brandId: string): Promise<{
  drafts: PublisherDraftItem[];
  jobs: PublisherJobItem[];
  liveChannels: LiveChannel[];
}> {
  const db = getDb();

  const [draftRows, jobRows, attrRows, liveTokens] = await Promise.all([
    db
      .select()
      .from(contentDrafts)
      .where(eq(contentDrafts.brandId, brandId))
      .orderBy(desc(contentDrafts.updatedAt)),
    db
      .select()
      .from(publishJobs)
      .where(eq(publishJobs.brandId, brandId))
      .orderBy(desc(publishJobs.updatedAt)),
    db
      .select({
        draftId: attributionLinks.draftId,
        code: attributionLinks.code,
      })
      .from(attributionLinks)
      .where(eq(attributionLinks.brandId, brandId)),
    db
      .selectDistinct({ provider: oauthTokens.provider })
      .from(oauthTokens)
      .where(
        and(
          eq(oauthTokens.brandId, brandId),
          inArray(oauthTokens.provider, [...LIVE_CHANNELS]),
          isNull(oauthTokens.revokedAt),
        ),
      ),
  ]);

  const draftMap = new Map(draftRows.map((d) => [d.id, d]));
  const attrByDraft = new Map<string, string>();
  for (const attr of attrRows) {
    if (attr.draftId && !attrByDraft.has(attr.draftId)) {
      attrByDraft.set(attr.draftId, attr.code);
    }
  }

  const latestJobByDraft = new Map<
    string,
    "queued" | "processing" | "published" | "failed"
  >();
  for (const job of jobRows) {
    if (!latestJobByDraft.has(job.draftId)) {
      latestJobByDraft.set(job.draftId, job.status);
    }
  }

  return {
    liveChannels: LIVE_CHANNELS.filter((channel) =>
      liveTokens.some((row) => row.provider === channel),
    ),
    drafts: draftRows.map((draft) => ({
      id: draft.id,
      channel: draft.channel,
      caption: draft.caption,
      mediaUrl: draft.mediaUrl,
      status: draft.status,
      claimStatus: draft.claimStatus,
      approvalStatus: draft.approvalStatus,
      scheduledAt: draft.scheduledAt ? draft.scheduledAt.toISOString() : null,
      attributionCode: attrByDraft.get(draft.id) ?? null,
      latestJobStatus: latestJobByDraft.get(draft.id) ?? null,
    })),
    jobs: jobRows.map((job) => {
      const draft = draftMap.get(job.draftId);
      return {
        id: job.id,
        draftId: job.draftId,
        channel: draft?.channel ?? "social",
        captionPreview: draft?.caption ?? "Draf tidak tersedia.",
        idempotencyKey: job.idempotencyKey,
        status: job.status,
        retryCount: job.retryCount,
        externalPostId: job.externalPostId,
        errorMessage: job.errorMessage,
        updatedAt: job.updatedAt.toISOString(),
      };
    }),
  };
}

