"use client";

import {
  Alert02Icon,
  CheckmarkCircle02Icon,
  Copy01Icon,
  InformationCircleIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Link from "next/link";
import { useState } from "react";

import { ChannelProfilesCard } from "@/components/features/brand-hub/channel-profiles-card";
import { WhatsappProfileCard } from "@/components/features/brand-hub/whatsapp-profile-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { AccessibleBrand } from "@/lib/auth/types";
import {
  type BrandFactRecord,
  buildChannelCopyTemplates,
  type ConsistencyStatus,
  evaluateBrandConsistency,
} from "@/lib/brand-hub/consistency";

function getStatusBadge(status: ConsistencyStatus) {
  if (status === "selaras") {
    return { label: "Selaras", variant: "secondary" as const, icon: CheckmarkCircle02Icon };
  }
  if (status === "perlu_sinkron") {
    return { label: "Perlu sinkron", variant: "destructive" as const, icon: Alert02Icon };
  }
  return {
    label: "Belum diisi",
    variant: "outline" as const,
    icon: InformationCircleIcon,
  };
}

export function BrandHubConsistencyView({
  brand,
  facts,
}: {
  brand: AccessibleBrand;
  facts: BrandFactRecord[];
}) {
  const [copiedChannel, setCopiedChannel] = useState<string | null>(null);
  const [copyError, setCopyError] = useState<string | null>(null);

  const checks = evaluateBrandConsistency(brand, facts);
  const templates = buildChannelCopyTemplates(brand, facts);

  const alignedCount = checks.filter((c) => c.status === "selaras").length;
  const issueCount = checks.length - alignedCount;

  async function handleCopy(channel: string, text: string) {
    setCopyError(null);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedChannel(channel);
      setTimeout(() => {
        setCopiedChannel((current) => (current === channel ? null : current));
      }, 2000);
    } catch {
      setCopyError(
        "Browser menolak akses clipboard otomatis. Pilih dan salin teks secara manual."
      );
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Audit Keselarasan Profil & Fakta</CardTitle>
            <CardDescription>
              {alignedCount} dari {checks.length} pemeriksaan selaras
              {issueCount > 0
                ? `, ${issueCount} item perlu dilengkapi atau disamakan.`
                : ". Seluruh poin utama sudah selaras."}
            </CardDescription>
          </CardHeader>
          <CardContent className="divide-border divide-y">
            {checks.map((item) => {
              const badge = getStatusBadge(item.status);
              return (
                <div
                  className="flex flex-col gap-3 py-3.5 first:pt-0 last:pb-0 sm:flex-row sm:items-start sm:justify-between"
                  key={item.id}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <HugeiconsIcon
                        aria-hidden="true"
                        className="size-4 shrink-0"
                        icon={badge.icon}
                      />
                      <span className="text-sm font-medium">{item.title}</span>
                      <Badge variant={badge.variant}>{badge.label}</Badge>
                    </div>
                    <p className="text-muted-foreground text-xs leading-relaxed">
                      {item.detail}
                    </p>
                  </div>

                  {item.status !== "selaras" ? (
                    <Button
                      className="min-h-11 shrink-0 sm:min-h-8"
                      nativeButton={false}
                      render={<Link href={item.actionHref} />}
                      size="sm"
                      variant="outline"
                    >
                      {item.actionLabel}
                    </Button>
                  ) : null}
                </div>
              );
            })}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Teks Profil Siap Salin per Kanal</CardTitle>
            <CardDescription>
              Disusun langsung dari data Brand Hub Anda untuk ditempel saat API
              platform tidak mengizinkan pembaruan profil otomatis.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div aria-live="polite" className="sr-only">
              {copiedChannel
                ? `Teks profil ${copiedChannel} disalin ke clipboard.`
                : ""}
            </div>
            {copyError ? (
              <p className="text-destructive text-xs" role="alert">
                {copyError}
              </p>
            ) : null}

            {templates.map((template) => {
              const isCopied = copiedChannel === template.channel;
              return (
                <div
                  className="border-border space-y-2.5 rounded-xl border p-3.5"
                  key={template.channel}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium">
                        {template.label}
                      </span>
                      <span className="text-muted-foreground font-mono text-xs">
                        {template.text.length}
                        {template.recommendedMaxChars
                          ? ` / ${template.recommendedMaxChars}`
                          : ""}{" "}
                        karakter
                      </span>
                    </div>
                    <Button
                      className="min-h-11 sm:min-h-8"
                      onClick={() => handleCopy(template.channel, template.text)}
                      size="sm"
                      type="button"
                      variant={isCopied ? "secondary" : "outline"}
                    >
                      <HugeiconsIcon
                        aria-hidden="true"
                        icon={isCopied ? CheckmarkCircle02Icon : Copy01Icon}
                      />
                      <span>{isCopied ? "Tersalin" : "Salin Teks"}</span>
                    </Button>
                  </div>

                  <pre className="bg-muted/40 text-foreground rounded-lg p-3 font-sans text-xs leading-relaxed whitespace-pre-wrap">
                    {template.text}
                  </pre>

                  <p className="text-muted-foreground text-xs">
                    {template.notes}
                  </p>
                </div>
              );
            })}
          </CardContent>
        </Card>
      </div>

      <div className="grid items-start gap-6 xl:grid-cols-2">
        {brand.primaryChannels.length === 0 ||
        brand.primaryChannels.includes("whatsapp") ? (
          <WhatsappProfileCard key={`wa-${brand.id}`} />
        ) : null}

        <ChannelProfilesCard brand={brand} key={brand.id} />
      </div>
    </div>
  );
}

