"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  Add01Icon,
  Alert02Icon,
  ArrowLeft02Icon,
  CheckmarkCircle02Icon,
  Sent02Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Controller, useForm } from "react-hook-form";

import { AgentThinkingSwitch } from "@/components/ui/agent-thinking-switch";
import { FollowUpPanel } from "@/components/features/inbox/follow-up-panel";
import { GuestEntryButton } from "@/components/ui/guest-entry-button";
import { type ThinkingStep } from "@/components/ui/thinking-step";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import type { InboxThreadItem } from "@/lib/inbox/queries";
import {
  getChannelFullLabel,
  getChannelShortLabel,
  getRiskBadgeStyle,
} from "./layout/inbox-helpers";
import { InboxSimulatorCard } from "./layout/inbox-simulator-card";
import { InboxThreadList } from "./layout/inbox-thread-list";
import { cn } from "@/lib/utils";
import { formatTimeWib } from "@/lib/ui-labels";
import {
  DeliveryProblem,
  deliveryLabel,
} from "@/components/ui/delivery-status";
import { EndorseClaimsField } from "@/components/ui/endorse-claims-field";
import {
  computeWhatsappWindow,
  simulateInboundSchema,
  type SimulateInboundInput,
} from "@/lib/validations/inbox";

export type InboxFilterTab = "all" | "escalated" | "opt-out";

const INBOX_CLASSIFY_STEPS: ThinkingStep[] = [
  {
    label: "Memeriksa guardrail & prompt injection",
    detail: "Membungkus pesan masuk sebagai data tidak tepercaya",
    ms: 900,
  },
  {
    label: "Mengklasifikasikan tingkat risiko di Gemini",
    detail: "Menentukan kategori Aman, Sensitif, atau Berisiko",
    ms: 1800,
  },
  {
    label: "Menyusun draf berbasis Brand Hub",
    detail: "Menautkan jawaban ke ID fakta resmi jika tersedia",
    ms: 1200,
  },
];

