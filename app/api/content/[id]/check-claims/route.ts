import { randomBytes } from "node:crypto";
import { and, asc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";

import { getDbTx } from "@/db";
import {
  brandFacts,
  contentDrafts,
  draftFactLinks,
  executionTraces,
} from "@/db/schema";
import { checkClaimsWithAgent } from "@/lib/agents/claim-checker";
import {
  getActiveBrand,
  getCurrentSession,
  verifyBrandOwnershipInDb,
} from "@/lib/auth/session";
import { getContentStudioData } from "@/lib/content/queries";

const draftIdSchema = z.uuid();

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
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

  const { id: draftId } = await context.params;
  if (!draftIdSchema.safeParse(draftId).success) {
    return NextResponse.json({ error: "ID draf tidak valid." }, { status: 400 });
  }

  const hasAccess = await verifyBrandOwnershipInDb(session, activeBrand.id);
  if (!hasAccess) {
    return NextResponse.json(
      { error: "Brand tidak dapat diakses." },
      { status: 403 }
    );
  }

  const db = getDbTx();
  const [[draft], facts] = await Promise.all([
    db
      .select()
      .from(contentDrafts)
      .where(
        and(
          eq(contentDrafts.id, draftId),
          eq(contentDrafts.brandId, activeBrand.id)
        )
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
      { status: 404 }
    );
  }

  const startedAt = Date.now();
  const checkOutcome = await checkClaimsWithAgent(draft.caption, facts);
  const extracted = checkOutcome.claims;
  const claimStatus = checkOutcome.overallStatus;

  await db.transaction(async (tx) => {
    await tx
      .delete(draftFactLinks)
      .where(
        and(
          eq(draftFactLinks.draftId, draft.id),
          eq(draftFactLinks.brandId, activeBrand.id)
        )
      );

    const linkableClaims = extracted.filter(
      (claim): claim is typeof claim & { factId: string } =>
        Boolean(claim.factId)
    );

    if (linkableClaims.length > 0) {
      await tx.insert(draftFactLinks).values(
        linkableClaims.map((claim) => ({
          brandId: activeBrand.id,
          draftId: draft.id,
          factId: claim.factId,
          factVersionUsed: claim.factVersionUsed,
          claimText: claim.claimText,
          status: claim.status,
        }))
      );
    }

    const nextDraftStatus =
      claimStatus === "bersumber" && draft.status === "on_hold"
        ? "ready"
        : claimStatus !== "bersumber"
          ? "on_hold"
          : draft.status;

    await tx
      .update(contentDrafts)
      .set({
        claimStatus,
        status: nextDraftStatus,
        updatedAt: new Date(),
      })
      .where(eq(contentDrafts.id, draft.id));

    await tx.insert(executionTraces).values({
      brandId: activeBrand.id,
      runId: `claims-${randomBytes(4).toString("hex")}`,
      toolName: "check_claims",
      inputJson: {
        draftId: draft.id,
        factsChecked: facts.length,
      },
      outputJson: {
        claimCount: extracted.length,
        overallStatus: claimStatus,
        checkerMode: checkOutcome.mode,
        model: checkOutcome.model,
      },
      latencyMs: Date.now() - startedAt,
    });
  });

  const data = await getContentStudioData(activeBrand.id);
  const updatedDraft = data.drafts.find((item) => item.id === draftId) ?? null;
  return NextResponse.json({
    draft: updatedDraft,
    checkerMode: checkOutcome.mode,
  });
}

