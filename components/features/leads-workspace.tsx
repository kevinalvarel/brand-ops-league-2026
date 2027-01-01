"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  Add01Icon,
  Alert02Icon,
  CheckmarkCircle02Icon,
  Delete02Icon,
  Download01Icon,
  Upload01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

import {
  DeliveryProblem,
  deliveryLabel,
} from "@/components/features/delivery-status";
import { EndorseClaimsField } from "@/components/features/endorse-claims-field";
import { useForm } from "react-hook-form";

import { AgentThinkingSwitch } from "@/components/features/agent-thinking-switch";
import { CompanySearchPanel } from "@/components/features/company-search-panel";
import { GuestEntryButton } from "@/components/features/guest-entry-button";
import { type ThinkingStep } from "@/components/features/thinking-step";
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
import { Textarea } from "@/components/ui/textarea";
import { SAMPLE_LEADS_CSV } from "@/lib/leads/csv-parser";
import type { LeadItem } from "@/lib/leads/queries";
import { cn } from "@/lib/utils";
import {
  createManualLeadSchema,
  type CreateManualLeadInput,
  csvImportSchema,
  type CsvImportInput,
  scrapeLeadsSchema,
  type ScrapeLeadsInput,
} from "@/lib/validations/leads";

export type LeadsTabKey = "prospects" | "import" | "scrape";

const SCRAPE_STEPS: ThinkingStep[] = [
  {
    label: "Validasi anti-SSRF & robots.txt",
    detail: "Memastikan host publik aman dan diizinkan oleh situs tujuan",
    ms: 1300,
  },
  {
    label: "Mengekstrak kontak bisnis publik",
    detail: "Mengambil nama perusahaan, email, dan nomor telepon via /scraper",
    ms: 2200,
  },
  {
    label: "Menilai kecocokan ICP di Gemini",
    detail: "Menghitung skor prospek dan alasan terhadap Brand Hub",
    ms: 1800,
  },
];

function getScoreBadge(score: number) {
  if (score >= 75) {
    return {
      label: `Skor ${score}`,
      className:
        "border-emerald-200 bg-emerald-100 text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-950/60 dark:text-emerald-300",
    };
  }
  if (score >= 50) {
    return {
      label: `Skor ${score}`,
      className:
        "border-amber-200 bg-amber-100 text-amber-900 dark:border-amber-500/30 dark:bg-amber-950/60 dark:text-amber-300",
    };
  }
  return {
    label: `Skor ${score}`,
    className: "border-border bg-muted text-muted-foreground",
  };
}

function getOutreachStatusBadge(lead: LeadItem) {
  if (!lead.outreachDraft) {
    return { label: "Belum ada draf", variant: "outline" as const };
  }
  if (lead.outreachDraft.status === "approved") {
    return { label: "Disetujui", variant: "secondary" as const };
  }
  if (lead.outreachDraft.status === "rejected") {
    return { label: "Ditolak", variant: "destructive" as const };
  }
  return { label: "Menunggu persetujuan", variant: "outline" as const };
}

