import "server-only";

import { desc, eq } from "drizzle-orm";

import { getDb } from "@/db";
import {
  attributionLinks,
  contentDrafts,
  conversations,
  deals,
  leads,
} from "@/db/schema";

export interface AttributionRowItem {
  id: string;
  code: string;
  targetUrl: string;
  clicks: number;
  channel: string | null;
  captionPreview: string | null;
  leadsCount: number;
  dealsCount: number;
  wonCount: number;
}

export interface DealItem {
  id: string;
  leadId: string;
  companyName: string;
  title: string;
  valueAmount: string | null;
  status: "open" | "won" | "lost";
  attributionCode: string | null;
  updatedAt: string;
}

export interface AnalyticsSuggestion {
  id: string;
  title: string;
  rationale: string;
  actionHref: string;
  actionLabel: string;
}

export interface AnalyticsData {
  summary: {
    draftsTotal: number;
    publishedTotal: number;
    onHoldTotal: number;
    totalClicks: number;
    leadsTotal: number;
    attributedLeadsTotal: number;
    conversationsTotal: number;
    dealsOpen: number;
    dealsWon: number;
    dealsLost: number;
    pipelineValue: number;
  };
  attributions: AttributionRowItem[];
  deals: DealItem[];
  leads: Array<{ id: string; companyName: string }>;
  suggestions: AnalyticsSuggestion[];
}