export function InboxWorkspace({
  hasSession,
  brandName,
  automationPaused,
  initialThreads,
  initialFilter = "all",
}: {
  hasSession: boolean;
  brandName: string | null;
  automationPaused: boolean;
  initialThreads: InboxThreadItem[];
  initialFilter?: InboxFilterTab;
}) {
  const router = useRouter();
  const [threads, setThreads] = useState<InboxThreadItem[]>(initialThreads);
  const [filter, setFilter] = useState<InboxFilterTab>(initialFilter);
  const [selectedId, setSelectedId] = useState<string>(
    initialThreads[0]?.id ?? ""
  );
  const [mobileShowDetail, setMobileShowDetail] = useState(false);

  const [editingDraft, setEditingDraft] = useState(false);
  const [draftBody, setDraftBody] = useState("");
  const [manualReply, setManualReply] = useState("");
  const [endorseClaims, setEndorseClaims] = useState(false);
  const [needsEndorsement, setNeedsEndorsement] = useState(false);
  const [templateName, setTemplateName] = useState("");
  const [submittingAction, setSubmittingAction] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const [showSimulator, setShowSimulator] = useState(false);
  const simulatorForm = useForm<SimulateInboundInput>({
    resolver: zodResolver(simulateInboundSchema),
    mode: "onTouched",
    defaultValues: {
      companyName: "",
      channel: "whatsapp",
      message: "",
      presetTier: "auto",
    },
  });

  const filteredThreads = useMemo(() => {
    if (filter === "escalated") {
      return threads.filter(
        (t) =>
          t.escalatedToHuman ||
          t.latestRiskLevel === "berisiko" ||
          Boolean(t.pendingDraft)
      );
    }
    if (filter === "opt-out") {
      return threads.filter((t) => t.optOut);
    }
    return threads;
  }, [threads, filter]);

  const activeThread =
    filteredThreads.find((t) => t.id === selectedId) ??
    filteredThreads[0] ??
    null;

  function selectThread(thread: InboxThreadItem) {
    setSelectedId(thread.id);
    setEditingDraft(false);
    setDraftBody(thread.pendingDraft?.body ?? "");
    setManualReply("");
    setActionError(null);
    setStatusNotice(null);
    setMobileShowDetail(true);
    setEndorseClaims(false);
    setNeedsEndorsement(false);
    setTemplateName("");
  }

  async function runThreadAction(
    threadId: string,
    payload: Record<string, unknown>,
    successText: string
  ) {
    setSubmittingAction(String(payload.action));
    setActionError(null);
    setStatusNotice(null);

    try {
      const response = await fetch(`/api/inbox/${threadId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...payload,
          endorseClaims: endorseClaims || undefined,
          templateName:
            payload.templateName || templateName.trim() || undefined,
        }),
      });

      const data = (await response.json().catch(() => null)) as {
        error?: string;
        needsEndorsement?: boolean;
        thread?: InboxThreadItem | null;
      } | null;

      if (!response.ok || !data?.thread) {
        if (data?.needsEndorsement) setNeedsEndorsement(true);
        setActionError(data?.error ?? "Gagal memproses aksi percakapan.");
        return;
      }

      const updated = data.thread;
      setThreads((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item))
      );
      setEditingDraft(false);
      setManualReply("");
      setEndorseClaims(false);
      setNeedsEndorsement(false);
      const sent =
        payload.action === "approve_and_send" ||
        payload.action === "send_manual_reply";
      const latest = updated.messages
        .filter((m) => m.direction === "outbound")
        .at(-1);
      setStatusNotice(
        sent && latest?.deliveryStatus
          ? `${successText} Status: ${deliveryLabel(latest.deliveryStatus).toLowerCase()}.`
          : successText
      );
      router.refresh();
      return true;
    } catch {
      setActionError("Koneksi terputus saat memproses percakapan.");
    } finally {
      setSubmittingAction(null);
    }
  }

  async function handleSimulateInbound(values: SimulateInboundInput) {
    setActionError(null);
    setStatusNotice(null);
    try {
      const response = await fetch("/api/inbox/simulate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });

      const data = (await response.json().catch(() => null)) as {
        error?: string;
        thread?: InboxThreadItem | null;
      } | null;

      if (!response.ok || !data?.thread) {
        setActionError(data?.error ?? "Gagal membuat simulasi pesan masuk.");
        return;
      }

      const created = data.thread;
      setThreads((prev) => [created, ...prev]);
      setFilter("all");
      setSelectedId(created.id);
      setMobileShowDetail(true);
      setShowSimulator(false);
      simulatorForm.reset({
        companyName: "",
        channel: "whatsapp",
        message: "",
        presetTier: "auto",
      });
      setStatusNotice(
        `Simulasi pesan masuk dari ${created.companyName} diklasifikasikan sebagai "${created.latestRiskLevel}".`
      );
      router.refresh();
    } catch {
      setActionError("Koneksi terputus saat mengirim simulasi pesan.");
    }
  }

  if (!hasSession || !brandName) {
    return (
      <div className="mx-auto flex w-full max-w-3xl p-4 sm:p-6">
        <Card className="w-full">
          <CardHeader>
            <CardTitle>Inbox Agent Memerlukan Sesi Aktif</CardTitle>
            <CardDescription>
              Masuk dengan akun Anda atau mulai mode tamu untuk melihat dan
              menangani percakapan pelanggan dengan klasifikasi risiko tiga
              tingkat.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 sm:flex-row">
            <GuestEntryButton className="min-h-11 sm:min-h-10" />
            <Button
              className="min-h-11 sm:min-h-10"
              nativeButton={false}
              render={<Link href="/login?next=/inbox" />}
              variant="outline"
            >
              Masuk Akun
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const escalatedCount = threads.filter(
    (t) =>
      t.escalatedToHuman ||
      t.latestRiskLevel === "berisiko" ||
      Boolean(t.pendingDraft)
  ).length;
  const optOutCount = threads.filter((t) => t.optOut).length;

  const waWindow = activeThread
    ? computeWhatsappWindow(activeThread.lastInboundAt)
    : { active: false, remainingHours: 0 };

  const simChannelItems = [
    { value: "whatsapp", label: "WhatsApp Business" },
    { value: "email", label: "Email Bisnis" },
  ];
  const simTierItems = [
    { value: "auto", label: "Otomatis dari isi pesan" },
    { value: "aman", label: "Paksa tingkat Aman" },
    { value: "sensitif", label: "Paksa tingkat Sensitif" },
    { value: "berisiko", label: "Paksa tingkat Berisiko" },
  ];

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 p-4 sm:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Tabs
          onValueChange={(val) => {
            setFilter(val as InboxFilterTab);
            setMobileShowDetail(false);
          }}
          value={filter}
        >
          <TabsList>
            <TabsTrigger value="all">Semua ({threads.length})</TabsTrigger>
            <TabsTrigger value="escalated">
              Perlu Tindakan ({escalatedCount})
            </TabsTrigger>
            <TabsTrigger value="opt-out">Opt-out ({optOutCount})</TabsTrigger>
          </TabsList>
        </Tabs>

        <Button
          className="min-h-11 sm:min-h-9"
          onClick={() => setShowSimulator((prev) => !prev)}
          size="sm"
          type="button"
          variant="outline"
        >
          <HugeiconsIcon aria-hidden="true" icon={Add01Icon} />
          <span>
            {showSimulator
              ? "Tutup Simulator"
              : "Simulasi Webhook Masuk"}
          </span>
        </Button>
      </div>

      {showSimulator ? (
        <InboxSimulatorCard
          brandName={brandName}
          channelItems={simChannelItems}
          classifySteps={INBOX_CLASSIFY_STEPS}
          form={simulatorForm}
          onClose={() => setShowSimulator(false)}
          onSubmit={handleSimulateInbound}
          tierItems={simTierItems}
        />
      ) : null}

      <div aria-live="polite" className="space-y-2">
        {statusNotice ? (
          <div className="border-border bg-muted/40 flex items-center gap-2 rounded-lg border px-3.5 py-2.5 text-sm">
            <HugeiconsIcon
              aria-hidden="true"
              className="size-4 shrink-0"
              icon={CheckmarkCircle02Icon}
            />
            <span>{statusNotice}</span>
          </div>
        ) : null}

        {actionError ? (
          <div
            className="border-destructive/30 bg-destructive/10 text-destructive flex items-center gap-2 rounded-lg border px-3.5 py-2.5 text-sm"
            role="alert"
          >
            <HugeiconsIcon
              aria-hidden="true"
              className="size-4 shrink-0"
              icon={Alert02Icon}
            />
            <span>{actionError}</span>
          </div>
        ) : null}
      </div>

      {filteredThreads.length === 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>
              {threads.length === 0
                ? "Belum Ada Percakapan Masuk"
                : "Tidak Ada Percakapan pada Filter Ini"}
            </CardTitle>
            <CardDescription>
              {threads.length === 0
                ? "Gunakan tombol Simulasi Webhook Masuk di kanan atas untuk menguji pesan Aman, Sensitif, atau Berisiko."
                : "Pilih tab Semua untuk melihat seluruh percakapan yang tersedia."}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {threads.length === 0 ? (
              <Button
                className="min-h-11 sm:min-h-9"
                onClick={() => setShowSimulator(true)}
                size="sm"
                type="button"
              >
                <HugeiconsIcon aria-hidden="true" icon={Add01Icon} />
                <span>Simulasi Pesan Masuk</span>
              </Button>
            ) : (
              <Button
                className="min-h-11 sm:min-h-9"
                onClick={() => setFilter("all")}
                size="sm"
                type="button"
                variant="outline"
              >
                Tampilkan Semua Percakapan
              </Button>
            )}
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[330px_1fr] xl:grid-cols-[360px_1fr]">
          {/* Left Panel: Percakapan Masuk */}
          <InboxThreadList
            activeThreadId={activeThread?.id ?? null}
            mobileHidden={mobileShowDetail}
            onSelectThread={selectThread}
            threads={filteredThreads}
          />

          {/* Right Panel: Active Thread Detail */}
          {activeThread ? (
            <Card
              className={cn(
                "flex flex-col py-0 lg:h-[640px]",
                mobileShowDetail ? "flex" : "hidden lg:flex"
              )}
            >
              {/* Thread Header */}
              <div className="space-y-3 p-4 sm:p-5">
                <div className="lg:hidden">
                  <Button
                    className="min-h-11 px-2"
                    onClick={() => setMobileShowDetail(false)}
                    size="sm"
                    type="button"
                    variant="ghost"
                  >
                    <HugeiconsIcon aria-hidden="true" icon={ArrowLeft02Icon} />
                    <span>Daftar Percakapan</span>
                  </Button>
                </div>

                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-semibold tracking-tight">
                      {activeThread.companyName} (
                      {getChannelFullLabel(activeThread.channel)})
                    </h2>
                    {activeThread.optOut ? (
                      <Badge variant="destructive">Opt-out</Badge>
                    ) : null}
                    {activeThread.escalatedToHuman ? (
                      <Badge variant="secondary">Dieskalasi ke Manusia</Badge>
                    ) : null}
                  </div>

                  <p className="text-muted-foreground font-mono text-xs leading-relaxed">
                    {activeThread.channel === "whatsapp"
                      ? waWindow.active
                        ? `Jendela balasan bebas 24 jam aktif · Sisa ${waWindow.remainingHours} jam`
                        : "Jendela 24 jam berakhir · Wajib template disetujui"
                      : "Kanal Email · Balasan resmi"}
                    {activeThread.attributionCode
                      ? ` · Asal: /r/${activeThread.attributionCode}`
                      : ""}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {!activeThread.escalatedToHuman ? (
                    <Button
                      className="min-h-11 sm:min-h-8"
                      disabled={submittingAction !== null}
                      onClick={() =>
                        runThreadAction(
                          activeThread.id,
                          { action: "escalate" },
                          "Percakapan diteruskan ke penanganan manusia dan otomatisasi dimatikan."
                        )
                      }
                      size="sm"
                      type="button"
                      variant="outline"
                    >
                      {submittingAction === "escalate"
                        ? "Meneruskan..."
                        : "Teruskan ke Manusia"}
                    </Button>
                  ) : !activeThread.optOut ? (
                    <Button
                      className="min-h-11 sm:min-h-8"
                      disabled={submittingAction !== null}
                      onClick={() =>
                        runThreadAction(
                          activeThread.id,
                          {
                            action: "toggle_automation",
                            automationEnabled: true,
                          },
                          "Otomatisasi thread diaktifkan kembali."
                        )
                      }
                      size="sm"
                      type="button"
                      variant="outline"
                    >
                      {submittingAction === "toggle_automation"
                        ? "Memproses..."
                        : "Aktifkan Otomatisasi"}
                    </Button>
                  ) : null}
                </div>
              </div>

              <Separator />

              {/* Thread Messages & Pending Draft */}
              <ScrollArea className="min-h-[260px] flex-1">
                <div className="space-y-4 p-4 sm:p-5">
                  {activeThread.messages.map((msg) => {
                    const isInbound = msg.direction === "inbound";
                    const primaryCitation = msg.citedFacts[0];
                    return (
                      <div
                        className={cn(
                          "space-y-2 rounded-xl border p-4",
                          isInbound
                            ? "border-border bg-muted/30"
                            : msg.riskLevel === "aman"
                              ? "border-emerald-200 bg-emerald-50/60 dark:border-emerald-500/30 dark:bg-emerald-950/25"
                              : "border-border bg-card"
                        )}
                        key={msg.id}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="text-muted-foreground font-medium">
                            {isInbound
                              ? `Pelanggan · ${formatTimeWib(msg.createdAt)}`
                              : `${
                                  msg.automatic
                                    ? "Balasan Otomatis AI (Aman)"
                                    : msg.riskLevel
                                      ? `Balasan Disetujui (${msg.riskLevel})`
                                      : "Balasan Manusia"
                                } · ${deliveryLabel(msg.deliveryStatus)} · ${formatTimeWib(msg.createdAt)}`}
                          </span>
                          {primaryCitation ? (
                            <span className="text-muted-foreground font-mono">
                              {primaryCitation.key} · v{primaryCitation.version}
                            </span>
                          ) : null}
                        </div>

                        <p className="text-sm leading-relaxed whitespace-pre-wrap">
                          {isInbound ? `\u201C${msg.body}\u201D` : msg.body}
                        </p>

                        <DeliveryProblem
                          error={msg.deliveryError}
                          messageId={msg.id}
                          onRetried={() => window.location.reload()}
                          status={msg.deliveryStatus}
                        />
                      </div>
                    );
                  })}

                  {activeThread.pendingDraft ? (
                    <div className="space-y-2.5 rounded-xl border border-amber-300/90 bg-amber-50/80 p-4 dark:border-amber-500/35 dark:bg-amber-950/30">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-medium text-amber-950 dark:text-amber-200">
                          Draf Balasan AI (
                          {
                            getRiskBadgeStyle(
                              activeThread.pendingDraft.riskLevel
                            ).label
                          }{" "}
                          · Menunggu Persetujuan)
                        </span>
                        {activeThread.pendingDraft.citedFacts[0] ? (
                          <span className="font-mono text-amber-900/80 dark:text-amber-300/85">
                            {activeThread.pendingDraft.citedFacts[0].key} · v
                            {activeThread.pendingDraft.citedFacts[0].version}
                          </span>
                        ) : null}
                      </div>

                      {editingDraft ? (
                        <div className="space-y-2">
                          <Label className="sr-only" htmlFor="edit-ai-draft">
                            Sunting draf balasan AI
                          </Label>
                          <Textarea
                            className="bg-background min-h-28"
                            id="edit-ai-draft"
                            onChange={(event) =>
                              setDraftBody(event.target.value)
                            }
                            value={draftBody}
                          />
                        </div>
                      ) : (
                        <p className="text-sm leading-relaxed whitespace-pre-wrap text-amber-950 dark:text-amber-50">
                          &ldquo;{activeThread.pendingDraft.body}&rdquo;
                        </p>
                      )}
                    </div>
                  ) : null}

                  {activeThread.channel === "whatsapp" ||
                  activeThread.channel === "email" ? (
                    <FollowUpPanel
                      busy={submittingAction !== null}
                      key={activeThread.id}
                      onAction={(payload, notice) =>
                        runThreadAction(activeThread.id, payload, notice)
                      }
                      thread={activeThread}
                    />
                  ) : null}

                  {activeThread.escalatedToHuman &&
                  !activeThread.pendingDraft ? (
                    <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3.5 text-xs leading-relaxed text-rose-900 dark:border-rose-500/30 dark:bg-rose-950/25 dark:text-rose-200">
                      Percakapan ini berada pada penanganan manusia.
                      Otomatisasi AI dimatikan untuk thread ini.
                    </div>
                  ) : null}
                </div>
              </ScrollArea>

              <Separator />

              {/* Footer Actions */}
              <div className="space-y-3 p-4 sm:px-5">
                {automationPaused && activeThread.pendingDraft ? (
                  <p className="text-destructive text-xs">
                    Tombol Krisis sedang aktif. Nonaktifkan Tombol Krisis di
                    header untuk menyetujui dan mengirim balasan AI.
                  </p>
                ) : null}

                {activeThread.optOut ? (
                  <p className="text-destructive text-xs">
                    Kontak berstatus opt-out. Pengiriman balasan ditahan oleh
                    server.
                  </p>
                ) : null}

                {needsEndorsement ? (
                  <EndorseClaimsField
                    checked={endorseClaims}
                    id="inbox-endorse"
                    onChange={setEndorseClaims}
                  />
                ) : null}

                {activeThread.channel === "whatsapp" &&
                !computeWhatsappWindow(activeThread.lastInboundAt).active ? (
                  <div className="space-y-1.5">
                    <Label htmlFor="inbox-template">
                      Template WhatsApp (jendela 24 jam sudah lewat)
                    </Label>
                    <Input
                      className="h-11 md:h-9"
                      id="inbox-template"
                      onChange={(event) => setTemplateName(event.target.value)}
                      placeholder="Nama template yang disetujui Meta"
                      value={templateName}
                    />
                  </div>
                ) : null}

                {activeThread.pendingDraft ? (
                  <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                    <Button
                      className="min-h-11 sm:min-h-9"
                      disabled={submittingAction !== null}
                      onClick={() =>
                        runThreadAction(
                          activeThread.id,
                          {
                            action: "toggle_opt_out",
                            optOut: !activeThread.optOut,
                          },
                          activeThread.optOut
                            ? "Status opt-out dicabut."
                            : "Kontak ditandai opt-out dan otomatisasi dihentikan."
                        )
                      }
                      size="sm"
                      type="button"
                      variant="outline"
                    >
                      {activeThread.optOut
                        ? "Batalkan Opt-out"
                        : "Tandai Opt-out"}
                    </Button>

                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                      <Button
                        className="min-h-11 sm:min-h-9"
                        disabled={submittingAction !== null}
                        onClick={() => {
                          if (editingDraft) {
                            setEditingDraft(false);
                            setDraftBody(activeThread.pendingDraft?.body ?? "");
                          } else {
                            setDraftBody(activeThread.pendingDraft?.body ?? "");
                            setEditingDraft(true);
                          }
                        }}
                        size="sm"
                        type="button"
                        variant="outline"
                      >
                        {editingDraft ? "Batal Sunting" : "Sunting Draf"}
                      </Button>

                      <Button
                        className="min-h-11 sm:min-h-9"
                        disabled={
                          submittingAction !== null ||
                          activeThread.optOut ||
                          automationPaused
                        }
                        onClick={() =>
                          runThreadAction(
                            activeThread.id,
                            {
                              action: "approve_and_send",
                              approvalId: activeThread.pendingDraft!.approvalId,
                              body: editingDraft
                                ? draftBody
                                : activeThread.pendingDraft!.body,
                            },
                            "Balasan disetujui."
                          )
                        }
                        size="sm"
                        type="button"
                      >
                        {submittingAction === "approve_and_send"
                          ? "Mengirim..."
                          : "Setujui & Kirim"}
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="space-y-1.5">
                      <Label className="sr-only" htmlFor="manual-reply-input">
                        Tulis balasan manual
                      </Label>
                      <Textarea
                        className="min-h-20"
                        disabled={activeThread.optOut || submittingAction !== null}
                        id="manual-reply-input"
                        onChange={(event) => setManualReply(event.target.value)}
                        placeholder={
                          activeThread.optOut
                            ? "Pengiriman dinonaktifkan karena kontak opt-out."
                            : "Tulis balasan manual untuk pelanggan..."
                        }
                        value={manualReply}
                      />
                    </div>

                    <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                      <Button
                        className="min-h-11 sm:min-h-9"
                        disabled={submittingAction !== null}
                        onClick={() =>
                          runThreadAction(
                            activeThread.id,
                            {
                              action: "toggle_opt_out",
                              optOut: !activeThread.optOut,
                            },
                            activeThread.optOut
                              ? "Status opt-out dicabut."
                              : "Kontak ditandai opt-out dan otomatisasi dihentikan."
                          )
                        }
                        size="sm"
                        type="button"
                        variant="outline"
                      >
                        {activeThread.optOut
                          ? "Batalkan Opt-out"
                          : "Tandai Opt-out"}
                      </Button>

                      <Button
                        className="min-h-11 sm:min-h-9"
                        disabled={
                          submittingAction !== null ||
                          activeThread.optOut ||
                          manualReply.trim().length < 2
                        }
                        onClick={() =>
                          runThreadAction(
                            activeThread.id,
                            {
                              action: "send_manual_reply",
                              body: manualReply.trim(),
                            },
                            "Balasan manual disimpan."
                          )
                        }
                        size="sm"
                        type="button"
                      >
                        <HugeiconsIcon aria-hidden="true" icon={Sent02Icon} />
                        <span>
                          {submittingAction === "send_manual_reply"
                            ? "Mengirim..."
                            : "Kirim Balasan"}
                        </span>
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            </Card>
          ) : null}
        </div>
      )}
    </div>
  );
}

