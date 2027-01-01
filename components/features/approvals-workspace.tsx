"use client";

import {
  Alert02Icon,
  CheckmarkCircle02Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

import { EndorseClaimsField } from "@/components/features/endorse-claims-field";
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
import type { ApprovalItem } from "@/lib/approvals/queries";
import { cn } from "@/lib/utils";
import {
  getApprovalActionLabel,
  getApprovalSourceHref,
} from "@/lib/validations/approvals";

type StatusTab = "pending" | "approved" | "rejected";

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

export function ApprovalsWorkspace({
  hasSession,
  brandName,
  automationPaused,
  initialApprovals,
}: {
  hasSession: boolean;
  brandName: string | null;
  automationPaused: boolean;
  initialApprovals: ApprovalItem[];
}) {
  const router = useRouter();
  const [approvals, setApprovals] = useState<ApprovalItem[]>(initialApprovals);
  const [statusTab, setStatusTab] = useState<StatusTab>("pending");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [selectedId, setSelectedId] = useState<string>(
    initialApprovals.find((a) => a.status === "pending")?.id ??
      initialApprovals[0]?.id ??
      ""
  );

  const [editing, setEditing] = useState(false);
  const [editedText, setEditedText] = useState("");
  const [editedSubject, setEditedSubject] = useState("");
  const [rejectReason, setRejectReason] = useState("");
  const [showRejectBox, setShowRejectBox] = useState(false);
  const [endorseClaims, setEndorseClaims] = useState(false);
  const [needsEndorsement, setNeedsEndorsement] = useState(false);
  const [templateName, setTemplateName] = useState("");

  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const filteredApprovals = useMemo(() => {
    return approvals.filter((item) => {
      if (item.status !== statusTab) {
        return false;
      }
      if (typeFilter !== "all" && item.actionType !== typeFilter) {
        return false;
      }
      return true;
    });
  }, [approvals, statusTab, typeFilter]);

  const activeItem =
    filteredApprovals.find((item) => item.id === selectedId) ??
    filteredApprovals[0] ??
    null;

  const pendingCount = approvals.filter((a) => a.status === "pending").length;
  const approvedCount = approvals.filter((a) => a.status === "approved").length;
  const rejectedCount = approvals.filter((a) => a.status === "rejected").length;

  function selectItem(item: ApprovalItem) {
    setSelectedId(item.id);
    setEditing(false);
    setShowRejectBox(false);
    setRejectReason("");
    setEditedText(item.editableText);
    setEditedSubject(item.subject ?? "");
    setErrorMessage(null);
    setEndorseClaims(false);
    setNeedsEndorsement(false);
    setTemplateName("");
  }

  async function handleDecide(
    item: ApprovalItem,
    decision: "approved" | "rejected"
  ) {
    setBusy(decision);
    setErrorMessage(null);
    setNotice(null);

    try {
      const response = await fetch(`/api/approvals/${item.id}/decide`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          decision,
          editedBody:
            decision === "approved" && editing && editedText.trim()
              ? editedText.trim()
              : undefined,
          editedSubject:
            decision === "approved" && editing && editedSubject.trim()
              ? editedSubject.trim()
              : undefined,
          reason:
            decision === "rejected" && rejectReason.trim()
              ? rejectReason.trim()
              : undefined,
          endorseClaims: endorseClaims || undefined,
          templateName: templateName.trim() || undefined,
        }),
      });

      const data = (await response.json().catch(() => null)) as {
        error?: string;
        approvals?: ApprovalItem[];
        needsEndorsement?: boolean;
      } | null;

      if (!response.ok || !data?.approvals) {
        if (data?.needsEndorsement) setNeedsEndorsement(true);
        setErrorMessage(data?.error ?? "Gagal menyimpan keputusan persetujuan.");
        return;
      }

      setApprovals(data.approvals);
      setEditing(false);
      setShowRejectBox(false);
      setRejectReason("");
      setEndorseClaims(false);
      setNeedsEndorsement(false);
      setTemplateName("");
      setNotice(
        decision === "approved"
          ? `Permintaan "${getApprovalActionLabel(item.actionType)}" disetujui dan dijalankan.`
          : `Permintaan "${getApprovalActionLabel(item.actionType)}" ditolak.`
      );
      router.refresh();
    } catch {
      setErrorMessage("Koneksi terputus saat memproses persetujuan.");
    } finally {
      setBusy(null);
    }
  }

  if (!hasSession || !brandName) {
    return (
      <div className="mx-auto flex w-full max-w-3xl p-4 sm:p-6">
        <Card className="w-full">
          <CardHeader>
            <CardTitle>Panel Persetujuan Memerlukan Sesi Aktif</CardTitle>
            <CardDescription>
              Masuk dengan akun Anda atau mulai mode tamu untuk meninjau,
              menyunting, menyetujui, atau menolak aksi berisiko.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 sm:flex-row">
            <GuestEntryButton className="min-h-11 sm:min-h-10" />
            <Button
              className="min-h-11 sm:min-h-10"
              nativeButton={false}
              render={<Link href="/login?next=/approvals" />}
              variant="outline"
            >
              Masuk Akun
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const approvalTypeItems = [
    { value: "all", label: "Semua jenis aksi" },
    { value: "publish_post", label: "Publikasi Konten" },
    { value: "review_outdated_claims", label: "Klaim Kedaluwarsa" },
    { value: "send_message", label: "Balasan Inbox" },
    { value: "send_outreach", label: "Outreach Prospek" },
    { value: "plan_campaign", label: "Rencana Kampanye" },
  ];

  const blockedByClaimLock =
    activeItem?.actionType === "publish_post" &&
    activeItem.claimStatus !== null &&
    activeItem.claimStatus !== "bersumber";

  const blockedByOptOut =
    (activeItem?.actionType === "send_message" ||
      activeItem?.actionType === "send_outreach") &&
    activeItem.isOptOut;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 p-4 sm:p-6">
      <div className="space-y-1">
        <h2 className="text-xl font-semibold tracking-tight">
          Panel Persetujuan ({brandName})
        </h2>
        <p className="text-muted-foreground text-sm">
          Antrean guardrail server-side untuk publikasi konten, klaim
          kedaluwarsa, balasan sensitif, outreach prospek, dan rencana kampanye.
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

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Tabs
          onValueChange={(value) => {
            setStatusTab(value as StatusTab);
            setEditing(false);
            setShowRejectBox(false);
          }}
          value={statusTab}
        >
          <TabsList>
            <TabsTrigger value="pending">
              Menunggu ({pendingCount})
            </TabsTrigger>
            <TabsTrigger value="approved">
              Disetujui ({approvedCount})
            </TabsTrigger>
            <TabsTrigger value="rejected">
              Ditolak ({rejectedCount})
            </TabsTrigger>
          </TabsList>
        </Tabs>

        <div className="sm:w-56">
          <Label className="sr-only" htmlFor="approvals-type-filter">
            Filter jenis aksi
          </Label>
          <Select
            items={approvalTypeItems}
            onValueChange={(value) => {
              if (value !== null) {
                setTypeFilter(value);
              }
            }}
            value={typeFilter}
          >
            <SelectTrigger id="approvals-type-filter" size="sm">
              <SelectValue placeholder="Semua jenis aksi" />
            </SelectTrigger>
            <SelectContent>
              {approvalTypeItems.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {filteredApprovals.length === 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>
              {statusTab === "pending"
                ? "Tidak Ada Antrean Menunggu Persetujuan"
                : statusTab === "approved"
                  ? "Belum Ada Permintaan yang Disetujui"
                  : "Belum Ada Permintaan yang Ditolak"}
            </CardTitle>
            <CardDescription>
              Aksi berisiko baru dari Brand Hub, Kampanye, Content Studio, Lead
              Finder, atau Inbox akan otomatis muncul di sini.
            </CardDescription>
          </CardHeader>
        </Card>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[340px_1fr]">
          <Card className="flex flex-col py-0 lg:h-[600px]">
            <div className="px-4 pt-4 pb-3">
              <h3 className="text-sm font-semibold">Daftar Antrean</h3>
            </div>
            <ScrollArea className="min-h-0 flex-1 px-3 pb-3">
              <div className="space-y-2.5 pr-1">
                {filteredApprovals.map((item) => {
                  const selected = activeItem?.id === item.id;
                  return (
                    <button
                      aria-current={selected ? "true" : undefined}
                      className={cn(
                        "focus-visible:ring-ring flex w-full cursor-pointer flex-col gap-1.5 rounded-xl border p-3.5 text-left transition-colors outline-none focus-visible:ring-2",
                        selected
                          ? "border-foreground bg-background ring-1 ring-foreground/80"
                          : "border-border bg-card hover:bg-muted/35"
                      )}
                      key={item.id}
                      onClick={() => selectItem(item)}
                      type="button"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Badge
                          variant={
                            item.actionType === "review_outdated_claims"
                              ? "destructive"
                              : "secondary"
                          }
                        >
                          {getApprovalActionLabel(item.actionType)}
                        </Badge>
                        {item.channel ? (
                          <span className="text-muted-foreground font-mono text-[11px]">
                            {item.channel}
                          </span>
                        ) : null}
                      </div>
                      <p className="line-clamp-2 text-xs leading-relaxed">
                        {item.summary}
                      </p>
                      <span className="text-muted-foreground text-[11px]">
                        {formatDateId(item.createdAt)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </ScrollArea>
          </Card>

          {activeItem ? (
            <Card>
              <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <CardTitle>
                      {getApprovalActionLabel(activeItem.actionType)}
                    </CardTitle>
                    <Badge
                      variant={
                        activeItem.status === "approved"
                          ? "secondary"
                          : activeItem.status === "rejected"
                            ? "destructive"
                            : "outline"
                      }
                    >
                      {activeItem.status === "approved"
                        ? "Disetujui"
                        : activeItem.status === "rejected"
                          ? "Ditolak"
                          : "Menunggu"}
                    </Badge>
                  </div>
                  <CardDescription>{activeItem.summary}</CardDescription>
                </div>

                <Button
                  className="min-h-11 shrink-0 sm:min-h-8"
                  nativeButton={false}
                  render={<Link href={getApprovalSourceHref(activeItem.actionType)} />}
                  size="sm"
                  variant="outline"
                >
                  Buka Modul Terkait
                </Button>
              </CardHeader>

              <CardContent className="space-y-5">
                {activeItem.diff ? (
                  <div className="space-y-2.5">
                    <h4 className="text-sm font-semibold">
                      Perbandingan Perubahan Fakta ({activeItem.diff.factKey})
                    </h4>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1 rounded-xl border border-rose-200 bg-rose-50/70 p-3.5 text-xs dark:border-rose-500/30 dark:bg-rose-950/25">
                        <span className="font-mono font-medium text-rose-900 dark:text-rose-200">
                          Lama (v{activeItem.diff.oldVersion})
                        </span>
                        <p className="leading-relaxed text-rose-950 dark:text-rose-100">
                          {activeItem.diff.previousValue}
                        </p>
                      </div>
                      <div className="space-y-1 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs dark:border-emerald-500/30 dark:bg-emerald-950/25">
                        <span className="font-mono font-medium text-emerald-900 dark:text-emerald-200">
                          Baru (v{activeItem.diff.newVersion})
                        </span>
                        <p className="leading-relaxed text-emerald-950 dark:text-emerald-100">
                          {activeItem.diff.newValue}
                        </p>
                      </div>
                    </div>
                  </div>
                ) : null}

                {activeItem.editableField ? (
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="text-sm font-semibold">
                        {activeItem.originalText
                          ? "Usulan perbaikan caption"
                          : activeItem.editableField === "caption"
                            ? "Pratinjau Caption Konten"
                            : "Pratinjau Isi Pesan"}
                      </h4>
                      {activeItem.claimStatus ? (
                        <Badge
                          variant={
                            activeItem.claimStatus === "bersumber"
                              ? "secondary"
                              : "destructive"
                          }
                        >
                          Klaim: {activeItem.claimStatus}
                        </Badge>
                      ) : null}
                    </div>

                    {activeItem.originalText ? (
                      <p className="text-muted-foreground text-xs leading-relaxed whitespace-pre-wrap">
                        Caption saat ini: {activeItem.originalText}
                      </p>
                    ) : null}

                    {editing ? (
                      <div className="space-y-3">
                        {activeItem.actionType === "send_outreach" &&
                        activeItem.channel === "email" ? (
                          <div className="space-y-1.5">
                            <Label htmlFor="appr-subject">Subjek Email</Label>
                            <Input
                              className="h-11 md:h-9"
                              id="appr-subject"
                              onChange={(event) =>
                                setEditedSubject(event.target.value)
                              }
                              value={editedSubject}
                            />
                          </div>
                        ) : null}
                        <div className="space-y-1.5">
                          <Label htmlFor="appr-body">Sunting teks</Label>
                          <Textarea
                            className="min-h-32"
                            id="appr-body"
                            onChange={(event) =>
                              setEditedText(event.target.value)
                            }
                            value={editedText}
                          />
                        </div>
                      </div>
                    ) : (
                      <div className="bg-muted/30 border-border space-y-2 rounded-xl border p-4 text-sm leading-relaxed whitespace-pre-wrap">
                        {activeItem.subject ? (
                          <p className="font-medium">
                            Subjek: {activeItem.subject}
                          </p>
                        ) : null}
                        <p>{activeItem.editableText || "-"}</p>
                      </div>
                    )}
                  </div>
                ) : null}

                {activeItem.citedFacts.length > 0 ? (
                  <div className="space-y-1.5 text-xs">
                    <p className="text-muted-foreground font-medium">
                      Rujukan Fakta Brand Hub
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {activeItem.citedFacts.map((fact) => (
                        <Badge key={fact.id} variant="outline">
                          <span className="font-mono">
                            {fact.key} · v{fact.version}
                          </span>
                        </Badge>
                      ))}
                    </div>
                  </div>
                ) : null}

                <div className="text-muted-foreground text-xs">
                  Dibuat: {formatDateId(activeItem.createdAt)}
                  {activeItem.reviewedAt
                    ? ` · Diputuskan: ${formatDateId(activeItem.reviewedAt)}`
                    : ""}
                </div>

                {activeItem.status === "pending" ? (
                  <>
                    <Separator />

                    {automationPaused ? (
                      <p className="text-destructive text-xs">
                        Crisis Lock aktif: Tombol Krisis menahan seluruh
                        eksekusi. Nonaktifkan Tombol Krisis di header untuk
                        menyetujui item ini.
                      </p>
                    ) : null}

                    {blockedByClaimLock ? (
                      <p className="text-destructive text-xs">
                        Claim Lock aktif: draf terkait masih memiliki klaim{" "}
                        {activeItem.claimStatus}. Perbaiki lewat Sunting Draf atau
                        Content Studio, atau sahkan klaimnya di bawah.
                      </p>
                    ) : null}

                    {blockedByOptOut ? (
                      <p className="text-destructive text-xs">
                        Opt-out Lock aktif: kontak telah memilih berhenti
                        menerima pesan.
                      </p>
                    ) : null}

                    {blockedByClaimLock || needsEndorsement ? (
                      <EndorseClaimsField
                        checked={endorseClaims}
                        id="appr-endorse"
                        onChange={setEndorseClaims}
                      />
                    ) : null}

                    {(activeItem.actionType === "send_message" ||
                      activeItem.actionType === "send_outreach") &&
                    activeItem.channel === "whatsapp" ? (
                      <div className="space-y-1.5">
                        <Label htmlFor="appr-template">
                          Template WhatsApp (wajib di luar jendela 24 jam)
                        </Label>
                        <Input
                          className="h-11 md:h-9"
                          id="appr-template"
                          onChange={(event) =>
                            setTemplateName(event.target.value)
                          }
                          placeholder="Nama template yang disetujui Meta"
                          value={templateName}
                        />
                      </div>
                    ) : null}

                    {showRejectBox ? (
                      <div className="space-y-2">
                        <Label htmlFor="appr-reject-reason">
                          Alasan penolakan (opsional)
                        </Label>
                        <Input
                          className="h-11 md:h-9"
                          id="appr-reject-reason"
                          onChange={(event) =>
                            setRejectReason(event.target.value)
                          }
                          placeholder="Contoh: Perlu penyesuaian harga terbaru"
                          value={rejectReason}
                        />
                      </div>
                    ) : null}

                    <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex flex-wrap gap-2">
                        <Button
                          className="min-h-11 sm:min-h-9"
                          disabled={busy !== null}
                          onClick={() => {
                            if (!showRejectBox) {
                              setShowRejectBox(true);
                              return;
                            }
                            void handleDecide(activeItem, "rejected");
                          }}
                          size="sm"
                          type="button"
                          variant="destructive"
                        >
                          {busy === "rejected"
                            ? "Menolak..."
                            : showRejectBox
                              ? "Konfirmasi Tolak"
                              : "Tolak"}
                        </Button>
                        {showRejectBox ? (
                          <Button
                            className="min-h-11 sm:min-h-9"
                            onClick={() => setShowRejectBox(false)}
                            size="sm"
                            type="button"
                            variant="ghost"
                          >
                            Batal
                          </Button>
                        ) : null}
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {activeItem.editableField ? (
                          <Button
                            className="min-h-11 sm:min-h-9"
                            disabled={busy !== null}
                            onClick={() => {
                              if (editing) {
                                setEditing(false);
                              } else {
                                setEditedText(activeItem.editableText);
                                setEditedSubject(activeItem.subject ?? "");
                                setEditing(true);
                              }
                            }}
                            size="sm"
                            type="button"
                            variant="outline"
                          >
                            {editing ? "Batal Sunting" : "Sunting Draf"}
                          </Button>
                        ) : null}

                        <Button
                          className="min-h-11 sm:min-h-9"
                          disabled={
                            busy !== null ||
                            automationPaused ||
                            (blockedByClaimLock && !editing && !endorseClaims) ||
                            blockedByOptOut
                          }
                          onClick={() => void handleDecide(activeItem, "approved")}
                          size="sm"
                          type="button"
                        >
                          {busy === "approved"
                            ? "Memproses..."
                            : editing
                              ? "Sunting & Setujui"
                              : "Setujui"}
                        </Button>
                      </div>
                    </div>
                  </>
                ) : null}
              </CardContent>
            </Card>
          ) : null}
        </div>
      )}
    </div>
  );
}