export async function getAnalyticsData(brandId: string): Promise<AnalyticsData> {
  const db = getDb();

  const [draftRows, attrRows, leadRows, convRows, dealRows] = await Promise.all([
    db
      .select({
        id: contentDrafts.id,
        channel: contentDrafts.channel,
        caption: contentDrafts.caption,
        status: contentDrafts.status,
        claimStatus: contentDrafts.claimStatus,
      })
      .from(contentDrafts)
      .where(eq(contentDrafts.brandId, brandId)),
    db
      .select()
      .from(attributionLinks)
      .where(eq(attributionLinks.brandId, brandId))
      .orderBy(desc(attributionLinks.clicks), desc(attributionLinks.createdAt)),
    db
      .select({
        id: leads.id,
        companyName: leads.companyName,
        attributionLinkId: leads.attributionLinkId,
      })
      .from(leads)
      .where(eq(leads.brandId, brandId)),
    db
      .select({ id: conversations.id })
      .from(conversations)
      .where(eq(conversations.brandId, brandId)),
    db
      .select()
      .from(deals)
      .where(eq(deals.brandId, brandId))
      .orderBy(desc(deals.updatedAt)),
  ]);

  const draftMap = new Map(draftRows.map((d) => [d.id, d]));
  const leadMap = new Map(leadRows.map((l) => [l.id, l]));
  const attrMap = new Map(attrRows.map((a) => [a.id, a]));

  const leadsByAttr = new Map<string, number>();
  for (const lead of leadRows) {
    if (lead.attributionLinkId) {
      leadsByAttr.set(
        lead.attributionLinkId,
        (leadsByAttr.get(lead.attributionLinkId) ?? 0) + 1
      );
    }
  }

  const dealsByAttr = new Map<string, { total: number; won: number }>();
  for (const deal of dealRows) {
    if (deal.attributionLinkId) {
      const current = dealsByAttr.get(deal.attributionLinkId) ?? {
        total: 0,
        won: 0,
      };
      current.total += 1;
      if (deal.status === "won") {
        current.won += 1;
      }
      dealsByAttr.set(deal.attributionLinkId, current);
    }
  }

  const attributions: AttributionRowItem[] = attrRows.map((attr) => {
    const draft = attr.draftId ? draftMap.get(attr.draftId) : undefined;
    const stats = dealsByAttr.get(attr.id) ?? { total: 0, won: 0 };
    return {
      id: attr.id,
      code: attr.code,
      targetUrl: attr.targetUrl,
      clicks: attr.clicks,
      channel: draft?.channel ?? null,
      captionPreview: draft?.caption ?? null,
      leadsCount: leadsByAttr.get(attr.id) ?? 0,
      dealsCount: stats.total,
      wonCount: stats.won,
    };
  });

  const summary = {
    draftsTotal: draftRows.length,
    publishedTotal: draftRows.filter((d) => d.status === "published").length,
    onHoldTotal: draftRows.filter((d) => d.status === "on_hold").length,
    totalClicks: attrRows.reduce((sum, a) => sum + a.clicks, 0),
    leadsTotal: leadRows.length,
    attributedLeadsTotal: leadRows.filter((l) => Boolean(l.attributionLinkId))
      .length,
    conversationsTotal: convRows.length,
    dealsOpen: dealRows.filter((d) => d.status === "open").length,
    dealsWon: dealRows.filter((d) => d.status === "won").length,
    dealsLost: dealRows.filter((d) => d.status === "lost").length,
    pipelineValue: dealRows
      .filter((d) => d.status !== "lost")
      .reduce((sum, d) => sum + (d.valueAmount ? Number(d.valueAmount) : 0), 0),
  };

  const suggestions: AnalyticsSuggestion[] = [];
  if (summary.onHoldTotal > 0) {
    suggestions.push({
      id: "resolve-on-hold",
      title: `Selesaikan ${summary.onHoldTotal} draf yang tertahan (on_hold)`,
      rationale: `Terdapat ${summary.onHoldTotal} draf konten dengan status on_hold akibat klaim kedaluwarsa atau tanpa sumber. Memperbaikinya membuka jalur publikasi dan tautan atribusi baru.`,
      actionHref: "/studio/claims",
      actionLabel: "Buka Cek Klaim",
    });
  }

  const topAttr = attributions[0];
  if (topAttr && (topAttr.clicks > 0 || topAttr.leadsCount > 0)) {
    suggestions.push({
      id: "scale-top-content",
      title: `Replikasi format konten dari tautan /r/${topAttr.code}`,
      rationale: `Tautan /r/${topAttr.code} (${topAttr.channel ?? "kanal sosial"}) mencatat ${topAttr.clicks} klik, ${topAttr.leadsCount} prospek tertaut, dan ${topAttr.dealsCount} transaksi. Jadikan tema ini dasar rencana kampanye berikutnya.`,
      actionHref: "/campaigns/brief",
      actionLabel: "Buat Kampanye Baru",
    });
  }

  if (summary.dealsOpen > 0) {
    suggestions.push({
      id: "followup-open-deals",
      title: `Tindak lanjuti ${summary.dealsOpen} peluang transaksi terbuka`,
      rationale: `Ada ${summary.dealsOpen} transaksi berstatus open di pipeline. Perbarui status transaksi atau kirim tindak lanjut terarah melalui Inbox.`,
      actionHref: "/inbox",
      actionLabel: "Buka Inbox",
    });
  }

  if (summary.leadsTotal < 3) {
    suggestions.push({
      id: "grow-lead-pipeline",
      title: "Perluas daftar prospek B2B melalui Impor CSV atau Safe Scraper",
      rationale: `Saat ini baru tercatat ${summary.leadsTotal} prospek pada brand aktif. Menambah prospek meningkatkan akurasi evaluasi atribusi konten ke peluang.`,
      actionHref: "/leads",
      actionLabel: "Buka Lead Finder",
    });
  }

  if (suggestions.length === 0) {
    suggestions.push({
      id: "publish-first-tracked",
      title: "Terbitkan konten dengan tautan berkode /r/[code]",
      rationale:
        "Belum ada klik atau peluang transaksi yang cukup untuk dibandingkan. Terbitkan konten dari Publisher agar atribusi mulai terkumpul.",
      actionHref: "/publisher",
      actionLabel: "Buka Publisher",
    });
  }

  return {
    summary,
    attributions,
    deals: dealRows.map((deal) => ({
      id: deal.id,
      leadId: deal.leadId,
      companyName: leadMap.get(deal.leadId)?.companyName ?? "Prospek",
      title: deal.title,
      valueAmount: deal.valueAmount,
      status: deal.status,
      attributionCode: deal.attributionLinkId
        ? (attrMap.get(deal.attributionLinkId)?.code ?? null)
        : null,
      updatedAt: deal.updatedAt.toISOString(),
    })),
    leads: leadRows.map((l) => ({ id: l.id, companyName: l.companyName })),
    suggestions,
  };
}

