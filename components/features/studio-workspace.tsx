"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  Add01Icon,
  Alert02Icon,
  CheckmarkCircle02Icon,
  Delete02Icon,
  Image01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Controller, useForm } from "react-hook-form";

import { AgentThinkingSwitch } from "@/components/features/agent-thinking-switch";
import { DraftReviewPanel } from "@/components/features/draft-review-panel";
import {
  ImageGeneration,
  type ImageGenerationStatus,
} from "@/components/features/generating-image";
import { GuestEntryButton } from "@/components/features/guest-entry-button";
import { type ThinkingStep } from "@/components/features/thinking-step";
import { VideoPanel } from "@/components/features/video-panel";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { EASE_OUT } from "@/components/ui/image-generation-utils/ease";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import type { StudioCampaignRef, StudioDraftItem } from "@/lib/content/queries";
import { cn } from "@/lib/utils";
import {
  type ClaimStatusValue,
  CHANNEL_CHARACTER_LIMITS,
  CONTENT_CHANNELS,
  type ContentChannelValue,
  createDraftSchema,
  type CreateDraftInput,
  getChannelDisplayLabel,
  getClaimStatusLabel,
  getDraftStatusLabel,
  highlightCaptionSegments,
} from "@/lib/validations/content";

export type StudioTabKey = "calendar" | "assets" | "claims";

const CLAIM_CHECK_STEPS: ThinkingStep[] = [
  {
    label: "Mengekstrak frasa klaim",
    detail: "Memisahkan angka tarif, SLA, dan pernyataan layanan",
    ms: 1200,
  },
  {
    label: "Mencocokkan ke Brand Hub",
    detail: "Memverifikasi versi fakta terhadap daftar resmi",
    ms: 2000,
  },
  {
    label: "Menentukan status kelayakan",
    detail: "Menandai bersumber, kedaluwarsa, atau tanpa sumber",
    ms: 1200,
  },
];

const VARIATION_STEPS: ThinkingStep[] = [
  {
    label: "Membaca gaya bahasa brand",
    detail: "Mengambil fakta relevan dan nada komunikasi B2B",
    ms: 1200,
  },
  {
    label: "Menyusun 3 variasi di Gemini",
    detail: "Menjaga setiap angka tetap berpegang pada Brand Hub",
    ms: 2600,
  },
];

function getClaimBadgeClass(status: ClaimStatusValue) {
  if (status === "kedaluwarsa") {
    return "border-amber-200 bg-amber-100 text-amber-900 dark:border-amber-500/30 dark:bg-amber-950/60 dark:text-amber-300";
  }
  if (status === "tanpa_sumber") {
    return "border-rose-200 bg-rose-100 text-rose-900 dark:border-rose-500/30 dark:bg-rose-950/60 dark:text-rose-300";
  }
  return "border-emerald-200 bg-emerald-100 text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-950/60 dark:text-emerald-300";
}

function getInlineHighlightClass(status: ClaimStatusValue) {
  if (status === "kedaluwarsa") {
    return "rounded-sm border-b-2 border-amber-500 bg-amber-100/90 px-0.5 text-amber-950 dark:bg-amber-950/60 dark:text-amber-200";
  }
  if (status === "tanpa_sumber") {
    return "rounded-sm border-b-2 border-rose-500 bg-rose-100/90 px-0.5 text-rose-950 dark:bg-rose-950/60 dark:text-rose-200";
  }
  return "rounded-sm border-b-2 border-emerald-500 bg-emerald-100/80 px-0.5 text-emerald-950 dark:bg-emerald-950/50 dark:text-emerald-200";
}

function toDatetimeLocalValue(iso: string | null): string {
  if (!iso) {
    return "";
  }
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  const offsetMs = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offsetMs).toISOString().slice(0, 16);
}

function formatScheduleGroupLabel(iso: string | null): string {
  if (!iso) {
    return "Belum Dijadwalkan";
  }
  try {
    return new Intl.DateTimeFormat("id-ID", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 10);
  }
}

function formatTimeId(iso: string): string {
  try {
    return `${new Intl.DateTimeFormat("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
    })
      .format(new Date(iso))
      .replace(":", ".")} WIB`;
  } catch {
    return "";
  }
}

