import "server-only";

import { and, desc, eq, isNull, sql } from "drizzle-orm";

import { getDb } from "@/db";
import {
  approvalRequests,
  brandFacts,
  campaigns,
  contentDrafts,
  oauthTokens,
} from "@/db/schema";
import {
  type CampaignPlanJson,
  normalizeCampaignPlanJson,
} from "@/lib/validations/campaigns";

export interface CampaignItem {
  id: string;
  prompt: string;
  status: string;
  plan: CampaignPlanJson;
  draftCount: number;
  pendingApprovalId: string | null;
  citedFacts: Array<{ id: string; key: string; version: number }>;
  createdAt: string;
  updatedAt: string;
}

export interface ConnectedOAuthChannel {
  provider: string;
  simulated: boolean;
}

export async function getCampaignsData(brandId: string): Promise<{
  campaigns: CampaignItem[];
  factsCount: number;
  connectedOAuthChannels: ConnectedOAuthChannel[];
}> {
  const db = getDb();

  const [campaignRows, draftCounts, factRows, approvalRows, activeTokenRows] =
    await Promise.all([
      db
        .select()
        .from(campaigns)
        .where(eq(campaigns.brandId, brandId))
        .orderBy(desc(campaigns.createdAt)),
      db
        .select({
          campaignId: contentDrafts.campaignId,
          draftCount: sql<number>`count(*)::int`,
        })
        .from(contentDrafts)
        .where(eq(contentDrafts.brandId, brandId))
        .groupBy(contentDrafts.campaignId),
      db
        .select({
          id: brandFacts.id,
          key: brandFacts.key,
          version: brandFacts.version,
        })
        .from(brandFacts)
        .where(eq(brandFacts.brandId, brandId)),
      db
        .select()
        .from(approvalRequests)
        .where(eq(approvalRequests.brandId, brandId)),
      db
        .select({
          provider: oauthTokens.provider,
        })
        .from(oauthTokens)
        .where(
          and(
            eq(oauthTokens.brandId, brandId),
            isNull(oauthTokens.revokedAt)
          )
        ),
    ]);

  const draftCountMap = new Map(
    draftCounts
      .filter((r): r is { campaignId: string; draftCount: number } =>
        Boolean(r.campaignId)
      )
      .map((r) => [r.campaignId, Number(r.draftCount)])
  );
  const factMap = new Map(factRows.map((f) => [f.id, f]));

  const pendingApprovalByCampaign = new Map<string, string>();
  for (const approval of approvalRows) {
    if (
      approval.actionType !== "plan_campaign" ||
      approval.status !== "pending"
    ) {
      continue;
    }
    const payload = approval.payloadJson as { campaignId?: unknown };
    if (typeof payload.campaignId === "string") {
      pendingApprovalByCampaign.set(payload.campaignId, approval.id);
    }
  }

  const connectedOAuthChannels: ConnectedOAuthChannel[] = activeTokenRows.map(
    (row) => {
      const simulated = row.provider.endsWith("_demo");
      return {
        provider: simulated
          ? row.provider.slice(0, -"_demo".length)
          : row.provider,
        simulated,
      };
    }
  );

  return {
    factsCount: factRows.length,
    connectedOAuthChannels,
    campaigns: campaignRows.map((row) => {
      const plan = normalizeCampaignPlanJson(row.planJson);
      return {
        id: row.id,
        prompt: row.prompt,
        status: row.status,
        plan,
        draftCount: draftCountMap.get(row.id) ?? 0,
        pendingApprovalId: pendingApprovalByCampaign.get(row.id) ?? null,
        citedFacts: plan.citedFactIds
          .map((id) => factMap.get(id))
          .filter(
            (f): f is { id: string; key: string; version: number } => Boolean(f)
          ),
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
      };
    }),
  };
}

