import { randomBytes } from "node:crypto";
import { asc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";

import { getDbTx } from "@/db";
import {
  approvalRequests,
  brandFacts,
  campaigns,
  executionTraces,
} from "@/db/schema";
import { planCampaignWithAgent } from "@/lib/agents/campaign-planner";
import {
  getActiveBrand,
  getCurrentSession,
  verifyBrandOwnershipInDb,
} from "@/lib/auth/session";
import { getCampaignsData } from "@/lib/campaigns/queries";
import { checkGuestQuota, rateLimitResponse } from "@/lib/rate-limit";
import { campaignBriefSchema } from "@/lib/validations/campaigns";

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

  const data = await getCampaignsData(activeBrand.id);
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

  const parsed = campaignBriefSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Validasi instruksi kampanye gagal.",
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

  if (session.isGuest) {
    const quota = await checkGuestQuota(session.sessionId, "campaign_plan");
    if (!quota.allowed) {
      return rateLimitResponse(
        quota,
        "Kuota harian pembuatan rencana kampanye sesi tamu telah tercapai."
      );
    }
  }

  const db = getDbTx();
  const facts = await db
    .select({
      id: brandFacts.id,
      category: brandFacts.category,
      key: brandFacts.key,
      value: brandFacts.value,
      version: brandFacts.version,
    })
    .from(brandFacts)
    .where(eq(brandFacts.brandId, activeBrand.id))
    .orderBy(asc(brandFacts.category));

  const startedAt = Date.now();
  const agentOutcome = await planCampaignWithAgent(
    parsed.data,
    {
      name: activeBrand.name,
      targetAudience: activeBrand.targetAudience,
      toneOfVoice: activeBrand.toneOfVoice,
    },
    facts
  );
  const plan = agentOutcome.plan;

  const createdCampaignId = await db.transaction(async (tx) => {
    const [inserted] = await tx
      .insert(campaigns)
      .values({
        brandId: activeBrand.id,
        prompt: parsed.data.prompt,
        planJson: plan as unknown as Record<string, unknown>,
        status: "pending_approval",
      })
      .returning({ id: campaigns.id });

    const [approval] = await tx
      .insert(approvalRequests)
      .values({
        brandId: activeBrand.id,
        actionType: "plan_campaign",
        payloadJson: {
          campaignId: inserted.id,
          targetIndustry: plan.targetIndustry,
          durationDays: plan.durationDays,
          summary: `Persetujuan rencana kampanye ${plan.durationDays} hari untuk ${plan.targetIndustry}.`,
        },
        status: "pending",
      })
      .returning({ id: approvalRequests.id });

    await tx.insert(executionTraces).values({
      brandId: activeBrand.id,
      runId: `plan-${randomBytes(4).toString("hex")}`,
      toolName: "plan_campaign",
      approvalId: approval.id,
      inputJson: {
        durationDays: plan.durationDays,
        targetIndustry: plan.targetIndustry,
        channels: plan.channels,
      },
      outputJson: {
        campaignId: inserted.id,
        stepCount: plan.steps.length,
        outlineCount: plan.contentOutline.length,
        plannerMode: plan.plannerMode,
        model: agentOutcome.model,
        ...(agentOutcome.fallbackReason
          ? { fallbackReason: agentOutcome.fallbackReason }
          : {}),
      },
      latencyMs: Date.now() - startedAt,
    });

    return inserted.id;
  });

  const data = await getCampaignsData(activeBrand.id);
  const campaign =
    data.campaigns.find((item) => item.id === createdCampaignId) ?? null;

  return NextResponse.json({ campaign }, { status: 201 });
}

