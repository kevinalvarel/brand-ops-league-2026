import "server-only";

import { and, desc, eq } from "drizzle-orm";

import { getDb } from "@/db";
import {
  approvalRequests,
  brandFacts,
  campaigns,
  contentDrafts,
  conversations,
  leads,
} from "@/db/schema";

export interface ApprovalItem {
  id: string;
  actionType: string;
  status: "pending" | "approved" | "rejected";
  summary: string;
  editableField: "caption" | "body" | null;
  editableText: string;
  originalText: string | null;
  subject: string | null;
  channel: string | null;
  companyName: string | null;
  claimStatus: "bersumber" | "kedaluwarsa" | "tanpa_sumber" | null;
  isOptOut: boolean;
  diff: {
    factKey: string;
    oldVersion: number;
    newVersion: number;
    previousValue: string;
    newValue: string;
  } | null;
  citedFacts: Array<{ id: string; key: string; version: number; value: string }>;
  reviewedAt: string | null;
  createdAt: string;
}

export async function getApprovalsForBrand(
  brandId: string,
): Promise<ApprovalItem[]> {
  const db = getDb();

  const [approvalRows, draftRows, factRows, leadRows, convRows, campaignRows] =
    await Promise.all([
      db
        .select()
        .from(approvalRequests)
        .where(eq(approvalRequests.brandId, brandId))
        .orderBy(desc(approvalRequests.createdAt)),
      db
        .select({
          id: contentDrafts.id,
          channel: contentDrafts.channel,
          caption: contentDrafts.caption,
          claimStatus: contentDrafts.claimStatus,
        })
        .from(contentDrafts)
        .where(eq(contentDrafts.brandId, brandId)),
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
          id: leads.id,
          companyName: leads.companyName,
        })
        .from(leads)
        .where(eq(leads.brandId, brandId)),
      db
        .select({
          id: conversations.id,
          leadId: conversations.leadId,
          channel: conversations.channel,
          optOut: conversations.optOut,
        })
        .from(conversations)
        .where(eq(conversations.brandId, brandId)),
      db
        .select({
          id: campaigns.id,
          prompt: campaigns.prompt,
        })
        .from(campaigns)
        .where(eq(campaigns.brandId, brandId)),
    ]);

  const draftMap = new Map(draftRows.map((d) => [d.id, d]));
  const factMap = new Map(factRows.map((f) => [f.id, f]));
  const leadMap = new Map(leadRows.map((l) => [l.id, l]));
  const convMap = new Map(convRows.map((c) => [c.id, c]));
  const campaignMap = new Map(campaignRows.map((c) => [c.id, c]));

  return approvalRows.map((row) =>
    mapApprovalRow(row, {
      draftMap,
      factMap,
      leadMap,
      convMap,
      campaignMap,
    }),
  );
}

export async function getApprovalItemById(
  brandId: string,
  approvalId: string,
): Promise<ApprovalItem | null> {
  const db = getDb();
  const [row] = await db
    .select()
    .from(approvalRequests)
    .where(
      and(
        eq(approvalRequests.id, approvalId),
        eq(approvalRequests.brandId, brandId),
      ),
    )
    .limit(1);

  if (!row) {
    return null;
  }

  const payload = (row.payloadJson ?? {}) as Record<string, unknown>;
  const draftId = typeof payload.draftId === "string" ? payload.draftId : null;
  const convId =
    typeof payload.conversationId === "string" ? payload.conversationId : null;
  const leadId = typeof payload.leadId === "string" ? payload.leadId : null;
  const campaignId =
    typeof payload.campaignId === "string" ? payload.campaignId : null;
  const rawFactIds = Array.isArray(payload.factIds)
    ? payload.factIds.filter((id): id is string => typeof id === "string")
    : [];

  const [draftRow, convRow, campaignRow, factRows] = await Promise.all([
    draftId
      ? db
          .select({
            id: contentDrafts.id,
            channel: contentDrafts.channel,
            caption: contentDrafts.caption,
            claimStatus: contentDrafts.claimStatus,
          })
          .from(contentDrafts)
          .where(
            and(
              eq(contentDrafts.id, draftId),
              eq(contentDrafts.brandId, brandId),
            ),
          )
          .limit(1)
          .then((r) => r[0] ?? null)
      : Promise.resolve(null),
    convId
      ? db
          .select({
            id: conversations.id,
            leadId: conversations.leadId,
            channel: conversations.channel,
            optOut: conversations.optOut,
          })
          .from(conversations)
          .where(
            and(
              eq(conversations.id, convId),
              eq(conversations.brandId, brandId),
            ),
          )
          .limit(1)
          .then((r) => r[0] ?? null)
      : Promise.resolve(null),
    campaignId
      ? db
          .select({ id: campaigns.id, prompt: campaigns.prompt })
          .from(campaigns)
          .where(
            and(
              eq(campaigns.id, campaignId),
              eq(campaigns.brandId, brandId),
            ),
          )
          .limit(1)
          .then((r) => r[0] ?? null)
      : Promise.resolve(null),
    rawFactIds.length > 0
      ? db
          .select({
            id: brandFacts.id,
            key: brandFacts.key,
            version: brandFacts.version,
            value: brandFacts.value,
          })
          .from(brandFacts)
          .where(eq(brandFacts.brandId, brandId))
      : Promise.resolve([]),
  ]);

  const resolvedLeadId = leadId ?? convRow?.leadId ?? null;
  const leadRow = resolvedLeadId
    ? await db
        .select({ id: leads.id, companyName: leads.companyName })
        .from(leads)
        .where(and(eq(leads.id, resolvedLeadId), eq(leads.brandId, brandId)))
        .limit(1)
        .then((r) => r[0] ?? null)
    : null;

  return mapApprovalRow(row, {
    draftMap: new Map(draftRow ? [[draftRow.id, draftRow]] : []),
    factMap: new Map(factRows.map((f) => [f.id, f])),
    leadMap: new Map(leadRow ? [[leadRow.id, leadRow]] : []),
    convMap: new Map(convRow ? [[convRow.id, convRow]] : []),
    campaignMap: new Map(campaignRow ? [[campaignRow.id, campaignRow]] : []),
  });
}

