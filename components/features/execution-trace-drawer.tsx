"use client";

import {
  Activity01Icon,
  ArrowDown01Icon,
  RefreshIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Link from "next/link";
import { useCallback, useRef, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import {
  type ExecutionTraceItem,
  filterExecutionTraces,
  formatTraceJson,
  getTraceApprovalLabel,
} from "@/lib/validations/traces";

function formatTraceTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat("id-ID", {
      dateStyle: "short",
      timeStyle: "medium",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function TraceRow({
  trace,
  onNavigate,
}: {
  trace: ExecutionTraceItem;
  onNavigate: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const approvalLabel = getTraceApprovalLabel(trace.approvalStatus);

  return (
    <div className="space-y-2.5 px-4 py-3.5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="truncate font-mono text-xs font-semibold">
              {trace.toolName}
            </span>
            <Badge variant="outline">{trace.latencyMs} ms</Badge>
            {approvalLabel ? (
              <Badge
                variant={
                  trace.approvalStatus === "rejected"
                    ? "destructive"
                    : trace.approvalStatus === "approved"
                      ? "secondary"
                      : "outline"
                }
              >
                {approvalLabel}
              </Badge>
            ) : null}
          </div>
          <p className="text-muted-foreground font-mono text-[11px] break-all">
            {trace.runId} · {formatTraceTime(trace.createdAt)}
          </p>
        </div>

        {trace.approvalId ? (
          <Button
            className="min-h-8 shrink-0 text-xs"
            nativeButton={false}
            onClick={onNavigate}
            render={<Link href="/approvals" />}
            size="sm"
            variant="ghost"
          >
            Tinjau
          </Button>
        ) : null}
      </div>

      <Collapsible onOpenChange={setExpanded} open={expanded}>
        <CollapsibleTrigger
          render={
            <button
              aria-expanded={expanded}
              className="text-muted-foreground hover:text-foreground focus-visible:ring-ring inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-md text-xs font-medium outline-none focus-visible:ring-2 sm:min-h-7"
              type="button"
            />
          }
        >
          <HugeiconsIcon
            aria-hidden="true"
            className={cn(
              "size-3.5 transition-transform",
              expanded && "rotate-180",
            )}
            icon={ArrowDown01Icon}
          />
          <span>{expanded ? "Sembunyikan payload" : "Lihat payload"}</span>
        </CollapsibleTrigger>

        <CollapsibleContent className="mt-2 space-y-2">
          <div className="space-y-1">
            <p className="text-muted-foreground text-[11px] font-medium uppercase tracking-wider">
              Input
            </p>
            <pre className="bg-muted/50 border-border max-h-44 overflow-auto rounded-lg border p-2.5 font-mono text-[11px] leading-relaxed">
              {formatTraceJson(trace.inputJson)}
            </pre>
          </div>
          <div className="space-y-1">
            <p className="text-muted-foreground text-[11px] font-medium uppercase tracking-wider">
              Output
            </p>
            <pre className="bg-muted/50 border-border max-h-44 overflow-auto rounded-lg border p-2.5 font-mono text-[11px] leading-relaxed">
              {formatTraceJson(trace.outputJson)}
            </pre>
          </div>
        </CollapsibleContent>
      </Collapsible>
    </div>
  );
}

export function ExecutionTraceDrawer({
  brandId,
  brandName,
}: {
  brandId: string;
  brandName: string;
}) {
  const [open, setOpen] = useState(false);
  const [loadedBrandId, setLoadedBrandId] = useState<string | null>(null);
  const [traces, setTraces] = useState<ExecutionTraceItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const abortRef = useRef<AbortController | null>(null);

  const loadTraces = useCallback(async (targetBrandId: string) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    setError(null);

    try {
      const response = await fetch("/api/traces?limit=50", {
        cache: "no-store",
        signal: controller.signal,
      });
      if (!response.ok) {
        const data = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        if (!controller.signal.aborted) {
          setError(data?.error ?? "Gagal memuat Execution Trace.");
        }
        return;
      }

      const data = (await response.json()) as {
        traces: ExecutionTraceItem[];
      };
      if (!controller.signal.aborted) {
        setTraces(data.traces);
        setLoadedBrandId(targetBrandId);
      }
    } catch {
      if (!controller.signal.aborted) {
        setError("Koneksi terputus saat membaca Execution Trace.");
      }
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false);
      }
    }
  }, []);

  function handleOpenChange(nextOpen: boolean) {
    setOpen(nextOpen);
    if (nextOpen) {
      void loadTraces(brandId);
    } else {
      abortRef.current?.abort();
    }
  }

  const activeTraces = loadedBrandId === brandId ? traces : [];
  const filteredTraces = filterExecutionTraces(activeTraces, searchQuery);

  return (
    <Sheet onOpenChange={handleOpenChange} open={open}>
      <SheetTrigger
        render={
          <Button
            aria-label="Buka Execution Trace"
            className="min-h-11 sm:min-h-8"
            size="sm"
            type="button"
            variant="outline"
          />
        }
      >
        <HugeiconsIcon aria-hidden="true" icon={Activity01Icon} />
        <span className="hidden lg:inline">Execution Trace</span>
        <span className="hidden sm:inline lg:hidden">Trace</span>
      </SheetTrigger>

      <SheetContent
        className="flex h-full w-full flex-col gap-0 p-0 sm:max-w-lg"
        side="right"
      >
        <SheetHeader className="space-y-1 pr-12 pb-3">
          <SheetTitle>Execution Trace</SheetTitle>
          <SheetDescription>
            Kronologi pemanggilan tool dan aksi sistem untuk{" "}
            <strong className="text-foreground">{brandName}</strong> dari tabel{" "}
            <code className="font-mono">execution_traces</code>.
          </SheetDescription>
        </SheetHeader>

        <div className="flex items-center gap-2 px-4 pb-3">
          <Label className="sr-only" htmlFor="trace-search-input">
            Cari tool atau run ID
          </Label>
          <Input
            className="h-11 flex-1 md:h-9"
            id="trace-search-input"
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="Cari tool_name atau run_id..."
            type="search"
            value={searchQuery}
          />
          <Button
            aria-label="Muat ulang Execution Trace"
            className="min-h-11 shrink-0 sm:min-h-9"
            disabled={loading}
            onClick={() => void loadTraces(brandId)}
            size="sm"
            type="button"
            variant="outline"
          >
            <HugeiconsIcon
              aria-hidden="true"
              className={cn(loading && "animate-spin")}
              icon={RefreshIcon}
            />
            <span className="sr-only sm:not-sr-only">Muat Ulang</span>
          </Button>
        </div>

        <Separator />

        <ScrollArea className="min-h-0 flex-1">
          {loading && activeTraces.length === 0 ? (
            <div className="space-y-3 p-4">
              <Skeleton className="h-16 w-full rounded-lg" />
              <Skeleton className="h-16 w-full rounded-lg" />
              <Skeleton className="h-16 w-full rounded-lg" />
              <Skeleton className="h-16 w-full rounded-lg" />
            </div>
          ) : error ? (
            <div className="space-y-3 p-4">
              <p className="text-destructive text-sm" role="alert">
                {error}
              </p>
              <Button
                className="min-h-11 sm:min-h-9"
                onClick={() => void loadTraces(brandId)}
                size="sm"
                type="button"
                variant="outline"
              >
                Coba Lagi
              </Button>
            </div>
          ) : activeTraces.length === 0 ? (
            <div className="space-y-1.5 p-6 text-center">
              <p className="text-sm font-medium">
                Belum ada catatan trace untuk brand ini
              </p>
              <p className="text-muted-foreground text-xs">
                Aktivitas seperti onboarding, perubahan fakta, publikasi,
                Tombol Krisis, dan koneksi OAuth akan tercatat di sini.
              </p>
            </div>
          ) : filteredTraces.length === 0 ? (
            <div className="space-y-3 p-6 text-center">
              <p className="text-sm font-medium">
                Tidak ada trace yang cocok dengan &ldquo;{searchQuery}&rdquo;
              </p>
              <Button
                className="min-h-11 sm:min-h-8"
                onClick={() => setSearchQuery("")}
                size="sm"
                type="button"
                variant="outline"
              >
                Reset Pencarian
              </Button>
            </div>
          ) : (
            <div className="divide-border divide-y">
              {filteredTraces.map((trace) => (
                <TraceRow
                  key={trace.id}
                  onNavigate={() => setOpen(false)}
                  trace={trace}
                />
              ))}
            </div>
          )}
        </ScrollArea>

        <Separator />

        <div className="text-muted-foreground flex items-center justify-between px-4 py-2.5 text-xs">
          <span>
            Menampilkan {filteredTraces.length} dari {activeTraces.length} trace
            terbaru
          </span>
          <span className="font-mono">maks. 50</span>
        </div>
      </SheetContent>
    </Sheet>
  );
}

