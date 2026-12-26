import { randomBytes } from "node:crypto";
import { asc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";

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
  computeOverallClaimStatus,
  createDraftSchema,
  extractClaimChecks,
} from "@/lib/validations/content";

function parseScheduledDate(raw: string | undefined): Date | null {
  if (!raw || raw.trim() === "") {
    return null;
  }
  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? null : date;
}

export async function GET() {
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

  const data = await getContentStudioData(activeBrand.id);
  return NextResponse.json({
    brandId: activeBrand.id,
    automationPaused: activeBrand.automationPaused,
    ...data,
  });
}

export async function POST(request: Request) {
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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Body JSON tidak valid." },
      { status: 400 }
    );
  }

  const parsed = createDraftSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Validasi draf konten gagal.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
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

  const db = getDbTx();
  const facts = await db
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
    .orderBy(asc(brandFacts.category));

  const extracted = extractClaimChecks(parsed.data.caption, facts);
  const claimStatus = computeOverallClaimStatus(extracted);
  const scheduledAt = parseScheduledDate(parsed.data.scheduledAt);
  const startedAt = Date.now();

  const createdDraftId = await db.transaction(async (tx) => {
    const [inserted] = await tx
      .insert(contentDrafts)
      .values({
        brandId: activeBrand.id,
        campaignId: parsed.data.campaignId || null,
        channel: parsed.data.channel,
        caption: parsed.data.caption,
        scheduledAt,
        status: claimStatus === "bersumber" ? (scheduledAt ? "scheduled" : "draft") : "draft",
        claimStatus,
        approvalStatus: "pending",
      })
      .returning({ id: contentDrafts.id });

    const linkableClaims = extracted.filter(
      (claim): claim is typeof claim & { factId: string } =>
        Boolean(claim.factId)
    );

    if (linkableClaims.length > 0) {
      await tx.insert(draftFactLinks).values(
        linkableClaims.map((claim) => ({
          brandId: activeBrand.id,
          draftId: inserted.id,
          factId: claim.factId,
          factVersionUsed: claim.factVersionUsed,
          claimText: claim.claimText,
          status: claim.status,
        }))
      );
    }

    await tx.insert(executionTraces).values({
      brandId: activeBrand.id,
      runId: `studio-${randomBytes(4).toString("hex")}`,
      toolName: "create_content_draft",
      inputJson: {
        channel: parsed.data.channel,
        claimCount: extracted.length,
      },
      outputJson: {
        draftId: inserted.id,
        claimStatus,
      },
      latencyMs: Date.now() - startedAt,
    });

    return inserted.id;
  });

  const data = await getContentStudioData(activeBrand.id);
  const draft = data.drafts.find((item) => item.id === createdDraftId) ?? null;

  return NextResponse.json({ draft }, { status: 201 });
}

