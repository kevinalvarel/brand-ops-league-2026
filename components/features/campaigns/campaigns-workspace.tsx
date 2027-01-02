"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  Alert02Icon,
  CheckmarkCircle02Icon,
  Delete02Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";

import { AgentThinkingSwitch } from "@/components/ui/agent-thinking-switch";
import { GuestEntryButton } from "@/components/ui/guest-entry-button";
import { type ThinkingStep } from "@/components/ui/thinking-step";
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
import type {
  CampaignItem,
  ConnectedOAuthChannel,
} from "@/lib/campaigns/queries";
import { cn } from "@/lib/utils";
import {
  campaignBriefSchema,
  type CampaignBriefInput,
  getCampaignStatusLabel,
} from "@/lib/validations/campaigns";
import {
  getChannelLabel,
  PRIMARY_CHANNELS,
  type PrimaryChannelValue,
} from "@/lib/validations/onboarding";

export type CampaignsTabKey = "brief" | "plan";

const CAMPAIGN_PLAN_STEPS: ThinkingStep[] = [
  {
    label: "Membaca fakta Brand Hub",
    detail: "Mengambil tarif, layanan, SLA, dan gaya bahasa brand",
    ms: 1100,
  },
  {
    label: "Menyusun strategi kampanye di Gemini",
    detail: "Memecah tujuan menjadi sub-tugas dan outline per kanal",
    ms: 2800,
  },
  {
    label: "Memvalidasi rujukan fakta & guardrail",
    detail: "Menyiapkan persetujuan manusia sebelum eksekusi",
    ms: 1200,
  },
];

function getCampaignBadgeVariant(status: string) {
  if (status === "active") {
    return "secondary" as const;
  }
  if (status === "rejected") {
    return "destructive" as const;
  }
  return "outline" as const;
}

