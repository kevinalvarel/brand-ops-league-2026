import "server-only";

import { and, desc, eq, like } from "drizzle-orm";

import { getDb } from "@/db";
import {
  approvalRequests,
  attributionLinks,
  brandFacts,
  leads,
  messages,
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
  delivery: LeadOutreachDelivery | null;
}

export interface LeadOutreachDelivery {
  messageId: string;
  status: "pending" | "sent" | "simulated" | "failed" | null;
  error: string | null;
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

function parseOutreachApproval(
  approval: {
    id: string;
    status: "pending" | "approved" | "rejected";
    payloadJson: unknown;
    createdAt: Date;
  },
  factMap: Map<string, LeadCitedFact>,
): { leadId: string; draft: LeadOutreachDraft } | null {
  const payload = approval.payloadJson as {
    leadId?: unknown;
    channel?: unknown;
    subject?: unknown;
    body?: unknown;
    factIds?: unknown;
  };
  if (typeof payload.leadId !== "string" || typeof payload.body !== "string") {
    return null;
  }

  const factIds = Array.isArray(payload.factIds)
    ? payload.factIds.filter((id): id is string => typeof id === "string")
    : [];

  return {
    leadId: payload.leadId,
    draft: {
      approvalId: approval.id,
      channel: payload.channel === "whatsapp" ? "whatsapp" : "email",
      subject: typeof payload.subject === "string" ? payload.subject : null,
      body: payload.body,
      status: approval.status,
      citedFacts: factIds
        .map((id) => factMap.get(id))
        .filter((f): f is LeadCitedFact => Boolean(f)),
      createdAt: approval.createdAt.toISOString(),
      delivery: null,
    },
  };
}

/** Delivery state of approved outreach, keyed by approval id. */
async function getOutreachDeliveries(
  brandId: string,
): Promise<Map<string, LeadOutreachDelivery>> {
  const rows = await getDb()
    .select({
      id: messages.id,
      key: messages.idempotencyKey,
      status: messages.deliveryStatus,
      error: messages.deliveryError,
    })
    .from(messages)
    .where(
      and(
        eq(messages.brandId, brandId),
        like(messages.idempotencyKey, "outreach:%"),
      ),
    );
  return new Map(
    rows.map((row) => [
      (row.key ?? "").slice("outreach:".length),
      { messageId: row.id, status: row.status, error: row.error },
    ]),
  );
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
      .select({
        id: approvalRequests.id,
        status: approvalRequests.status,
        payloadJson: approvalRequests.payloadJson,
        createdAt: approvalRequests.createdAt,
      })
      .from(approvalRequests)
      .where(
        and(
          eq(approvalRequests.brandId, brandId),
          eq(approvalRequests.actionType, "send_outreach"),
        ),
      )
      .orderBy(desc(approvalRequests.createdAt)),
  ]);

  const deliveries = await getOutreachDeliveries(brandId);
  const attrMap = new Map(attrRows.map((a) => [a.id, a.code]));
  const factMap = new Map(factRows.map((f) => [f.id, f]));

  const latestOutreachByLead = new Map<string, LeadOutreachDraft>();
  for (const approval of approvalRows) {
    const parsed = parseOutreachApproval(approval, factMap);
    if (parsed && !latestOutreachByLead.has(parsed.leadId)) {
      latestOutreachByLead.set(parsed.leadId, {
        ...parsed.draft,
        delivery: deliveries.get(parsed.draft.approvalId) ?? null,
      });
    }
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

export async function getLeadItemById(
  brandId: string,
  leadId: string,
): Promise<LeadItem | null> {
  const db = getDb();
  const [[lead], factRows, approvalRows] = await Promise.all([
    db
      .select()
      .from(leads)
      .where(and(eq(leads.id, leadId), eq(leads.brandId, brandId)))
      .limit(1),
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
      .select({
        id: approvalRequests.id,
        status: approvalRequests.status,
        payloadJson: approvalRequests.payloadJson,
        createdAt: approvalRequests.createdAt,
      })
      .from(approvalRequests)
      .where(
        and(
          eq(approvalRequests.brandId, brandId),
          eq(approvalRequests.actionType, "send_outreach"),
        ),
      )
      .orderBy(desc(approvalRequests.createdAt)),
  ]);

  if (!lead) {
    return null;
  }

  const attr = lead.attributionLinkId
    ? await db
        .select({ code: attributionLinks.code })
        .from(attributionLinks)
        .where(eq(attributionLinks.id, lead.attributionLinkId))
        .limit(1)
        .then((r) => r[0] ?? null)
    : null;

  const factMap = new Map(factRows.map((f) => [f.id, f]));
  let outreachDraft: LeadOutreachDraft | null = null;
  for (const approval of approvalRows) {
    const parsed = parseOutreachApproval(approval, factMap);
    if (parsed && parsed.leadId === lead.id) {
      const deliveries = await getOutreachDeliveries(brandId);
      outreachDraft = {
        ...parsed.draft,
        delivery: deliveries.get(parsed.draft.approvalId) ?? null,
      };
      break;
    }
  }

  return {
    id: lead.id,
    companyName: lead.companyName,
    contactEmail: lead.contactEmail,
    contactPhone: lead.contactPhone,
    sourceUrl: lead.sourceUrl,
    score: lead.score,
    scoreReason: lead.scoreReason,
    attributionCode: attr?.code ?? null,
    outreachDraft,
    createdAt: lead.createdAt.toISOString(),
  };
}
