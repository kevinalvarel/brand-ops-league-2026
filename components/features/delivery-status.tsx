"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";

export type DeliveryState = "pending" | "sent" | "simulated" | "failed" | null;

export function deliveryLabel(status: DeliveryState): string {
  switch (status) {
    case "sent":
      return "Terkirim";
    case "simulated":
      return "Simulasi, tidak dikirim";
    case "failed":
      return "Gagal terkirim";
    case "pending":
      return "Menunggu pengiriman";
    default:
      return "Tercatat";
  }
}

/** Shows why a message failed and lets the user send it again. */
export function DeliveryProblem({
  messageId,
  status,
  error,
  onRetried,
}: {
  messageId: string;
  status: DeliveryState;
  error: string | null;
  onRetried: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [retryError, setRetryError] = useState<string | null>(null);

  if (status !== "failed") return null;

  async function retry() {
    setBusy(true);
    setRetryError(null);
    const response = await fetch(`/api/messages/${messageId}/retry`, {
      method: "POST",
    }).catch(() => null);
    setBusy(false);
    if (!response?.ok) {
      const data = (await response?.json().catch(() => null)) as {
        error?: string;
      } | null;
      setRetryError(data?.error ?? "Gagal mengirim ulang.");
      return;
    }
    onRetried();
  }

  return (
    <div className="flex flex-wrap items-center gap-2" role="alert">
      <p className="text-destructive text-xs">{retryError ?? error}</p>
      <Button
        className="min-h-11 sm:min-h-8"
        disabled={busy}
        onClick={() => void retry()}
        size="sm"
        type="button"
        variant="outline"
      >
        {busy ? "Mengirim..." : "Kirim ulang"}
      </Button>
    </div>
  );
}
