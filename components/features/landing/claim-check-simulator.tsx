"use client";

import {
  Linkedin01Icon,
  Mail01Icon,
  WhatsappIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useMemo, useState } from "react";

import Relay, { type RelayAgent } from "@/components/react-bits/relay";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { CLAIM_SIMULATOR_DRAFTS, CLAIM_SIMULATOR_FACT } from "./landing-data";

const CHANNEL_ICONS = {
  LinkedIn: Linkedin01Icon,
  WhatsApp: WhatsappIcon,
  Email: Mail01Icon,
} as const;

export function ClaimCheckSimulator() {
  const [factVersion, setFactVersion] = useState<"v1" | "v2">("v1");
  const [selectedDraftId, setSelectedDraftId] = useState(
    CLAIM_SIMULATOR_DRAFTS[0].id,
  );
  const isUpdated = factVersion === "v2";

  const heldCount = isUpdated
    ? CLAIM_SIMULATOR_DRAFTS.filter(
        (item) => item.factKey === "paket_kargo_reguler",
      ).length
    : 0;

  const relayAgents: RelayAgent[] = useMemo(
    () =>
      CLAIM_SIMULATOR_DRAFTS.map((draft) => {
        const isHeld = isUpdated && draft.factKey === "paket_kargo_reguler";
        const iconDef =
          CHANNEL_ICONS[draft.channel as keyof typeof CHANNEL_ICONS] ??
          Mail01Icon;

        return {
          id: draft.id,
          name: `${draft.channel} · ${draft.kind === "terjadwal" ? "Terjadwal" : "Draf"}`,
          task: draft.factKey,
          badge: isHeld ? "Ditahan" : "Selaras v1",
          color: isHeld ? "#c45d3e" : "#536c3e",
          icon: (
            <HugeiconsIcon
              aria-hidden="true"
              className="size-4.5"
              icon={iconDef}
            />
          ),
        };
      }),
    [isUpdated],
  );

  const selectedDraft =
    CLAIM_SIMULATOR_DRAFTS.find((item) => item.id === selectedDraftId) ??
    CLAIM_SIMULATOR_DRAFTS[0];
  const isSelectedHeld =
    isUpdated && selectedDraft.factKey === "paket_kargo_reguler";

  return (
    <section
      aria-labelledby="cek-klaim-title"
      className="landing-scroll-reveal mx-auto w-full max-w-[1320px] px-4 py-16 sm:px-6 sm:py-22 lg:px-8 lg:py-28"
      id="cek-klaim"
    >
      <div className="landing-grid landing-3d-stage grid gap-10 lg:grid-cols-[0.88fr_1.18fr] lg:items-start lg:gap-14">
        <div className="space-y-6">
          <div className="space-y-3">
            <h2
              className="landing-serif landing-section-title text-foreground font-normal text-balance"
              id="cek-klaim-title"
            >
              Satu harga berubah, draf lama langsung ditahan.
            </h2>
            <p className="text-muted-foreground text-sm leading-relaxed sm:text-base">
              Ubah fakta Brand Hub lalu klik tiap node pada Relay untuk melihat
              aliran pemeriksaan server. Hanya materi yang bergantung pada fakta
              tersebut yang ditahan otomatis.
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
                onClick={() => {
                  setFactVersion((current) => {
                    const next = current === "v1" ? "v2" : "v1";
                    if (next === "v2") {
                      setSelectedDraftId("draft-linkedin");
                    }
                    return next;
                  });
                }}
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

        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <p className="text-foreground text-sm font-medium">
              Aliran Cek Klaim ke Studio &amp; Publisher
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
                ? `${heldCount} materi ditahan server`
                : "Semua materi selaras v1"}
            </p>
          </div>

          <Relay
            agents={relayAgents}
            ariaLabel="Pilih materi konten untuk memeriksa keterkaitan fakta Brand Hub"
            duration={680}
            hubSize={66}
            label={`fakta ${factVersion}`}
            listBasis="66%"
            onChange={setSelectedDraftId}
            rowHeight={68}
            spacing={14}
            value={selectedDraftId}
            width="100%"
            wirePulseKey={factVersion}
          />

          <article
            aria-live="polite"
            className={cn(
              "landing-card-3d landing-card-3d-tilt-c space-y-3 p-5 sm:p-6",
              isSelectedHeld ? "landing-card-3d-held" : "",
            )}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-foreground text-sm font-semibold">
                  {selectedDraft.channel}
                </span>
                <span className="text-muted-foreground text-xs">
                  {selectedDraft.kind === "terjadwal" ? "Terjadwal" : "Draf"}
                </span>
              </div>
              <span
                className={cn(
                  "rounded-lg px-2.5 py-1 text-xs font-medium",
                  isSelectedHeld
                    ? "bg-[var(--landing-terracotta)]/14 text-[var(--landing-terracotta)]"
                    : "bg-secondary text-[var(--landing-olive-strong)]",
                )}
              >
                {isSelectedHeld
                  ? "Ditahan: fakta v1 kedaluwarsa"
                  : "Bersumber (v1)"}
              </span>
            </div>

            <h3 className="text-foreground text-base font-medium">
              {selectedDraft.title}
            </h3>
            <p className="text-muted-foreground text-sm leading-relaxed">
              {selectedDraft.excerpt}
            </p>

            <div className="border-border/80 flex flex-wrap items-center justify-between gap-2 border-t pt-3 font-mono text-[11px]">
              <span className="text-muted-foreground">
                Sumber: {selectedDraft.factKey} ({selectedDraft.boundVersion})
              </span>
              <span
                className={cn(
                  isSelectedHeld
                    ? "text-[var(--landing-terracotta)]"
                    : "text-[var(--landing-olive-strong)]",
                )}
              >
                {isSelectedHeld
                  ? "Wajib ditinjau sebelum terbit"
                  : "Siap masuk persetujuan"}
              </span>
            </div>
          </article>
        </div>
      </div>
    </section>
  );
}
