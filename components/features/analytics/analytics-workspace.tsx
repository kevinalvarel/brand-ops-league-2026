"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  Add01Icon,
  Alert02Icon,
  CheckmarkCircle02Icon,
  Copy01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { Controller, useForm } from "react-hook-form";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { ContentIdeasPanel } from "@/components/features/analytics/content-ideas-panel";
import { AgentThinkingSwitch } from "@/components/ui/agent-thinking-switch";
import { GuestEntryButton } from "@/components/ui/guest-entry-button";
import { type ThinkingStep } from "@/components/ui/thinking-step";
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
import type { AnalyticsData } from "@/lib/analytics/queries";
import { getChannelDisplayLabel } from "@/lib/validations/content";
import {
  createDealSchema,
  type CreateDealInput,
  formatRupiahId,
  getDealStatusLabel,
} from "@/lib/validations/publisher-analytics";

export type AnalyticsTabKey = "attribution" | "suggestions";

const ANALYZE_STEPS: ThinkingStep[] = [
  {
    label: "Mengumpulkan metrik atribusi & transaksi",
    detail: "Membaca klik /r/[code], prospek tertaut, dan nilai deal open/won",
    ms: 1200,
  },
  {
    label: "Menyusun rekomendasi revisi di Gemini",
    detail: "Merumuskan saran langkah berikutnya berbasis angka nyata",
    ms: 2400,
  },
];

const emptySubscribe = () => () => {};

function useIsClient() {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
}

