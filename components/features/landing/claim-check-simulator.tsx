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
  const [priceState, setPriceState] = useState<"old" | "new">("old");
  const [selectedDraftId, setSelectedDraftId] = useState(
    CLAIM_SIMULATOR_DRAFTS[0].id,
  );
  const isUpdated = priceState === "new";

  const heldCount = isUpdated
    ? CLAIM_SIMULATOR_DRAFTS.filter((item) => item.sourceGroup === "tarif-jawa")
        .length
    : 0;

  const relayAgents: RelayAgent[] = useMemo(
    () =>
      CLAIM_SIMULATOR_DRAFTS.map((draft) => {
        const isHeld = isUpdated && draft.sourceGroup === "tarif-jawa";
        const iconDef =
          CHANNEL_ICONS[draft.channel as keyof typeof CHANNEL_ICONS] ??
          Mail01Icon;

        return {
          id: draft.id,
          name: `${draft.channel} · ${draft.kind === "terjadwal" ? "Terjadwal" : "Draf"}`,
          task: draft.sourceLabel,
          badge: isHeld ? "Ditahan" : "Aman",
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
    isUpdated && selectedDraft.sourceGroup === "tarif-jawa";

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
              Saat harga berubah, postingan lama otomatis ditahan.
            </h2>
            <p className="text-muted-foreground text-sm leading-relaxed sm:text-base">
              Coba ubah harga di bawah, lalu klik tiap materi di sebelah kanan.
              Hanya konten dan draf chat yang memakai harga lama yang ditahan
              agar tidak salah kirim.
            </p>
          </div>

          <div className="landing-card-3d landing-card-3d-tilt-left space-y-4 p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-muted-foreground text-xs font-medium">
                {CLAIM_SIMULATOR_FACT.label}
              </span>
              <span
                className={cn(
                  "rounded-lg px-2.5 py-1 text-xs font-medium",
                  isUpdated
                    ? "bg-[var(--landing-terracotta)]/14 text-[var(--landing-terracotta)]"
                    : "bg-secondary text-foreground",
                )}
              >
                {isUpdated ? "Harga Baru" : "Harga Lama"}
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
                  setPriceState((current) => {
                    const next = current === "old" ? "new" : "old";
                    if (next === "new") {
                      setSelectedDraftId("draft-linkedin");
                    }
                    return next;
                  });
                }}
                type="button"
              >
                {isUpdated
                  ? "Kembalikan ke Rp 4.200/kg"
                  : "Coba naikkan harga jadi Rp 4.550/kg"}
              </Button>
            </div>
          </div>
        </div>

        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <p className="text-foreground text-sm font-medium">
              Konten &amp; draf chat yang terhubung
            </p>
            <p
              aria-live="polite"
              className={cn(
                "text-xs font-medium",
                heldCount > 0
                  ? "text-[var(--landing-terracotta)]"
                  : "text-[var(--landing-olive-strong)]",
              )}
            >
              {heldCount > 0
                ? `${heldCount} materi ditahan dulu`
                : "Semua info masih cocok"}
            </p>
          </div>

          <Relay
            agents={relayAgents}
            ariaLabel="Pilih materi untuk mengecek kecocokan harga"
            duration={680}
            hubSize={66}
            label={isUpdated ? "Harga baru" : "Harga lama"}
            listBasis="66%"
            onChange={setSelectedDraftId}
            rowHeight={68}
            spacing={14}
            value={selectedDraftId}
            width="100%"
            wirePulseKey={priceState}
          />

          <article
            aria-live="polite"
            className={cn(
              "landing-card-3d landing-card-3d-tilt-c space-y-2.5 p-5 sm:p-6",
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
                  ? "Ditahan: masih pakai harga lama"
                  : "Info cocok"}
              </span>
            </div>

            <h3 className="text-foreground text-base font-medium">
              {selectedDraft.title}
            </h3>
            <p className="text-muted-foreground text-sm leading-relaxed">
              {selectedDraft.excerpt}
            </p>
          </article>
        </div>
      </div>
    </section>
  );
}