export function StudioWorkspace({
  hasSession,
  brandName,
  automationPaused,
  factsCount,
  campaigns,
  initialDrafts,
  initialTab = "calendar",
}: {
  hasSession: boolean;
  brandName: string | null;
  automationPaused: boolean;
  factsCount: number;
  campaigns: StudioCampaignRef[];
  initialDrafts: StudioDraftItem[];
  initialTab?: StudioTabKey;
}) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<StudioTabKey>(initialTab);
  const [drafts, setDrafts] = useState<StudioDraftItem[]>(initialDrafts);
  const [selectedDraftId, setSelectedDraftId] = useState<string>(
    initialDrafts[0]?.id ?? "",
  );

  const [channelFilter, setChannelFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [showCreateForm, setShowCreateForm] = useState(false);

  const [editorChannel, setEditorChannel] = useState<ContentChannelValue>(
    initialDrafts[0]?.channel ?? "linkedin",
  );
  const [editorCaption, setEditorCaption] = useState<string>(
    initialDrafts[0]?.caption ?? "",
  );
  const [editorSchedule, setEditorSchedule] = useState<string>(
    toDatetimeLocalValue(initialDrafts[0]?.scheduledAt ?? null),
  );
  const [mediaBrief, setMediaBrief] = useState("");
  const [lastMediaPrompt, setLastMediaPrompt] = useState("");
  const [mediaError, setMediaError] = useState(false);
  const [mediaJobProgress, setMediaJobProgress] = useState<{
    jobId: string;
    status: string;
    progress: number;
    mode?: string;
    message: string;
    mediaUrl?: string | null;
  } | null>(null);
  const [captionVariations, setCaptionVariations] = useState<
    Array<{ angle: string; caption: string; citedFactIds: string[] }>
  >([]);
  const [variationMode, setVariationMode] = useState<string | null>(null);

  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<StudioDraftItem | null>(
    null,
  );
  const [deleting, setDeleting] = useState(false);

  const [notice, setNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const createForm = useForm<CreateDraftInput>({
    resolver: zodResolver(createDraftSchema),
    mode: "onTouched",
    defaultValues: {
      channel: "linkedin",
      caption: "",
      scheduledAt: "",
      campaignId: campaigns[0]?.id ?? "",
    },
  });

  const filteredDrafts = useMemo(() => {
    return drafts.filter((draft) => {
      if (channelFilter !== "all" && draft.channel !== channelFilter) {
        return false;
      }
      if (statusFilter !== "all" && draft.status !== statusFilter) {
        return false;
      }
      return true;
    });
  }, [drafts, channelFilter, statusFilter]);

  const activeDraft =
    drafts.find((d) => d.id === selectedDraftId) ?? drafts[0] ?? null;

  const groupedByDate = useMemo(() => {
    const groups = new Map<
      string,
      { label: string; items: StudioDraftItem[] }
    >();
    const sorted = [...filteredDrafts].sort((a, b) => {
      if (a.scheduledAt && b.scheduledAt) {
        return a.scheduledAt.localeCompare(b.scheduledAt);
      }
      if (a.scheduledAt) {
        return -1;
      }
      if (b.scheduledAt) {
        return 1;
      }
      return b.updatedAt.localeCompare(a.updatedAt);
    });

    for (const draft of sorted) {
      const key = draft.scheduledAt
        ? draft.scheduledAt.slice(0, 10)
        : "unscheduled";
      const existing = groups.get(key) ?? {
        label: formatScheduleGroupLabel(draft.scheduledAt),
        items: [],
      };
      existing.items.push(draft);
      groups.set(key, existing);
    }

    return Array.from(groups.entries());
  }, [filteredDrafts]);

  const onHoldCount = drafts.filter((d) => d.status === "on_hold").length;
  const flaggedClaimCount = drafts.filter(
    (d) => d.claimStatus !== "bersumber",
  ).length;

  function selectDraft(draft: StudioDraftItem, nextTab?: StudioTabKey) {
    setSelectedDraftId(draft.id);
    setEditorChannel(draft.channel);
    setEditorCaption(draft.caption);
    setEditorSchedule(toDatetimeLocalValue(draft.scheduledAt));
    setErrorMessage(null);
    if (nextTab) {
      setActiveTab(nextTab);
    }
  }

  function replaceDraft(updated: StudioDraftItem) {
    setDrafts((prev) =>
      prev.map((item) => (item.id === updated.id ? updated : item)),
    );
    if (selectedDraftId === updated.id) {
      setEditorChannel(updated.channel);
      setEditorCaption(updated.caption);
      setEditorSchedule(toDatetimeLocalValue(updated.scheduledAt));
    }
  }

  async function handleCreateDraft(values: CreateDraftInput) {
    setErrorMessage(null);
    setNotice(null);
    try {
      const response = await fetch("/api/content", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...values,
          scheduledAt: values.scheduledAt
            ? new Date(values.scheduledAt).toISOString()
            : "",
        }),
      });
      const data = (await response.json().catch(() => null)) as {
        error?: string;
        draft?: StudioDraftItem | null;
      } | null;

      if (!response.ok || !data?.draft) {
        setErrorMessage(data?.error ?? "Gagal membuat draf konten.");
        return;
      }

      const created = data.draft;
      setDrafts((prev) => [created, ...prev]);
      selectDraft(created, "assets");
      createForm.reset({
        channel: values.channel,
        caption: "",
        scheduledAt: "",
        campaignId: campaigns[0]?.id ?? "",
      });
      setShowCreateForm(false);
      setNotice(
        `Draf ${getChannelDisplayLabel(created.channel)} disimpan. Status klaim: ${getClaimStatusLabel(created.claimStatus)}.`,
      );
      router.refresh();
    } catch {
      setErrorMessage("Koneksi terputus saat membuat draf konten.");
    }
  }

  async function handleSaveDraft() {
    if (!activeDraft) {
      return;
    }
    setBusyAction("save");
    setErrorMessage(null);
    setNotice(null);
    try {
      const response = await fetch(`/api/content/${activeDraft.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channel: editorChannel,
          caption: editorCaption,
          scheduledAt: editorSchedule
            ? new Date(editorSchedule).toISOString()
            : null,
        }),
      });
      const data = (await response.json().catch(() => null)) as {
        error?: string;
        draft?: StudioDraftItem | null;
      } | null;

      if (!response.ok || !data?.draft) {
        setErrorMessage(data?.error ?? "Gagal menyimpan perubahan draf.");
        return;
      }

      replaceDraft(data.draft);
      setNotice(
        "Perubahan draf disimpan. Jalankan Cek Klaim bila ada angka baru.",
      );
      router.refresh();
    } catch {
      setErrorMessage("Koneksi terputus saat menyimpan draf.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleRunClaimCheck(draftId: string) {
    setBusyAction("check_claims");
    setErrorMessage(null);
    setNotice(null);
    try {
      const response = await fetch(`/api/content/${draftId}/check-claims`, {
        method: "POST",
      });
      const data = (await response.json().catch(() => null)) as {
        error?: string;
        draft?: StudioDraftItem | null;
      } | null;

      if (!response.ok || !data?.draft) {
        setErrorMessage(data?.error ?? "Gagal menjalankan Cek Klaim.");
        return;
      }

      replaceDraft(data.draft);
      setNotice(
        `Cek Klaim selesai: status "${getClaimStatusLabel(data.draft.claimStatus)}" (${data.draft.factLinks.length} tautan klaim).`,
      );
      router.refresh();
    } catch {
      setErrorMessage("Koneksi terputus saat memeriksa klaim.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleClaimAction(
    draftId: string,
    linkId: string,
    action: "sync_version" | "approve_manual",
  ) {
    setBusyAction(`${action}:${linkId}`);
    setErrorMessage(null);
    setNotice(null);
    try {
      const response = await fetch(`/api/content/${draftId}/claims/${linkId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = (await response.json().catch(() => null)) as {
        error?: string;
        draft?: StudioDraftItem | null;
      } | null;

      if (!response.ok || !data?.draft) {
        setErrorMessage(data?.error ?? "Gagal memperbarui status klaim.");
        return;
      }

      replaceDraft(data.draft);
      setNotice(
        data.draft.claimStatus === "bersumber"
          ? "Seluruh klaim kini bersumber. Kunci publikasi pada draf telah dibuka."
          : "Klaim diperbarui. Masih ada klaim lain yang perlu ditinjau.",
      );
      router.refresh();
    } catch {
      setErrorMessage("Koneksi terputus saat mengesahkan klaim.");
    } finally {
      setBusyAction(null);
    }
  }

  async function fetchMediaJob(draftId: string) {
    const response = await fetch(`/api/content/${draftId}/media-job`, {
      cache: "no-store",
    });
    const data = (await response.json().catch(() => null)) as {
      job?: {
        jobId: string;
        status: string;
        progress: number;
        message: string;
        mediaUrl?: string | null;
      } | null;
    } | null;

    if (!response.ok || !data?.job) return null;
    setMediaJobProgress(data.job);
    return data.job;
  }

  async function handlePollMediaJob(draftId: string) {
    setBusyAction("media_poll");
    try {
      const job = await fetchMediaJob(draftId);
      if (job?.status === "completed") router.refresh();
    } finally {
      setBusyAction(null);
    }
  }

  async function waitForMediaJob(draft: StudioDraftItem) {
    for (let attempt = 0; attempt < 20; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 2000));
      const job = await fetchMediaJob(draft.id);
      if (!job) return;
      if (job.status === "failed") {
        setMediaError(true);
        setErrorMessage(job.message || "Gagal membuat aset gambar.");
        return;
      }
      if (job.status === "completed") {
        replaceDraft({ ...draft, mediaUrl: job.mediaUrl ?? draft.mediaUrl });
        setNotice(job.message);
        router.refresh();
        return;
      }
    }
  }

  async function handleGenerateVariations() {
    if (!activeDraft) {
      return;
    }
    setBusyAction("variations");
    setErrorMessage(null);
    setNotice(null);
    try {
      const response = await fetch(
        `/api/content/${activeDraft.id}/variations`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
        },
      );
      const data = (await response.json().catch(() => null)) as {
        error?: string;
        variations?: Array<{
          angle: string;
          caption: string;
          citedFactIds: string[];
        }>;
        mode?: string;
      } | null;

      if (!response.ok || !data?.variations) {
        setErrorMessage(data?.error ?? "Gagal membuat variasi caption.");
        return;
      }

      setCaptionVariations(data.variations);
      setVariationMode(data.mode ?? null);
      setNotice(
        data.mode === "agent_gemini"
          ? "3 variasi caption berbasis fakta Brand Hub selesai dibuat oleh Gemini AI."
          : "3 variasi caption dibuat dengan mode fallback deterministik.",
      );
      router.refresh();
    } catch {
      setErrorMessage("Koneksi terputus saat membuat variasi caption.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleQueueMediaJob() {
    if (!activeDraft) {
      return;
    }
    const promptUsed = mediaBrief.trim() || lastMediaPrompt;
    setLastMediaPrompt(promptUsed);
    setMediaError(false);
    setBusyAction("media_job");
    setErrorMessage(null);
    setNotice(null);
    try {
      const response = await fetch(`/api/content/${activeDraft.id}/media-job`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brief: promptUsed }),
      });
      const data = (await response.json().catch(() => null)) as {
        error?: string;
        jobId?: string;
        job?: {
          jobId: string;
          status: string;
          progress: number;
          mode?: string;
          message: string;
          mediaUrl?: string | null;
        };
        draft?: StudioDraftItem | null;
      } | null;

      if (!response.ok || !data?.draft) {
        setMediaError(true);
        setErrorMessage(data?.error ?? "Gagal membuat aset gambar.");
        return;
      }

      replaceDraft(data.draft);
      setMediaBrief("");
      if (data.job) {
        setMediaJobProgress(data.job);
      }
      setNotice(data.job?.message ?? `Job gambar ${data.jobId} berjalan.`);
      await waitForMediaJob(data.draft);
    } catch {
      setMediaError(true);
      setErrorMessage("Koneksi terputus saat membuat aset gambar.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleSubmitApproval() {
    if (!activeDraft) {
      return;
    }
    setBusyAction("submit_approval");
    setErrorMessage(null);
    setNotice(null);
    try {
      const response = await fetch(
        `/api/content/${activeDraft.id}/submit-approval`,
        {
          method: "POST",
        },
      );
      const data = (await response.json().catch(() => null)) as {
        error?: string;
        draft?: StudioDraftItem | null;
      } | null;

      if (!response.ok || !data?.draft) {
        setErrorMessage(
          data?.error ?? "Gagal mengajukan draf ke Panel Persetujuan.",
        );
        return;
      }

      replaceDraft(data.draft);
      setNotice(
        "Draf berhasil diajukan ke Panel Persetujuan untuk ditinjau sebelum terbit.",
      );
      router.refresh();
    } catch {
      setErrorMessage("Koneksi terputus saat mengajukan persetujuan.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) {
      return;
    }
    setDeleting(true);
    setErrorMessage(null);
    setNotice(null);
    try {
      const response = await fetch(`/api/content/${deleteTarget.id}`, {
        method: "DELETE",
      });
      if (!response.ok) {
        const data = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        setErrorMessage(data?.error ?? "Gagal menghapus draf konten.");
        return;
      }
      const remaining = drafts.filter((d) => d.id !== deleteTarget.id);
      setDrafts(remaining);
      if (selectedDraftId === deleteTarget.id) {
        if (remaining[0]) {
          selectDraft(remaining[0]);
        } else {
          setSelectedDraftId("");
        }
      }
      setDeleteTarget(null);
      setNotice("Draf konten dihapus.");
      router.refresh();
    } catch {
      setErrorMessage("Koneksi terputus saat menghapus draf.");
    } finally {
      setDeleting(false);
    }
  }

  if (!hasSession || !brandName) {
    return (
      <div className="mx-auto flex w-full max-w-3xl p-4 sm:p-6">
        <Card className="w-full">
          <CardHeader>
            <CardTitle>Content Studio Memerlukan Sesi Aktif</CardTitle>
            <CardDescription>
              Masuk dengan akun Anda atau mulai mode tamu untuk menyusun
              kalender konten, editor caption, dan pemeriksaan klaim berbasis
              Brand Hub.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 sm:flex-row">
            <GuestEntryButton className="min-h-11 sm:min-h-10" />
            <Button
              className="min-h-11 sm:min-h-10"
              nativeButton={false}
              render={<Link href="/login?next=/studio" />}
              variant="outline"
            >
              Masuk Akun
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const contentChannelItems = CONTENT_CHANNELS.map((ch) => ({
    value: ch.value,
    label: ch.label,
  }));
  const channelFilterItems = [
    { value: "all", label: "Semua kanal" },
    ...contentChannelItems,
  ];
  const statusFilterItems = [
    { value: "all", label: "Semua status" },
    { value: "on_hold", label: "Ditahan (on_hold)" },
    { value: "draft", label: "Draf" },
    { value: "ready", label: "Siap" },
    { value: "scheduled", label: "Terjadwal" },
    { value: "published", label: "Terbit" },
  ];

  const highlightedSegments = activeDraft
    ? highlightCaptionSegments(
        activeDraft.caption,
        activeDraft.factLinks.map((link) => ({
          id: link.id,
          claimText: link.claimText,
          status: link.status,
          factId: link.factId,
          factKey: link.factKey,
          factVersionUsed: link.factVersionUsed,
          currentVersion: link.currentVersion,
        })),
      )
    : [];

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 p-4 sm:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h2 className="text-xl font-semibold tracking-tight">
            Content Studio ({brandName})
          </h2>
          <p className="text-muted-foreground text-sm">
            {drafts.length} draf konten tersimpan · {onHoldCount} ditahan
            (on_hold) · {flaggedClaimCount} perlu Cek Klaim terhadap{" "}
            {factsCount} fakta Brand Hub.
          </p>
        </div>

        <Button
          className="min-h-11 shrink-0 sm:min-h-9"
          onClick={() => setShowCreateForm((prev) => !prev)}
          size="sm"
          type="button"
        >
          <HugeiconsIcon aria-hidden="true" icon={Add01Icon} />
          <span>{showCreateForm ? "Tutup Form" : "Buat Draf Baru"}</span>
        </Button>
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

      {showCreateForm ? (
        <Card>
          <CardHeader>
            <CardTitle>Buat Draf Konten Baru</CardTitle>
            <CardDescription>
              Setiap angka harga, persentase, atau durasi di caption otomatis
              diperiksa terhadap fakta Brand Hub.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              className="space-y-4"
              noValidate
              onSubmit={createForm.handleSubmit(handleCreateDraft)}
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="new-draft-channel">Kanal publikasi</Label>
                  <Controller
                    control={createForm.control}
                    name="channel"
                    render={({ field }) => (
                      <Select
                        items={contentChannelItems}
                        onValueChange={(value) => {
                          if (value !== null) {
                            field.onChange(value);
                          }
                        }}
                        value={field.value}
                      >
                        <SelectTrigger id="new-draft-channel" size="sm">
                          <SelectValue placeholder="Pilih kanal" />
                        </SelectTrigger>
                        <SelectContent>
                          {CONTENT_CHANNELS.map((ch) => (
                            <SelectItem key={ch.value} value={ch.value}>
                              {ch.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="new-draft-schedule">
                    Jadwal tayang (opsional)
                  </Label>
                  <Input
                    className="h-11 md:h-9"
                    id="new-draft-schedule"
                    type="datetime-local"
                    {...createForm.register("scheduledAt")}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="new-draft-caption">Isi caption</Label>
                <Textarea
                  aria-invalid={Boolean(createForm.formState.errors.caption)}
                  className="min-h-28"
                  id="new-draft-caption"
                  placeholder="Contoh: Biaya pengiriman pallet rute Jawa mulai Rp 4.200/kg minimal 250 kg dengan SLA 24 sampai 48 jam kerja."
                  {...createForm.register("caption")}
                />
                {createForm.formState.errors.caption ? (
                  <p className="text-destructive text-xs">
                    {createForm.formState.errors.caption.message}
                  </p>
                ) : null}
              </div>

              <div className="flex justify-end gap-2">
                <Button
                  className="min-h-11 sm:min-h-9"
                  onClick={() => setShowCreateForm(false)}
                  size="sm"
                  type="button"
                  variant="ghost"
                >
                  Batal
                </Button>
                <Button
                  className="min-h-11 sm:min-h-9"
                  disabled={createForm.formState.isSubmitting}
                  size="sm"
                  type="submit"
                >
                  {createForm.formState.isSubmitting
                    ? "Menyimpan & Cek Klaim..."
                    : "Simpan & Periksa Klaim"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      <Tabs
        onValueChange={(value) => setActiveTab(value as StudioTabKey)}
        value={activeTab}
      >
        <TabsList>
          <TabsTrigger value="calendar">
            Kalender Konten ({drafts.length})
          </TabsTrigger>
          <TabsTrigger value="assets">Caption & Gambar</TabsTrigger>
          <TabsTrigger value="claims">
            Cek Klaim
            {flaggedClaimCount > 0 ? ` (${flaggedClaimCount})` : ""}
          </TabsTrigger>
        </TabsList>

        {/* Tab 1: Kalender Konten */}
        <TabsContent className="mt-4 space-y-5" value="calendar">
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="sm:w-48">
              <Label className="sr-only" htmlFor="studio-channel-filter">
                Filter kanal
              </Label>
              <Select
                items={channelFilterItems}
                onValueChange={(value) => {
                  if (value !== null) {
                    setChannelFilter(value);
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
                    setStatusFilter(value);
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
                  onClick={() => setShowCreateForm(true)}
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
                  onClick={() => {
                    setChannelFilter("all");
                    setStatusFilter("all");
                  }}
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
                                onClick={() => selectDraft(draft, "assets")}
                                size="sm"
                                type="button"
                                variant="outline"
                              >
                                Buka Editor
                              </Button>
                              <Button
                                className="min-h-11 sm:min-h-8"
                                onClick={() => selectDraft(draft, "claims")}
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
        </TabsContent>

        {/* Tab 2: Caption & Gambar */}
        <TabsContent className="mt-4" value="assets">
          {!activeDraft ? (
            <Card>
              <CardHeader>
                <CardTitle>Pilih atau Buat Draf</CardTitle>
                <CardDescription>
                  Tambahkan draf konten terlebih dahulu untuk mulai menyunting
                  caption dan mengantrekan aset gambar.
                </CardDescription>
              </CardHeader>
            </Card>
          ) : (
            <div className="grid gap-5 lg:grid-cols-[310px_1fr]">
              <Card className="flex flex-col py-0 lg:h-[640px]">
                <div className="px-4 pt-4 pb-3">
                  <h3 className="text-sm font-semibold">Daftar Draf</h3>
                </div>
                <ScrollArea className="min-h-0 flex-1 px-3 pb-3">
                  <div className="space-y-2 pr-1">
                    {drafts.map((draft) => {
                      const selected = activeDraft.id === draft.id;
                      return (
                        <button
                          aria-current={selected ? "true" : undefined}
                          className={cn(
                            "focus-visible:ring-ring flex w-full cursor-pointer flex-col gap-1.5 rounded-xl border p-3 text-left transition-colors outline-none focus-visible:ring-2",
                            selected
                              ? "border-foreground bg-background ring-1 ring-foreground/80"
                              : "border-border bg-card hover:bg-muted/35",
                          )}
                          key={draft.id}
                          onClick={() => selectDraft(draft)}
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
                          <p className="text-muted-foreground line-clamp-2 text-xs leading-relaxed">
                            {draft.caption}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </ScrollArea>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <CardTitle>Editor Caption & Aset Visual</CardTitle>
                      <Badge
                        variant={
                          activeDraft.status === "on_hold"
                            ? "destructive"
                            : "outline"
                        }
                      >
                        {getDraftStatusLabel(activeDraft.status)}
                      </Badge>
                    </div>
                    <CardDescription>
                      Perubahan caption perlu diperiksa ulang dengan Cek Klaim
                      sebelum diajukan ke persetujuan terbit.
                    </CardDescription>
                  </div>

                  <Button
                    aria-label="Hapus draf konten ini"
                    className="min-h-11 min-w-11 shrink-0 sm:min-h-8 sm:min-w-8"
                    onClick={() => setDeleteTarget(activeDraft)}
                    size="icon-sm"
                    type="button"
                    variant="ghost"
                  >
                    <HugeiconsIcon aria-hidden="true" icon={Delete02Icon} />
                  </Button>
                </CardHeader>

                <CardContent className="space-y-5">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="editor-channel">Kanal</Label>
                      <Select
                        items={contentChannelItems}
                        onValueChange={(value) => {
                          if (value !== null) {
                            setEditorChannel(value as ContentChannelValue);
                          }
                        }}
                        value={editorChannel}
                      >
                        <SelectTrigger id="editor-channel" size="sm">
                          <SelectValue placeholder="Pilih kanal" />
                        </SelectTrigger>
                        <SelectContent>
                          {CONTENT_CHANNELS.map((ch) => (
                            <SelectItem key={ch.value} value={ch.value}>
                              {ch.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="editor-schedule">
                        Jadwal tayang (opsional)
                      </Label>
                      <Input
                        className="h-11 md:h-9"
                        id="editor-schedule"
                        onChange={(event) =>
                          setEditorSchedule(event.target.value)
                        }
                        type="datetime-local"
                        value={editorSchedule}
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="editor-caption">Caption konten</Label>
                    <Textarea
                      className="min-h-36"
                      id="editor-caption"
                      onChange={(event) => setEditorCaption(event.target.value)}
                      value={editorCaption}
                    />
                    <div className="text-muted-foreground flex items-center justify-between text-xs">
                      <span>
                        {editorCaption.length} /{" "}
                        {Math.min(
                          2200,
                          CHANNEL_CHARACTER_LIMITS[editorChannel] ?? 2200,
                        )}{" "}
                        karakter
                      </span>
                      <span className="font-mono">
                        Status klaim: {activeDraft.claimStatus}
                      </span>
                    </div>
                  </div>

                  <AgentThinkingSwitch
                    active={
                      busyAction === "check_claims" ||
                      busyAction === "variations"
                    }
                    steps={
                      busyAction === "variations"
                        ? VARIATION_STEPS
                        : CLAIM_CHECK_STEPS
                    }
                    title={
                      busyAction === "variations"
                        ? "Menyusun 3 variasi caption"
                        : "Cek Klaim sedang memeriksa caption"
                    }
                  >
                    <div className="flex flex-wrap gap-2">
                      <Button
                        className="min-h-11 sm:min-h-9"
                        disabled={busyAction !== null}
                        onClick={handleSaveDraft}
                        size="sm"
                        type="button"
                      >
                        {busyAction === "save"
                          ? "Menyimpan..."
                          : "Simpan Perubahan"}
                      </Button>
                      <Button
                        className="min-h-11 sm:min-h-9"
                        disabled={busyAction !== null}
                        onClick={() => handleRunClaimCheck(activeDraft.id)}
                        size="sm"
                        type="button"
                        variant="outline"
                      >
                        Jalankan Cek Klaim
                      </Button>
                      <Button
                        className="min-h-11 sm:min-h-9"
                        disabled={busyAction !== null}
                        onClick={() => void handleGenerateVariations()}
                        size="sm"
                        type="button"
                        variant="outline"
                      >
                        Buat 3 Variasi Caption
                      </Button>
                    </div>
                  </AgentThinkingSwitch>

                  {captionVariations.length > 0 ? (
                    <div className="border-border bg-muted/20 space-y-2.5 rounded-xl border p-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs font-semibold">
                          Variasi Caption Berbasis Brand Hub
                        </p>
                        <Badge variant="outline">
                          {variationMode === "agent_gemini"
                            ? "Gemini AI"
                            : "Mode Fallback"}
                        </Badge>
                      </div>
                      <div className="grid gap-2.5">
                        {captionVariations.map((item, index) => (
                          <div
                            className="border-border bg-background space-y-2 rounded-lg border p-3"
                            key={`var-${index}`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-xs font-medium">
                                {item.angle}
                              </span>
                              <Button
                                className="min-h-9 sm:min-h-7"
                                onClick={() => {
                                  setEditorCaption(item.caption);
                                  setNotice(
                                    "Variasi diterapkan ke editor. Simpan dan jalankan Cek Klaim sebelum mengajukan terbit.",
                                  );
                                }}
                                size="sm"
                                type="button"
                                variant="secondary"
                              >
                                Pakai di Editor
                              </Button>
                            </div>
                            <p className="text-muted-foreground text-xs leading-relaxed">
                              {item.caption}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  <DraftReviewPanel
                    caption={editorCaption}
                    channel={editorChannel}
                    key={activeDraft.id}
                    onApply={setEditorCaption}
                  />

                  <Separator />

                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="text-sm font-semibold">
                        Aset Visual Generatif
                      </h4>
                      <div className="flex items-center gap-2">
                        {activeDraft.mediaJobId ? (
                          <Button
                            className="min-h-9 sm:min-h-7"
                            disabled={busyAction !== null}
                            onClick={() =>
                              void handlePollMediaJob(activeDraft.id)
                            }
                            size="sm"
                            type="button"
                            variant="ghost"
                          >
                            {busyAction === "media_poll"
                              ? "Memeriksa..."
                              : "Periksa Status"}
                          </Button>
                        ) : null}
                        <Badge variant="outline">
                          {activeDraft.mediaJobId
                            ? `${mediaJobProgress?.jobId === activeDraft.mediaJobId ? `${mediaJobProgress.status} (${mediaJobProgress.progress}%)` : activeDraft.mediaUrl ? "completed" : "queued"} · ${activeDraft.mediaJobId}`
                            : "Belum ada aset gambar"}
                        </Badge>
                      </div>
                    </div>

                    {busyAction === "media_job" ||
                    mediaError ||
                    activeDraft.mediaUrl ||
                    activeDraft.mediaJobId ? (
                      <div className="max-w-md space-y-2">
                        {(() => {
                          const currentJob =
                            mediaJobProgress?.jobId === activeDraft.mediaJobId
                              ? mediaJobProgress
                              : null;
                          const imageStatus: ImageGenerationStatus = mediaError
                            ? "error"
                            : busyAction === "media_job"
                              ? currentJob?.status === "queued"
                                ? "queued"
                                : (currentJob?.progress ?? 0) >= 80
                                  ? "refining"
                                  : "generating"
                              : activeDraft.mediaUrl
                                ? "complete"
                                : currentJob?.status === "failed"
                                  ? "error"
                                  : "generating";

                          return (
                            <ImageGeneration
                              aspectRatio="16 / 9"
                              onRetry={() => void handleQueueMediaJob()}
                              prompt={
                                lastMediaPrompt ||
                                activeDraft.caption.slice(0, 72)
                              }
                              resolution="16:9"
                              size="fluid"
                              status={imageStatus}
                              statusText={
                                imageStatus === "complete"
                                  ? activeDraft.mediaUrl?.startsWith(
                                      "data:image/svg+xml",
                                    )
                                    ? "Pratinjau Simulasi Siap"
                                    : "Gambar Gemini Siap"
                                  : currentJob?.message
                              }
                            >
                              {activeDraft.mediaUrl ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  alt={`Pratinjau visual untuk draf ${getChannelDisplayLabel(activeDraft.channel)}`}
                                  height={360}
                                  src={activeDraft.mediaUrl}
                                  width={640}
                                />
                              ) : null}
                            </ImageGeneration>
                          );
                        })()}
                      </div>
                    ) : (
                      <div className="border-border bg-muted/30 flex aspect-video max-w-md flex-col items-center justify-center gap-2 rounded-xl border border-dashed p-4 text-center">
                        <HugeiconsIcon
                          aria-hidden="true"
                          className="text-muted-foreground size-6"
                          icon={Image01Icon}
                        />
                        <p className="text-xs font-medium">
                          Belum ada aset gambar untuk draf ini
                        </p>
                        <p className="text-muted-foreground max-w-xs text-[11px] leading-relaxed">
                          Tulis arahan visual singkat di bawah lalu klik Buat
                          Aset Gambar untuk memanggil model gambar Gemini dengan
                          status tersimpan di Upstash Redis.
                        </p>
                      </div>
                    )}

                    <AnimatePresence initial={false} mode="wait">
                      {busyAction === "media_job" ? null : (
                        <motion.div
                          animate={{ opacity: 1, y: 0 }}
                          className="flex flex-col gap-2 sm:flex-row"
                          exit={{ opacity: 0, y: -6 }}
                          initial={{ opacity: 0, y: 8 }}
                          key="media-prompt-input"
                          transition={{ duration: 0.22, ease: EASE_OUT }}
                        >
                          <Input
                            className="h-11 flex-1 md:h-9"
                            onChange={(event) =>
                              setMediaBrief(event.target.value)
                            }
                            placeholder="Arahan visual singkat (mis. suasana gudang pallet modern)..."
                            value={mediaBrief}
                          />
                          <Button
                            className="min-h-11 shrink-0 sm:min-h-9"
                            disabled={busyAction !== null}
                            onClick={handleQueueMediaJob}
                            size="sm"
                            type="button"
                            variant="outline"
                          >
                            Buat Aset Gambar
                          </Button>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>

                  <Separator />
                  <VideoPanel
                    draftId={activeDraft.id}
                    key={`video-${activeDraft.id}`}
                  />

                  <Separator />

                  {/* Server-side Claim Lock action bar */}
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="space-y-0.5 text-xs">
                      {activeDraft.claimStatus !== "bersumber" ? (
                        <p className="text-destructive font-medium">
                          Tombol pengajuan terbit dikunci karena masih ada klaim
                          berstatus &ldquo;
                          {getClaimStatusLabel(activeDraft.claimStatus)}&rdquo;.
                        </p>
                      ) : automationPaused ? (
                        <p className="text-destructive font-medium">
                          Tombol Krisis aktif. Penjadwalan unggah ditahan.
                        </p>
                      ) : (
                        <p className="text-muted-foreground">
                          Seluruh klaim terverifikasi bersumber dan siap
                          diajukan ke persetujuan manusia.
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {activeDraft.claimStatus !== "bersumber" ? (
                        <Button
                          className="min-h-11 sm:min-h-9"
                          onClick={() => setActiveTab("claims")}
                          size="sm"
                          type="button"
                          variant="outline"
                        >
                          Perbaiki di Cek Klaim
                        </Button>
                      ) : null}

                      <Button
                        className="min-h-11 sm:min-h-9"
                        disabled={
                          busyAction !== null ||
                          activeDraft.claimStatus !== "bersumber" ||
                          automationPaused
                        }
                        onClick={handleSubmitApproval}
                        size="sm"
                        type="button"
                      >
                        {busyAction === "submit_approval"
                          ? "Mengajukan..."
                          : activeDraft.pendingApprovalId
                            ? "Ajukan Ulang Persetujuan"
                            : "Ajukan Persetujuan Terbit"}
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          )}
        </TabsContent>

        {/* Tab 3: Cek Klaim */}
        <TabsContent className="mt-4 space-y-5" value="claims">
          {!activeDraft ? (
            <Card>
              <CardHeader>
                <CardTitle>Belum Ada Draf untuk Diperiksa</CardTitle>
                <CardDescription>
                  Buat draf konten terlebih dahulu untuk menguji verifikasi
                  klaim terhadap Brand Hub.
                </CardDescription>
              </CardHeader>
            </Card>
          ) : (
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
                          onClick={() => selectDraft(draft)}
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
                      Setiap frasa klaim yang ditandai dirujuk ke versi fakta di
                      Brand Hub. Mengubah fakta di Brand Hub otomatis menandai
                      tautan lama sebagai kedaluwarsa.
                    </CardDescription>
                  </div>

                  <AgentThinkingSwitch
                    active={busyAction === "check_claims"}
                    className="max-w-xs"
                    steps={CLAIM_CHECK_STEPS}
                    title="Cek Klaim sedang memeriksa"
                  >
                    <Button
                      className="min-h-11 shrink-0 sm:min-h-9"
                      disabled={busyAction !== null}
                      onClick={() => handleRunClaimCheck(activeDraft.id)}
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
                      Pratinjau Caption (
                      {getChannelDisplayLabel(activeDraft.channel)})
                    </p>
                    <p className="text-sm leading-relaxed whitespace-pre-wrap">
                      {highlightedSegments.map((segment, idx) =>
                        segment.link ? (
                          <mark
                            className={getInlineHighlightClass(
                              segment.link.status,
                            )}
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
                        &ldquo;Pindai Ulang Klaim&rdquo; untuk memeriksa angka
                        dan klaim layanan di dalam caption.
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
                                        link.currentVersion !==
                                        link.factVersionUsed
                                          ? ` -> terbaru v${link.currentVersion}`
                                          : ""
                                      }`
                                    : link.factKey.replaceAll("_", " ")}
                                </span>
                              </div>

                              <p className="text-muted-foreground text-xs leading-relaxed">
                                Fakta resmi Brand Hub ({link.factCategory}):{" "}
                                <span className="text-foreground">
                                  {link.factValue}
                                </span>
                              </p>

                              {link.status !== "bersumber" ? (
                                <div className="flex flex-wrap gap-2 pt-1">
                                  {isOutdated && link.factId ? (
                                    <Button
                                      className="min-h-11 sm:min-h-8"
                                      disabled={busyAction !== null}
                                      onClick={() =>
                                        handleClaimAction(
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
                                      handleClaimAction(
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
          )}
        </TabsContent>
      </Tabs>

      <AlertDialog
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            setDeleteTarget(null);
          }
        }}
        open={Boolean(deleteTarget)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus draf konten ini?</AlertDialogTitle>
            <AlertDialogDescription>
              Draf beserta seluruh tautan klaimnya akan dihapus dari Content
              Studio.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Batal</AlertDialogCancel>
            <AlertDialogAction
              disabled={deleting}
              onClick={handleConfirmDelete}
              type="button"
              variant="destructive"
            >
              {deleting ? "Menghapus..." : "Hapus Draf"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