export function LeadsWorkspace({
  hasSession,
  brandName,
  automationPaused,
  factsCount,
  initialLeads,
  initialTab = "prospects",
  initialKeywords = "",
}: {
  hasSession: boolean;
  brandName: string | null;
  automationPaused: boolean;
  factsCount: number;
  initialLeads: LeadItem[];
  initialTab?: LeadsTabKey;
  initialKeywords?: string;
}) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<LeadsTabKey>(initialTab);
  const [leads, setLeads] = useState<LeadItem[]>(initialLeads);
  const [selectedLeadId, setSelectedLeadId] = useState<string>(
    initialLeads[0]?.id ?? "",
  );

  const [searchQuery, setSearchQuery] = useState("");
  const [minScoreFilter, setMinScoreFilter] = useState<string>("0");
  const [showManualForm, setShowManualForm] = useState(false);

  const [outreachChannel, setOutreachChannel] = useState<"email" | "whatsapp">(
    "email",
  );
  const [editingOutreach, setEditingOutreach] = useState(false);
  const [editedOutreachSubject, setEditedOutreachSubject] = useState("");
  const [editedOutreachBody, setEditedOutreachBody] = useState("");
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [endorseClaims, setEndorseClaims] = useState(false);
  const [needsEndorsement, setNeedsEndorsement] = useState(false);
  const [templateName, setTemplateName] = useState("");

  const [deleteTarget, setDeleteTarget] = useState<LeadItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [scrapeSkipped, setScrapeSkipped] = useState<
    Array<{ url: string; reason: string }>
  >([]);
  const [csvSummary, setCsvSummary] = useState<{
    importedCount: number;
    skippedDuplicates: number;
    invalidRows: Array<{ rowNumber: number; reason: string }>;
  } | null>(null);

  const manualForm = useForm<CreateManualLeadInput>({
    resolver: zodResolver(createManualLeadSchema),
    mode: "onTouched",
    defaultValues: {
      companyName: "",
      contactEmail: "",
      contactPhone: "",
      sourceUrl: "",
      notes: "",
    },
  });

  const csvForm = useForm<CsvImportInput>({
    resolver: zodResolver(csvImportSchema),
    mode: "onTouched",
    defaultValues: {
      csvText: "",
    },
  });

  const scrapeForm = useForm<ScrapeLeadsInput>({
    resolver: zodResolver(scrapeLeadsSchema),
    mode: "onTouched",
    defaultValues: {
      urlsText: "",
      icpKeywords: initialKeywords,
    },
  });

  const filteredLeads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const minScore = Number.parseInt(minScoreFilter, 10) || 0;
    return leads.filter((lead) => {
      if (lead.score < minScore) {
        return false;
      }
      if (!q) {
        return true;
      }
      return (
        lead.companyName.toLowerCase().includes(q) ||
        (lead.contactEmail?.toLowerCase().includes(q) ?? false) ||
        (lead.sourceUrl?.toLowerCase().includes(q) ?? false) ||
        (lead.scoreReason?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [leads, searchQuery, minScoreFilter]);

  const activeLead =
    filteredLeads.find((l) => l.id === selectedLeadId) ??
    filteredLeads[0] ??
    null;

  function selectLead(lead: LeadItem) {
    setSelectedLeadId(lead.id);
    setEditingOutreach(false);
    setEditedOutreachSubject(lead.outreachDraft?.subject ?? "");
    setEditedOutreachBody(lead.outreachDraft?.body ?? "");
    setErrorMessage(null);
  }

  function handleDownloadSampleCsv() {
    const blob = new Blob([SAMPLE_LEADS_CSV], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "contoh-prospek-brandops.csv";
    document.body.append(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  async function handleCsvFileChange(
    event: React.ChangeEvent<HTMLInputElement>,
  ) {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }
    const text = await file.text();
    csvForm.setValue("csvText", text, {
      shouldValidate: true,
      shouldDirty: true,
    });
  }

  async function handleManualSubmit(values: CreateManualLeadInput) {
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const response = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const data = (await response.json().catch(() => null)) as {
        error?: string;
        lead?: LeadItem | null;
      } | null;

      if (!response.ok || !data?.lead) {
        setErrorMessage(data?.error ?? "Gagal menambah prospek.");
        return;
      }

      const created = data.lead;
      setLeads((prev) => [created, ...prev]);
      selectLead(created);
      manualForm.reset();
      setShowManualForm(false);
      setStatusMessage(
        `Prospek "${created.companyName}" disimpan dengan skor ${created.score}.`,
      );
      router.refresh();
    } catch {
      setErrorMessage("Koneksi terputus saat menyimpan prospek.");
    }
  }

  async function handleCsvImport(values: CsvImportInput) {
    setErrorMessage(null);
    setStatusMessage(null);
    setCsvSummary(null);
    try {
      const response = await fetch("/api/leads/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const data = (await response.json().catch(() => null)) as {
        error?: string;
        importedCount?: number;
        skippedDuplicates?: number;
        invalidRows?: Array<{ rowNumber: number; reason: string }>;
        leads?: LeadItem[];
      } | null;

      if (!response.ok || !data?.leads) {
        setErrorMessage(data?.error ?? "Gagal mengimpor file CSV.");
        return;
      }

      setLeads(data.leads);
      if (data.leads[0]) {
        selectLead(data.leads[0]);
      }
      setCsvSummary({
        importedCount: data.importedCount ?? 0,
        skippedDuplicates: data.skippedDuplicates ?? 0,
        invalidRows: data.invalidRows ?? [],
      });
      setStatusMessage(
        `Impor CSV selesai: ${data.importedCount ?? 0} prospek baru ditambahkan, ${data.skippedDuplicates ?? 0} duplikat dilewati.`,
      );
      if ((data.importedCount ?? 0) > 0) {
        csvForm.reset({ csvText: "" });
      }
      router.refresh();
    } catch {
      setErrorMessage("Koneksi terputus saat mengimpor CSV.");
    }
  }

  async function handleScrapeSubmit(values: ScrapeLeadsInput) {
    setErrorMessage(null);
    setStatusMessage(null);
    setScrapeSkipped([]);
    try {
      const response = await fetch("/api/leads/scrape", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const data = (await response.json().catch(() => null)) as {
        error?: string;
        createdCount?: number;
        skipped?: Array<{ url: string; reason: string }>;
        leads?: LeadItem[];
      } | null;

      if (!response.ok) {
        setScrapeSkipped(data?.skipped ?? []);
        setErrorMessage(data?.error ?? "Ekstraksi situs gagal.");
        return;
      }

      if (data?.leads) {
        setLeads(data.leads);
        if (data.leads[0]) {
          selectLead(data.leads[0]);
        }
      }
      setScrapeSkipped(data?.skipped ?? []);
      setStatusMessage(
        `Ekstraksi selesai: ${data?.createdCount ?? 0} prospek baru disimpan dengan URL sumber.`,
      );
      router.refresh();
    } catch {
      setErrorMessage("Koneksi terputus saat mengekstrak situs.");
    }
  }

  async function runOutreachAction(
    leadId: string,
    payload: Record<string, unknown>,
    successText: string,
  ) {
    setBusyAction(String(payload.action));
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const response = await fetch(`/api/leads/${leadId}/outreach`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          payload.action === "approve_and_send"
            ? {
                ...payload,
                endorseClaims: endorseClaims || undefined,
                templateName: templateName.trim() || undefined,
              }
            : payload,
        ),
      });

      const data = (await response.json().catch(() => null)) as {
        error?: string;
        needsEndorsement?: boolean;
        lead?: LeadItem | null;
      } | null;

      if (!response.ok || !data?.lead) {
        if (data?.needsEndorsement) setNeedsEndorsement(true);
        setErrorMessage(data?.error ?? "Gagal memproses draf outreach.");
        return;
      }

      const updated = data.lead;
      setLeads((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item)),
      );
      selectLead(updated);
      setEndorseClaims(false);
      setNeedsEndorsement(false);
      const delivery = updated.outreachDraft?.delivery;
      setStatusMessage(
        payload.action === "approve_and_send" && delivery
          ? `${successText} Status: ${deliveryLabel(delivery.status).toLowerCase()}.`
          : successText,
      );
      router.refresh();
    } catch {
      setErrorMessage("Koneksi terputus saat memproses outreach.");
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
    setStatusMessage(null);
    try {
      const response = await fetch(`/api/leads/${deleteTarget.id}`, {
        method: "DELETE",
      });
      if (!response.ok) {
        const data = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        setErrorMessage(data?.error ?? "Gagal menghapus prospek.");
        return;
      }
      const removedName = deleteTarget.companyName;
      const remaining = leads.filter((item) => item.id !== deleteTarget.id);
      setLeads(remaining);
      if (selectedLeadId === deleteTarget.id) {
        setSelectedLeadId(remaining[0]?.id ?? "");
      }
      setDeleteTarget(null);
      setStatusMessage(`Prospek "${removedName}" dihapus.`);
      router.refresh();
    } catch {
      setErrorMessage("Koneksi terputus saat menghapus prospek.");
    } finally {
      setDeleting(false);
    }
  }

  if (!hasSession || !brandName) {
    return (
      <div className="mx-auto flex w-full max-w-3xl p-4 sm:p-6">
        <Card className="w-full">
          <CardHeader>
            <CardTitle>Lead Finder Memerlukan Sesi Aktif</CardTitle>
            <CardDescription>
              Masuk dengan akun Anda atau mulai mode tamu untuk mencari prospek,
              mengimpor CSV dengan deduplikasi, dan menyiapkan draf outreach
              berbasis Brand Hub.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 sm:flex-row">
            <GuestEntryButton className="min-h-11 sm:min-h-10" />
            <Button
              className="min-h-11 sm:min-h-10"
              nativeButton={false}
              render={<Link href="/login?next=/leads" />}
              variant="outline"
            >
              Masuk Akun
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const scoreFilterItems = [
    { value: "0", label: `Semua skor (${leads.length})` },
    { value: "75", label: "Prioritas tinggi (>= 75)" },
    { value: "50", label: "Skor menengah ke atas (>= 50)" },
  ];
  const outreachChannelItems = [
    { value: "email", label: "Email Bisnis" },
    { value: "whatsapp", label: "WhatsApp Business" },
  ];

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 p-4 sm:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h2 className="text-xl font-semibold tracking-tight">
            Lead Finder ({brandName})
          </h2>
          <p className="text-muted-foreground text-sm">
            {leads.length} prospek tersimpan. Skor dihitung terhadap profil
            klien ideal dan {factsCount} fakta Brand Hub.
          </p>
        </div>

        <Button
          className="min-h-11 shrink-0 sm:min-h-9"
          onClick={() => {
            setActiveTab("prospects");
            setShowManualForm((prev) => !prev);
          }}
          size="sm"
          type="button"
          variant="outline"
        >
          <HugeiconsIcon aria-hidden="true" icon={Add01Icon} />
          <span>{showManualForm ? "Tutup Form" : "Tambah Prospek Manual"}</span>
        </Button>
      </div>

      <div aria-live="polite" className="space-y-2">
        {statusMessage ? (
          <div className="border-border bg-muted/40 flex items-center gap-2 rounded-lg border px-3.5 py-2.5 text-sm">
            <HugeiconsIcon
              aria-hidden="true"
              className="size-4 shrink-0"
              icon={CheckmarkCircle02Icon}
            />
            <span>{statusMessage}</span>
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
        onValueChange={(value) => setActiveTab(value as LeadsTabKey)}
        value={activeTab}
      >
        <TabsList>
          <TabsTrigger value="prospects">Prospek ({leads.length})</TabsTrigger>
          <TabsTrigger value="import">Impor CSV</TabsTrigger>
          <TabsTrigger value="scrape">Ekstrak Situs (Safe Scraper)</TabsTrigger>
        </TabsList>

        <TabsContent className="mt-4 space-y-5" value="prospects">
          {showManualForm ? (
            <Card>
              <CardHeader>
                <CardTitle>Tambah Prospek Manual</CardTitle>
                <CardDescription>
                  Kontak diperiksa duplikatnya terhadap email dan nomor telepon
                  yang sudah ada pada brand ini.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form
                  className="space-y-4"
                  noValidate
                  onSubmit={manualForm.handleSubmit(handleManualSubmit)}
                >
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="lead-company">Nama perusahaan</Label>
                      <Input
                        aria-invalid={Boolean(
                          manualForm.formState.errors.companyName,
                        )}
                        className="h-11 md:h-9"
                        id="lead-company"
                        placeholder="Contoh: PT Logistik Nusantara"
                        {...manualForm.register("companyName")}
                      />
                      {manualForm.formState.errors.companyName ? (
                        <p className="text-destructive text-xs">
                          {manualForm.formState.errors.companyName.message}
                        </p>
                      ) : null}
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="lead-source">URL sumber (opsional)</Label>
                      <Input
                        aria-invalid={Boolean(
                          manualForm.formState.errors.sourceUrl,
                        )}
                        autoCapitalize="none"
                        autoCorrect="off"
                        className="h-11 md:h-9"
                        id="lead-source"
                        placeholder="https://perusahaan.id"
                        spellCheck={false}
                        type="url"
                        {...manualForm.register("sourceUrl")}
                      />
                      {manualForm.formState.errors.sourceUrl ? (
                        <p className="text-destructive text-xs">
                          {manualForm.formState.errors.sourceUrl.message}
                        </p>
                      ) : null}
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="lead-email">Email bisnis</Label>
                      <Input
                        aria-invalid={Boolean(
                          manualForm.formState.errors.contactEmail,
                        )}
                        autoCapitalize="none"
                        autoCorrect="off"
                        className="h-11 md:h-9"
                        id="lead-email"
                        placeholder="pengadaan@perusahaan.id"
                        spellCheck={false}
                        type="email"
                        {...manualForm.register("contactEmail")}
                      />
                      {manualForm.formState.errors.contactEmail ? (
                        <p className="text-destructive text-xs">
                          {manualForm.formState.errors.contactEmail.message}
                        </p>
                      ) : null}
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="lead-phone">
                        Nomor WhatsApp / telepon
                      </Label>
                      <Input
                        aria-invalid={Boolean(
                          manualForm.formState.errors.contactPhone,
                        )}
                        className="h-11 md:h-9"
                        id="lead-phone"
                        placeholder="+6281200000000"
                        type="tel"
                        {...manualForm.register("contactPhone")}
                      />
                      {manualForm.formState.errors.contactPhone ? (
                        <p className="text-destructive text-xs">
                          {manualForm.formState.errors.contactPhone.message}
                        </p>
                      ) : null}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="lead-notes">
                      Catatan kecocokan kebutuhan (opsional)
                    </Label>
                    <Input
                      className="h-11 md:h-9"
                      id="lead-notes"
                      placeholder="Contoh: Butuh distribusi pallet rutin rute Jawa"
                      {...manualForm.register("notes")}
                    />
                  </div>

                  <div className="flex justify-end gap-2">
                    <Button
                      className="min-h-11 sm:min-h-9"
                      onClick={() => setShowManualForm(false)}
                      size="sm"
                      type="button"
                      variant="ghost"
                    >
                      Batal
                    </Button>
                    <Button
                      className="min-h-11 sm:min-h-9"
                      disabled={manualForm.formState.isSubmitting}
                      size="sm"
                      type="submit"
                    >
                      {manualForm.formState.isSubmitting
                        ? "Menyimpan..."
                        : "Simpan & Hitung Skor"}
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          ) : null}

          <search className="flex flex-col gap-3 sm:flex-row">
            <div className="flex-1">
              <Label className="sr-only" htmlFor="leads-search">
                Cari perusahaan atau kontak prospek
              </Label>
              <Input
                className="h-11 md:h-9"
                id="leads-search"
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Cari perusahaan, email, atau alasan skor..."
                type="search"
                value={searchQuery}
              />
            </div>
            <div className="sm:w-52">
              <Label className="sr-only" htmlFor="leads-score-filter">
                Filter skor minimum
              </Label>
              <Select
                items={scoreFilterItems}
                onValueChange={(value) => {
                  if (value !== null) {
                    setMinScoreFilter(value);
                  }
                }}
                value={minScoreFilter}
              >
                <SelectTrigger id="leads-score-filter" size="sm">
                  <SelectValue placeholder="Semua skor" />
                </SelectTrigger>
                <SelectContent>
                  {scoreFilterItems.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </search>

          {leads.length === 0 ? (
            <Card>
              <CardHeader>
                <CardTitle>Belum Ada Prospek Tersimpan</CardTitle>
                <CardDescription>
                  Tambahkan prospek melalui Impor CSV, Ekstrak Situs Publik,
                  atau form tambah manual.
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-wrap gap-2">
                <Button
                  className="min-h-11 sm:min-h-9"
                  onClick={() => setActiveTab("import")}
                  size="sm"
                  type="button"
                >
                  <HugeiconsIcon aria-hidden="true" icon={Upload01Icon} />
                  <span>Impor CSV Prospek</span>
                </Button>
                <Button
                  className="min-h-11 sm:min-h-9"
                  onClick={() => setActiveTab("scrape")}
                  size="sm"
                  type="button"
                  variant="outline"
                >
                  Ekstrak dari Situs Perusahaan
                </Button>
              </CardContent>
            </Card>
          ) : filteredLeads.length === 0 ? (
            <Card>
              <CardHeader>
                <CardTitle>Tidak Ada Prospek yang Cocok</CardTitle>
                <CardDescription>
                  Tidak ditemukan prospek untuk filter saat ini.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Button
                  className="min-h-11 sm:min-h-9"
                  onClick={() => {
                    setSearchQuery("");
                    setMinScoreFilter("0");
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
            <div className="grid gap-5 lg:grid-cols-[1.15fr_0.85fr]">
              {/* Left: Responsive Leads Table (desktop) + Cards (mobile) */}
              <div className="min-w-0 space-y-3">
                <div className="hidden md:block">
                  <Card className="py-0">
                    <div
                      aria-label="Tabel daftar prospek"
                      className="overflow-x-auto"
                      role="region"
                      tabIndex={0}
                    >
                      <Table>
                        <TableCaption className="sr-only">
                          Daftar prospek B2B dengan skor kecocokan, kontak, dan
                          status outreach.
                        </TableCaption>
                        <TableHeader>
                          <TableRow>
                            <TableHead scope="col">Perusahaan</TableHead>
                            <TableHead scope="col">Skor</TableHead>
                            <TableHead scope="col">Kontak & Sumber</TableHead>
                            <TableHead scope="col">Outreach</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {filteredLeads.map((lead) => {
                            const selected = activeLead?.id === lead.id;
                            const scoreBadge = getScoreBadge(lead.score);
                            const outreachBadge = getOutreachStatusBadge(lead);
                            return (
                              <TableRow
                                aria-selected={selected}
                                className={cn(
                                  "cursor-pointer",
                                  selected && "bg-muted/60",
                                )}
                                key={lead.id}
                                onClick={() => selectLead(lead)}
                              >
                                <TableCell className="max-w-[200px] font-medium whitespace-normal">
                                  <button
                                    className="focus-visible:ring-ring text-left font-medium outline-none focus-visible:ring-2"
                                    onClick={(event) => {
                                      event.stopPropagation();
                                      selectLead(lead);
                                    }}
                                    type="button"
                                  >
                                    {lead.companyName}
                                  </button>
                                  {lead.attributionCode ? (
                                    <div className="text-muted-foreground font-mono text-[11px]">
                                      Asal: /r/{lead.attributionCode}
                                    </div>
                                  ) : null}
                                </TableCell>
                                <TableCell>
                                  <Badge
                                    className={cn(
                                      "border font-medium",
                                      scoreBadge.className,
                                    )}
                                    variant="outline"
                                  >
                                    {scoreBadge.label}
                                  </Badge>
                                </TableCell>
                                <TableCell className="max-w-[200px] whitespace-normal">
                                  <div className="truncate font-mono text-xs">
                                    {lead.contactEmail ?? "-"}
                                  </div>
                                  <div className="text-muted-foreground truncate font-mono text-[11px]">
                                    {lead.sourceUrl ?? "Input manual"}
                                  </div>
                                </TableCell>
                                <TableCell>
                                  <Badge variant={outreachBadge.variant}>
                                    {outreachBadge.label}
                                  </Badge>
                                </TableCell>
                              </TableRow>
                            );
                          })}
                        </TableBody>
                      </Table>
                    </div>
                  </Card>
                </div>

                {/* Mobile card stack */}
                <div className="space-y-2.5 md:hidden">
                  {filteredLeads.map((lead) => {
                    const selected = activeLead?.id === lead.id;
                    const scoreBadge = getScoreBadge(lead.score);
                    const outreachBadge = getOutreachStatusBadge(lead);
                    return (
                      <button
                        className={cn(
                          "w-full rounded-xl border p-3.5 text-left transition-colors",
                          selected
                            ? "border-foreground bg-muted/30 ring-1 ring-foreground/80"
                            : "border-border bg-card",
                        )}
                        key={lead.id}
                        onClick={() => selectLead(lead)}
                        type="button"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-sm font-semibold">
                            {lead.companyName}
                          </span>
                          <Badge
                            className={cn("border", scoreBadge.className)}
                            variant="outline"
                          >
                            {scoreBadge.label}
                          </Badge>
                        </div>
                        <p className="text-muted-foreground mt-1 truncate font-mono text-xs">
                          {lead.contactEmail ??
                            lead.contactPhone ??
                            "Tanpa kontak"}
                        </p>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          <Badge variant={outreachBadge.variant}>
                            {outreachBadge.label}
                          </Badge>
                          {lead.attributionCode ? (
                            <Badge variant="outline">
                              /r/{lead.attributionCode}
                            </Badge>
                          ) : null}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Right: Active Lead Detail & Outreach Draft */}
              {activeLead ? (
                <Card className="h-fit">
                  <CardHeader className="flex flex-row items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <CardTitle className="truncate">
                        {activeLead.companyName}
                      </CardTitle>
                      <CardDescription>
                        Detail skor prospek, sumber, dan draf outreach berbasis
                        Brand Hub.
                      </CardDescription>
                    </div>
                    <Button
                      aria-label={`Hapus prospek ${activeLead.companyName}`}
                      className="min-h-11 min-w-11 shrink-0 sm:min-h-8 sm:min-w-8"
                      onClick={() => setDeleteTarget(activeLead)}
                      size="icon-sm"
                      type="button"
                      variant="ghost"
                    >
                      <HugeiconsIcon aria-hidden="true" icon={Delete02Icon} />
                    </Button>
                  </CardHeader>

                  <CardContent className="space-y-4">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge
                          className={cn(
                            "border font-medium",
                            getScoreBadge(activeLead.score).className,
                          )}
                          variant="outline"
                        >
                          Skor Kecocokan: {activeLead.score}/100
                        </Badge>
                        {activeLead.attributionCode ? (
                          <Badge variant="secondary">
                            Asal: /r/{activeLead.attributionCode}
                          </Badge>
                        ) : null}
                      </div>
                      <p className="text-muted-foreground text-xs leading-relaxed">
                        {activeLead.scoreReason ??
                          "Skor dihitung otomatis dari kelengkapan kontak dan kecocokan profil."}
                      </p>
                    </div>

                    <Separator />

                    <dl className="space-y-2 text-xs">
                      <div className="flex justify-between gap-3">
                        <dt className="text-muted-foreground">Email</dt>
                        <dd className="font-mono break-all">
                          {activeLead.contactEmail ?? "Belum tersedia"}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-3">
                        <dt className="text-muted-foreground">
                          Telepon / WhatsApp
                        </dt>
                        <dd className="font-mono">
                          {activeLead.contactPhone ?? "Belum tersedia"}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-3">
                        <dt className="text-muted-foreground">URL Sumber</dt>
                        <dd className="max-w-[220px] truncate font-mono">
                          {activeLead.sourceUrl ?? "Input manual"}
                        </dd>
                      </div>
                    </dl>

                    <Separator />

                    {/* Outreach Draft Section */}
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-semibold">Draf Outreach</h3>
                        <Badge
                          variant={getOutreachStatusBadge(activeLead).variant}
                        >
                          {getOutreachStatusBadge(activeLead).label}
                        </Badge>
                      </div>

                      {!activeLead.outreachDraft ||
                      activeLead.outreachDraft.status === "rejected" ? (
                        <div className="space-y-3">
                          <div className="space-y-1.5">
                            <Label htmlFor="outreach-channel">
                              Pilih kanal outreach
                            </Label>
                            <Select
                              items={outreachChannelItems}
                              onValueChange={(value) => {
                                if (value !== null) {
                                  setOutreachChannel(
                                    value === "whatsapp" ? "whatsapp" : "email",
                                  );
                                }
                              }}
                              value={outreachChannel}
                            >
                              <SelectTrigger id="outreach-channel" size="sm">
                                <SelectValue placeholder="Pilih kanal" />
                              </SelectTrigger>
                              <SelectContent>
                                {outreachChannelItems.map((item) => (
                                  <SelectItem
                                    key={item.value}
                                    value={item.value}
                                  >
                                    {item.label}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>

                          <Button
                            className="min-h-11 w-full sm:min-h-9"
                            disabled={busyAction !== null}
                            onClick={() =>
                              runOutreachAction(
                                activeLead.id,
                                {
                                  action: "generate",
                                  channel: outreachChannel,
                                },
                                `Draf outreach untuk ${activeLead.companyName} dibuat dan menunggu persetujuan.`,
                              )
                            }
                            size="sm"
                            type="button"
                          >
                            {busyAction === "generate"
                              ? "Menyusun Draf..."
                              : "Buat Draf Outreach"}
                          </Button>
                        </div>
                      ) : activeLead.outreachDraft.status === "approved" ? (
                        <div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5 text-xs dark:border-emerald-500/30 dark:bg-emerald-950/25">
                          <div className="flex items-center justify-between gap-2 font-medium">
                            <span>
                              Outreach{" "}
                              {activeLead.outreachDraft.channel === "whatsapp"
                                ? "WhatsApp"
                                : "Email"}{" "}
                              {deliveryLabel(
                                activeLead.outreachDraft.delivery?.status ??
                                  null,
                              )}
                            </span>
                            {activeLead.outreachDraft.citedFacts[0] ? (
                              <span className="font-mono">
                                {activeLead.outreachDraft.citedFacts[0].key} · v
                                {activeLead.outreachDraft.citedFacts[0].version}
                              </span>
                            ) : null}
                          </div>
                          <p className="text-foreground leading-relaxed whitespace-pre-wrap">
                            {activeLead.outreachDraft.body}
                          </p>
                          {activeLead.outreachDraft.delivery ? (
                            <DeliveryProblem
                              error={activeLead.outreachDraft.delivery.error}
                              messageId={
                                activeLead.outreachDraft.delivery.messageId
                              }
                              onRetried={() => window.location.reload()}
                              status={activeLead.outreachDraft.delivery.status}
                            />
                          ) : null}
                          <Button
                            className="min-h-9"
                            nativeButton={false}
                            render={<Link href="/inbox" />}
                            size="sm"
                            variant="outline"
                          >
                            Lihat di Inbox
                          </Button>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          <div className="space-y-2 rounded-xl border border-amber-300/90 bg-amber-50/80 p-3.5 dark:border-amber-500/35 dark:bg-amber-950/30">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                              <span className="font-medium text-amber-950 dark:text-amber-200">
                                Draf{" "}
                                {activeLead.outreachDraft.channel === "whatsapp"
                                  ? "WhatsApp"
                                  : "Email"}{" "}
                                (Menunggu Persetujuan)
                              </span>
                              {activeLead.outreachDraft.citedFacts[0] ? (
                                <span className="font-mono text-amber-900/80 dark:text-amber-300/85">
                                  {activeLead.outreachDraft.citedFacts[0].key} ·
                                  v
                                  {
                                    activeLead.outreachDraft.citedFacts[0]
                                      .version
                                  }
                                </span>
                              ) : null}
                            </div>

                            {editingOutreach ? (
                              <div className="space-y-2">
                                {activeLead.outreachDraft.channel ===
                                "email" ? (
                                  <div className="space-y-1">
                                    <Label htmlFor="outreach-subject">
                                      Subjek Email
                                    </Label>
                                    <Input
                                      className="bg-background h-10"
                                      id="outreach-subject"
                                      onChange={(event) =>
                                        setEditedOutreachSubject(
                                          event.target.value,
                                        )
                                      }
                                      value={editedOutreachSubject}
                                    />
                                  </div>
                                ) : null}
                                <div className="space-y-1">
                                  <Label htmlFor="outreach-body">
                                    Isi Pesan
                                  </Label>
                                  <Textarea
                                    className="bg-background min-h-28"
                                    id="outreach-body"
                                    onChange={(event) =>
                                      setEditedOutreachBody(event.target.value)
                                    }
                                    value={editedOutreachBody}
                                  />
                                </div>
                              </div>
                            ) : (
                              <>
                                {activeLead.outreachDraft.subject ? (
                                  <p className="text-xs font-medium text-amber-950 dark:text-amber-100">
                                    Subjek: {activeLead.outreachDraft.subject}
                                  </p>
                                ) : null}
                                <p className="text-xs leading-relaxed whitespace-pre-wrap text-amber-950 dark:text-amber-50">
                                  {activeLead.outreachDraft.body}
                                </p>
                              </>
                            )}
                          </div>

                          {automationPaused ? (
                            <p className="text-destructive text-xs">
                              Tombol Krisis aktif. Nonaktifkan Tombol Krisis di
                              header untuk menyetujui pengiriman outreach.
                            </p>
                          ) : null}

                          {needsEndorsement ? (
                            <EndorseClaimsField
                              checked={endorseClaims}
                              id="outreach-endorse"
                              onChange={setEndorseClaims}
                            />
                          ) : null}

                          {activeLead.outreachDraft.channel === "whatsapp" ? (
                            <div className="space-y-1">
                              <Label htmlFor="outreach-template">
                                Template WhatsApp (wajib untuk pesan pertama)
                              </Label>
                              <Input
                                className="h-11 md:h-9"
                                id="outreach-template"
                                onChange={(event) =>
                                  setTemplateName(event.target.value)
                                }
                                placeholder="Nama template yang disetujui Meta"
                                value={templateName}
                              />
                            </div>
                          ) : null}

                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex gap-2">
                              <Button
                                className="min-h-11 sm:min-h-9"
                                disabled={busyAction !== null}
                                onClick={() => {
                                  if (editingOutreach) {
                                    setEditingOutreach(false);
                                  } else {
                                    setEditedOutreachSubject(
                                      activeLead.outreachDraft?.subject ?? "",
                                    );
                                    setEditedOutreachBody(
                                      activeLead.outreachDraft?.body ?? "",
                                    );
                                    setEditingOutreach(true);
                                  }
                                }}
                                size="sm"
                                type="button"
                                variant="outline"
                              >
                                {editingOutreach ? "Batal" : "Sunting Draf"}
                              </Button>

                              <Button
                                className="min-h-11 sm:min-h-9"
                                disabled={busyAction !== null}
                                onClick={() =>
                                  runOutreachAction(
                                    activeLead.id,
                                    {
                                      action: "reject",
                                      approvalId:
                                        activeLead.outreachDraft!.approvalId,
                                    },
                                    "Draf outreach ditolak.",
                                  )
                                }
                                size="sm"
                                type="button"
                                variant="ghost"
                              >
                                Tolak
                              </Button>
                            </div>

                            <Button
                              className="min-h-11 sm:min-h-9"
                              disabled={busyAction !== null || automationPaused}
                              onClick={() =>
                                runOutreachAction(
                                  activeLead.id,
                                  {
                                    action: "approve_and_send",
                                    approvalId:
                                      activeLead.outreachDraft!.approvalId,
                                    subject: editingOutreach
                                      ? editedOutreachSubject
                                      : (activeLead.outreachDraft!.subject ??
                                        undefined),
                                    body: editingOutreach
                                      ? editedOutreachBody
                                      : activeLead.outreachDraft!.body,
                                  },
                                  `Outreach untuk ${activeLead.companyName} disetujui dan masuk Inbox.`,
                                )
                              }
                              size="sm"
                              type="button"
                            >
                              {busyAction === "approve_and_send"
                                ? "Mengirim..."
                                : "Setujui & Kirim"}
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ) : null}
            </div>
          )}
        </TabsContent>

        {/* Tab Impor CSV */}
        <TabsContent className="mt-4 space-y-5" value="import">
          <Card>
            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <CardTitle>Impor Prospek dari CSV</CardTitle>
                <CardDescription>
                  Unggah file CSV atau tempel datanya. Sistem otomatis
                  mendeteksi duplikat email/telepon per brand dan menghitung
                  skor ICP untuk setiap baris.
                </CardDescription>
              </div>
              <Button
                className="min-h-11 shrink-0 sm:min-h-9"
                onClick={handleDownloadSampleCsv}
                size="sm"
                type="button"
                variant="outline"
              >
                <HugeiconsIcon aria-hidden="true" icon={Download01Icon} />
                <span>Unduh Contoh CSV</span>
              </Button>
            </CardHeader>
            <CardContent>
              <form
                className="space-y-4"
                noValidate
                onSubmit={csvForm.handleSubmit(handleCsvImport)}
              >
                <div className="space-y-1.5">
                  <Label htmlFor="csv-file-input">Pilih file .csv</Label>
                  <Input
                    accept=".csv,text/csv"
                    className="h-11 py-2 md:h-10"
                    id="csv-file-input"
                    onChange={handleCsvFileChange}
                    type="file"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="csv-text-input">
                    Atau tempel isi CSV (header: company_name, contact_email,
                    contact_phone, source_url)
                  </Label>
                  <Textarea
                    aria-invalid={Boolean(csvForm.formState.errors.csvText)}
                    className="min-h-40 font-mono text-xs"
                    id="csv-text-input"
                    placeholder={SAMPLE_LEADS_CSV}
                    {...csvForm.register("csvText")}
                  />
                  {csvForm.formState.errors.csvText ? (
                    <p className="text-destructive text-xs">
                      {csvForm.formState.errors.csvText.message}
                    </p>
                  ) : null}
                </div>

                <div className="flex justify-end">
                  <Button
                    className="min-h-11 sm:min-h-9"
                    disabled={csvForm.formState.isSubmitting}
                    size="sm"
                    type="submit"
                  >
                    <HugeiconsIcon aria-hidden="true" icon={Upload01Icon} />
                    <span>
                      {csvForm.formState.isSubmitting
                        ? "Mengimpor & Menilai..."
                        : "Impor & Deduplikasi CSV"}
                    </span>
                  </Button>
                </div>
              </form>

              {csvSummary ? (
                <div className="border-border mt-5 space-y-2 rounded-xl border p-4 text-xs">
                  <p className="font-medium">
                    Ringkasan Impor: {csvSummary.importedCount} masuk,{" "}
                    {csvSummary.skippedDuplicates} duplikat dilewati,{" "}
                    {csvSummary.invalidRows.length} baris tidak valid.
                  </p>
                  {csvSummary.invalidRows.length > 0 ? (
                    <ul className="text-destructive space-y-1">
                      {csvSummary.invalidRows.slice(0, 5).map((item) => (
                        <li key={item.rowNumber}>
                          Baris {item.rowNumber}: {item.reason}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              ) : null}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tab Safe Scraper */}
        <TabsContent className="mt-4 space-y-5" value="scrape">
          <CompanySearchPanel
            onPick={(urls) => {
              scrapeForm.setValue("urlsText", urls.join("\n"), {
                shouldValidate: true,
              });
              scrapeForm.setFocus("urlsText");
            }}
          />
          <Card>
            <CardHeader>
              <CardTitle>Ekstrak Kontak Publik Situs Perusahaan</CardTitle>
              <CardDescription>
                Safe Scraper memvalidasi DNS untuk mencegah SSRF (menolak IP
                privat, loopback, dan metadata cloud), mematuhi{" "}
                <code className="font-mono">robots.txt</code>, serta menyimpan{" "}
                <code className="font-mono">source_url</code> pada tiap prospek.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <AgentThinkingSwitch
                active={scrapeForm.formState.isSubmitting}
                steps={SCRAPE_STEPS}
                title="Safe Scraper & AI sedang memproses URL"
              >
                <form
                  className="space-y-4"
                  noValidate
                  onSubmit={scrapeForm.handleSubmit(handleScrapeSubmit)}
                >
                  <div className="space-y-1.5">
                    <Label htmlFor="scrape-urls">
                      Daftar URL target (1 sampai 5 URL, pisahkan per baris)
                    </Label>
                    <Textarea
                      aria-invalid={Boolean(scrapeForm.formState.errors.urlsText)}
                      className="min-h-28 font-mono text-xs"
                      id="scrape-urls"
                      placeholder={
                        "https://perusahaan-target.id/kontak\nhttps://mitra-b2b.co.id"
                      }
                      {...scrapeForm.register("urlsText")}
                    />
                    {scrapeForm.formState.errors.urlsText ? (
                      <p className="text-destructive text-xs">
                        {scrapeForm.formState.errors.urlsText.message}
                      </p>
                    ) : null}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="scrape-keywords">
                      Kata kunci ICP tambahan (opsional)
                    </Label>
                    <Input
                      className="h-11 md:h-9"
                      id="scrape-keywords"
                      placeholder="Contoh: distributor, manufaktur, kargo, gudang"
                      {...scrapeForm.register("icpKeywords")}
                    />
                  </div>

                  <div className="flex justify-end">
                    <Button
                      className="min-h-11 sm:min-h-9"
                      disabled={scrapeForm.formState.isSubmitting}
                      size="sm"
                      type="submit"
                    >
                      Jalankan Safe Scraper
                    </Button>
                  </div>
                </form>
              </AgentThinkingSwitch>

              {scrapeSkipped.length > 0 ? (
                <div className="border-border mt-5 space-y-2 rounded-xl border p-4 text-xs">
                  <p className="font-medium">
                    URL yang dilewati atau diblokir ({scrapeSkipped.length}):
                  </p>
                  <ul className="text-muted-foreground space-y-1">
                    {scrapeSkipped.map((item) => (
                      <li className="font-mono" key={item.url}>
                        {item.url}: {item.reason}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </CardContent>
          </Card>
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
            <AlertDialogTitle>
              Hapus prospek {deleteTarget?.companyName}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Prospek beserta riwayat skornya akan dihapus dari daftar brand
              ini.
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
              {deleting ? "Menghapus..." : "Hapus Prospek"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
