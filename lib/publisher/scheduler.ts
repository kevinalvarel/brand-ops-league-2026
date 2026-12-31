import "server-only";

import { and, eq, lte } from "drizzle-orm";

import { getDb } from "@/db";
import { brands, contentDrafts, publishJobs } from "@/db/schema";
import { runDueFollowUps } from "@/lib/follow-ups/follow-up-service";
import { defaultPublisherService } from "@/lib/publisher/publisher-service";
import { buildPublishIdempotencyKey } from "@/lib/validations/publisher-analytics";

const MAX_RETRIES = 3;

/**
 * Publishes scheduled drafts whose time has come. Only approved, sourced drafts of
 * brands without an active Crisis Lock qualify, and `publishDraft` re-checks all three.
 */
export async function runDuePublishJobs(
  options: { brandId?: string } = {},
): Promise<{ published: number; failed: number }> {
  const db = getDb();
  const due = await db
    .select({ id: contentDrafts.id, brandId: contentDrafts.brandId })
    .from(contentDrafts)
    .innerJoin(brands, eq(contentDrafts.brandId, brands.id))
    .where(
      and(
        eq(contentDrafts.status, "scheduled"),
        lte(contentDrafts.scheduledAt, new Date()),
        eq(contentDrafts.approvalStatus, "approved"),
        eq(contentDrafts.claimStatus, "bersumber"),
        eq(brands.automationPaused, false),
        options.brandId ? eq(brands.id, options.brandId) : undefined,
      ),
    )
    .limit(20);

  let published = 0;
  let failed = 0;

  for (const draft of due) {
    const [job] = await db
      .select({
        id: publishJobs.id,
        status: publishJobs.status,
        retryCount: publishJobs.retryCount,
      })
      .from(publishJobs)
      .where(eq(publishJobs.idempotencyKey, buildPublishIdempotencyKey(draft.id)))
      .limit(1);

    if (job?.status === "processing") continue;
    // Stop after the retry budget, leaving a manual publish to the user.
    if (job?.status === "failed" && job.retryCount >= MAX_RETRIES) {
      await db
        .update(contentDrafts)
        .set({ status: "ready" })
        .where(eq(contentDrafts.id, draft.id));
      continue;
    }

    try {
      if (job?.status === "failed") {
        await defaultPublisherService.retryJob(draft.brandId, job.id);
      } else {
        await defaultPublisherService.publishDraft(draft.brandId, {
          draftId: draft.id,
          mode: "now",
        });
      }
      published += 1;
    } catch {
      // The job row keeps the reason; backoff decides when the next tick retries.
      failed += 1;
    }
  }

  return { published, failed };
}

const globalForScheduler = globalThis as unknown as {
  __brandopsScheduler?: NodeJS.Timeout;
};

/** Minute ticker for `next dev` and `next start`. Vercel uses cron instead. */
export function startLocalScheduler(intervalMs = 60_000): void {
  if (globalForScheduler.__brandopsScheduler) return;
  globalForScheduler.__brandopsScheduler = setInterval(() => {
    runDuePublishJobs().catch((error) => {
      console.error("Scheduled publish tick failed:", error);
    });
    runDueFollowUps().catch((error) => {
      console.error("Follow-up tick failed:", error);
    });
  }, intervalMs);
  globalForScheduler.__brandopsScheduler.unref?.();
}
