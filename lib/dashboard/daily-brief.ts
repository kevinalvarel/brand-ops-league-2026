import "server-only";

import { and, eq, gte, sql } from "drizzle-orm";
import { io } from "next/cache";

import { getDb } from "@/db";
import {
  approvalRequests,
  contentDrafts,
  conversations,
  followUps,
  leads,
  messages,
} from "@/db/schema";
import { isGeminiConfigured } from "@/lib/agents/gemini";
import { getVideoQuotaLeft } from "@/lib/media/video-service";
import { getGuestQuotaLeft, type GuestQuotaAction } from "@/lib/rate-limit";

export interface DailyBrief {
  pendingApprovals: number;
  heldDrafts: number;
  unanswered: number;
  warmLeads: number;
  followUpsSoon: number;
  quota: Array<{ label: string; remaining: number; limit: number }>;
  geminiConfigured: boolean;
}

// Same threshold as the green score badge in Lead Finder.
const WARM_SCORE = 75;

const GUEST_QUOTAS: Array<[GuestQuotaAction, string]> = [
  ["ai_agent", "Agen AI"],
  ["campaign_plan", "Rencana kampanye"],
  ["media_job", "Gambar dan video"],
];

const total = sql<number>`count(*)::int`;

/** What needs attention today for one brand. Read-only, so it is not traced. */
export async function getDailyBrief(params: {
  brandId: string;
  isGuest: boolean;
  sessionId: string;
}): Promise<DailyBrief> {
  const { brandId, isGuest, sessionId } = params;
  const db = getDb();
  const [[approvals], [held], [unanswered], [warm], [soon]] =
    await Promise.all([
      db
        .select({ total })
        .from(approvalRequests)
        .where(
          and(
            eq(approvalRequests.brandId, brandId),
            eq(approvalRequests.status, "pending"),
          ),
        ),
      db
        .select({ total })
        .from(contentDrafts)
        .where(
          and(
            eq(contentDrafts.brandId, brandId),
            eq(contentDrafts.status, "on_hold"),
          ),
        ),
      db
        .select({ total })
        .from(conversations)
        .where(
          and(
            eq(conversations.brandId, brandId),
            eq(conversations.optOut, false),
            sql`(select ${messages.direction} from ${messages} where ${messages.conversationId} = ${conversations.id} order by ${messages.createdAt} desc limit 1) = 'inbound'`,
          ),
        ),
      db
        .select({ total })
        .from(leads)
        .where(
          and(
            eq(leads.brandId, brandId),
            gte(leads.score, WARM_SCORE),
            sql`not exists (select 1 from ${conversations} where ${conversations.leadId} = ${leads.id})`,
          ),
        ),
      db
        .select({ total })
        .from(followUps)
        .where(
          and(
            eq(followUps.brandId, brandId),
            eq(followUps.status, "scheduled"),
            sql`${followUps.sendAt} <= now() + interval '1 day'`,
          ),
        ),
    ]);

  // Quota windows read the clock, which Cache Components only allows per request.
  await io();
  const quota = isGuest
    ? await Promise.all(
        GUEST_QUOTAS.map(async ([action, label]) => ({
          label,
          ...(await getGuestQuotaLeft(sessionId, action)),
        })),
      )
    : [];
  const video = await getVideoQuotaLeft(brandId, isGuest);
  if (video) quota.push({ label: "Video", ...video });

  return {
    pendingApprovals: approvals?.total ?? 0,
    heldDrafts: held?.total ?? 0,
    unanswered: unanswered?.total ?? 0,
    warmLeads: warm?.total ?? 0,
    followUpsSoon: soon?.total ?? 0,
    quota,
    geminiConfigured: isGeminiConfigured(),
  };
}
