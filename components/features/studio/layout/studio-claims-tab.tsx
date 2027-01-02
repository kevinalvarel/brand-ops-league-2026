"use client";

import { AgentThinkingSwitch } from "@/components/ui/agent-thinking-switch";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { type ThinkingStep } from "@/components/ui/thinking-step";
import type { StudioDraftItem } from "@/lib/content/queries";
import { cn } from "@/lib/utils";
import {
  type ClaimStatusValue,
  getChannelDisplayLabel,
  getClaimStatusLabel,
} from "@/lib/validations/content";
import { getClaimBadgeClass, getInlineHighlightClass } from "./studio-helpers";

interface HighlightedSegment {
  text: string;
  link: {
    id: string;
    status: ClaimStatusValue;
    factId: string | null;
    factKey: string;
    factVersionUsed: number;
    currentVersion: number;
  } | null;
}

interface StudioClaimsTabProps {
  drafts: StudioDraftItem[];
  activeDraft: StudioDraftItem | null;
  highlightedSegments: HighlightedSegment[];
  busyAction: string | null;
  claimCheckSteps: ThinkingStep[];
  onSelectDraft: (draft: StudioDraftItem) => void;
  onRunClaimCheck: (draftId: string) => void;
  onClaimAction: (
    draftId: string,
    linkId: string,
    action: "sync_version" | "approve_manual",
  ) => void;
}

