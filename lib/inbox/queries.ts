import "server-only";

import { and, asc, desc, eq } from "drizzle-orm";

import { getDb } from "@/db";
import {
  approvalRequests,
  attributionLinks,
  brandFacts,
  conversations,
  followUps,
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
  deliveryStatus: "pending" | "sent" | "simulated" | "failed" | null;
  deliveryError: string | null;
  /** True when no person approved the reply before it went out. */
  automatic: boolean;
}

export interface InboxPendingDraft {
  approvalId: string;
  body: string;
  riskLevel: "aman" | "sensitif" | "berisiko";
  citedFacts: InboxCitedFact[];
  createdAt: string;
}

export interface InboxFollowUp {
  id: string;
  body: string;
  sendAt: string;
  status: "scheduled" | "sending" | "sent" | "cancelled" | "failed";
  note: string | null;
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
  followUps: InboxFollowUp[];
}

const toFollowUp = (row: typeof followUps.$inferSelect): InboxFollowUp => ({
  id: row.id,
  body: row.body,
  sendAt: row.sendAt.toISOString(),
  status: row.status,
  note: row.note,
});

function buildPendingDraft(
  approval: {
    id: string;
    payloadJson: unknown;
    createdAt: Date;
  },
  factMap: Map<string, InboxCitedFact>,
): { conversationId: string; draft: InboxPendingDraft } | null {
  const payload = approval.payloadJson as {
    conversationId?: unknown;
    body?: unknown;
    riskLevel?: unknown;
    factIds?: unknown;
  };
  if (
    typeof payload.conversationId !== "string" ||
    typeof payload.body !== "string"
  ) {
    return null;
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

  return {
    conversationId: payload.conversationId,
    draft: {
      approvalId: approval.id,
      body: payload.body,
      riskLevel,
      citedFacts,
      createdAt: approval.createdAt.toISOString(),
    },
  };
}

function mapMessageRow(
  msg: typeof messages.$inferSelect,
  factMap: Map<string, InboxCitedFact>,
): InboxMessageItem {
  const citedFacts = (Array.isArray(msg.factIds) ? msg.factIds : [])
    .map((factId) => factMap.get(factId))
    .filter((fact): fact is InboxCitedFact => Boolean(fact));

  return {
    id: msg.id,
    direction: msg.direction,
    body: msg.body,
    riskLevel: msg.riskLevel,
    citedFacts,
    createdAt: msg.createdAt.toISOString(),
    deliveryStatus: msg.deliveryStatus,
    deliveryError: msg.deliveryError,
    automatic:
      msg.direction === "outbound" &&
      msg.riskLevel === "aman" &&
      !msg.idempotencyKey?.startsWith("approval:"),
  };
}

function buildThreadItem(params: {
  conv: typeof conversations.$inferSelect;
  lead: {
    companyName: string;
    contactEmail: string | null;
    contactPhone: string | null;
    attributionLinkId: string | null;
  } | null;
  attributionCode: string | null;
  threadMessages: InboxMessageItem[];
  pendingDraft: InboxPendingDraft | null;
  followUpRows: Array<typeof followUps.$inferSelect>;
}): InboxThreadItem {
  const { conv, lead, attributionCode, threadMessages, pendingDraft } = params;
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
    attributionCode,
    latestRiskLevel,
    previewText:
      latestInbound?.body ??
      latestMessage?.body ??
      "Belum ada isi pesan dalam percakapan ini.",
    messages: threadMessages,
    pendingDraft,
    followUps: params.followUpRows
      .filter((row) => row.conversationId === conv.id)
      .map(toFollowUp),
  };
}

