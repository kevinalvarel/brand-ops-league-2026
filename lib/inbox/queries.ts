import "server-only";

import { asc, desc, eq } from "drizzle-orm";

import { getDb } from "@/db";
import {
  approvalRequests,
  attributionLinks,
  brandFacts,
  conversations,
  leads,
  messages,
} from "@/db/schema";

export interface InboxCitedFact {
  id: string;
  key: string;
  version: number;
  value: string;
}

export interface InboxMessageItem {
  id: string;
  direction: "inbound" | "outbound";
  body: string;
  riskLevel: "aman" | "sensitif" | "berisiko" | null;
  citedFacts: InboxCitedFact[];
  createdAt: string;
}

export interface InboxPendingDraft {
  approvalId: string;
  body: string;
  riskLevel: "aman" | "sensitif" | "berisiko";
  citedFacts: InboxCitedFact[];
  createdAt: string;
}

export interface InboxThreadItem {
  id: string;
  channel: "whatsapp" | "email" | "linkedin" | "instagram" | "x";
  optOut: boolean;
  automationEnabled: boolean;
  escalatedToHuman: boolean;
  lastInboundAt: string | null;
  updatedAt: string;
  companyName: string;
  contactEmail: string | null;
  contactPhone: string | null;
  attributionCode: string | null;
  latestRiskLevel: "aman" | "sensitif" | "berisiko";
  previewText: string;
  messages: InboxMessageItem[];
  pendingDraft: InboxPendingDraft | null;
}

export async function getInboxThreadsForBrand(
  brandId: string
): Promise<InboxThreadItem[]> {
  const db = getDb();

  const [convRows, leadRows, attrRows, msgRows, factRows, approvalRows] =
    await Promise.all([
      db
        .select()
        .from(conversations)
        .where(eq(conversations.brandId, brandId))
        .orderBy(desc(conversations.updatedAt)),
      db
        .select({
          id: leads.id,
          companyName: leads.companyName,
          contactEmail: leads.contactEmail,
          contactPhone: leads.contactPhone,
          attributionLinkId: leads.attributionLinkId,
        })
        .from(leads)
        .where(eq(leads.brandId, brandId)),
      db
        .select({
          id: attributionLinks.id,
          code: attributionLinks.code,
        })
        .from(attributionLinks)
        .where(eq(attributionLinks.brandId, brandId)),
      db
        .select()
        .from(messages)
        .where(eq(messages.brandId, brandId))
        .orderBy(asc(messages.createdAt)),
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

  const leadMap = new Map(leadRows.map((l) => [l.id, l]));
  const attrMap = new Map(attrRows.map((a) => [a.id, a]));
  const factMap = new Map(factRows.map((f) => [f.id, f]));

  const messagesByConv = new Map<string, InboxMessageItem[]>();
  for (const msg of msgRows) {
    const citedFacts = (Array.isArray(msg.factIds) ? msg.factIds : [])
      .map((factId) => factMap.get(factId))
      .filter((fact): fact is InboxCitedFact => Boolean(fact));

    const item: InboxMessageItem = {
      id: msg.id,
      direction: msg.direction,
      body: msg.body,
      riskLevel: msg.riskLevel,
      citedFacts,
      createdAt: msg.createdAt.toISOString(),
    };
    const list = messagesByConv.get(msg.conversationId) ?? [];
    list.push(item);
    messagesByConv.set(msg.conversationId, list);
  }

  const pendingDraftByConv = new Map<string, InboxPendingDraft>();
  for (const approval of approvalRows) {
    if (
      approval.actionType !== "send_message" ||
      approval.status !== "pending"
    ) {
      continue;
    }
    const payload = approval.payloadJson as {
      conversationId?: unknown;
      body?: unknown;
      riskLevel?: unknown;
      factIds?: unknown;
    };
    if (
      typeof payload.conversationId !== "string" ||
      typeof payload.body !== "string" ||
      pendingDraftByConv.has(payload.conversationId)
    ) {
      continue;
    }

    const rawFactIds = Array.isArray(payload.factIds)
      ? payload.factIds.filter((id): id is string => typeof id === "string")
      : [];
    const citedFacts = rawFactIds
      .map((id) => factMap.get(id))
      .filter((fact): fact is InboxCitedFact => Boolean(fact));

    const riskLevel =
      payload.riskLevel === "berisiko" ||
      payload.riskLevel === "aman" ||
      payload.riskLevel === "sensitif"
        ? payload.riskLevel
        : "sensitif";

    pendingDraftByConv.set(payload.conversationId, {
      approvalId: approval.id,
      body: payload.body,
      riskLevel,
      citedFacts,
      createdAt: approval.createdAt.toISOString(),
    });
  }

  return convRows.map((conv) => {
    const lead = conv.leadId ? leadMap.get(conv.leadId) : undefined;
    const attr = lead?.attributionLinkId
      ? attrMap.get(lead.attributionLinkId)
      : undefined;
    const threadMessages = messagesByConv.get(conv.id) ?? [];
    const pendingDraft = pendingDraftByConv.get(conv.id) ?? null;

    const latestInbound = [...threadMessages]
      .reverse()
      .find((m) => m.direction === "inbound");
    const latestMessage = threadMessages[threadMessages.length - 1];

    const latestRiskLevel: "aman" | "sensitif" | "berisiko" =
      pendingDraft?.riskLevel ??
      (conv.escalatedToHuman
        ? "berisiko"
        : latestInbound?.riskLevel ?? latestMessage?.riskLevel ?? "aman");

    return {
      id: conv.id,
      channel: conv.channel,
      optOut: conv.optOut,
      automationEnabled: conv.automationEnabled,
      escalatedToHuman: conv.escalatedToHuman,
      lastInboundAt: conv.lastInboundAt
        ? conv.lastInboundAt.toISOString()
        : null,
      updatedAt: conv.updatedAt.toISOString(),
      companyName: lead?.companyName ?? "Kontak Masuk",
      contactEmail: lead?.contactEmail ?? null,
      contactPhone: lead?.contactPhone ?? null,
      attributionCode: attr?.code ?? null,
      latestRiskLevel,
      previewText:
        latestInbound?.body ??
        latestMessage?.body ??
        "Belum ada isi pesan dalam percakapan ini.",
      messages: threadMessages,
      pendingDraft,
    };
  });
}

