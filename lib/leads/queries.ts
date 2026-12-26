import "server-only";

import { desc, eq } from "drizzle-orm";

import { getDb } from "@/db";
import {
  approvalRequests,
  attributionLinks,
  brandFacts,
  leads,
} from "@/db/schema";

export interface LeadCitedFact {
  id: string;
  key: string;
  version: number;
  value: string;
}

export interface LeadOutreachDraft {
  approvalId: string;
  channel: "email" | "whatsapp";
  subject: string | null;
  body: string;
  status: "pending" | "approved" | "rejected";
  citedFacts: LeadCitedFact[];
  createdAt: string;
}

export interface LeadItem {
  id: string;
  companyName: string;
  contactEmail: string | null;
  contactPhone: string | null;
  sourceUrl: string | null;
  score: number;
  scoreReason: string | null;
  attributionCode: string | null;
  outreachDraft: LeadOutreachDraft | null;
  createdAt: string;
}

export async function getLeadsForBrand(brandId: string): Promise<{
  leads: LeadItem[];
  factsCount: number;
}> {
  const db = getDb();

  const [leadRows, attrRows, factRows, approvalRows] = await Promise.all([
    db
      .select()
      .from(leads)
      .where(eq(leads.brandId, brandId))
      .orderBy(desc(leads.score), desc(leads.createdAt)),
    db
      .select({
        id: attributionLinks.id,
        code: attributionLinks.code,
      })
      .from(attributionLinks)
      .where(eq(attributionLinks.brandId, brandId)),
    db
      .select({
        id: brandFacts.id,
        key: brandFacts.key,
        version: brandFacts.version,
        value: brandFacts.value,
      })
      .from(brandFacts)
      .where(eq(brandFacts.brandId, brandId)),
    db
      .select()
      .from(approvalRequests)
      .where(eq(approvalRequests.brandId, brandId))
      .orderBy(desc(approvalRequests.createdAt)),
  ]);

  const attrMap = new Map(attrRows.map((a) => [a.id, a.code]));
  const factMap = new Map(factRows.map((f) => [f.id, f]));

  const latestOutreachByLead = new Map<string, LeadOutreachDraft>();
  for (const approval of approvalRows) {
    if (approval.actionType !== "send_outreach") {
      continue;
    }
    const payload = approval.payloadJson as {
      leadId?: unknown;
      channel?: unknown;
      subject?: unknown;
      body?: unknown;
      factIds?: unknown;
    };
    if (
      typeof payload.leadId !== "string" ||
      typeof payload.body !== "string" ||
      latestOutreachByLead.has(payload.leadId)
    ) {
      continue;
    }

    const factIds = Array.isArray(payload.factIds)
      ? payload.factIds.filter((id): id is string => typeof id === "string")
      : [];

    latestOutreachByLead.set(payload.leadId, {
      approvalId: approval.id,
      channel: payload.channel === "whatsapp" ? "whatsapp" : "email",
      subject: typeof payload.subject === "string" ? payload.subject : null,
      body: payload.body,
      status: approval.status,
      citedFacts: factIds
        .map((id) => factMap.get(id))
        .filter((f): f is LeadCitedFact => Boolean(f)),
      createdAt: approval.createdAt.toISOString(),
    });
  }

  return {
    factsCount: factRows.length,
    leads: leadRows.map((lead) => ({
      id: lead.id,
      companyName: lead.companyName,
      contactEmail: lead.contactEmail,
      contactPhone: lead.contactPhone,
      sourceUrl: lead.sourceUrl,
      score: lead.score,
      scoreReason: lead.scoreReason,
      attributionCode: lead.attributionLinkId
        ? (attrMap.get(lead.attributionLinkId) ?? null)
        : null,
      outreachDraft: latestOutreachByLead.get(lead.id) ?? null,
      createdAt: lead.createdAt.toISOString(),
    })),
  };
}

