"use client";

import { PencilEdit01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { AccessibleBrand } from "@/lib/auth/types";
import { cn } from "@/lib/utils";
import { getIndustryLabel } from "@/lib/validations/onboarding";

const BRAND_HUB_TABS = [
  { key: "profile", label: "Profil brand", href: "/brand-hub/profile" },
  { key: "facts", label: "FAQ & fakta", href: "/brand-hub/facts" },
  {
    key: "consistency",
    label: "Cek konsistensi",
    href: "/brand-hub/consistency",
  },
  { key: "rules", label: "Aturan tulisan", href: "/brand-hub/rules" },
] as const;

export function BrandHubNav({
  activeSection,
  brand,
  factsCount,
}: {
  activeSection: "profile" | "facts" | "consistency" | "rules";
  brand: AccessibleBrand;
  factsCount: number;
}) {
  return (
    <div className="border-border space-y-5 border-b pb-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="truncate text-xl font-semibold tracking-tight">
              {brand.name}
            </h2>
            <Badge variant="secondary">{getIndustryLabel(brand.industry)}</Badge>
            {brand.isGuestDemo ? (
              <Badge variant="outline">Data Sintetis Demo</Badge>
            ) : null}
          </div>
          <p className="text-muted-foreground text-sm">
            Sumber kebenaran tunggal untuk identitas perusahaan dan{" "}
            <span className="font-medium text-foreground">{factsCount}</span>{" "}
            fakta Brand Hub yang terverifikasi.
          </p>
        </div>

        <Button
          className="min-h-11 shrink-0 sm:min-h-9"
          nativeButton={false}
          render={<Link href="/onboarding?edit=1" />}
          size="sm"
          variant="outline"
        >
          <HugeiconsIcon aria-hidden="true" icon={PencilEdit01Icon} />
          <span>Ulangi Onboarding</span>
        </Button>
      </div>

      <nav
        aria-label="Navigasi Brand Hub"
        className="flex flex-wrap items-center gap-1.5"
      >
        {BRAND_HUB_TABS.map((tab) => {
          const active = tab.key === activeSection;
          return (
            <Link
              aria-current={active ? "page" : undefined}
              className={cn(
                "focus-visible:ring-ring inline-flex min-h-11 items-center rounded-lg px-3.5 text-sm font-medium transition-colors outline-none focus-visible:ring-2 sm:min-h-9",
                active
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              )}
              href={tab.href}
              key={tab.key}
            >
              {tab.label}
              {tab.key === "facts" ? (
                <span
                  className={cn(
                    "ml-2 rounded px-1.5 py-0.5 font-mono text-xs",
                    active
                      ? "bg-primary-foreground/15 text-primary-foreground"
                      : "bg-muted text-foreground"
                  )}
                >
                  {factsCount}
                </span>
              ) : null}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}