export function AnalyticsWorkspace({
  hasSession,
  brandName,
  initialData,
  isSampleData = false,
  initialTab = "attribution",
}: {
  hasSession: boolean;
  brandName: string | null;
  initialData: AnalyticsData | null;
  isSampleData?: boolean;
  initialTab?: AnalyticsTabKey;
}) {
  const router = useRouter();
  const isClient = useIsClient();
  const [activeTab, setActiveTab] = useState<AnalyticsTabKey>(initialTab);
  const [data, setData] = useState<AnalyticsData | null>(initialData);
  const [showDealForm, setShowDealForm] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [busyDealId, setBusyDealId] = useState<string | null>(null);
  const [analyzingAi, setAnalyzingAi] = useState(false);
  const [analysisMode, setAnalysisMode] = useState<
    "agent_gemini" | "deterministic_fallback" | null
  >(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const dealForm = useForm<CreateDealInput>({
    resolver: zodResolver(createDealSchema),
    mode: "onTouched",
    defaultValues: {
      leadId: initialData?.leads[0]?.id ?? "",
      title: "",
      valueAmount: "",
      status: "open",
    },
  });

  async function handleCopyAttributionUrl(code: string) {
    try {
      const url = `${window.location.origin}/r/${code}`;
      await navigator.clipboard.writeText(url);
      setCopiedCode(code);
      setTimeout(() => {
        setCopiedCode((curr) => (curr === code ? null : curr));
      }, 2000);
    } catch {
      setErrorMessage("Clipboard tidak diizinkan oleh browser.");
    }
  }

  async function handleCreateDeal(values: CreateDealInput) {
    setErrorMessage(null);
    setNotice(null);
    try {
      const response = await fetch("/api/analytics/deals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const result = (await response.json().catch(() => null)) as {
        error?: string;
        analytics?: AnalyticsData;
      } | null;

      if (!response.ok || !result?.analytics) {
        setErrorMessage(result?.error ?? "Gagal menambah transaksi.");
        return;
      }

      setData(result.analytics);
      setShowDealForm(false);
      dealForm.reset({
        leadId: result.analytics.leads[0]?.id ?? "",
        title: "",
        valueAmount: "",
        status: "open",
      });
      setNotice("Peluang transaksi baru berhasil dicatat.");
      router.refresh();
    } catch {
      setErrorMessage("Koneksi terputus saat menyimpan transaksi.");
    }
  }

  async function handleUpdateDealStatus(
    dealId: string,
    status: "open" | "won" | "lost"
  ) {
    setBusyDealId(dealId);
    setErrorMessage(null);
    setNotice(null);
    try {
      const response = await fetch(`/api/analytics/deals/${dealId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const result = (await response.json().catch(() => null)) as {
        error?: string;
        analytics?: AnalyticsData;
      } | null;

      if (!response.ok || !result?.analytics) {
        setErrorMessage(result?.error ?? "Gagal memperbarui status transaksi.");
        return;
      }

      setData(result.analytics);
      setNotice(`Status transaksi diperbarui menjadi ${getDealStatusLabel(status)}.`);
      router.refresh();
    } catch {
      setErrorMessage("Koneksi terputus saat memperbarui transaksi.");
    } finally {
      setBusyDealId(null);
    }
  }

  async function handleRunAiAnalysis() {
    setAnalyzingAi(true);
    setErrorMessage(null);
    setNotice(null);
    try {
      const response = await fetch("/api/analytics/analyze", {
        method: "POST",
      });
      const result = (await response.json().catch(() => null)) as {
        error?: string;
        analytics?: AnalyticsData;
        mode?: "agent_gemini" | "deterministic_fallback";
      } | null;

      if (!response.ok || !result?.analytics) {
        setErrorMessage(result?.error ?? "Gagal menjalankan analisis performa.");
        return;
      }

      setData(result.analytics);
      setAnalysisMode(result.mode ?? null);
      setNotice(
        result.mode === "agent_gemini"
          ? "Saran revisi kampanye diperbarui oleh Gemini Analyst Agent."
          : "Saran revisi diperbarui dengan analisis basis data deterministik.",
      );
      router.refresh();
    } catch {
      setErrorMessage("Koneksi terputus saat menjalankan analisis performa.");
    } finally {
      setAnalyzingAi(false);
    }
  }

  if (!hasSession || !brandName || !data) {
    return (
      <div className="mx-auto flex w-full max-w-3xl p-4 sm:p-6">
        <Card className="w-full">
          <CardHeader>
            <CardTitle>Analytics Memerlukan Sesi Aktif</CardTitle>
            <CardDescription>
              Masuk dengan akun Anda atau mulai mode tamu untuk melihat jejak
              konten organik ke transaksi dan saran revisi kampanye.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 sm:flex-row">
            <GuestEntryButton className="min-h-11 sm:min-h-10" />
            <Button
              className="min-h-11 sm:min-h-10"
              nativeButton={false}
              render={<Link href="/login?next=/analytics" />}
              variant="outline"
            >
              Masuk Akun
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const dealStatusItems = [
    { value: "open", label: "Terbuka (Open)" },
    { value: "won", label: "Berhasil (Won)" },
    { value: "lost", label: "Gagal (Lost)" },
  ];
  const leadItems = data.leads.map((lead) => ({
    value: lead.id,
    label: lead.companyName,
  }));

  const funnelChartData = [
    { name: "Klik tautan", value: data.summary.totalClicks, color: "#2563eb" },
    {
      name: "Calon klien masuk",
      value: data.summary.attributedLeadsTotal,
      color: "#7c3aed",
    },
    {
      name: "Penawaran berjalan",
      value:
        data.summary.dealsOpen +
        data.summary.dealsWon +
        data.summary.dealsLost,
      color: "#d97706",
    },
    {
      name: "Penjualan berhasil",
      value: data.summary.dealsWon,
      color: "#15803d",
    },
  ];
  const hasFunnelData = funnelChartData.some((item) => item.value > 0);

  return (
    <div className="mx-auto flex w-full max-w-[1680px] flex-col gap-5 px-4 py-5 sm:px-6 lg:px-7">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xl font-semibold tracking-tight">
              Laporan &amp; Atribusi
            </h2>
            {isSampleData ? (
              <Badge variant="outline">Data contoh (sintetis)</Badge>
            ) : null}
          </div>
          <p className="text-muted-foreground text-sm">
            Jejak konten organik lewat tautan berkode{" "}
            <code className="font-mono">/r/[code]</code> sampai status transaksi.
            {isSampleData
              ? " Angka awal berasal dari data contoh. Klik dan prospek baru ikut dihitung."
              : ""}
          </p>
        </div>

        {data.leads.length > 0 ? (
          <Button
            className="min-h-11 shrink-0 sm:min-h-9"
            onClick={() => {
              setActiveTab("attribution");
              setShowDealForm((prev) => !prev);
            }}
            size="sm"
            type="button"
            variant="outline"
          >
            <HugeiconsIcon aria-hidden="true" icon={Add01Icon} />
            <span>{showDealForm ? "Tutup Form" : "Catat Transaksi"}</span>
          </Button>
        ) : null}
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

      {/* Funnel Summary (real DB counts only, no fake deltas) */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="border-border bg-card rounded-xl border p-4">
          <p className="text-muted-foreground text-xs">Konten (Terbit / Total)</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">
            {data.summary.publishedTotal} / {data.summary.draftsTotal}
          </p>
        </div>
        <div className="border-border bg-card rounded-xl border p-4">
          <p className="text-muted-foreground text-xs">Klik Tautan /r/[code]</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">
            {data.summary.totalClicks}
          </p>
        </div>
        <div className="border-border bg-card rounded-xl border p-4">
          <p className="text-muted-foreground text-xs">Prospek Tertaut / Total</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">
            {data.summary.attributedLeadsTotal} / {data.summary.leadsTotal}
          </p>
        </div>
        <div className="border-border bg-card rounded-xl border p-4">
          <p className="text-muted-foreground text-xs">
            Pipeline Aktif ({data.summary.dealsWon} Won)
          </p>
          <p className="mt-1 text-lg font-semibold tabular-nums">
            {formatRupiahId(data.summary.pipelineValue)}
          </p>
        </div>
      </div>

      <Tabs
        onValueChange={(value) => setActiveTab(value as AnalyticsTabKey)}
        value={activeTab}
      >
        <TabsList>
          <TabsTrigger value="attribution">
            Jejak Konten ke Transaksi
          </TabsTrigger>
          <TabsTrigger value="suggestions">
            Saran Revisi ({data.suggestions.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent className="mt-4 space-y-5" value="attribution">
          {hasFunnelData ? (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">
                  Corong Promosi ke Penjualan
                </CardTitle>
                <CardDescription>
                  Perbandingan jumlah klik tautan berkode, calon klien tertaut,
                  penawaran berjalan, dan penjualan berhasil.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {isClient ? (
                  <div className="h-[220px] w-full min-w-0">
                    <ResponsiveContainer height="100%" width="100%">
                      <BarChart
                        data={funnelChartData}
                        layout="vertical"
                        margin={{ top: 4, right: 24, left: 16, bottom: 4 }}
                      >
                        <CartesianGrid
                          horizontal={false}
                          stroke="var(--border)"
                          strokeDasharray="3 3"
                        />
                        <XAxis
                          allowDecimals={false}
                          axisLine={false}
                          tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
                          tickLine={false}
                          type="number"
                        />
                        <YAxis
                          axisLine={false}
                          dataKey="name"
                          tick={{ fill: "var(--foreground)", fontSize: 12 }}
                          tickLine={false}
                          type="category"
                          width={136}
                        />
                        <Tooltip
                          cursor={{ fill: "var(--secondary)", opacity: 0.55 }}
                          formatter={(value) => [String(value ?? 0), "Jumlah"]}
                        />
                        <Bar
                          dataKey="value"
                          isAnimationActive={false}
                          maxBarSize={28}
                          radius={[0, 6, 6, 0]}
                        >
                          {funnelChartData.map((entry) => (
                            <Cell fill={entry.color} key={entry.name} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <div className="bg-secondary/40 h-[220px] w-full animate-pulse rounded-xl" />
                )}
              </CardContent>
            </Card>
          ) : null}

          {showDealForm ? (
            <Card>
              <CardHeader>
                <CardTitle>Catat Peluang Transaksi Baru</CardTitle>
                <CardDescription>
                  Transaksi otomatis mewarisi tautan atribusi dari prospek bila
                  tersedia.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form
                  className="space-y-4"
                  noValidate
                  onSubmit={dealForm.handleSubmit(handleCreateDeal)}
                >
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="deal-lead">Prospek</Label>
                      <Controller
                        control={dealForm.control}
                        name="leadId"
                        render={({ field }) => (
                          <Select
                            items={leadItems}
                            onValueChange={(value) => {
                              if (value !== null) {
                                field.onChange(value);
                              }
                            }}
                            value={field.value}
                          >
                            <SelectTrigger id="deal-lead" size="sm">
                              <SelectValue placeholder="Pilih prospek" />
                            </SelectTrigger>
                            <SelectContent>
                              {data.leads.map((lead) => (
                                <SelectItem key={lead.id} value={lead.id}>
                                  {lead.companyName}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        )}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="deal-status">Status</Label>
                      <Controller
                        control={dealForm.control}
                        name="status"
                        render={({ field }) => (
                          <Select
                            items={dealStatusItems}
                            onValueChange={(value) => {
                              if (value !== null) {
                                field.onChange(value);
                              }
                            }}
                            value={field.value}
                          >
                            <SelectTrigger id="deal-status" size="sm">
                              <SelectValue placeholder="Pilih status" />
                            </SelectTrigger>
                            <SelectContent>
                              {dealStatusItems.map((item) => (
                                <SelectItem key={item.value} value={item.value}>
                                  {item.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        )}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="deal-title">Judul peluang</Label>
                      <Input
                        aria-invalid={Boolean(dealForm.formState.errors.title)}
                        className="h-11 md:h-9"
                        id="deal-title"
                        placeholder="Contoh: Kontrak distribusi kargo Q1"
                        {...dealForm.register("title")}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="deal-value">Nilai transaksi (IDR)</Label>
                      <Input
                        aria-invalid={Boolean(
                          dealForm.formState.errors.valueAmount
                        )}
                        className="h-11 md:h-9"
                        id="deal-value"
                        inputMode="numeric"
                        placeholder="25000000"
                        {...dealForm.register("valueAmount")}
                      />
                    </div>
                  </div>
                  <div className="flex justify-end gap-2">
                    <Button
                      className="min-h-11 sm:min-h-9"
                      onClick={() => setShowDealForm(false)}
                      size="sm"
                      type="button"
                      variant="ghost"
                    >
                      Batal
                    </Button>
                    <Button
                      className="min-h-11 sm:min-h-9"
                      disabled={dealForm.formState.isSubmitting}
                      size="sm"
                      type="submit"
                    >
                      {dealForm.formState.isSubmitting
                        ? "Menyimpan..."
                        : "Simpan Transaksi"}
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          ) : null}

          <Card className="py-0">
            <div className="px-4 pt-4 pb-3">
              <h3 className="text-sm font-semibold">
                Tautan Atribusi Konten (/r/[code])
              </h3>
            </div>
            {data.attributions.length === 0 ? (
              <CardContent className="pb-5">
                <p className="text-muted-foreground text-sm">
                  Belum ada tautan berkode. Terbitkan konten melalui Publisher
                  agar tautan atribusi otomatis dibuat.
                </p>
              </CardContent>
            ) : (
              <div
                aria-label="Tabel atribusi konten"
                className="overflow-x-auto"
                role="region"
                tabIndex={0}
              >
                <Table>
                  <TableCaption className="sr-only">
                    Daftar tautan atribusi beserta klik, prospek, dan transaksi.
                  </TableCaption>
                  <TableHeader>
                    <TableRow>
                      <TableHead scope="col">Kode Tautan</TableHead>
                      <TableHead scope="col">Konten Asal</TableHead>
                      <TableHead scope="col">Klik</TableHead>
                      <TableHead scope="col">Prospek</TableHead>
                      <TableHead scope="col">Deal (Won)</TableHead>
                      <TableHead scope="col">Aksi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.attributions.map((attr) => (
                      <TableRow key={attr.id}>
                        <TableCell className="font-mono text-xs font-medium">
                          /r/{attr.code}
                        </TableCell>
                        <TableCell className="min-w-[200px] whitespace-normal">
                          <div className="text-xs font-medium">
                            {attr.channel
                              ? getChannelDisplayLabel(attr.channel)
                              : "Tautan Kampanye"}
                          </div>
                          <p className="text-muted-foreground line-clamp-1 text-xs">
                            {attr.captionPreview ?? attr.targetUrl}
                          </p>
                        </TableCell>
                        <TableCell className="font-mono text-xs tabular-nums">
                          {attr.clicks}
                        </TableCell>
                        <TableCell className="font-mono text-xs tabular-nums">
                          {attr.leadsCount}
                        </TableCell>
                        <TableCell className="font-mono text-xs tabular-nums">
                          {attr.dealsCount} ({attr.wonCount})
                        </TableCell>
                        <TableCell>
                          <Button
                            className="min-h-11 sm:min-h-8"
                            onClick={() =>
                              void handleCopyAttributionUrl(attr.code)
                            }
                            size="sm"
                            type="button"
                            variant="outline"
                          >
                            <HugeiconsIcon
                              aria-hidden="true"
                              icon={
                                copiedCode === attr.code
                                  ? CheckmarkCircle02Icon
                                  : Copy01Icon
                              }
                            />
                            <span>
                              {copiedCode === attr.code
                                ? "Tersalin"
                                : "Salin URL"}
                            </span>
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </Card>

          <Card className="py-0">
            <div className="px-4 pt-4 pb-3">
              <h3 className="text-sm font-semibold">Status Transaksi (Deals)</h3>
            </div>
            {data.deals.length === 0 ? (
              <CardContent className="pb-5">
                <p className="text-muted-foreground text-sm">
                  Belum ada peluang transaksi tercatat.
                </p>
              </CardContent>
            ) : (
              <div
                aria-label="Tabel status transaksi"
                className="overflow-x-auto"
                role="region"
                tabIndex={0}
              >
                <Table>
                  <TableCaption className="sr-only">
                    Daftar transaksi beserta nilai dan kontrol pembaruan status.
                  </TableCaption>
                  <TableHeader>
                    <TableRow>
                      <TableHead scope="col">Transaksi</TableHead>
                      <TableHead scope="col">Prospek & Asal</TableHead>
                      <TableHead scope="col">Nilai</TableHead>
                      <TableHead scope="col">Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.deals.map((deal) => (
                      <TableRow key={deal.id}>
                        <TableCell className="min-w-[200px] font-medium whitespace-normal">
                          {deal.title}
                        </TableCell>
                        <TableCell className="whitespace-normal">
                          <div className="text-xs">{deal.companyName}</div>
                          {deal.attributionCode ? (
                            <div className="text-muted-foreground font-mono text-[11px]">
                              /r/{deal.attributionCode}
                            </div>
                          ) : null}
                        </TableCell>
                        <TableCell className="font-mono text-xs tabular-nums">
                          {formatRupiahId(deal.valueAmount)}
                        </TableCell>
                        <TableCell className="min-w-[160px]">
                          <Label
                            className="sr-only"
                            htmlFor={`deal-status-${deal.id}`}
                          >
                            Status transaksi {deal.title}
                          </Label>
                          <Select
                            disabled={busyDealId === deal.id}
                            items={dealStatusItems}
                            onValueChange={(value) => {
                              if (value !== null) {
                                void handleUpdateDealStatus(
                                  deal.id,
                                  value as "open" | "won" | "lost",
                                );
                              }
                            }}
                            value={deal.status}
                          >
                            <SelectTrigger
                              id={`deal-status-${deal.id}`}
                              size="sm"
                            >
                              <SelectValue placeholder="Pilih status" />
                            </SelectTrigger>
                            <SelectContent>
                              {dealStatusItems.map((item) => (
                                <SelectItem key={item.value} value={item.value}>
                                  {item.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </Card>
        </TabsContent>

        <TabsContent className="mt-4 space-y-4" value="suggestions">
          <AgentThinkingSwitch
            active={analyzingAi}
            steps={ANALYZE_STEPS}
            title="Analyst Agent sedang mengevaluasi funnel"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-muted-foreground text-xs">
                Rekomendasi revisi kampanye disusun dari data klik tautan{" "}
                <code className="font-mono">/r/[code]</code>, prospek, dan
                status transaksi nyata brand Anda.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline">
                  {analysisMode === "agent_gemini"
                    ? "Gemini AI"
                    : "Basis Data Nyata"}
                </Badge>
                <Button
                  className="min-h-11 sm:min-h-8"
                  disabled={analyzingAi}
                  onClick={() => void handleRunAiAnalysis()}
                  size="sm"
                  type="button"
                  variant="outline"
                >
                  Analisis Ulang dengan Gemini
                </Button>
              </div>
            </div>
          </AgentThinkingSwitch>

          <div className="grid gap-4 md:grid-cols-2">
            {data.suggestions.map((suggestion) => (
              <Card key={suggestion.id}>
                <CardHeader>
                  <CardTitle className="text-base">{suggestion.title}</CardTitle>
                  <CardDescription className="leading-relaxed">
                    {suggestion.rationale}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <Button
                    className="min-h-11 sm:min-h-9"
                    nativeButton={false}
                    render={<Link href={suggestion.actionHref} />}
                    size="sm"
                    variant="outline"
                  >
                    {suggestion.actionLabel}
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
          <ContentIdeasPanel />
        </TabsContent>
      </Tabs>
    </div>
  );
}

