import "server-only";

import { desc, eq } from "drizzle-orm";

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
  brandId: string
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

  return approvalRows.map((row) => {
    const payload = (row.payloadJson ?? {}) as Record<string, unknown>;
    const rawFactIds = Array.isArray(payload.factIds)
      ? payload.factIds.filter((id): id is string => typeof id === "string")
      : [];

    const citedFacts = rawFactIds
      .map((id) => factMap.get(id))
      .filter(
        (f): f is { id: string; key: string; version: number; value: string } =>
          Boolean(f)
      );

    let summary =
      typeof payload.summary === "string"
        ? payload.summary
        : "Permintaan persetujuan aksi berisiko.";
    let editableField: "caption" | "body" | null = null;
    let editableText = "";
    let subject: string | null = null;
    let channel: string | null =
      typeof payload.channel === "string" ? payload.channel : null;
    let companyName: string | null =
      typeof payload.companyName === "string" ? payload.companyName : null;
    let claimStatus: "bersumber" | "kedaluwarsa" | "tanpa_sumber" | null = null;
    let isOptOut = false;
    let diff: ApprovalItem["diff"] = null;

    if (row.actionType === "publish_post") {
      const draftId =
        typeof payload.draftId === "string" ? payload.draftId : null;
      const draft = draftId ? draftMap.get(draftId) : undefined;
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
      const draftId =
        typeof payload.draftId === "string" ? payload.draftId : null;
      const draft = draftId ? draftMap.get(draftId) : undefined;
      if (draft) {
        channel = draft.channel;
        editableField = "caption";
        editableText = draft.caption;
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
      const conv = convId ? convMap.get(convId) : undefined;
      if (conv) {
        channel = conv.channel;
        isOptOut = conv.optOut;
        const lead = conv.leadId ? leadMap.get(conv.leadId) : undefined;
        companyName = lead?.companyName ?? companyName;
      }
      editableField = "body";
      editableText = typeof payload.body === "string" ? payload.body : "";
      summary = companyName
        ? `Balasan AI untuk ${companyName} (${channel ?? "pesan"}).`
        : "Balasan AI menunggu persetujuan.";
    } else if (row.actionType === "send_outreach") {
      const leadId = typeof payload.leadId === "string" ? payload.leadId : null;
      const lead = leadId ? leadMap.get(leadId) : undefined;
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
      const camp = campId ? campaignMap.get(campId) : undefined;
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
  });
}