function mapApprovalRow(
  row: typeof approvalRequests.$inferSelect,
  lookups: {
    draftMap: Map<
      string,
      {
        id: string;
        channel: string;
        caption: string;
        claimStatus: "bersumber" | "kedaluwarsa" | "tanpa_sumber";
      }
    >;
    factMap: Map<
      string,
      { id: string; key: string; version: number; value: string }
    >;
    leadMap: Map<string, { id: string; companyName: string }>;
    convMap: Map<
      string,
      { id: string; leadId: string | null; channel: string; optOut: boolean }
    >;
    campaignMap: Map<string, { id: string; prompt: string }>;
  },
): ApprovalItem {
  const payload = (row.payloadJson ?? {}) as Record<string, unknown>;
  const rawFactIds = Array.isArray(payload.factIds)
    ? payload.factIds.filter((id): id is string => typeof id === "string")
    : [];

  const citedFacts = rawFactIds
    .map((id) => lookups.factMap.get(id))
    .filter(
      (f): f is { id: string; key: string; version: number; value: string } =>
        Boolean(f),
    );

  let summary =
    typeof payload.summary === "string"
      ? payload.summary
      : "Permintaan persetujuan aksi berisiko.";
  let editableField: "caption" | "body" | null = null;
  let editableText = "";
  let originalText: string | null = null;
  let subject: string | null = null;
  let channel: string | null =
    typeof payload.channel === "string" ? payload.channel : null;
  let companyName: string | null =
    typeof payload.companyName === "string" ? payload.companyName : null;
  let claimStatus: "bersumber" | "kedaluwarsa" | "tanpa_sumber" | null = null;
  let isOptOut = false;
  let diff: ApprovalItem["diff"] = null;

  if (row.actionType === "publish_post") {
    const draftId = typeof payload.draftId === "string" ? payload.draftId : null;
    const draft = draftId ? lookups.draftMap.get(draftId) : undefined;
    if (draft) {
      channel = draft.channel;
      editableField = "caption";
      editableText = draft.caption;
      claimStatus = draft.claimStatus;
      if (!payload.summary) {
        summary = `Persetujuan terbit draf ${draft.channel}.`;
      }
    }
  } else if (row.actionType === "review_outdated_claims") {
    const draftId = typeof payload.draftId === "string" ? payload.draftId : null;
    const draft = draftId ? lookups.draftMap.get(draftId) : undefined;
    if (draft) {
      channel = draft.channel;
      editableField = "caption";
      editableText =
        typeof payload.proposedCaption === "string" && row.status === "pending"
          ? payload.proposedCaption
          : draft.caption;
      originalText =
        editableText !== draft.caption ? draft.caption : null;
      claimStatus = draft.claimStatus;
    }
    if (
      typeof payload.factKey === "string" &&
      typeof payload.previousValue === "string" &&
      typeof payload.newValue === "string"
    ) {
      diff = {
        factKey: payload.factKey,
        oldVersion:
          typeof payload.oldVersion === "number" ? payload.oldVersion : 1,
        newVersion:
          typeof payload.newVersion === "number" ? payload.newVersion : 2,
        previousValue: payload.previousValue,
        newValue: payload.newValue,
      };
    }
  } else if (row.actionType === "send_message") {
    const convId =
      typeof payload.conversationId === "string"
        ? payload.conversationId
        : null;
    const conv = convId ? lookups.convMap.get(convId) : undefined;
    if (conv) {
      channel = conv.channel;
      isOptOut = conv.optOut;
      const lead = conv.leadId ? lookups.leadMap.get(conv.leadId) : undefined;
      companyName = lead?.companyName ?? companyName;
    }
    editableField = "body";
    editableText = typeof payload.body === "string" ? payload.body : "";
    summary = companyName
      ? `Balasan AI untuk ${companyName} (${channel ?? "pesan"}).`
      : "Balasan AI menunggu persetujuan.";
  } else if (row.actionType === "send_outreach") {
    const leadId = typeof payload.leadId === "string" ? payload.leadId : null;
    const lead = leadId ? lookups.leadMap.get(leadId) : undefined;
    companyName = lead?.companyName ?? companyName;
    subject = typeof payload.subject === "string" ? payload.subject : null;
    editableField = "body";
    editableText = typeof payload.body === "string" ? payload.body : "";
    summary = companyName
      ? `Draf outreach ${channel ?? "email"} ke ${companyName}.`
      : "Draf outreach prospek menunggu persetujuan.";
  } else if (row.actionType === "plan_campaign") {
    const campId =
      typeof payload.campaignId === "string" ? payload.campaignId : null;
    const camp = campId ? lookups.campaignMap.get(campId) : undefined;
    if (camp && !payload.summary) {
      summary = camp.prompt;
    }
  }

  return {
    id: row.id,
    actionType: row.actionType,
    status: row.status,
    summary,
    editableField,
    editableText,
    originalText,
    subject,
    channel,
    companyName,
    claimStatus,
    isOptOut,
    diff,
    citedFacts,
    reviewedAt: row.reviewedAt ? row.reviewedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}
