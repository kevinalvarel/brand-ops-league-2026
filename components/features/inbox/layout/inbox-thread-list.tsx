"use client";

import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import type { InboxThreadItem } from "@/lib/inbox/queries";
import { cn } from "@/lib/utils";
import { getChannelShortLabel, getRiskBadgeStyle } from "./inbox-helpers";

interface InboxThreadListProps {
  threads: InboxThreadItem[];
  activeThreadId: string | null;
  mobileHidden: boolean;
  onSelectThread: (thread: InboxThreadItem) => void;
}

export function InboxThreadList({
  threads,
  activeThreadId,
  mobileHidden,
  onSelectThread,
}: InboxThreadListProps) {
  return (
    <Card
      className={cn(
        "flex flex-col py-0 lg:h-[640px]",
        mobileHidden ? "hidden lg:flex" : "flex",
      )}
    >
      <div className="px-4 pt-4 pb-3">
        <h2 className="text-sm font-semibold">Percakapan Masuk</h2>
      </div>

      <ScrollArea className="min-h-0 flex-1 px-3 pb-3">
        <div className="space-y-2.5 pr-1">
          {threads.map((thread) => {
            const selected = activeThreadId === thread.id;
            const risk = getRiskBadgeStyle(thread.latestRiskLevel);
            return (
              <button
                aria-current={selected ? "true" : undefined}
                className={cn(
                  "focus-visible:ring-ring flex w-full cursor-pointer flex-col gap-1.5 rounded-xl border p-3.5 text-left transition-colors outline-none focus-visible:ring-2",
                  selected
                    ? "border-foreground bg-background ring-1 ring-foreground/80"
                    : "border-border bg-card hover:bg-muted/35",
                )}
                key={thread.id}
                onClick={() => onSelectThread(thread)}
                type="button"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="truncate text-sm font-semibold">
                    {thread.companyName}
                  </span>
                  <Badge
                    className={cn("shrink-0 border font-medium", risk.className)}
                    variant="outline"
                  >
                    {risk.label}
                  </Badge>
                </div>

                <p className="text-muted-foreground line-clamp-2 text-xs leading-relaxed">
                  {getChannelShortLabel(thread.channel)} · {thread.previewText}
                </p>

                {thread.optOut || thread.escalatedToHuman ? (
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {thread.escalatedToHuman ? (
                      <span className="text-muted-foreground text-[11px] font-medium">
                        Eskalasi manusia
                      </span>
                    ) : null}
                    {thread.optOut ? (
                      <span className="text-destructive text-[11px] font-medium">
                        Opt-out
                      </span>
                    ) : null}
                  </div>
                ) : null}
              </button>
            );
          })}
        </div>
      </ScrollArea>
    </Card>
  );
}

