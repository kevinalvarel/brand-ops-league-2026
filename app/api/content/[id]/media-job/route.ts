import { randomBytes } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";

import { getDb, getDbTx } from "@/db";
import { contentDrafts, executionTraces } from "@/db/schema";
import {
  executeMediaAssetJob,
  getStoredMediaJobState,
} from "@/lib/agents/asset-generator";
import {
  getActiveBrand,
  getCurrentSession,
  verifyBrandOwnershipInDb,
} from "@/lib/auth/session";
import { getContentStudioData } from "@/lib/content/queries";
import { computeMediaJobProgress } from "@/lib/guardrails/policy";
import { checkGuestQuota, rateLimitResponse } from "@/lib/rate-limit";
import { mediaJobSchema } from "@/lib/validations/content";

const draftIdSchema = z.uuid();

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Belum masuk." }, { status: 401 });
  }

  const activeBrand = getActiveBrand(session);
  if (!activeBrand) {
    return NextResponse.json(
      { error: "Brand aktif tidak ditemukan." },
      { status: 404 },
    );
  }

  const { id: draftId } = await context.params;
  if (!draftIdSchema.safeParse(draftId).success) {
    return NextResponse.json({ error: "ID draf tidak valid." }, { status: 400 });
  }

  const hasAccess = await verifyBrandOwnershipInDb(session, activeBrand.id);
  if (!hasAccess) {
    return NextResponse.json(
      { error: "Brand tidak dapat diakses." },
      { status: 403 },
    );
  }

  const db = getDb();
  const [draft] = await db
    .select({
      id: contentDrafts.id,
      mediaJobId: contentDrafts.mediaJobId,
      mediaUrl: contentDrafts.mediaUrl,
      updatedAt: contentDrafts.updatedAt,
    })
    .from(contentDrafts)
    .where(
      and(
        eq(contentDrafts.id, draftId),
        eq(contentDrafts.brandId, activeBrand.id),
      ),
    )
    .limit(1);

  if (!draft) {
    return NextResponse.json(
      { error: "Draf tidak ditemukan." },
      { status: 404 },
    );
  }

  if (!draft.mediaJobId) {
    return NextResponse.json({ job: null });
  }

  const storedJob = await getStoredMediaJobState(draft.mediaJobId);
  const [trace] = storedJob
    ? [null]
    : await db
        .select({ createdAt: executionTraces.createdAt })
        .from(executionTraces)
        .where(
          and(
            eq(executionTraces.brandId, activeBrand.id),
            eq(executionTraces.toolName, "generate_asset"),
          ),
        )
        .orderBy(desc(executionTraces.createdAt))
        .limit(1);

  const createdAt = trace?.createdAt ?? draft.updatedAt;
  const acceptsSse = request.headers
    .get("accept")
    ?.includes("text/event-stream");

  const resolveJobState = async () => {
    const latest = await getStoredMediaJobState(draft.mediaJobId!);
    if (latest) {
      return latest;
    }
    const fallback = computeMediaJobProgress({
      jobId: draft.mediaJobId!,
      createdAt,
    });
    return {
      ...fallback,
      mediaUrl: draft.mediaUrl ?? null,
    };
  };

  if (acceptsSse) {
    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        const send = (eventName: string, payload: unknown) => {
          controller.enqueue(
            encoder.encode(
              `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`,
            ),
          );
        };

        for (let tick = 0; tick < 4; tick++) {
          const progress = await resolveJobState();
          send("status", progress);
          if (progress.status === "completed" || progress.status === "failed") {
            break;
          }
          await new Promise((resolve) => setTimeout(resolve, 1500));
        }
        controller.close();
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
      },
    });
  }

  const job = await resolveJobState();
  return NextResponse.json({ job });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Belum masuk." }, { status: 401 });
  }

  const activeBrand = getActiveBrand(session);
  if (!activeBrand) {
    return NextResponse.json(
      { error: "Brand aktif tidak ditemukan." },
      { status: 404 },
    );
  }

  const { id: draftId } = await context.params;
  if (!draftIdSchema.safeParse(draftId).success) {
    return NextResponse.json({ error: "ID draf tidak valid." }, { status: 400 });
  }

  let body: unknown = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }

  const parsed = mediaJobSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validasi arahan visual gagal." },
      { status: 400 },
    );
  }

  const hasAccess = await verifyBrandOwnershipInDb(session, activeBrand.id);
  if (!hasAccess) {
    return NextResponse.json(
      { error: "Brand tidak dapat diakses." },
      { status: 403 },
    );
  }

  if (session.isGuest) {
    const quota = await checkGuestQuota(session.sessionId, "media_job");
    if (!quota.allowed) {
      return rateLimitResponse(
        quota,
        "Kuota harian pembuatan media sesi tamu telah tercapai.",
      );
    }
  }

  const db = getDbTx();
  const [draft] = await db
    .select({
      id: contentDrafts.id,
      channel: contentDrafts.channel,
      caption: contentDrafts.caption,
    })
    .from(contentDrafts)
    .where(
      and(
        eq(contentDrafts.id, draftId),
        eq(contentDrafts.brandId, activeBrand.id),
      ),
    )
    .limit(1);

  if (!draft) {
    return NextResponse.json(
      { error: "Draf tidak ditemukan." },
      { status: 404 },
    );
  }

  const jobId = `img-${randomBytes(4).toString("hex")}`;
  const startedAt = Date.now();

  const jobState = await executeMediaAssetJob({
    jobId,
    draftId: draft.id,
    brandName: activeBrand.name,
    channel: draft.channel,
    caption: draft.caption,
    brief: parsed.data.brief,
    primaryColor: activeBrand.colors.primary,
    accentColor: activeBrand.colors.accent,
  });

  await db.transaction(async (tx) => {
    await tx
      .update(contentDrafts)
      .set({
        mediaJobId: jobId,
        mediaUrl: jobState.mediaUrl,
        updatedAt: new Date(),
      })
      .where(eq(contentDrafts.id, draft.id));

    await tx.insert(executionTraces).values({
      brandId: activeBrand.id,
      runId: `media-${randomBytes(4).toString("hex")}`,
      toolName: "generate_asset",
      inputJson: {
        draftId: draft.id,
        assetType: "image",
        brief: parsed.data.brief ?? null,
      },
      outputJson: {
        jobId,
        status: jobState.status,
        mode: jobState.mode,
        model: jobState.model,
        hasMediaUrl: Boolean(jobState.mediaUrl),
      },
      latencyMs: Date.now() - startedAt,
    });
  });

  const data = await getContentStudioData(activeBrand.id);
  const updatedDraft = data.drafts.find((item) => item.id === draftId) ?? null;
  return NextResponse.json(
    {
      jobId,
      job: jobState,
      draft: updatedDraft,
    },
    { status: 201 },
  );
}
