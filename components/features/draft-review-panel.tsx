"use client";

import { useState } from "react";

import { AgentThinkingSwitch } from "@/components/features/agent-thinking-switch";
import { type ThinkingStep } from "@/components/features/thinking-step";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  applySuggestions,
  type ReviewSuggestion,
} from "@/lib/validations/content";

const REVIEW_STEPS: ThinkingStep[] = [
  {
    label: "Memeriksa gaya bahasa & format",
    detail: "Menyesuaikan panjang dan nada dengan kanal target",
    ms: 1200,
  },
  {
    label: "Menguji klaim & keberatan pembeli",
    detail: "Menyusun saran penyuntingan sebelum masuk persetujuan",
    ms: 2200,
  },
];

const CATEGORY_LABELS: Record<ReviewSuggestion["category"], string> = {
  gaya_bahasa: "Gaya bahasa",
  klaim_berisiko: "Klaim berisiko",
  format_kanal: "Format kanal",
  keberatan_pembeli: "Keberatan pembeli",
};

export function DraftReviewPanel({
  caption,
  channel,
  onApply,
}: {
  caption: string;
  channel: string;
  onApply: (caption: string) => void;
}) {
  const [review, setReview] = useState<{
    suggestions: ReviewSuggestion[];
    mode: string;
  } | null>(null);
  const [chosen, setChosen] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [applied, setApplied] = useState(false);

  async function run() {
    setBusy(true);
    setError(null);
    setApplied(false);
    const response = await fetch("/api/content/review", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ caption, channel }),
    }).catch(() => null);
    const data = (await response?.json().catch(() => null)) as {
      error?: string;
      fieldErrors?: Record<string, string[] | undefined>;
      suggestions?: ReviewSuggestion[];
      mode?: string;
    } | null;
    setBusy(false);
    if (!response?.ok || !data?.suggestions) {
      setError(
        Object.values(data?.fieldErrors ?? {})[0]?.[0] ??
          data?.error ??
          "Draf gagal diuji. Coba lagi.",
      );
      return;
    }
    setChosen([]);
    setReview({ suggestions: data.suggestions, mode: data.mode ?? "" });
  }

  function apply() {
    if (!review) return;
    onApply(
      applySuggestions(
        caption,
        review.suggestions.filter((item) => chosen.includes(item.id)),
      ),
    );
    setReview(null);
    setApplied(true);
  }

  return (
    <div className="space-y-2.5">
      <AgentThinkingSwitch
        active={busy}
        steps={REVIEW_STEPS}
        title="Menguji kelayakan draf sebelum terbit"
      >
        <div className="flex flex-wrap items-center gap-2">
          <Button
            className="min-h-11 sm:min-h-9"
            disabled={busy}
            onClick={() => void run()}
            size="sm"
            type="button"
            variant="outline"
          >
            Uji Sebelum Terbit
          </Button>
          <p className="text-muted-foreground text-xs">
            Saran penyuntingan, bukan prediksi performa.
          </p>
        </div>
      </AgentThinkingSwitch>
      {error ? (
        <p className="text-destructive text-sm" role="alert">
          {error}
        </p>
      ) : null}
      <p aria-live="polite" className="text-muted-foreground text-xs">
        {applied
          ? "Saran diterapkan ke editor. Simpan perubahan agar klaim diperiksa ulang."
          : null}
      </p>
      {review ? (
        <div className="border-border bg-muted/20 space-y-3 rounded-xl border p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-semibold">
              {review.suggestions.length > 0
                ? `${review.suggestions.length} saran`
                : "Tidak ada saran untuk draf ini."}
            </p>
            <Badge variant="outline">
              {review.mode === "agent_gemini"
                ? "Gemini AI"
                : "Pemeriksaan aturan"}
            </Badge>
          </div>
          <ul className="space-y-2">
            {review.suggestions.map((item) => {
              const body = (
                <span className="min-w-0 space-y-1 break-words">
                  <span className="text-muted-foreground block text-xs font-medium">
                    {CATEGORY_LABELS[item.category]}
                  </span>
                  <span className="block text-sm">{item.issue}</span>
                  <span className="text-muted-foreground block text-xs">
                    {item.suggestion}
                  </span>
                  {item.replacement !== null ? (
                    <span className="block text-xs">
                      {item.find !== null ? "Ganti menjadi: " : "Tambahkan: "}
                      {item.replacement || "(dihapus)"}
                    </span>
                  ) : null}
                </span>
              );
              return (
                <li
                  className="border-border bg-background rounded-lg border"
                  key={item.id}
                >
                  {item.replacement !== null ? (
                    <label className="flex min-h-11 cursor-pointer items-start gap-3 p-3">
                      <input
                        checked={chosen.includes(item.id)}
                        className="accent-primary mt-0.5 size-4 shrink-0"
                        onChange={(event) =>
                          setChosen((current) =>
                            event.target.checked
                              ? [...current, item.id]
                              : current.filter((id) => id !== item.id),
                          )
                        }
                        type="checkbox"
                      />
                      {body}
                    </label>
                  ) : (
                    <div className="flex p-3">{body}</div>
                  )}
                </li>
              );
            })}
          </ul>
          {review.suggestions.some((item) => item.replacement !== null) ? (
            <Button
              className="min-h-11 sm:min-h-9"
              disabled={chosen.length === 0}
              onClick={apply}
              size="sm"
              type="button"
            >
              Terapkan saran terpilih
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
