import { randomBytes } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";

import { getDbTx } from "@/db";
import {
  brandFacts,
  contentDrafts,
  draftFactLinks,
  executionTraces,
} from "@/db/schema";
import {
  getActiveBrand,
  getCurrentSession,
  verifyBrandOwnershipInDb,
} from "@/lib/auth/session";
import { getContentStudioData } from "@/lib/content/queries";
import {
  claimActionSchema,
  computeOverallClaimStatus,
} from "@/lib/validations/content";

const paramsSchema = z.object({
  id: z.uuid(),
  linkId: z.uuid(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string; linkId: string }> }
) {
  const session = await getCurrentSession();
  if (!session) {
    return NextResponse.json({ error: "Belum masuk." }, { status: 401 });
  }

  const activeBrand = getActiveBrand(session);
  if (!activeBrand) {
    return NextResponse.json(
      { error: "Brand aktif tidak ditemukan." },
      { status: 404 }
    );
  }

  const parsedParams = paramsSchema.safeParse(await context.params);
  if (!parsedParams.success) {
    return NextResponse.json(
      { error: "Parameter draf atau klaim tidak valid." },
      { status: 400 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Body JSON tidak valid." },
      { status: 400 }
    );
  }

  const parsed = claimActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Aksi verifikasi klaim tidak valid." },
      { status: 400 }
    );
  }

  const hasAccess = await verifyBrandOwnershipInDb(session, activeBrand.id);
  if (!hasAccess) {
    return NextResponse.json(
      { error: "Brand tidak dapat diakses." },
      { status: 403 }
    );
  }

  const { id: draftId, linkId } = parsedParams.data;
  const db = getDbTx();
  const [link] = await db
    .select()
    .from(draftFactLinks)
    .where(
      and(
        eq(draftFactLinks.id, linkId),
        eq(draftFactLinks.draftId, draftId),
        eq(draftFactLinks.brandId, activeBrand.id)
      )
    )
    .limit(1);

  if (!link) {
    return NextResponse.json(
      { error: "Tautan klaim tidak ditemukan." },
      { status: 404 }
    );
  }

  const [fact] = await db
    .select({ id: brandFacts.id, version: brandFacts.version })
    .from(brandFacts)
    .where(eq(brandFacts.id, link.factId))
    .limit(1);

  const startedAt = Date.now();
  await db.transaction(async (tx) => {
    await tx
      .update(draftFactLinks)
      .set({
        status: "bersumber",
        factVersionUsed:
          parsed.data.action === "sync_version" && fact
            ? fact.version
            : link.factVersionUsed,
      })
      .where(eq(draftFactLinks.id, link.id));

    const allLinks = await tx
      .select({ status: draftFactLinks.status })
      .from(draftFactLinks)
      .where(
        and(
          eq(draftFactLinks.draftId, draftId),
          eq(draftFactLinks.brandId, activeBrand.id)
        )
      );

    const overallStatus = computeOverallClaimStatus(allLinks);
    const [currentDraft] = await tx
      .select({ status: contentDrafts.status })
      .from(contentDrafts)
      .where(eq(contentDrafts.id, draftId))
      .limit(1);

    await tx
      .update(contentDrafts)
      .set({
        claimStatus: overallStatus,
        status:
          overallStatus === "bersumber" && currentDraft?.status === "on_hold"
            ? "ready"
            : currentDraft?.status,
        updatedAt: new Date(),
      })
      .where(eq(contentDrafts.id, draftId));

    await tx.insert(executionTraces).values({
      brandId: activeBrand.id,
      runId: `claims-${randomBytes(4).toString("hex")}`,
      toolName:
        parsed.data.action === "sync_version"
          ? "sync_claim_fact_version"
          : "approve_claim_manual",
      inputJson: { draftId, linkId },
      outputJson: { overallStatus },
      latencyMs: Date.now() - startedAt,
    });
  });

  const data = await getContentStudioData(activeBrand.id);
  const updatedDraft = data.drafts.find((item) => item.id === draftId) ?? null;
  return NextResponse.json({ draft: updatedDraft });
}

