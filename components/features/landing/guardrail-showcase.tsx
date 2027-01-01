"use client";

import { useState } from "react";

import { cn } from "@/lib/utils";
import { INBOX_SAMPLES, SECURITY_CONTROLS } from "./landing-data";

export function GuardrailShowcase() {
  const [sampleId, setSampleId] = useState<(typeof INBOX_SAMPLES)[number]["id"]>("safe");
  const [crisisPaused, setCrisisPaused] = useState(false);

  const activeSample =
    INBOX_SAMPLES.find((item) => item.id === sampleId) ?? INBOX_SAMPLES[0];

  const isSafeBlockedByCrisis = crisisPaused && activeSample.id === "safe";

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
              Keputusan izin ditegakkan server, bukan model AI.
            </h2>
            <p className="text-sm leading-relaxed text-[var(--landing-dark-muted)] sm:text-base">
              Uji bagaimana Inbox Agent memisahkan tiga tingkat risiko pesan
              sekaligus melihat dampak Tombol Krisis saat otomatisasi dijeda.
            </p>
          </div>

          <button
            aria-pressed={crisisPaused}
            className={cn(
              "inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl border px-5 text-sm font-medium transition-colors",
              crisisPaused
                ? "border-[#e28a6c] bg-[#e28a6c] text-[#141413]"
                : "border-[var(--landing-dark-border)] bg-[var(--landing-dark-surface-2)] text-[var(--landing-dark-fg)] hover:bg-[#31302c]",
            )}
            onClick={() => setCrisisPaused((prev) => !prev)}
            type="button"
          >
            {crisisPaused
              ? "Tombol Krisis Aktif: Semua Dijeda"
              : "Simulasikan Tombol Krisis"}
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
                    <span className="font-mono text-[11px] text-[var(--landing-dark-muted)]">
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
            className="flex flex-col justify-between gap-6 rounded-[24px] border border-[var(--landing-dark-border)] bg-[var(--landing-dark-surface)] p-5 sm:p-7"
            id={`inbox-panel-${activeSample.id}`}
            role="tabpanel"
          >
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--landing-dark-border)] pb-4">
                <span className="text-sm font-semibold text-[var(--landing-dark-fg)]">
                  Keputusan server: tingkat {activeSample.tierLabel}
                </span>
                <span
                  aria-live="polite"
                  className={cn(
                    "font-mono text-xs",
                    crisisPaused ? "text-[#f2aa91]" : "text-[#c2d8b0]",
                  )}
                >
                  {crisisPaused
                    ? "Otomatisasi dijeda"
                    : "Guardrail aktif"}
                </span>
              </div>

              <div className="space-y-1.5">
                <p className="text-xs text-[var(--landing-dark-muted)]">
                  Hasil klasifikasi maksud
                </p>
                <p className="text-sm leading-relaxed text-[var(--landing-dark-fg)]">
                  {activeSample.classification}
                </p>
              </div>

              <div className="space-y-1.5">
                <p className="text-xs text-[var(--landing-dark-muted)]">
                  Tindakan yang diizinkan server
                </p>
                <p className="text-sm leading-relaxed text-[var(--landing-dark-fg)]">
                  {isSafeBlockedByCrisis
                    ? "Ditahan sementara oleh Tombol Krisis. Tidak ada balasan otomatis yang keluar sampai pengguna mengaktifkan kembali."
                    : activeSample.serverAction}
                </p>
              </div>

              <div className="rounded-xl border border-[var(--landing-dark-border)] bg-[var(--landing-dark-bg)] p-4">
                <p className="text-xs text-[var(--landing-dark-muted)]">
                  {activeSample.id === "risky"
                    ? "Catatan eskalasi"
                    : "Draf balasan berbasis Brand Hub"}
                </p>
                <p className="mt-1.5 text-sm leading-relaxed text-[var(--landing-dark-fg)]">
                  {activeSample.draftReply}
                </p>
              </div>
            </div>

            <p className="font-mono text-[11px] leading-relaxed text-[var(--landing-dark-muted)]">
              {activeSample.windowNote}
            </p>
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

