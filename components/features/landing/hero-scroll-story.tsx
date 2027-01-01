"use client";

import {
  CheckmarkCircle02Icon,
  Layers01Icon,
  Mail01Icon,
  Shield01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

import { GuestEntryButton } from "@/components/features/guest-entry-button";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  STORY_INTEGRATIONS,
  STORY_PILLARS,
  type StoryPillar,
} from "./landing-data";
import { useLandingScroll } from "./landing-smooth-scroll";

const PILLAR_ICONS = {
  agents: Layers01Icon,
  claims: CheckmarkCircle02Icon,
  inbox: Mail01Icon,
  integrations: Shield01Icon,
} as const;

function clamp(value: number): number {
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

function segment(progress: number, start: number, end: number): number {
  return clamp((progress - start) / (end - start));
}

function easeInOutCubic(x: number): number {
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function easeOutCubic(x: number): number {
  return 1 - Math.pow(1 - x, 3);
}

function WorkspacePreviewCard() {
  return (
    <div className="landing-3d-stage relative mx-auto w-full max-w-3xl">
      <svg
        aria-hidden="true"
        className="text-foreground/15 pointer-events-none absolute inset-x-10 top-10 hidden h-28 w-[calc(100%-5rem)] sm:block"
        fill="none"
        preserveAspectRatio="none"
        viewBox="0 0 640 120"
      >
        <path
          d="M 80 88 C 190 12, 260 12, 320 44 C 380 76, 460 12, 560 88"
          stroke="currentColor"
          strokeDasharray="4 6"
          strokeWidth="1.25"
        />
      </svg>

      <div className="relative z-10 flex flex-col items-center gap-4 sm:gap-5">
        <div className="landing-card-3d flex flex-wrap items-center justify-center gap-3 rounded-2xl px-4 py-2.5 sm:px-5">
          <div className="bg-primary text-primary-foreground flex size-8 items-center justify-center rounded-xl text-xs font-semibold">
            NL
          </div>
          <div className="text-left">
            <p className="text-foreground text-sm font-semibold leading-tight">
              NusaLogistik B2B
            </p>
            <p className="text-muted-foreground text-xs leading-tight">
              Contoh bisnis demo
            </p>
          </div>
        </div>

        <div className="landing-grid grid w-full gap-4 sm:grid-cols-[0.95fr_1.35fr] sm:gap-5">
          <div className="landing-card-3d landing-card-3d-tilt-left p-4 text-left sm:p-5">
            <p className="text-muted-foreground text-xs">
              Ringkasan kerja hari ini
            </p>
            <div className="mt-3 grid grid-cols-3 gap-2">
              <div>
                <p className="text-[1.4rem] leading-none font-semibold tracking-tight text-[var(--landing-olive-strong)]">
                  1
                </p>
                <p className="text-muted-foreground mt-1 text-[11px]">
                  pusat info
                </p>
              </div>
              <div>
                <p className="text-foreground text-[1.4rem] leading-none font-semibold tracking-tight">
                  3
                </p>
                <p className="text-muted-foreground mt-1 text-[11px]">
                  pilah chat
                </p>
              </div>
              <div>
                <p className="text-[1.4rem] leading-none font-semibold tracking-tight text-[var(--landing-terracotta)]">
                  100%
                </p>
                <p className="text-muted-foreground mt-1 text-[11px]">
                  izin Anda
                </p>
              </div>
            </div>
          </div>

          <div className="landing-card-3d landing-card-3d-tilt-right p-4 text-left sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-foreground text-xs font-semibold">
                Siap Tayang · LinkedIn
              </p>
              <span className="text-[11px] font-medium text-[var(--landing-olive-strong)]">
                Info cocok
              </span>
            </div>
            <p className="text-muted-foreground mt-2 text-xs leading-relaxed sm:text-[13px]">
              &ldquo;Tarif kirim pallet rute Jawa mulai Rp 4.200/kg (minimal 250
              kg), estimasi tiba 1 sampai 2 hari kerja.&rdquo;
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

function StoryVisualStage({ activePillar }: { activePillar: StoryPillar }) {
  return (
    <div className="landing-story-canvas border-border relative flex min-h-[340px] flex-col justify-center overflow-hidden rounded-[28px] border p-5 sm:min-h-[420px] sm:p-7 lg:min-h-full">
      <div
        aria-hidden="true"
        className="landing-story-ridge pointer-events-none absolute inset-x-0 bottom-0 h-2/5 rounded-t-[48%]"
      />

      <div className="relative z-10 mb-5 flex items-center">
        <span className="bg-card/90 border-border text-foreground inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium">
          <HugeiconsIcon
            aria-hidden="true"
            className="size-3.5"
            icon={PILLAR_ICONS[activePillar.id]}
          />
          <span>{activePillar.label}</span>
        </span>
      </div>

      <div className="landing-3d-stage relative z-10">
        {activePillar.id === "agents" ? (
          <div className="landing-card-3d landing-card-3d-tilt-c mx-auto max-w-md space-y-3 p-4 sm:p-5">
            <div className="bg-secondary rounded-xl p-3">
              <p className="text-muted-foreground text-[11px]">
                Permintaan Anda
              </p>
              <p className="text-foreground mt-1 text-sm font-medium leading-snug">
                &ldquo;Buatkan jadwal promosi 2 minggu untuk layanan kirim
                barang di Pulau Jawa.&rdquo;
              </p>
            </div>
            <div className="space-y-2 text-xs">
              {[
                ["Langkah 1", "Membaca harga dan info bisnis"],
                ["Langkah 2", "Menyusun jadwal postingan 2 minggu"],
                ["Langkah 3", "Memastikan semua harga sudah cocok"],
              ].map(([step, note]) => (
                <div
                  className="border-border bg-background flex items-center justify-between gap-3 rounded-xl border px-3 py-2.5"
                  key={step}
                >
                  <span className="text-foreground text-[11px] font-semibold">
                    {step}
                  </span>
                  <span className="text-muted-foreground text-right text-[11px]">
                    {note}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {activePillar.id === "claims" ? (
          <div className="mx-auto max-w-md space-y-3">
            <div className="landing-card-3d landing-card-3d-tilt-a p-4 sm:p-5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground text-xs">
                  Tarif Kirim Pulau Jawa
                </span>
                <span className="text-[11px] font-medium text-[var(--landing-terracotta)]">
                  Harga berubah
                </span>
              </div>
              <p className="text-foreground mt-2 text-sm font-medium">
                Rp 4.200/kg naik jadi Rp 4.550/kg
              </p>
            </div>
            <div className="grid gap-3 text-xs sm:grid-cols-2">
              <div className="landing-card-3d landing-card-3d-tilt-left px-3.5 py-3">
                <span className="text-foreground block font-medium">
                  Jadwal LinkedIn
                </span>
                <span className="mt-1 block font-medium text-[var(--landing-terracotta)]">
                  Ditahan otomatis
                </span>
              </div>
              <div className="landing-card-3d landing-card-3d-tilt-right px-3.5 py-3">
                <span className="text-foreground block font-medium">
                  Draf WhatsApp
                </span>
                <span className="mt-1 block font-medium text-[var(--landing-terracotta)]">
                  Ditahan otomatis
                </span>
              </div>
            </div>
          </div>
        ) : null}

        {activePillar.id === "inbox" ? (
          <div className="mx-auto max-w-md space-y-3">
            {[
              {
                tier: "Aman",
                text: "Penjemputan hari Sabtu buka sampai jam berapa?",
                action: "Boleh balas otomatis",
                tone: "text-[var(--landing-olive-strong)]",
                tilt: "landing-card-3d-tilt-a",
              },
              {
                tier: "Sensitif",
                text: "Minta diskon untuk kirim 40 pallet per minggu.",
                action: "Tunggu izin Anda",
                tone: "text-foreground",
                tilt: "landing-card-3d-tilt-b",
              },
              {
                tier: "Perlu Tim",
                text: "Barang terlambat tiba dan dus basah.",
                action: "Diteruskan ke tim",
                tone: "text-[var(--landing-terracotta)]",
                tilt: "landing-card-3d-tilt-c",
              },
            ].map((row) => (
              <div
                className={cn("landing-card-3d p-3.5", row.tilt)}
                key={row.tier}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={cn("text-xs font-semibold", row.tone)}>
                    {row.tier}
                  </span>
                  <span className="text-muted-foreground text-[11px]">
                    {row.action}
                  </span>
                </div>
                <p className="text-muted-foreground mt-1 text-xs leading-snug">
                  {row.text}
                </p>
              </div>
            ))}
          </div>
        ) : null}

        {activePillar.id === "integrations" ? (
          <div className="mx-auto grid max-w-md grid-cols-2 gap-3">
            {STORY_INTEGRATIONS.map((item, idx) => (
              <div
                className={cn(
                  "landing-card-3d p-3.5",
                  idx % 2 === 0
                    ? "landing-card-3d-tilt-left"
                    : "landing-card-3d-tilt-right",
                )}
                key={item.name}
              >
                <p className="text-foreground text-sm font-medium">
                  {item.name}
                </p>
                <p className="text-muted-foreground mt-0.5 text-[11px] leading-snug">
                  {item.detail}
                </p>
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function HeroScrollStory() {
  const { scrollTo } = useLandingScroll();
  const [activeIndex, setActiveIndex] = useState(0);
  const trackRef = useRef<HTMLDivElement>(null);
  const heroBoxRef = useRef<HTMLElement>(null);
  const heroCopyRef = useRef<HTMLDivElement>(null);
  const heroCardRef = useRef<HTMLDivElement>(null);
  const hintRef = useRef<HTMLDivElement>(null);
  const storySectionRef = useRef<HTMLElement>(null);
  const storyHeaderRef = useRef<HTMLDivElement>(null);
  const storyGridRef = useRef<HTMLDivElement>(null);
  const barRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const activeIndexRef = useRef(0);

  const resetDesktopStyles = useCallback(() => {
    const els = [
      heroBoxRef.current,
      heroCopyRef.current,
      heroCardRef.current,
      hintRef.current,
      storySectionRef.current,
      storyHeaderRef.current,
      storyGridRef.current,
    ];
    for (const el of els) {
      if (el) {
        el.style.transform = "";
        el.style.opacity = "";
        el.style.pointerEvents = "";
        el.style.zIndex = "";
      }
    }
  }, []);

  useEffect(() => {
    const desktopQuery = window.matchMedia("(min-width: 1024px)");
    const reduceQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let rafId = 0;

    const applyProgress = () => {
      rafId = 0;
      const track = trackRef.current;
      if (!track || !desktopQuery.matches || reduceQuery.matches) {
        resetDesktopStyles();
        return;
      }

      const rect = track.getBoundingClientRect();
      const maxScroll = Math.max(1, track.offsetHeight - window.innerHeight);
      const progress = clamp(-rect.top / maxScroll);

      const heroOut = easeInOutCubic(segment(progress, 0.02, 0.24));
      const fold = easeInOutCubic(segment(progress, 0.14, 0.32));

      const heroActive = progress < 0.24;
      if (heroBoxRef.current) {
        heroBoxRef.current.style.opacity = String(
          Number((1 - easeInOutCubic(segment(progress, 0.2, 0.31))).toFixed(3)),
        );
        heroBoxRef.current.style.transform = `translate3d(0, ${(-32 * fold).toFixed(1)}px, 0) scale(${(1 - 0.03 * fold).toFixed(4)})`;
        heroBoxRef.current.style.pointerEvents = heroActive ? "auto" : "none";
        heroBoxRef.current.style.zIndex = heroActive ? "20" : "1";
      }

      if (heroCopyRef.current) {
        heroCopyRef.current.style.opacity = String(
          Number((1 - heroOut).toFixed(3)),
        );
        heroCopyRef.current.style.transform = `translate3d(0, ${(-56 * heroOut).toFixed(1)}px, 0)`;
      }

      if (heroCardRef.current) {
        const climb = easeOutCubic(segment(progress, 0.0, 0.14));
        const sink = easeInOutCubic(segment(progress, 0.18, 0.3));
        heroCardRef.current.style.transform = `translate3d(0, ${(-38 * climb + 64 * sink).toFixed(1)}px, 0) scale(${(1 + 0.03 * climb - 0.03 * sink).toFixed(4)})`;
        heroCardRef.current.style.opacity = String(
          Number((1 - sink).toFixed(3)),
        );
      }

      if (hintRef.current) {
        hintRef.current.style.opacity = String(
          Number((1 - segment(progress, 0, 0.06)).toFixed(3)),
        );
      }

      const storyIn = easeOutCubic(segment(progress, 0.22, 0.36));
      if (storySectionRef.current) {
        storySectionRef.current.style.opacity = String(
          Number(storyIn.toFixed(3)),
        );
        storySectionRef.current.style.pointerEvents = heroActive
          ? "none"
          : "auto";
        storySectionRef.current.style.zIndex = heroActive ? "1" : "20";
      }
      if (storyHeaderRef.current) {
        storyHeaderRef.current.style.transform = `translate3d(0, ${((1 - storyIn) * 24).toFixed(1)}px, 0)`;
      }

      if (storyGridRef.current) {
        storyGridRef.current.style.transform = `translate3d(0, ${((1 - storyIn) * 36).toFixed(1)}px, 0)`;
      }

      const storyProgress = segment(progress, 0.36, 1);
      const nextIndex = Math.min(
        STORY_PILLARS.length - 1,
        Math.floor(storyProgress * STORY_PILLARS.length),
      );
      if (nextIndex !== activeIndexRef.current && progress > 0.25) {
        activeIndexRef.current = nextIndex;
        setActiveIndex(nextIndex);
      }

      STORY_PILLARS.forEach((_, idx) => {
        const barEl = barRefs.current[idx];
        if (!barEl) {
          return;
        }
        const sliceStart = idx / STORY_PILLARS.length;
        const sliceEnd = (idx + 1) / STORY_PILLARS.length;
        const fill =
          progress < 0.32
            ? idx === activeIndexRef.current
              ? 1
              : 0
            : segment(storyProgress, sliceStart, sliceEnd);
        barEl.style.transform = `scaleX(${fill.toFixed(3)})`;
      });
    };

    const schedule = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(applyProgress);
      }
    };

    schedule();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    desktopQuery.addEventListener("change", schedule);
    reduceQuery.addEventListener("change", schedule);

    return () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
      }
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      desktopQuery.removeEventListener("change", schedule);
      reduceQuery.removeEventListener("change", schedule);
    };
  }, [resetDesktopStyles]);

  const handleSelectPillar = (index: number) => {
    activeIndexRef.current = index;
    setActiveIndex(index);

    const desktopQuery = window.matchMedia("(min-width: 1024px)");
    const reduceQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const track = trackRef.current;

    if (!track || !desktopQuery.matches || reduceQuery.matches) {
      return;
    }

    const maxScroll = Math.max(1, track.offsetHeight - window.innerHeight);
    const sliceCenter =
      0.36 + ((index + 0.5) / STORY_PILLARS.length) * (1 - 0.36);
    const targetTop = track.offsetTop + sliceCenter * maxScroll;
    scrollTo(targetTop);
  };

  const activePillar = STORY_PILLARS[activeIndex] ?? STORY_PILLARS[0];

  return (
    <div ref={trackRef} className="landing-story-track" id="cerita-track">
      <div className="landing-story-sticky">
        <section
          aria-labelledby="hero-title"
          className="landing-hero-layer px-3 pt-3 sm:px-5 sm:pt-4"
          id="beranda"
          ref={heroBoxRef}
        >
          <div className="landing-hero-canvas border-border relative flex flex-1 flex-col justify-between overflow-hidden rounded-[26px] border sm:rounded-[34px] lg:rounded-[38px]">
            <div
              aria-hidden="true"
              className="landing-hill-back pointer-events-none absolute -right-1/4 bottom-0 left-[-10%] h-[38%] rounded-t-[60%]"
            />
            <div
              aria-hidden="true"
              className="landing-hill-front pointer-events-none absolute right-[-12%] -bottom-8 left-[-12%] h-[32%] rounded-t-[55%]"
            />

            <div
              className="relative z-10 mx-auto max-w-3xl px-5 pt-24 pb-8 text-center sm:px-8 sm:pt-28 lg:pt-24 lg:pb-4"
              ref={heroCopyRef}
            >
              <h1
                className="landing-serif landing-hero-title text-foreground font-normal text-balance"
                id="hero-title"
              >
                Bikin konten, balas chat, dan cari calon pembeli dalam satu
                tempat.
              </h1>
              <p className="text-muted-foreground mx-auto mt-5 max-w-xl text-sm leading-relaxed text-pretty sm:text-base">
                AI menyiapkan postingan dan balasan sesuai harga resmi bisnis
                Anda. Semua hal penting tetap menunggu persetujuan Anda sebelum
                terkirim.
              </p>

              <div className="mt-7 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center">
                <GuestEntryButton
                  className="min-h-11 w-full rounded-xl px-6 text-sm font-medium sm:w-auto"
                  label="Coba Demo Gratis"
                  variant="default"
                />
                <Button
                  className="bg-card/90 border-border hover:bg-secondary min-h-11 w-full rounded-xl px-6 text-sm font-medium sm:w-auto"
                  nativeButton={false}
                  render={<Link href="/login" />}
                  size="lg"
                  variant="outline"
                >
                  Masuk ke Akun
                </Button>
              </div>
            </div>

            <div
              className="relative z-10 px-4 pb-5 sm:px-8 sm:pb-7 lg:pb-8"
              ref={heroCardRef}
            >
              <WorkspacePreviewCard />
              <div
                aria-hidden="true"
                className="border-foreground/35 mx-auto mt-4 hidden h-8 w-5 justify-center rounded-full border-2 pt-1.5 lg:flex"
                ref={hintRef}
              >
                <span className="landing-scroll-hint-dot bg-foreground/70 h-1.5 w-1 rounded-full" />
              </div>
            </div>
          </div>
        </section>

        <section
          aria-labelledby="story-title"
          className="landing-story-layer mx-auto w-full max-w-[1408px] px-4 py-12 sm:px-6 sm:py-16 lg:px-4 lg:py-6"
          id="cerita"
          ref={storySectionRef}
        >
          <div
            className="mx-auto mb-8 max-w-2xl text-center lg:mb-6"
            ref={storyHeaderRef}
          >
            <h2
              className="landing-serif landing-story-title text-foreground font-normal text-balance"
              id="story-title"
            >
              Dari data bisnis Anda sampai pelanggan menghubungi.
            </h2>
          </div>

          <div
            className="landing-grid grid gap-4 lg:min-h-[540px] lg:grid-cols-[1fr_1.04fr]"
            ref={storyGridRef}
          >
            <div className="bg-card border-border flex flex-col justify-between overflow-hidden rounded-[28px] border">
              <div
                aria-label="Pilih cara kerja BrandOps"
                className="border-border grid grid-cols-2 border-b sm:grid-cols-4"
                role="tablist"
              >
                {STORY_PILLARS.map((pillar, idx) => {
                  const isActive = idx === activeIndex;
                  return (
                    <button
                      aria-controls={`story-panel-${pillar.id}`}
                      aria-selected={isActive}
                      className={cn(
                        "relative flex min-h-16 flex-col items-start justify-center px-3.5 py-3 text-left transition-colors sm:px-4",
                        isActive
                          ? "text-foreground bg-secondary/45"
                          : "text-muted-foreground hover:text-foreground hover:bg-secondary/25",
                      )}
                      id={`story-tab-${pillar.id}`}
                      key={pillar.id}
                      onClick={() => handleSelectPillar(idx)}
                      role="tab"
                      type="button"
                    >
                      <span className="text-xs font-semibold sm:text-[13px]">
                        {pillar.label}
                      </span>
                      <span className="text-muted-foreground mt-0.5 text-[11px] leading-snug">
                        {pillar.summary}
                      </span>
                      <span
                        aria-hidden="true"
                        className="absolute inset-x-0 bottom-0 h-0.5 origin-left bg-[var(--landing-olive-strong)] transition-transform duration-300"
                        ref={(el) => {
                          barRefs.current[idx] = el;
                        }}
                        style={{
                          transform: isActive ? "scaleX(1)" : "scaleX(0)",
                        }}
                      />
                    </button>
                  );
                })}
              </div>

              <div
                aria-labelledby={`story-tab-${activePillar.id}`}
                className="flex flex-1 flex-col justify-end p-6 sm:p-8 lg:p-10"
                id={`story-panel-${activePillar.id}`}
                role="tabpanel"
              >
                <h3 className="landing-serif text-foreground text-3xl font-normal tracking-tight sm:text-4xl">
                  {activePillar.heading}
                </h3>
                <p className="text-muted-foreground mt-4 max-w-lg text-sm leading-relaxed sm:text-[15px]">
                  {activePillar.description}
                </p>
                <div className="mt-7">
                  <Button
                    className="min-h-11 rounded-xl px-6 text-sm font-medium"
                    nativeButton={false}
                    render={<a href={activePillar.ctaHref} />}
                    size="lg"
                  >
                    {activePillar.ctaLabel}
                  </Button>
                </div>
              </div>
            </div>

            <StoryVisualStage activePillar={activePillar} />
          </div>
        </section>
      </div>
    </div>
  );
}
