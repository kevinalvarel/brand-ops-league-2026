import type { InboxThreadItem } from "@/lib/inbox/queries";

export function getRiskBadgeStyle(risk: "aman" | "sensitif" | "berisiko") {
  if (risk === "sensitif") {
    return {
      label: "Sensitif",
      className:
        "border-amber-200 bg-amber-100 text-amber-900 dark:border-amber-500/30 dark:bg-amber-950/60 dark:text-amber-300",
    };
  }
  if (risk === "berisiko") {
    return {
      label: "Berisiko",
      className:
        "border-rose-200 bg-rose-100 text-rose-900 dark:border-rose-500/30 dark:bg-rose-950/60 dark:text-rose-300",
    };
  }
  return {
    label: "Aman",
    className:
      "border-emerald-200 bg-emerald-100 text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-950/60 dark:text-emerald-300",
  };
}

export function getChannelShortLabel(
  channel: InboxThreadItem["channel"],
): string {
  if (channel === "whatsapp") {
    return "WhatsApp";
  }
  if (channel === "email") {
    return "Email";
  }
  return channel.toUpperCase();
}

export function getChannelFullLabel(
  channel: InboxThreadItem["channel"],
): string {
  if (channel === "whatsapp") {
    return "WhatsApp Business";
  }
  if (channel === "email") {
    return "Email Bisnis";
  }
  return channel;
}

