import type { LeadItem } from "@/lib/leads/queries";

export function getScoreBadge(score: number) {
  if (score >= 75) {
    return {
      label: `Skor ${score}`,
      className:
        "border-emerald-200 bg-emerald-100 text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-950/60 dark:text-emerald-300",
    };
  }
  if (score >= 50) {
    return {
      label: `Skor ${score}`,
      className:
        "border-amber-200 bg-amber-100 text-amber-900 dark:border-amber-500/30 dark:bg-amber-950/60 dark:text-amber-300",
    };
  }
  return {
    label: `Skor ${score}`,
    className: "border-border bg-muted text-muted-foreground",
  };
}

export function getOutreachStatusBadge(lead: LeadItem) {
  if (!lead.outreachDraft) {
    return { label: "Belum ada draf", variant: "outline" as const };
  }
  if (lead.outreachDraft.status === "approved") {
    return { label: "Disetujui", variant: "secondary" as const };
  }
  if (lead.outreachDraft.status === "rejected") {
    return { label: "Ditolak", variant: "destructive" as const };
  }
  return { label: "Menunggu persetujuan", variant: "outline" as const };
}

