import { randomBytes } from "node:crypto";
import { and, asc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";

import { getDbTx } from "@/db";
import { brandFacts, contentDrafts, executionTraces } from "@/db/schema";
import { generateCaptionVariations } from "@/lib/agents/asset-generator";
import {
  getActiveBrand,
  getCurrentSession,
  verifyBrandOwnershipInDb,
} from "@/lib/auth/session";
import { checkGuestQuota, rateLimitResponse } from "@/lib/rate-limit";

const draftIdSchema = z.uuid();
const variationsBodySchema = z.object({
  angle: z.string().trim().max(200).optional(),
});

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

  const hasAccess = await verifyBrandOwnershipInDb(session, activeBrand.id);
  if (!hasAccess) {
    return NextResponse.json(
      { error: "Brand tidak dapat diakses." },
      { status: 403 },
    );
  }

  if (session.isGuest) {
    const quota = await checkGuestQuota(session.sessionId, "ai_agent");
    if (!quota.allowed) {
      return rateLimitResponse(
        quota,
        "Kuota harian pembuatan variasi caption sesi tamu telah tercapai.",
      );
    }
  }

  let body: unknown = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }
  const parsed = variationsBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Arahan variasi tidak valid." },
      { status: 400 },
    );
  }

  const db = getDbTx();
  const [[draft], facts] = await Promise.all([
    db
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
      .limit(1),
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
      .where(eq(brandFacts.brandId, activeBrand.id))
      .orderBy(asc(brandFacts.category)),
  ]);

  if (!draft) {
    return NextResponse.json(
      { error: "Draf tidak ditemukan." },
      { status: 404 },
    );
  }

  const startedAt = Date.now();
  const result = await generateCaptionVariations({
    brandName: activeBrand.name,
    toneOfVoice: activeBrand.toneOfVoice,
    channel: draft.channel,
    currentCaption: draft.caption,
    facts,
    angle: parsed.data.angle,
  });

  await db.insert(executionTraces).values({
    brandId: activeBrand.id,
    runId: `var-${randomBytes(4).toString("hex")}`,
    toolName: "generate_asset",
    inputJson: {
      draftId: draft.id,
      assetType: "caption_variations",
      angle: parsed.data.angle ?? null,
    },
    outputJson: {
      variationCount: result.variations.length,
      mode: result.mode,
      model: result.model,
    },
    latencyMs: Date.now() - startedAt,
  });

  return NextResponse.json({
    variations: result.variations,
    mode: result.mode,
    model: result.model,
  });
}

