"use client";

import { useState } from "react";

import { cn } from "@/lib/utils";
import { INBOX_SAMPLES, SECURITY_CONTROLS } from "./landing-data";

export function GuardrailShowcase() {
  const [sampleId, setSampleId] =
    useState<(typeof INBOX_SAMPLES)[number]["id"]>("safe");
  const [paused, setPaused] = useState(false);

  const activeSample =
    INBOX_SAMPLES.find((item) => item.id === sampleId) ?? INBOX_SAMPLES[0];

  const isSafePaused = paused && activeSample.id === "safe";

  return (
    <section
      aria-labelledby="guardrail-title"
      className="bg-[var(--landing-dark-bg)] py-16 text-[var(--landing-dark-fg)] sm:py-22 lg:py-28"
      id="guardrail"
    >
      <div className="mx-auto w-full max-w-[1320px] space-y-14 px-4 sm:px-6 lg:space-y-18 lg:px-8">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div className="max-w-2xl space-y-3">
            <h2
              className="landing-serif landing-section-title font-normal text-balance text-[var(--landing-dark-fg)]"
              id="guardrail-title"
            >
              AI membantu bekerja, keputusan akhir tetap di tangan Anda.
            </h2>
            <p className="text-sm leading-relaxed text-[var(--landing-dark-muted)] sm:text-base">
              Pilih contoh pesan pelanggan di bawah untuk melihat cara sistem
              memilah pesan aman, sensitif, dan keluhan.
            </p>
          </div>

          <button
            aria-pressed={paused}
            className={cn(
              "inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl border px-5 text-sm font-medium transition-colors",
              paused
                ? "border-[#e28a6c] bg-[#e28a6c] text-[#141413]"
                : "border-[var(--landing-dark-border)] bg-[var(--landing-dark-surface-2)] text-[var(--landing-dark-fg)] hover:bg-[#31302c]",
            )}
            onClick={() => setPaused((prev) => !prev)}
            type="button"
          >
            {paused
              ? "Jeda Darurat Aktif: Semua Berhenti"
              : "Coba Tombol Jeda Darurat"}
          </button>
        </div>

        <div className="landing-grid grid gap-6 lg:grid-cols-[0.95fr_1.05fr]">
          <div
            aria-label="Pilih contoh pesan masuk"
            className="flex flex-col gap-3"
            role="tablist"
          >
            {INBOX_SAMPLES.map((sample) => {
              const selected = sample.id === activeSample.id;
              return (
                <button
                  aria-controls={`inbox-panel-${sample.id}`}
                  aria-selected={selected}
                  className={cn(
                    "min-h-11 rounded-2xl border p-4 text-left transition-colors sm:p-5",
                    selected
                      ? "border-[#e28a6c]/70 bg-[var(--landing-dark-surface-2)]"
                      : "border-[var(--landing-dark-border)] bg-[var(--landing-dark-surface)] hover:bg-[var(--landing-dark-surface-2)]/70",
                  )}
                  id={`inbox-tab-${sample.id}`}
                  key={sample.id}
                  onClick={() => setSampleId(sample.id)}
                  role="tab"
                  type="button"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={cn(
                        "rounded-md px-2 py-0.5 text-xs font-semibold",
                        sample.id === "safe"
                          ? "bg-[#9cb488]/18 text-[#c2d8b0]"
                          : sample.id === "sensitive"
                            ? "bg-[#f5f3ee]/14 text-[#f5f3ee]"
                            : "bg-[#e28a6c]/20 text-[#f2aa91]",
                      )}
                    >
                      {sample.tierLabel}
                    </span>
                    <span className="text-[11px] text-[var(--landing-dark-muted)]">
                      {sample.channel} · {sample.sender}
                    </span>
                  </div>
                  <p className="mt-2.5 text-sm leading-relaxed text-[var(--landing-dark-fg)]">
                    &ldquo;{sample.message}&rdquo;
                  </p>
                </button>
              );
            })}
          </div>

          <div
            aria-labelledby={`inbox-tab-${activeSample.id}`}
            className="space-y-4 rounded-[24px] border border-[var(--landing-dark-border)] bg-[var(--landing-dark-surface)] p-5 sm:p-7"
            id={`inbox-panel-${activeSample.id}`}
            role="tabpanel"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-semibold text-[var(--landing-dark-fg)]">
                Kategori: {activeSample.tierLabel}
              </span>
              <span
                aria-live="polite"
                className={cn(
                  "text-xs font-medium",
                  paused ? "text-[#f2aa91]" : "text-[#c2d8b0]",
                )}
              >
                {paused ? "Semua balasan dijeda" : "Aturan aman aktif"}
              </span>
            </div>

            <div className="space-y-1">
              <p className="text-xs text-[var(--landing-dark-muted)]">
                Penilaian sistem
              </p>
              <p className="text-sm leading-relaxed text-[var(--landing-dark-fg)]">
                {activeSample.classification}
              </p>
            </div>

            <div className="space-y-1">
              <p className="text-xs text-[var(--landing-dark-muted)]">
                Yang dilakukan
              </p>
              <p className="text-sm leading-relaxed text-[var(--landing-dark-fg)]">
                {isSafePaused
                  ? "Ditahan karena Tombol Jeda Darurat aktif. Tidak ada pesan yang keluar sampai Anda menyalakannya kembali."
                  : activeSample.actionText}
              </p>
            </div>

            <div className="rounded-xl border border-[var(--landing-dark-border)] bg-[var(--landing-dark-bg)] p-4">
              <p className="text-xs text-[var(--landing-dark-muted)]">
                {activeSample.id === "risky"
                  ? "Catatan untuk tim Anda"
                  : "Contoh balasan otomatis"}
              </p>
              <p className="mt-1.5 text-sm leading-relaxed text-[var(--landing-dark-fg)]">
                {activeSample.draftReply}
              </p>
            </div>
          </div>
        </div>

        <div className="border-t border-[var(--landing-dark-border)] pt-10">
          <div className="landing-grid grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {SECURITY_CONTROLS.map((item) => (
              <div className="space-y-2" key={item.title}>
                <h3 className="text-sm font-semibold text-[var(--landing-dark-fg)]">
                  {item.title}
                </h3>
                <p className="text-xs leading-relaxed text-[var(--landing-dark-muted)] sm:text-[13px]">
                  {item.detail}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
