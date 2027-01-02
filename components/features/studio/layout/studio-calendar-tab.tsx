"use client";

import { Add01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { StudioDraftItem } from "@/lib/content/queries";
import type { SelectOption } from "@/lib/ui-labels";
import { cn } from "@/lib/utils";
import {
  getChannelDisplayLabel,
  getClaimStatusLabel,
  getDraftStatusLabel,
} from "@/lib/validations/content";
import { formatTimeId, getClaimBadgeClass } from "./studio-helpers";

interface StudioCalendarTabProps {
  drafts: StudioDraftItem[];
  groupedByDate: Array<[string, { label: string; items: StudioDraftItem[] }]>;
  channelFilter: string;
  statusFilter: string;
  channelFilterItems: SelectOption[];
  statusFilterItems: SelectOption[];
  onChannelFilterChange: (value: string) => void;
  onStatusFilterChange: (value: string) => void;
  onResetFilters: () => void;
  onCreateFirstDraft: () => void;
  onSelectDraft: (draft: StudioDraftItem, nextTab?: "calendar" | "assets" | "claims") => void;
}

export function StudioCalendarTab({
  drafts,
  groupedByDate,
  channelFilter,
  statusFilter,
  channelFilterItems,
  statusFilterItems,
  onChannelFilterChange,
  onStatusFilterChange,
  onResetFilters,
  onCreateFirstDraft,
  onSelectDraft,
}: StudioCalendarTabProps) {
  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="sm:w-48">
          <Label className="sr-only" htmlFor="studio-channel-filter">
            Filter kanal
          </Label>
          <Select
            items={channelFilterItems}
            onValueChange={(value) => {
              if (value !== null) {
                onChannelFilterChange(value);
              }
            }}
            value={channelFilter}
          >
            <SelectTrigger id="studio-channel-filter" size="sm">
              <SelectValue placeholder="Semua kanal" />
            </SelectTrigger>
            <SelectContent>
              {channelFilterItems.map((ch) => (
                <SelectItem key={ch.value} value={ch.value}>
                  {ch.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="sm:w-52">
          <Label className="sr-only" htmlFor="studio-status-filter">
            Filter status draf
          </Label>
          <Select
            items={statusFilterItems}
            onValueChange={(value) => {
              if (value !== null) {
                onStatusFilterChange(value);
              }
            }}
            value={statusFilter}
          >
            <SelectTrigger id="studio-status-filter" size="sm">
              <SelectValue placeholder="Semua status" />
            </SelectTrigger>
            <SelectContent>
              {statusFilterItems.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {drafts.length === 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>Belum Ada Draf Konten</CardTitle>
            <CardDescription>
              Buat draf pertama Anda untuk melihat jadwal kalender dan
              menjalankan Cek Klaim terhadap fakta Brand Hub.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button
              className="min-h-11 sm:min-h-9"
              onClick={onCreateFirstDraft}
              size="sm"
              type="button"
            >
              <HugeiconsIcon aria-hidden="true" icon={Add01Icon} />
              <span>Buat Draf Pertama</span>
            </Button>
          </CardContent>
        </Card>
      ) : groupedByDate.length === 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>Tidak Ada Draf yang Cocok</CardTitle>
            <CardDescription>
              Ubah filter kanal atau status untuk melihat draf lainnya.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button
              className="min-h-11 sm:min-h-9"
              onClick={onResetFilters}
              size="sm"
              type="button"
              variant="outline"
            >
              Reset Filter
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-6">
          {groupedByDate.map(([key, group]) => (
            <section className="space-y-3" key={key}>
              <h3 className="text-muted-foreground text-xs font-semibold uppercase tracking-wide">
                {group.label} ({group.items.length})
              </h3>

              <div className="grid gap-3 md:grid-cols-2">
                {group.items.map((draft) => {
                  const isOnHold = draft.status === "on_hold";
                  return (
                    <Card
                      className={cn(
                        isOnHold &&
                          "border-amber-400/80 dark:border-amber-500/40",
                      )}
                      key={draft.id}
                    >
                      <CardContent className="space-y-3 pt-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge variant="secondary">
                              {getChannelDisplayLabel(draft.channel)}
                            </Badge>
                            <Badge
                              variant={isOnHold ? "destructive" : "outline"}
                            >
                              {getDraftStatusLabel(draft.status)}
                            </Badge>
                            <Badge
                              className={cn(
                                "border font-medium",
                                getClaimBadgeClass(draft.claimStatus),
                              )}
                              variant="outline"
                            >
                              {getClaimStatusLabel(draft.claimStatus)}
                            </Badge>
                          </div>

                          {draft.scheduledAt ? (
                            <span className="text-muted-foreground font-mono text-xs">
                              {formatTimeId(draft.scheduledAt)}
                            </span>
                          ) : null}
                        </div>

                        <p className="line-clamp-3 text-sm leading-relaxed">
                          {draft.caption}
                        </p>

                        {draft.factLinks.length > 0 ? (
                          <p className="text-muted-foreground font-mono text-xs">
                            {draft.factLinks.length} tautan fakta Brand Hub
                          </p>
                        ) : null}

                        <div className="flex flex-wrap gap-2 pt-1">
                          <Button
                            className="min-h-11 sm:min-h-8"
                            onClick={() => onSelectDraft(draft, "assets")}
                            size="sm"
                            type="button"
                            variant="outline"
                          >
                            Buka Editor
                          </Button>
                          <Button
                            className="min-h-11 sm:min-h-8"
                            onClick={() => onSelectDraft(draft, "claims")}
                            size="sm"
                            type="button"
                            variant={
                              draft.claimStatus !== "bersumber"
                                ? "default"
                                : "ghost"
                            }
                          >
                            Periksa Klaim
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

