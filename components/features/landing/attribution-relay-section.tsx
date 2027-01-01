"use client";

import {
  Analytics01Icon,
  CheckmarkCircle02Icon,
  File01Icon,
  Link01Icon,
  Mail01Icon,
  UserCheck01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useMemo, useState } from "react";

import Relay, { type RelayAgent } from "@/components/react-bits/relay";
import { Button } from "@/components/ui/button";
import { ATTRIBUTION_STEPS } from "./landing-data";

const STEP_ICONS = [
  File01Icon,
  Link01Icon,
  Mail01Icon,
  UserCheck01Icon,
  CheckmarkCircle02Icon,
  Analytics01Icon,
] as const;

const STEP_COLORS = [
  "#536c3e",
  "#4c6c7a",
  "#6e6257",
  "#a68a64",
  "#c45d3e",
  "#536c3e",
] as const;

const STEP_EXAMPLES: Record<string, { label: string; payload: string }> = {
  content: {
    label: "Contoh sumber konten",
    payload: "Post LinkedIn koridor Jawa · status: approved (check_claims v1)",
  },
  shortlink: {
    label: "Contoh klik tercatat",
    payload: "GET /r/NL-JAWA01 -> event atribusi tersimpan di PostgreSQL",
  },
  contact: {
    label: "Contoh prospek masuk",
    payload: "POST /kontak/NL-JAWA01 -> terhubung otomatis ke sumber LinkedIn",
  },
  score: {
    label: "Contoh evaluasi agen",
    payload: "Skor ICP: Hangat (cocok rute pallet Jawa & volume rutin)",
  },
  deal: {
    label: "Contoh pencatatan manusia",
    payload: "Status transaksi diperbarui eksplisit oleh tim di Analytics",
  },
  loop: {
    label: "Contoh umpan balik kampanye",
    payload: "Usulan topik berikutnya bertumpu pada konten penghasil peluang",
  },
};

export function AttributionRelaySection() {
  const [activeId, setActiveId] = useState(ATTRIBUTION_STEPS[0].id);

  const relayAgents: RelayAgent[] = useMemo(
    () =>
      ATTRIBUTION_STEPS.map((step, idx) => ({
        id: step.id,
        name: `${idx + 1}. ${step.title}`,
        task: step.artifact,
        color: STEP_COLORS[idx % STEP_COLORS.length],
        icon: (
          <HugeiconsIcon
            aria-hidden="true"
            className="size-4.5"
            icon={STEP_ICONS[idx % STEP_ICONS.length]}
          />
        ),
      })),
    [],
  );

  const activeIndex = Math.max(
    0,
    ATTRIBUTION_STEPS.findIndex((step) => step.id === activeId),
  );
  const currentStep = ATTRIBUTION_STEPS[activeIndex] ?? ATTRIBUTION_STEPS[0];
  const example = STEP_EXAMPLES[currentStep.id];

  const handleStep = (delta: number) => {
    const nextIndex =
      (activeIndex + delta + ATTRIBUTION_STEPS.length) %
      ATTRIBUTION_STEPS.length;
    setActiveId(ATTRIBUTION_STEPS[nextIndex].id);
  };

  return (
    <section
      aria-labelledby="atribusi-title"
      className="landing-scroll-reveal mx-auto w-full max-w-[1320px] px-4 py-16 sm:px-6 sm:py-22 lg:px-8 lg:py-28"
      id="atribusi"
    >
      <div className="max-w-2xl space-y-3">
        <h2
          className="landing-serif landing-section-title text-foreground font-normal text-balance"
          id="atribusi-title"
        >
          Jejak dari konten organik sampai status transaksi.
        </h2>
        <p className="text-muted-foreground text-sm leading-relaxed sm:text-base">
          Bukan sekadar menghitung suka. Pilih setiap tahap pada aliran Relay
          untuk melihat bagaimana tautan berkode mengikat konten ke peluang
          nyata dan saran revisi kampanye.
        </p>
      </div>

      <div className="landing-grid landing-3d-stage mt-10 grid gap-8 lg:grid-cols-[1.08fr_0.92fr] lg:items-center lg:gap-12">
        <Relay
          agents={relayAgents}
          ariaLabel="Alur jejak konten organik ke transaksi BrandOps"
          duration={680}
          hubSize={64}
          label="/r/[code]"
          listBasis="66%"
          onChange={setActiveId}
          rowHeight={60}
          spacing={11}
          value={activeId}
          width="100%"
        />

        <article
          aria-live="polite"
          className="landing-card-3d landing-card-3d-tilt-right space-y-5 p-6 sm:p-8"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-muted-foreground font-mono text-xs">
              Tahap {activeIndex + 1} dari {ATTRIBUTION_STEPS.length}
            </span>
            <span className="border-border bg-secondary text-foreground rounded-lg border px-2.5 py-1 font-mono text-xs font-medium">
              {currentStep.artifact}
            </span>
          </div>

          <div className="space-y-2.5">
            <h3 className="landing-serif text-foreground text-3xl font-normal sm:text-4xl">
              {currentStep.title}
            </h3>
            <p className="text-muted-foreground text-sm leading-relaxed sm:text-[15px]">
              {currentStep.detail}
            </p>
          </div>

          {example ? (
            <div className="bg-secondary/75 border-border rounded-2xl border p-4">
              <p className="text-muted-foreground text-xs">{example.label}</p>
              <p className="text-foreground mt-1.5 font-mono text-xs leading-relaxed">
                {example.payload}
              </p>
            </div>
          ) : null}

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Button
              className="min-h-11 rounded-xl px-4 text-sm font-medium"
              onClick={() => handleStep(-1)}
              type="button"
              variant="outline"
            >
              Tahap Sebelumnya
            </Button>
            <Button
              className="min-h-11 rounded-xl px-4 text-sm font-medium"
              onClick={() => handleStep(1)}
              type="button"
            >
              Tahap Berikutnya
            </Button>
          </div>
        </article>
      </div>
    </section>
  );
}