export function CampaignsWorkspace({
  hasSession,
  brandName,
  defaultIndustry,
  defaultChannels,
  connectedOAuthChannels = [],
  automationPaused,
  factsCount,
  initialCampaigns,
  initialTab = "brief",
}: {
  hasSession: boolean;
  brandName: string | null;
  defaultIndustry: string;
  defaultChannels: string[];
  connectedOAuthChannels?: ConnectedOAuthChannel[];
  automationPaused: boolean;
  factsCount: number;
  initialCampaigns: CampaignItem[];
  initialTab?: CampaignsTabKey;
}) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<CampaignsTabKey>(initialTab);
  const [campaigns, setCampaigns] = useState<CampaignItem[]>(initialCampaigns);
  const [selectedId, setSelectedId] = useState<string>(
    initialCampaigns[0]?.id ?? ""
  );
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CampaignItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [notice, setNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const supportedValues: readonly string[] = PRIMARY_CHANNELS.map((c) => c.value);
  const safeChannels = defaultChannels.filter((c): c is PrimaryChannelValue =>
    supportedValues.includes(c)
  );

  const briefForm = useForm<CampaignBriefInput>({
    resolver: zodResolver(campaignBriefSchema),
    mode: "onTouched",
    defaultValues: {
      prompt: "",
      durationDays: "14",
      targetIndustry: defaultIndustry,
      channels: safeChannels.length > 0 ? safeChannels : ["linkedin", "whatsapp"],
    },
  });

  const activeCampaign =
    campaigns.find((item) => item.id === selectedId) ?? campaigns[0] ?? null;

  async function handleCreateCampaign(values: CampaignBriefInput) {
    setErrorMessage(null);
    setNotice(null);
    try {
      const response = await fetch("/api/campaigns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const data = (await response.json().catch(() => null)) as {
        error?: string;
        campaign?: CampaignItem | null;
      } | null;

      if (!response.ok || !data?.campaign) {
        setErrorMessage(data?.error ?? "Gagal menyusun rencana kampanye.");
        return;
      }

      const created = data.campaign;
      setCampaigns((prev) => [created, ...prev]);
      setSelectedId(created.id);
      setActiveTab("plan");
      briefForm.reset({
        ...values,
        prompt: "",
      });
      setNotice(
        "Rencana kampanye berhasil dibuat dan menunggu persetujuan sebelum dieksekusi."
      );
      router.refresh();
    } catch {
      setErrorMessage("Koneksi terputus saat menyusun rencana kampanye.");
    }
  }

  async function runCampaignAction(
    campaign: CampaignItem,
    action: "approve" | "reject" | "complete" | "create_drafts",
    successText: string
  ) {
    setBusyAction(action);
    setErrorMessage(null);
    setNotice(null);
    try {
      const response = await fetch(`/api/campaigns/${campaign.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          approvalId: campaign.pendingApprovalId ?? undefined,
        }),
      });
      const data = (await response.json().catch(() => null)) as {
        error?: string;
        campaign?: CampaignItem | null;
        createdDraftCount?: number;
      } | null;

      if (!response.ok || !data?.campaign) {
        setErrorMessage(data?.error ?? "Gagal memproses aksi kampanye.");
        return;
      }

      const updated = data.campaign;
      setCampaigns((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item))
      );
      setNotice(
        action === "create_drafts" && data.createdDraftCount
          ? `${data.createdDraftCount} draf konten dibuat di Content Studio.`
          : successText
      );
      router.refresh();
    } catch {
      setErrorMessage("Koneksi terputus saat memperbarui kampanye.");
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
      const response = await fetch(`/api/campaigns/${deleteTarget.id}`, {
        method: "DELETE",
      });
      if (!response.ok) {
        const data = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        setErrorMessage(data?.error ?? "Gagal menghapus kampanye.");
        return;
      }
      const remaining = campaigns.filter((c) => c.id !== deleteTarget.id);
      setCampaigns(remaining);
      if (selectedId === deleteTarget.id) {
        setSelectedId(remaining[0]?.id ?? "");
      }
      setDeleteTarget(null);
      setNotice("Rencana kampanye dihapus.");
      router.refresh();
    } catch {
      setErrorMessage("Koneksi terputus saat menghapus kampanye.");
    } finally {
      setDeleting(false);
    }
  }

  if (!hasSession || !brandName) {
    return (
      <div className="mx-auto flex w-full max-w-3xl p-4 sm:p-6">
        <Card className="w-full">
          <CardHeader>
            <CardTitle>Kampanye Memerlukan Sesi Aktif</CardTitle>
            <CardDescription>
              Masuk dengan akun Anda atau mulai mode tamu untuk menyusun
              instruksi dan rencana sub-tugas kampanye B2B.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 sm:flex-row">
            <GuestEntryButton className="min-h-11 sm:min-h-10" />
            <Button
              className="min-h-11 sm:min-h-10"
              nativeButton={false}
              render={<Link href="/login?next=/campaigns" />}
              variant="outline"
            >
              Masuk Akun
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const durationItems = [
    { value: "7", label: "7 hari (1 minggu)" },
    { value: "14", label: "14 hari (2 minggu)" },
    { value: "30", label: "30 hari (1 bulan)" },
  ];

  return (
    <div className="mx-auto flex w-full max-w-[1680px] flex-col gap-5 px-4 py-5 sm:px-6 lg:px-7">
      <div className="space-y-1">
        <h2 className="text-xl font-semibold tracking-tight">
          Rencana Promosi
        </h2>
        <p className="text-muted-foreground text-sm">
          Susun tujuan kampanye dan pecah menjadi sub-tugas konten serta prospek
          berdasarkan {factsCount} fakta Brand Hub. Setiap rencana menunggu
          persetujuan manusia sebelum dijalankan.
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
        onValueChange={(val) => setActiveTab(val as CampaignsTabKey)}
        value={activeTab}
      >
        <TabsList>
          <TabsTrigger value="brief">Instruksi Kampanye</TabsTrigger>
          <TabsTrigger value="plan">
            Rencana Sub-tugas ({campaigns.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent className="mt-4" value="brief">
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle>Buat Rencana Kampanye Baru</CardTitle>
                <Badge variant="outline">Gemini AI + Brand Hub</Badge>
              </div>
              <CardDescription>
                Agen menyusun sub-tugas dan kerangka konten per kanal berdasarkan
                fakta Brand Hub Anda, lalu menunggu persetujuan sebelum
                eksekusi.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <AgentThinkingSwitch
                active={briefForm.formState.isSubmitting}
                steps={CAMPAIGN_PLAN_STEPS}
                title="Agen sedang menyusun rencana kampanye"
              >
                <form
                  className="space-y-5"
                  noValidate
                  onSubmit={briefForm.handleSubmit(handleCreateCampaign)}
                >
                <div className="grid gap-6 lg:grid-cols-12">
                  <div className="space-y-5 lg:col-span-7">
                    <div className="space-y-1.5">
                      <Label htmlFor="camp-prompt">Instruksi atau tujuan kampanye</Label>
                      <Textarea
                        aria-invalid={Boolean(briefForm.formState.errors.prompt)}
                        className="min-h-36"
                        id="camp-prompt"
                        placeholder="Contoh: Cari distributor FMCG skala menengah di Pulau Jawa dan siapkan kampanye efisiensi pengiriman kargo 2 minggu."
                        {...briefForm.register("prompt")}
                      />
                      {briefForm.formState.errors.prompt ? (
                        <p className="text-destructive text-xs">
                          {briefForm.formState.errors.prompt.message}
                        </p>
                      ) : null}
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="camp-industry">Target industri / segmen</Label>
                        <Input
                          aria-invalid={Boolean(
                            briefForm.formState.errors.targetIndustry
                          )}
                          className="h-11 md:h-9"
                          id="camp-industry"
                          placeholder="Contoh: Distributor FMCG B2B"
                          {...briefForm.register("targetIndustry")}
                        />
                        {briefForm.formState.errors.targetIndustry ? (
                          <p className="text-destructive text-xs">
                            {briefForm.formState.errors.targetIndustry.message}
                          </p>
                        ) : null}
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="camp-duration">Durasi kampanye</Label>
                        <Controller
                          control={briefForm.control}
                          name="durationDays"
                          render={({ field }) => (
                            <Select
                              items={durationItems}
                              onValueChange={(value) => {
                                if (value !== null) {
                                  field.onChange(value);
                                }
                              }}
                              value={field.value}
                            >
                              <SelectTrigger id="camp-duration" size="sm">
                                <SelectValue placeholder="Pilih durasi" />
                              </SelectTrigger>
                              <SelectContent>
                                {durationItems.map((item) => (
                                  <SelectItem key={item.value} value={item.value}>
                                    {item.label}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          )}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="lg:col-span-5">
                <Controller
                  control={briefForm.control}
                  name="channels"
                  render={({ field }) => (
                    <fieldset className="space-y-2.5">
                      <legend className="text-sm font-medium">
                        Kanal distribusi kampanye
                      </legend>
                      <div className="grid gap-2.5 sm:grid-cols-2">
                        {PRIMARY_CHANNELS.map((ch) => {
                          const checked = field.value.includes(ch.value);
                          const matches = connectedOAuthChannels.filter((c) =>
                            (ch.oauthProviders as readonly string[]).includes(
                              c.provider
                            )
                          );
                          const activeReal = matches.some((c) => !c.simulated);
                          const activeSim =
                            !activeReal && matches.some((c) => c.simulated);
                          const oauthStatus = activeReal
                            ? "Tersambung"
                            : activeSim
                              ? "Simulasi"
                              : "Belum OAuth";

                          return (
                            <label
                              className={cn(
                                "border-border flex min-h-11 cursor-pointer items-start gap-2.5 rounded-lg border p-3 text-sm transition-colors",
                                checked && "border-primary bg-muted/50"
                              )}
                              htmlFor={`camp-ch-${ch.value}`}
                              key={ch.value}
                            >
                              <input
                                checked={checked}
                                className="accent-primary mt-0.5 size-4 shrink-0"
                                id={`camp-ch-${ch.value}`}
                                onChange={(event) => {
                                  if (event.target.checked) {
                                    field.onChange([...field.value, ch.value]);
                                  } else {
                                    field.onChange(
                                      field.value.filter(
                                        (item) => item !== ch.value
                                      )
                                    );
                                  }
                                }}
                                type="checkbox"
                              />
                              <span className="min-w-0 flex-1 space-y-1">
                                <span className="flex flex-wrap items-center justify-between gap-1.5">
                                  <span className="font-medium leading-tight">
                                    {ch.label}
                                  </span>
                                  <Badge
                                    variant={
                                      activeReal || activeSim
                                        ? "secondary"
                                        : "outline"
                                    }
                                  >
                                    {oauthStatus}
                                  </Badge>
                                </span>
                                <span className="text-muted-foreground block text-xs leading-snug">
                                  {ch.oauthLabel}
                                </span>
                              </span>
                            </label>
                          );
                        })}
                      </div>
                      <p className="text-muted-foreground text-xs">
                        Daftar kanal diselaraskan dengan integrasi OAuth utama.{" "}
                        <Link
                          className="text-foreground underline underline-offset-4"
                          href="/settings"
                        >
                          Kelola token OAuth di Pengaturan
                        </Link>
                        .
                      </p>
                      {briefForm.formState.errors.channels ? (
                        <p className="text-destructive text-xs">
                          {briefForm.formState.errors.channels.message}
                        </p>
                      ) : null}
                    </fieldset>
                  )}
                />
                  </div>
                </div>

                  <div className="flex justify-end pt-2">
                    <Button
                      className="min-h-11 w-full sm:min-h-9 sm:w-auto"
                      disabled={briefForm.formState.isSubmitting}
                      size="sm"
                      type="submit"
                    >
                      Buat Rencana Sub-tugas
                    </Button>
                  </div>
                </form>
              </AgentThinkingSwitch>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent className="mt-4" value="plan">
          {campaigns.length === 0 ? (
            <Card>
              <CardHeader>
                <CardTitle>Belum Ada Rencana Kampanye</CardTitle>
                <CardDescription>
                  Mulai dari tab Instruksi Kampanye untuk memecah tujuan B2B
                  menjadi sub-tugas terstruktur.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Button
                  className="min-h-11 sm:min-h-9"
                  onClick={() => setActiveTab("brief")}
                  size="sm"
                  type="button"
                >
                  Tulis Instruksi Kampanye
                </Button>
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-5 lg:grid-cols-[360px_1fr]">
              <Card className="flex flex-col py-0 lg:h-[600px]">
                <div className="px-4 pt-4 pb-3">
                  <h3 className="text-sm font-semibold">Daftar Kampanye</h3>
                </div>
                <ScrollArea className="min-h-0 flex-1 px-3 pb-3">
                  <div className="space-y-2 pr-1">
                    {campaigns.map((camp) => {
                      const selected = activeCampaign?.id === camp.id;
                      return (
                        <button
                          aria-current={selected ? "true" : undefined}
                          className={cn(
                            "focus-visible:ring-ring flex w-full cursor-pointer flex-col gap-1.5 rounded-xl border p-3.5 text-left transition-colors outline-none focus-visible:ring-2",
                            selected
                              ? "border-foreground bg-background ring-1 ring-foreground/80"
                              : "border-border bg-card hover:bg-muted/35"
                          )}
                          key={camp.id}
                          onClick={() => setSelectedId(camp.id)}
                          type="button"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="truncate text-xs font-semibold">
                              {camp.plan.targetIndustry}
                            </span>
                            <Badge variant={getCampaignBadgeVariant(camp.status)}>
                              {getCampaignStatusLabel(camp.status)}
                            </Badge>
                          </div>
                          <p className="text-muted-foreground line-clamp-2 text-xs leading-relaxed">
                            {camp.prompt}
                          </p>
                          <span className="text-muted-foreground font-mono text-[11px]">
                            {camp.plan.durationDays} hari · {camp.draftCount}{" "}
                            draf
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </ScrollArea>
              </Card>

              {activeCampaign ? (
                <Card>
                  <CardHeader className="flex flex-row items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <CardTitle>
                          Rencana {activeCampaign.plan.durationDays} Hari
                        </CardTitle>
                        <Badge
                          variant={getCampaignBadgeVariant(
                            activeCampaign.status
                          )}
                        >
                          {getCampaignStatusLabel(activeCampaign.status)}
                        </Badge>
                        <Badge variant="outline">
                          {activeCampaign.plan.plannerMode === "agent_gemini"
                            ? "Gemini AI"
                            : "Mode Deterministik"}
                        </Badge>
                      </div>
                      <CardDescription>
                        Target segmen: {activeCampaign.plan.targetIndustry}
                      </CardDescription>
                    </div>

                    <Button
                      aria-label="Hapus rencana kampanye"
                      className="min-h-11 min-w-11 shrink-0 sm:min-h-8 sm:min-w-8"
                      onClick={() => setDeleteTarget(activeCampaign)}
                      size="icon-sm"
                      type="button"
                      variant="ghost"
                    >
                      <HugeiconsIcon aria-hidden="true" icon={Delete02Icon} />
                    </Button>
                  </CardHeader>

                  <CardContent className="space-y-5">
                    <div className="bg-muted/30 border-border space-y-1.5 rounded-xl border p-4">
                      <p className="text-muted-foreground text-xs font-medium">
                        Instruksi Awal
                      </p>
                      <p className="text-sm leading-relaxed">
                        {activeCampaign.prompt}
                      </p>
                    </div>

                    <div className="space-y-2.5">
                      <h4 className="text-sm font-semibold">
                        Daftar Sub-tugas Kampanye
                      </h4>
                      <ol className="space-y-2">
                        {activeCampaign.plan.steps.map((step, index) => (
                          <li
                            className="border-border flex items-start gap-3 rounded-lg border p-3 text-sm"
                            key={`${activeCampaign.id}-step-${index}`}
                          >
                            <span className="bg-muted text-foreground mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full font-mono text-xs font-semibold">
                              {index + 1}
                            </span>
                            <span className="leading-relaxed">{step}</span>
                          </li>
                        ))}
                      </ol>
                    </div>

                    {activeCampaign.plan.contentOutline.length > 0 ? (
                      <div className="space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h4 className="text-sm font-semibold">
                            Outline Konten ({activeCampaign.plan.contentOutline.length})
                          </h4>
                          <Button
                            className="min-h-11 sm:min-h-8"
                            disabled={busyAction !== null}
                            onClick={() =>
                              runCampaignAction(
                                activeCampaign,
                                "create_drafts",
                                "Draf konten dibuat di Content Studio."
                              )
                            }
                            size="sm"
                            type="button"
                            variant="outline"
                          >
                            {busyAction === "create_drafts"
                              ? "Membuat Draf..."
                              : "Kirim ke Content Studio"}
                          </Button>
                        </div>

                        <div className="grid gap-2.5 sm:grid-cols-2">
                          {activeCampaign.plan.contentOutline.map((item, idx) => (
                            <div
                              className="border-border space-y-1.5 rounded-lg border p-3"
                              key={`${activeCampaign.id}-outline-${idx}`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <Badge variant="secondary">
                                  {getChannelLabel(item.channel)}
                                </Badge>
                                <span className="text-muted-foreground font-mono text-[11px]">
                                  Hari ke-{item.dayOffset}
                                </span>
                              </div>
                              <p className="text-xs font-medium">{item.title}</p>
                              <p className="text-muted-foreground line-clamp-3 text-xs leading-relaxed">
                                {item.caption}
                              </p>
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : null}

                    <div className="space-y-1.5 text-xs">
                      <p className="text-muted-foreground">
                        Kriteria prospek: {activeCampaign.plan.leadCriteria}
                      </p>
                      {activeCampaign.citedFacts.length > 0 ? (
                        <p className="text-muted-foreground font-mono">
                          Rujukan fakta:{" "}
                          {activeCampaign.citedFacts
                            .map((f) => `${f.key} (v${f.version})`)
                            .join(", ")}
                        </p>
                      ) : null}
                    </div>

                    <Separator />

                    {automationPaused &&
                    activeCampaign.status === "pending_approval" ? (
                      <p className="text-destructive text-xs">
                        Tombol Krisis sedang aktif. Nonaktifkan Tombol Krisis di
                        header untuk menyetujui dan mengaktifkan kampanye.
                      </p>
                    ) : null}

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap gap-2">
                        <Button
                          className="min-h-11 sm:min-h-9"
                          nativeButton={false}
                          render={<Link href="/studio" />}
                          size="sm"
                          variant="outline"
                        >
                          Buka Content Studio
                        </Button>
                        <Button
                          className="min-h-11 sm:min-h-9"
                          nativeButton={false}
                          render={
                            <Link
                              href={`/leads/scrape?icp=${encodeURIComponent(activeCampaign.plan.leadCriteria.slice(0, 200))}`}
                            />
                          }
                          size="sm"
                          variant="outline"
                        >
                          Cari prospek untuk kampanye ini
                        </Button>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {activeCampaign.status === "pending_approval" ? (
                          <>
                            <Button
                              className="min-h-11 sm:min-h-9"
                              disabled={busyAction !== null}
                              onClick={() =>
                                runCampaignAction(
                                  activeCampaign,
                                  "reject",
                                  "Rencana kampanye ditolak."
                                )
                              }
                              size="sm"
                              type="button"
                              variant="ghost"
                            >
                              Tolak
                            </Button>
                            <Button
                              className="min-h-11 sm:min-h-9"
                              disabled={busyAction !== null || automationPaused}
                              onClick={() =>
                                runCampaignAction(
                                  activeCampaign,
                                  "approve",
                                  "Rencana kampanye disetujui dan berstatus Aktif."
                                )
                              }
                              size="sm"
                              type="button"
                            >
                              {busyAction === "approve"
                                ? "Mengaktifkan..."
                                : "Setujui & Aktifkan"}
                            </Button>
                          </>
                        ) : activeCampaign.status === "active" ? (
                          <Button
                            className="min-h-11 sm:min-h-9"
                            disabled={busyAction !== null}
                            onClick={() =>
                              runCampaignAction(
                                activeCampaign,
                                "complete",
                                "Kampanye ditandai selesai."
                              )
                            }
                            size="sm"
                            type="button"
                            variant="outline"
                          >
                            Tandai Selesai
                          </Button>
                        ) : null}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ) : null}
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
            <AlertDialogTitle>Hapus rencana kampanye ini?</AlertDialogTitle>
            <AlertDialogDescription>
              Rencana kampanye dihapus. Draf konten yang sudah dibuat di Content
              Studio tetap tersimpan.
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
              {deleting ? "Menghapus..." : "Hapus Kampanye"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

