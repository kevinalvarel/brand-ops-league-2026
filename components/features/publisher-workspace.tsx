"use client";

import {
  Alert02Icon,
  CheckmarkCircle02Icon,
  Sent02Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { GuestEntryButton } from "@/components/features/guest-entry-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type {
  PublisherDraftItem,
  PublisherJobItem,
} from "@/lib/publisher/queries";
import { cn } from "@/lib/utils";
import {
  getChannelDisplayLabel,
  getClaimStatusLabel,
  getDraftStatusLabel,
} from "@/lib/validations/content";
import { getPublishJobStatusLabel } from "@/lib/validations/publisher-analytics";

export type PublisherTabKey = "preview" | "schedule" | "channels";

function formatDateId(iso: string): string {
  try {
    return new Intl.DateTimeFormat("id-ID", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function PublisherWorkspace({
  hasSession,
  brandId,
  brandName,
  automationPaused,
  initialDrafts,
  initialJobs,
  initialTab = "preview",
}: {
  hasSession: boolean;
  brandId: string | null;
  brandName: string | null;
  automationPaused: boolean;
  initialDrafts: PublisherDraftItem[];
  initialJobs: PublisherJobItem[];
  initialTab?: PublisherTabKey;
}) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<PublisherTabKey>(initialTab);
  const [drafts, setDrafts] = useState<PublisherDraftItem[]>(initialDrafts);
  const [jobs, setJobs] = useState<PublisherJobItem[]>(initialJobs);
  const [selectedDraftId, setSelectedDraftId] = useState<string>(
    initialDrafts[0]?.id ?? ""
  );
  const [scheduleAt, setScheduleAt] = useState("");
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const activeDraft =
    drafts.find((d) => d.id === selectedDraftId) ?? drafts[0] ?? null;

  async function handlePublish(mode: "now" | "schedule") {
    if (!activeDraft) {
      return;
    }
    setBusyAction(mode);
    setErrorMessage(null);
    setNotice(null);

    try {
      const response = await fetch("/api/publish", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          draftId: activeDraft.id,
          mode,
          scheduledAt:
            mode === "schedule" && scheduleAt
              ? new Date(scheduleAt).toISOString()
              : undefined,
        }),
      });

      const data = (await response.json().catch(() => null)) as {
        error?: string;
        deduplicated?: boolean;
        drafts?: PublisherDraftItem[];
        jobs?: PublisherJobItem[];
      } | null;

      if (!response.ok || !data?.drafts || !data.jobs) {
        setErrorMessage(data?.error ?? "Gagal memproses publikasi konten.");
        return;
      }

      setDrafts(data.drafts);
      setJobs(data.jobs);
      setNotice(
        data.deduplicated
          ? "Idempotency guard aktif: draf ini sudah pernah diterbitkan, tidak ada unggahan ganda."
          : mode === "now"
            ? "Konten diterbitkan (mode simulasi berlabel) beserta tautan atribusi /r/[code]."
            : "Konten masuk antrean jadwal publikasi beserta idempotency key."
      );
      router.refresh();
    } catch {
      setErrorMessage("Koneksi terputus saat menghubungi Publisher.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleRetry(jobId: string) {
    setBusyAction(`retry:${jobId}`);
    setErrorMessage(null);
    setNotice(null);

    try {
      const response = await fetch("/api/publish/retry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jobId }),
      });

      const data = (await response.json().catch(() => null)) as {
        error?: string;
        deduplicated?: boolean;
        drafts?: PublisherDraftItem[];
        jobs?: PublisherJobItem[];
      } | null;

      if (!response.ok || !data?.drafts || !data.jobs) {
        setErrorMessage(data?.error ?? "Gagal mencoba ulang job publikasi.");
        return;
      }

      setDrafts(data.drafts);
      setJobs(data.jobs);
      setNotice(
        data.deduplicated
          ? "Job ini sudah selesai diterbitkan sebelumnya (tanpa duplikasi)."
          : "Job berhasil diproses ulang dan diterbitkan (mode simulasi)."
      );
      router.refresh();
    } catch {
      setErrorMessage("Koneksi terputus saat mencoba ulang unggahan.");
    } finally {
      setBusyAction(null);
    }
  }

  if (!hasSession || !brandName || !brandId) {
    return (
      <div className="mx-auto flex w-full max-w-3xl p-4 sm:p-6">
        <Card className="w-full">
          <CardHeader>
            <CardTitle>Publisher Memerlukan Sesi Aktif</CardTitle>
            <CardDescription>
              Masuk dengan akun Anda atau mulai mode tamu untuk melihat
              pratinjau unggahan, jadwal publikasi idempoten, dan koneksi kanal
              OAuth.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 sm:flex-row">
            <GuestEntryButton className="min-h-11 sm:min-h-10" />
            <Button
              className="min-h-11 sm:min-h-10"
              nativeButton={false}
              render={<Link href="/login?next=/publisher" />}
              variant="outline"
            >
              Masuk Akun
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 p-4 sm:p-6">
      <div className="space-y-1">
        <h2 className="text-xl font-semibold tracking-tight">
          Publisher ({brandName})
        </h2>
        <p className="text-muted-foreground text-sm">
          Pratinjau per platform dan penjadwalan idempoten. Koneksi maupun
          pencabutan token OAuth dikelola terpusat di Pengaturan. Publikasi
          memakai simulasi berlabel hingga API kanal produksi dihubungkan.
        </p>
      </div>

      <div aria-live="polite" className="space-y-2">
        {notice ? (
          <div className="border-border bg-muted/40 flex items-center gap-2 rounded-lg border px-3.5 py-2.5 text-sm">
            <HugeiconsIcon
              aria-hidden="true"
              className="size-4 shrink-0"
              icon={CheckmarkCircle02Icon}
            />
            <span>{notice}</span>
          </div>
        ) : null}

        {errorMessage ? (
          <div
            className="border-destructive/30 bg-destructive/10 text-destructive flex items-center gap-2 rounded-lg border px-3.5 py-2.5 text-sm"
            role="alert"
          >
            <HugeiconsIcon
              aria-hidden="true"
              className="size-4 shrink-0"
              icon={Alert02Icon}
            />
            <span>{errorMessage}</span>
          </div>
        ) : null}
      </div>

      <Tabs
        onValueChange={(value) => setActiveTab(value as PublisherTabKey)}
        value={activeTab}
      >
        <TabsList>
          <TabsTrigger value="preview">
            Pratinjau ({drafts.length})
          </TabsTrigger>
          <TabsTrigger value="schedule">
            Jadwal & Status ({jobs.length})
          </TabsTrigger>
          <TabsTrigger value="channels">Kanal Terhubung</TabsTrigger>
        </TabsList>

        <TabsContent className="mt-4" value="preview">
          {drafts.length === 0 ? (
            <Card>
              <CardHeader>
                <CardTitle>Belum Ada Draf Siap Terbit</CardTitle>
                <CardDescription>
                  Susun draf terlebih dahulu di Content Studio agar bisa
                  dipratinjau dan diterbitkan.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Button
                  className="min-h-11 sm:min-h-9"
                  nativeButton={false}
                  render={<Link href="/studio" />}
                  size="sm"
                >
                  Buka Content Studio
                </Button>
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-5 lg:grid-cols-[320px_1fr]">
              <Card className="flex flex-col py-0 lg:h-[560px]">
                <div className="px-4 pt-4 pb-3">
                  <h3 className="text-sm font-semibold">Pilih Konten</h3>
                </div>
                <ScrollArea className="min-h-0 flex-1 px-3 pb-3">
                  <div className="space-y-2 pr-1">
                    {drafts.map((draft) => {
                      const selected = activeDraft?.id === draft.id;
                      return (
                        <button
                          aria-current={selected ? "true" : undefined}
                          className={cn(
                            "focus-visible:ring-ring flex w-full cursor-pointer flex-col gap-1.5 rounded-xl border p-3.5 text-left transition-colors outline-none focus-visible:ring-2",
                            selected
                              ? "border-foreground bg-background ring-1 ring-foreground/80"
                              : "border-border bg-card hover:bg-muted/35"
                          )}
                          key={draft.id}
                          onClick={() => setSelectedDraftId(draft.id)}
                          type="button"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-semibold">
                              {getChannelDisplayLabel(draft.channel)}
                            </span>
                            <Badge
                              variant={
                                draft.status === "published"
                                  ? "secondary"
                                  : draft.status === "on_hold"
                                    ? "destructive"
                                    : "outline"
                              }
                            >
                              {getDraftStatusLabel(draft.status)}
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

              {activeDraft ? (
                <Card>
                  <CardHeader>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <CardTitle>
                        Pratinjau {getChannelDisplayLabel(activeDraft.channel)}
                      </CardTitle>
                      <div className="flex flex-wrap gap-1.5">
                        <Badge
                          variant={
                            activeDraft.claimStatus === "bersumber"
                              ? "secondary"
                              : "destructive"
                          }
                        >
                          Klaim: {getClaimStatusLabel(activeDraft.claimStatus)}
                        </Badge>
                        <Badge variant="outline">Mode Simulasi Berlabel</Badge>
                      </div>
                    </div>
                    <CardDescription>
                      Setiap publikasi otomatis menyisipkan tautan berkode{" "}
                      <code className="font-mono">/r/[code]</code> untuk
                      melacak atribusi klik sampai transaksi.
                    </CardDescription>
                  </CardHeader>

                  <CardContent className="space-y-5">
                    <div className="border-border bg-muted/20 space-y-3 rounded-xl border p-5">
                      <div className="flex items-center gap-3">
                        <div className="bg-primary text-primary-foreground flex size-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold">
                          {brandName.slice(0, 2).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold">
                            {brandName}
                          </p>
                          <p className="text-muted-foreground text-xs">
                            {getChannelDisplayLabel(activeDraft.channel)} ·
                            Pratinjau unggahan
                          </p>
                        </div>
                      </div>

                      <p className="text-sm leading-relaxed whitespace-pre-wrap">
                        {activeDraft.caption}
                      </p>

                      {activeDraft.attributionCode ? (
                        <div className="border-border bg-background rounded-lg border px-3 py-2 font-mono text-xs">
                          Tautan atribusi tertaut: /r/{activeDraft.attributionCode}
                        </div>
                      ) : (
                        <p className="text-muted-foreground font-mono text-xs">
                          Tautan atribusi /r/[code] dibuat otomatis saat
                          diterbitkan atau dijadwalkan.
                        </p>
                      )}
                    </div>

                    {automationPaused ? (
                      <p className="text-destructive text-xs">
                        Crisis Lock aktif: Tombol Krisis sedang menahan
                        seluruh publikasi.
                      </p>
                    ) : null}

                    {activeDraft.claimStatus !== "bersumber" ? (
                      <p className="text-destructive text-xs">
                        Claim Lock aktif: perbaiki klaim pada Content Studio
                        sebelum menerbitkan konten ini.
                      </p>
                    ) : null}

                    <Separator />

                    <div className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
                      <div className="space-y-1.5">
                        <Label htmlFor="publish-schedule-at">
                          Jadwalkan unggahan (opsional)
                        </Label>
                        <Input
                          className="h-11 md:h-9"
                          id="publish-schedule-at"
                          onChange={(event) => setScheduleAt(event.target.value)}
                          type="datetime-local"
                          value={scheduleAt}
                        />
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <Button
                          className="min-h-11 sm:min-h-9"
                          disabled={
                            busyAction !== null ||
                            automationPaused ||
                            activeDraft.claimStatus !== "bersumber" ||
                            !scheduleAt
                          }
                          onClick={() => void handlePublish("schedule")}
                          size="sm"
                          type="button"
                          variant="outline"
                        >
                          {busyAction === "schedule"
                            ? "Menjadwalkan..."
                            : "Jadwalkan"}
                        </Button>
                        <Button
                          className="min-h-11 sm:min-h-9"
                          disabled={
                            busyAction !== null ||
                            automationPaused ||
                            activeDraft.claimStatus !== "bersumber"
                          }
                          onClick={() => void handlePublish("now")}
                          size="sm"
                          type="button"
                        >
                          <HugeiconsIcon aria-hidden="true" icon={Sent02Icon} />
                          <span>
                            {busyAction === "now"
                              ? "Menerbitkan..."
                              : activeDraft.status === "published"
                                ? "Terbit (Idempoten)"
                                : "Terbitkan (Simulasi)"}
                          </span>
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ) : null}
            </div>
          )}
        </TabsContent>

        <TabsContent className="mt-4" value="schedule">
          {jobs.length === 0 ? (
            <Card>
              <CardHeader>
                <CardTitle>Belum Ada Riwayat Publikasi</CardTitle>
                <CardDescription>
                  Terbitkan atau jadwalkan draf dari tab Pratinjau untuk melihat
                  status antrean dan `idempotency_key`.
                </CardDescription>
              </CardHeader>
            </Card>
          ) : (
            <Card className="py-0">
              <div
                aria-label="Tabel status job publikasi"
                className="overflow-x-auto"
                role="region"
                tabIndex={0}
              >
                <Table>
                  <TableCaption className="sr-only">
                    Daftar job publikasi beserta idempotency key dan status.
                  </TableCaption>
                  <TableHeader>
                    <TableRow>
                      <TableHead scope="col">Kanal & Konten</TableHead>
                      <TableHead scope="col">Idempotency Key</TableHead>
                      <TableHead scope="col">Status</TableHead>
                      <TableHead scope="col">Diperbarui</TableHead>
                      <TableHead scope="col">Aksi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {jobs.map((job) => (
                      <TableRow key={job.id}>
                        <TableCell className="max-w-[260px] whitespace-normal">
                          <div className="font-medium">
                            {getChannelDisplayLabel(job.channel)}
                          </div>
                          <p className="text-muted-foreground line-clamp-2 text-xs">
                            {job.captionPreview}
                          </p>
                        </TableCell>
                        <TableCell className="font-mono text-xs">
                          {job.idempotencyKey}
                          {job.externalPostId ? (
                            <div className="text-muted-foreground text-[11px]">
                              {job.externalPostId}
                            </div>
                          ) : null}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={
                              job.status === "published"
                                ? "secondary"
                                : job.status === "failed"
                                  ? "destructive"
                                  : "outline"
                            }
                          >
                            {getPublishJobStatusLabel(job.status)}
                          </Badge>
                          {job.errorMessage ? (
                            <p className="text-destructive mt-1 text-xs">
                              {job.errorMessage}
                            </p>
                          ) : null}
                        </TableCell>
                        <TableCell className="text-xs">
                          {formatDateId(job.updatedAt)}
                        </TableCell>
                        <TableCell>
                          {job.status !== "published" ? (
                            <Button
                              className="min-h-11 sm:min-h-8"
                              disabled={
                                busyAction !== null || automationPaused
                              }
                              onClick={() => void handleRetry(job.id)}
                              size="sm"
                              type="button"
                              variant="outline"
                            >
                              {busyAction === `retry:${job.id}`
                                ? "Memproses..."
                                : "Jalankan / Retry"}
                            </Button>
                          ) : (
                            <span className="text-muted-foreground text-xs">
                              Selesai (retry: {job.retryCount})
                            </span>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </Card>
          )}
        </TabsContent>

        <TabsContent className="mt-4 space-y-4" value="channels">
          <Card>
            <CardHeader>
              <CardTitle>Koneksi Kanal Dikelola di Pengaturan</CardTitle>
              <CardDescription>
                Untuk menjaga keamanan akses, tindakan menyambungkan maupun
                mencabut token OAuth dipusatkan pada halaman Pengaturan.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button
                className="min-h-11 sm:min-h-9"
                nativeButton={false}
                render={<Link href="/settings" />}
                size="sm"
                variant="outline"
              >
                Buka Pengaturan Token OAuth
              </Button>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

