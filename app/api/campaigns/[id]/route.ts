import { randomBytes } from "node:crypto";
import { and, asc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";

import { getDbTx } from "@/db";
import {
  approvalRequests,
  brandFacts,
  brands,
  campaigns,
  contentDrafts,
  draftFactLinks,
  executionTraces,
} from "@/db/schema";
import {
  getActiveBrand,
  getCurrentSession,
  verifyBrandOwnershipInDb,
} from "@/lib/auth/session";
import { getCampaignsData } from "@/lib/campaigns/queries";
import {
  campaignActionSchema,
  normalizeCampaignPlanJson,
} from "@/lib/validations/campaigns";
import {
  computeOverallClaimStatus,
  extractClaimChecks,
} from "@/lib/validations/content";

const campaignIdSchema = z.uuid();

export async function PATCH(
  request: Request,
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

  const { id: campaignId } = await context.params;
  if (!campaignIdSchema.safeParse(campaignId).success) {
    return NextResponse.json(
      { error: "ID kampanye tidak valid." },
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

  const parsed = campaignActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Aksi kampanye tidak valid." },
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
  const [[brandRow], [campaign]] = await Promise.all([
    db
      .select({ id: brands.id, automationPaused: brands.automationPaused })
      .from(brands)
      .where(eq(brands.id, activeBrand.id))
      .limit(1),
    db
      .select()
      .from(campaigns)
      .where(
        and(
          eq(campaigns.id, campaignId),
          eq(campaigns.brandId, activeBrand.id)
        )
      )
      .limit(1),
  ]);

  if (!brandRow || !campaign) {
    return NextResponse.json(
      { error: "Kampanye tidak ditemukan." },
      { status: 404 }
    );
  }

  const now = new Date();
  const startedAt = Date.now();
  let createdDraftCount = 0;

  if (parsed.data.action === "approve") {
    if (brandRow.automationPaused) {
      return NextResponse.json(
        {
          error:
            "Tombol Krisis sedang aktif. Nonaktifkan Tombol Krisis di header sebelum mengaktifkan rencana kampanye.",
        },
        { status: 409 }
      );
    }

    await db.transaction(async (tx) => {
      await tx
        .update(campaigns)
        .set({ status: "active", updatedAt: now })
        .where(eq(campaigns.id, campaign.id));

      if (parsed.data.approvalId) {
        await tx
          .update(approvalRequests)
          .set({
            status: "approved",
            reviewedBy: session.user?.id ?? null,
            reviewedAt: now,
          })
          .where(
            and(
              eq(approvalRequests.id, parsed.data.approvalId),
              eq(approvalRequests.brandId, activeBrand.id)
            )
          );
      }

      await tx.insert(executionTraces).values({
        brandId: activeBrand.id,
        runId: `camp-${randomBytes(4).toString("hex")}`,
        toolName: "approve_campaign_plan",
        approvalId: parsed.data.approvalId ?? null,
        inputJson: { campaignId: campaign.id },
        outputJson: { status: "active" },
        latencyMs: Date.now() - startedAt,
      });
    });
  } else if (parsed.data.action === "reject") {
    await db.transaction(async (tx) => {
      await tx
        .update(campaigns)
        .set({ status: "rejected", updatedAt: now })
        .where(eq(campaigns.id, campaign.id));

      if (parsed.data.approvalId) {
        await tx
          .update(approvalRequests)
          .set({
            status: "rejected",
            reviewedBy: session.user?.id ?? null,
            reviewedAt: now,
          })
          .where(
            and(
              eq(approvalRequests.id, parsed.data.approvalId),
              eq(approvalRequests.brandId, activeBrand.id)
            )
          );
      }

      await tx.insert(executionTraces).values({
        brandId: activeBrand.id,
        runId: `camp-${randomBytes(4).toString("hex")}`,
        toolName: "reject_campaign_plan",
        approvalId: parsed.data.approvalId ?? null,
        inputJson: { campaignId: campaign.id },
        outputJson: { status: "rejected" },
        latencyMs: Date.now() - startedAt,
      });
    });
  } else if (parsed.data.action === "complete") {
    await db
      .update(campaigns)
      .set({ status: "completed", updatedAt: now })
      .where(eq(campaigns.id, campaign.id));
  } else if (parsed.data.action === "create_drafts") {
    const plan = normalizeCampaignPlanJson(campaign.planJson);
    if (plan.contentOutline.length === 0) {
      return NextResponse.json(
        { error: "Rencana kampanye ini belum memiliki outline konten." },
        { status: 400 }
      );
    }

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

    await db.transaction(async (tx) => {
      for (const item of plan.contentOutline) {
        const extracted = extractClaimChecks(item.caption, facts);
        const claimStatus = computeOverallClaimStatus(extracted);
        const scheduledAt = new Date(
          now.getTime() + item.dayOffset * 24 * 60 * 60 * 1000
        );

        const [insertedDraft] = await tx
          .insert(contentDrafts)
          .values({
            brandId: activeBrand.id,
            campaignId: campaign.id,
            channel: item.channel,
            caption: item.caption,
            scheduledAt,
            status: claimStatus === "bersumber" ? "scheduled" : "draft",
            claimStatus,
            approvalStatus: "pending",
          })
          .returning({ id: contentDrafts.id });

        const linkable = extracted.filter(
          (c): c is typeof c & { factId: string } => Boolean(c.factId)
        );
        if (linkable.length > 0) {
          await tx.insert(draftFactLinks).values(
            linkable.map((claim) => ({
              brandId: activeBrand.id,
              draftId: insertedDraft.id,
              factId: claim.factId,
              factVersionUsed: claim.factVersionUsed,
              claimText: claim.claimText,
              status: claim.status,
            }))
          );
        }
        createdDraftCount += 1;
      }

      await tx.insert(executionTraces).values({
        brandId: activeBrand.id,
        runId: `camp-${randomBytes(4).toString("hex")}`,
        toolName: "generate_campaign_drafts",
        inputJson: { campaignId: campaign.id },
        outputJson: { createdDraftCount },
        latencyMs: Date.now() - startedAt,
      });
    });
  }

  const data = await getCampaignsData(activeBrand.id);
  const updatedCampaign =
    data.campaigns.find((item) => item.id === campaign.id) ?? null;

  return NextResponse.json({
    campaign: updatedCampaign,
    createdDraftCount,
  });
}

export async function DELETE(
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

  const { id: campaignId } = await context.params;
  if (!campaignIdSchema.safeParse(campaignId).success) {
    return NextResponse.json(
      { error: "ID kampanye tidak valid." },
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

  const deleted = await getDbTx()
    .delete(campaigns)
    .where(
      and(eq(campaigns.id, campaignId), eq(campaigns.brandId, activeBrand.id))
    )
    .returning({ id: campaigns.id });

  if (deleted.length === 0) {
    return NextResponse.json(
      { error: "Kampanye tidak ditemukan." },
      { status: 404 }
    );
  }

  return NextResponse.json({ deletedCampaignId: campaignId });
}