export async function getInboxThreadsForBrand(
  brandId: string,
): Promise<InboxThreadItem[]> {
  const db = getDb();

  const [
    convRows,
    leadRows,
    attrRows,
    msgRows,
    factRows,
    approvalRows,
    followUpRows,
  ] = await Promise.all([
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
        .select({
          id: approvalRequests.id,
          payloadJson: approvalRequests.payloadJson,
          createdAt: approvalRequests.createdAt,
        })
        .from(approvalRequests)
        .where(
          and(
            eq(approvalRequests.brandId, brandId),
            eq(approvalRequests.actionType, "send_message"),
            eq(approvalRequests.status, "pending"),
          ),
        )
        .orderBy(desc(approvalRequests.createdAt)),
      db
        .select()
        .from(followUps)
        .where(eq(followUps.brandId, brandId))
        .orderBy(desc(followUps.sendAt)),
    ]);

  const leadMap = new Map(leadRows.map((l) => [l.id, l]));
  const attrMap = new Map(attrRows.map((a) => [a.id, a]));
  const factMap = new Map(factRows.map((f) => [f.id, f]));

  const messagesByConv = new Map<string, InboxMessageItem[]>();
  for (const msg of msgRows) {
    const list = messagesByConv.get(msg.conversationId) ?? [];
    list.push(mapMessageRow(msg, factMap));
    messagesByConv.set(msg.conversationId, list);
  }

  const pendingDraftByConv = new Map<string, InboxPendingDraft>();
  for (const approval of approvalRows) {
    const resolved = buildPendingDraft(approval, factMap);
    if (resolved && !pendingDraftByConv.has(resolved.conversationId)) {
      pendingDraftByConv.set(resolved.conversationId, resolved.draft);
    }
  }

  return convRows.map((conv) => {
    const lead = conv.leadId ? (leadMap.get(conv.leadId) ?? null) : null;
    const attr = lead?.attributionLinkId
      ? attrMap.get(lead.attributionLinkId)
      : undefined;

    return buildThreadItem({
      conv,
      lead,
      attributionCode: attr?.code ?? null,
      threadMessages: messagesByConv.get(conv.id) ?? [],
      pendingDraft: pendingDraftByConv.get(conv.id) ?? null,
      followUpRows,
    });
  });
}

export async function getInboxThreadById(
  brandId: string,
  conversationId: string,
): Promise<InboxThreadItem | null> {
  const db = getDb();

  const [[conv], msgRows, factRows, approvalRows, followUpRows] =
    await Promise.all([
    db
      .select()
      .from(conversations)
      .where(
        and(
          eq(conversations.id, conversationId),
          eq(conversations.brandId, brandId),
        ),
      )
      .limit(1),
    db
      .select()
      .from(messages)
      .where(
        and(
          eq(messages.conversationId, conversationId),
          eq(messages.brandId, brandId),
        ),
      )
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
      .select({
        id: approvalRequests.id,
        payloadJson: approvalRequests.payloadJson,
        createdAt: approvalRequests.createdAt,
      })
      .from(approvalRequests)
      .where(
        and(
          eq(approvalRequests.brandId, brandId),
          eq(approvalRequests.actionType, "send_message"),
          eq(approvalRequests.status, "pending"),
        ),
      )
      .orderBy(desc(approvalRequests.createdAt)),
    db
      .select()
      .from(followUps)
      .where(
        and(
          eq(followUps.conversationId, conversationId),
          eq(followUps.brandId, brandId),
        ),
      )
      .orderBy(desc(followUps.sendAt)),
  ]);

  if (!conv) {
    return null;
  }

  const lead = conv.leadId
    ? await db
        .select({
          companyName: leads.companyName,
          contactEmail: leads.contactEmail,
          contactPhone: leads.contactPhone,
          attributionLinkId: leads.attributionLinkId,
        })
        .from(leads)
        .where(and(eq(leads.id, conv.leadId), eq(leads.brandId, brandId)))
        .limit(1)
        .then((r) => r[0] ?? null)
    : null;

  const attr = lead?.attributionLinkId
    ? await db
        .select({ code: attributionLinks.code })
        .from(attributionLinks)
        .where(eq(attributionLinks.id, lead.attributionLinkId))
        .limit(1)
        .then((r) => r[0] ?? null)
    : null;

  const factMap = new Map(factRows.map((f) => [f.id, f]));
  let pendingDraft: InboxPendingDraft | null = null;
  for (const approval of approvalRows) {
    const resolved = buildPendingDraft(approval, factMap);
    if (resolved && resolved.conversationId === conv.id) {
      pendingDraft = resolved.draft;
      break;
    }
  }

  return buildThreadItem({
    conv,
    lead,
    attributionCode: attr?.code ?? null,
    threadMessages: msgRows.map((m) => mapMessageRow(m, factMap)),
    pendingDraft,
    followUpRows,
  });
}
