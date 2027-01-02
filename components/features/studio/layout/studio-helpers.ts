import { formatDateId, formatTimeWib } from "@/lib/ui-labels";
import type { ClaimStatusValue } from "@/lib/validations/content";

export function getClaimBadgeClass(status: ClaimStatusValue) {
  if (status === "kedaluwarsa") {
    return "border-amber-200 bg-amber-100 text-amber-900 dark:border-amber-500/30 dark:bg-amber-950/60 dark:text-amber-300";
  }
  if (status === "tanpa_sumber") {
    return "border-rose-200 bg-rose-100 text-rose-900 dark:border-rose-500/30 dark:bg-rose-950/60 dark:text-rose-300";
  }
  return "border-emerald-200 bg-emerald-100 text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-950/60 dark:text-emerald-300";
}

export function getInlineHighlightClass(status: ClaimStatusValue) {
  if (status === "kedaluwarsa") {
    return "rounded-sm border-b-2 border-amber-500 bg-amber-100/90 px-0.5 text-amber-950 dark:bg-amber-950/60 dark:text-amber-200";
  }
  if (status === "tanpa_sumber") {
    return "rounded-sm border-b-2 border-rose-500 bg-rose-100/90 px-0.5 text-rose-950 dark:bg-rose-950/60 dark:text-rose-200";
  }
  return "rounded-sm border-b-2 border-emerald-500 bg-emerald-100/80 px-0.5 text-emerald-950 dark:bg-emerald-950/50 dark:text-emerald-200";
}

export function toDatetimeLocalValue(iso: string | null): string {
  if (!iso) {
    return "";
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  const offsetMs = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offsetMs).toISOString().slice(0, 16);
}

export function formatScheduleGroupLabel(iso: string | null): string {
  if (!iso) {
    return "Belum Dijadwalkan";
  }
  return formatDateId(iso, {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

export function formatTimeId(iso: string): string {
  return formatTimeWib(iso, "");
}

