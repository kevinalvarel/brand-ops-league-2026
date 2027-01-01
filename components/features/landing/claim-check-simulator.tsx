"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { CLAIM_SIMULATOR_DRAFTS, CLAIM_SIMULATOR_FACT } from "./landing-data";

const CARD_LAYOUT_CLASSES = [
  "landing-card-3d-tilt-a md:mr-10",
  "landing-card-3d-tilt-b md:ml-12",
  "landing-card-3d-tilt-c md:mr-6",
] as const;

export function ClaimCheckSimulator() {
  const [factVersion, setFactVersion] = useState<"v1" | "v2">("v1");
  const isUpdated = factVersion === "v2";

  const heldCount = isUpdated
    ? CLAIM_SIMULATOR_DRAFTS.filter(
        (item) => item.factKey === "paket_kargo_reguler",
      ).length
    : 0;

  return (
    <section
      aria-labelledby="cek-klaim-title"
      className="landing-scroll-reveal mx-auto w-full max-w-[1320px] px-4 py-16 sm:px-6 sm:py-22 lg:px-8 lg:py-28"
      id="cek-klaim"
    >
      <div className="landing-grid landing-3d-stage grid gap-10 lg:grid-cols-[0.9fr_1.15fr] lg:items-center lg:gap-14">
        <div className="space-y-6">
          <div className="space-y-3">
            <h2
              className="landing-serif landing-section-title text-foreground font-normal text-balance"
              id="cek-klaim-title"
            >
              Satu harga berubah, draf lama langsung ditahan.
            </h2>
            <p className="text-muted-foreground text-sm leading-relaxed sm:text-base">
              Coba langsung mekanisme Cek Klaim &amp; invalidasi reaktif Brand
              Hub. Saat fakta diperbarui, hanya kartu materi yang bergantung
              pada fakta tersebut yang ditahan untuk ditinjau ulang.
            </p>
          </div>

          <div className="landing-card-3d landing-card-3d-tilt-left space-y-4 p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-muted-foreground font-mono text-xs">
                {CLAIM_SIMULATOR_FACT.factKey}
              </span>
              <span
                className={cn(
                  "rounded-lg px-2.5 py-1 font-mono text-xs font-medium",
                  isUpdated
                    ? "bg-[var(--landing-terracotta)]/14 text-[var(--landing-terracotta)]"
                    : "bg-secondary text-foreground",
                )}
              >
                {factVersion}
              </span>
            </div>

            <p className="text-foreground text-sm leading-relaxed sm:text-[15px]">
              {isUpdated
                ? CLAIM_SIMULATOR_FACT.v2Text
                : CLAIM_SIMULATOR_FACT.v1Text}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Button
                className="min-h-11 rounded-xl px-5 text-sm font-medium"
                onClick={() =>
                  setFactVersion((current) => (current === "v1" ? "v2" : "v1"))
                }
                type="button"
              >
                {isUpdated
                  ? "Kembalikan ke v1 (Rp 4.200/kg)"
                  : "Ubah harga ke Rp 4.550/kg (v2)"}
              </Button>
            </div>

            <p className="text-muted-foreground text-xs leading-relaxed">
              Simulasi ini mencerminkan relasi `brand_facts` di PostgreSQL pada{" "}
              {CLAIM_SIMULATOR_FACT.brand}.
            </p>
          </div>
        </div>

        <div className="relative space-y-5">
          {/* Delicate curved orbital connector threads linking the floating 3D cards */}
          <svg
            aria-hidden="true"
            className="text-border pointer-events-none absolute -inset-x-6 top-6 hidden h-[calc(100%-3rem)] w-[calc(100%+3rem)] md:block"
            fill="none"
            preserveAspectRatio="none"
            viewBox="0 0 600 460"
          >
            <path
              d="M -20 220 C 70 150, 90 70, 170 76"
              stroke="currentColor"
              strokeDasharray="4 6"
              strokeWidth="1.25"
            />
            <path
              d="M -20 220 C 60 220, 120 232, 210 230"
              stroke="currentColor"
              strokeWidth="1.25"
            />
            <path
              d="M -20 220 C 70 295, 100 390, 180 392"
              stroke="currentColor"
              strokeDasharray="4 6"
              strokeWidth="1.25"
            />
          </svg>

          <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 px-1">
            <p className="text-foreground text-sm font-medium">
              Materi terhubung di Studio &amp; Publisher
            </p>
            <p
              aria-live="polite"
              className={cn(
                "font-mono text-xs font-medium",
                heldCount > 0
                  ? "text-[var(--landing-terracotta)]"
                  : "text-[var(--landing-olive-strong)]",
              )}
            >
              {heldCount > 0
                ? `${heldCount} kartu ditahan server`
                : "Semua materi selaras v1"}
            </p>
          </div>

          <div className="relative z-10 flex flex-col gap-5 sm:gap-6">
            {CLAIM_SIMULATOR_DRAFTS.map((draft, index) => {
              const isHeld =
                isUpdated && draft.factKey === "paket_kargo_reguler";
              return (
                <article
                  className={cn(
                    "landing-card-3d relative space-y-2.5 p-5 sm:p-6",
                    CARD_LAYOUT_CLASSES[index % CARD_LAYOUT_CLASSES.length],
                    isHeld ? "landing-card-3d-held" : "",
                  )}
                  key={draft.id}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-foreground text-sm font-semibold">
                        {draft.channel}
                      </span>
                      <span className="text-muted-foreground text-xs">
                        {draft.kind === "terjadwal" ? "Terjadwal" : "Draf"}
                      </span>
                    </div>
                    <span
                      className={cn(
                        "rounded-lg px-2.5 py-1 text-xs font-medium",
                        isHeld
                          ? "bg-[var(--landing-terracotta)]/14 text-[var(--landing-terracotta)]"
                          : "bg-secondary text-[var(--landing-olive-strong)]",
                      )}
                    >
                      {isHeld
                        ? "Ditahan: fakta v1 kedaluwarsa"
                        : "Bersumber (v1)"}
                    </span>
                  </div>

                  <h3 className="text-foreground text-sm font-medium sm:text-[15px]">
                    {draft.title}
                  </h3>
                  <p className="text-muted-foreground text-sm leading-relaxed">
                    {draft.excerpt}
                  </p>

                  <div className="border-border/80 flex flex-wrap items-center justify-between gap-2 border-t pt-2.5 font-mono text-[11px]">
                    <span className="text-muted-foreground">
                      Sumber: {draft.factKey} ({draft.boundVersion})
                    </span>
                    {isHeld ? (
                      <span className="text-[var(--landing-terracotta)]">
                        Menunggu tinjauan manusia
                      </span>
                    ) : (
                      <span className="text-[var(--landing-olive-strong)]">
                        Siap masuk persetujuan
                      </span>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