export function StudioClaimsTab({
  drafts,
  activeDraft,
  highlightedSegments,
  busyAction,
  claimCheckSteps,
  onSelectDraft,
  onRunClaimCheck,
  onClaimAction,
}: StudioClaimsTabProps) {
  if (!activeDraft) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Belum Ada Draf untuk Diperiksa</CardTitle>
          <CardDescription>
            Buat draf konten terlebih dahulu untuk menguji verifikasi klaim
            terhadap Brand Hub.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[310px_1fr]">
      <Card className="flex flex-col py-0 lg:h-[600px]">
        <div className="px-4 pt-4 pb-3">
          <h3 className="text-sm font-semibold">Pilih Draf</h3>
        </div>
        <ScrollArea className="min-h-0 flex-1 px-3 pb-3">
          <div className="space-y-2 pr-1">
            {drafts.map((draft) => {
              const selected = activeDraft.id === draft.id;
              return (
                <button
                  className={cn(
                    "focus-visible:ring-ring flex w-full cursor-pointer flex-col gap-1.5 rounded-xl border p-3 text-left transition-colors outline-none focus-visible:ring-2",
                    selected
                      ? "border-foreground bg-background ring-1 ring-foreground/80"
                      : "border-border bg-card hover:bg-muted/35",
                  )}
                  key={draft.id}
                  onClick={() => onSelectDraft(draft)}
                  type="button"
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="text-xs font-semibold">
                      {getChannelDisplayLabel(draft.channel)}
                    </span>
                    <Badge
                      className={cn(
                        "border text-[11px]",
                        getClaimBadgeClass(draft.claimStatus),
                      )}
                      variant="outline"
                    >
                      {getClaimStatusLabel(draft.claimStatus)}
                    </Badge>
                  </div>
                  <p className="text-muted-foreground line-clamp-2 text-xs">
                    {draft.caption}
                  </p>
                </button>
              );
            })}
          </div>
        </ScrollArea>
      </Card>

      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <CardTitle>Pemeriksaan Klaim Inline</CardTitle>
              <Badge
                className={cn(
                  "border font-medium",
                  getClaimBadgeClass(activeDraft.claimStatus),
                )}
                variant="outline"
              >
                {getClaimStatusLabel(activeDraft.claimStatus)}
              </Badge>
            </div>
            <CardDescription>
              Setiap frasa klaim yang ditandai dirujuk ke versi fakta di Brand
              Hub. Mengubah fakta di Brand Hub otomatis menandai tautan lama
              sebagai kedaluwarsa.
            </CardDescription>
          </div>

          <AgentThinkingSwitch
            active={busyAction === "check_claims"}
            className="max-w-xs"
            steps={claimCheckSteps}
            title="Cek Klaim sedang memeriksa"
          >
            <Button
              className="min-h-11 shrink-0 sm:min-h-9"
              disabled={busyAction !== null}
              onClick={() => onRunClaimCheck(activeDraft.id)}
              size="sm"
              type="button"
              variant="outline"
            >
              Pindai Ulang Klaim
            </Button>
          </AgentThinkingSwitch>
        </CardHeader>

        <CardContent className="space-y-5">
          <div className="bg-muted/30 border-border space-y-2 rounded-xl border p-4">
            <p className="text-muted-foreground text-xs font-medium">
              Pratinjau Caption ({getChannelDisplayLabel(activeDraft.channel)})
            </p>
            <p className="text-sm leading-relaxed whitespace-pre-wrap">
              {highlightedSegments.map((segment, idx) =>
                segment.link ? (
                  <mark
                    className={getInlineHighlightClass(segment.link.status)}
                    key={`${segment.link.id}-${idx}`}
                    title={
                      segment.link.factId
                        ? `${segment.link.factKey} (v${segment.link.factVersionUsed} / terbaru v${segment.link.currentVersion})`
                        : segment.link.factKey.replaceAll("_", " ")
                    }
                  >
                    {segment.text}
                  </mark>
                ) : (
                  <span key={`plain-${idx}`}>{segment.text}</span>
                ),
              )}
            </p>
          </div>

          <div className="space-y-3">
            <h4 className="text-sm font-semibold">
              Daftar Tautan Fakta ({activeDraft.factLinks.length})
            </h4>

            {activeDraft.factLinks.length === 0 ? (
              <p className="text-muted-foreground text-sm">
                Belum ada klaim yang ditautkan ke fakta Brand Hub. Klik
                &ldquo;Pindai Ulang Klaim&rdquo; untuk memeriksa angka dan klaim
                layanan di dalam caption.
              </p>
            ) : (
              <div className="space-y-3">
                {activeDraft.factLinks.map((link) => {
                  const isOutdated =
                    link.status === "kedaluwarsa" ||
                    link.factVersionUsed < link.currentVersion;
                  return (
                    <div
                      className="border-border space-y-2.5 rounded-xl border p-4"
                      key={link.id}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge
                            className={cn(
                              "border font-medium",
                              getClaimBadgeClass(link.status),
                            )}
                            variant="outline"
                          >
                            {getClaimStatusLabel(link.status)}
                          </Badge>
                          <span className="text-sm font-medium">
                            &ldquo;{link.claimText}&rdquo;
                          </span>
                        </div>
                        <span className="text-muted-foreground font-mono text-xs">
                          {link.factId
                            ? `${link.factKey} · v${link.factVersionUsed}${
                                link.currentVersion !== link.factVersionUsed
                                  ? ` -> terbaru v${link.currentVersion}`
                                  : ""
                              }`
                            : link.factKey.replaceAll("_", " ")}
                        </span>
                      </div>

                      <p className="text-muted-foreground text-xs leading-relaxed">
                        Fakta resmi Brand Hub ({link.factCategory}):{" "}
                        <span className="text-foreground">{link.factValue}</span>
                      </p>

                      {link.status !== "bersumber" ? (
                        <div className="flex flex-wrap gap-2 pt-1">
                          {isOutdated && link.factId ? (
                            <Button
                              className="min-h-11 sm:min-h-8"
                              disabled={busyAction !== null}
                              onClick={() =>
                                onClaimAction(
                                  activeDraft.id,
                                  link.id,
                                  "sync_version",
                                )
                              }
                              size="sm"
                              type="button"
                            >
                              {busyAction === `sync_version:${link.id}`
                                ? "Memperbarui..."
                                : `Sinkronkan ke v${link.currentVersion}`}
                            </Button>
                          ) : null}

                          <Button
                            className="min-h-11 sm:min-h-8"
                            disabled={busyAction !== null}
                            onClick={() =>
                              onClaimAction(
                                activeDraft.id,
                                link.id,
                                "approve_manual",
                              )
                            }
                            size="sm"
                            type="button"
                            variant="outline"
                          >
                            {busyAction === `approve_manual:${link.id}`
                              ? "Mengesahkan..."
                              : "Sahkan Klaim Manual"}
                          </Button>
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

