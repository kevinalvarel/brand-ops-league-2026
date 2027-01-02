"use client";

import {
  Add01Icon,
  ArrowUpRight01Icon,
  Calendar03Icon,
  Download04Icon,
  File01Icon,
  InboxIcon,
  TaskDone01Icon,
  UserSearch01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Link from "next/link";
import { useMemo, useState, useSyncExternalStore } from "react";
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

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { AnalyticsData } from "@/lib/analytics/queries";
import type { DailyBrief } from "@/lib/dashboard/daily-brief";
import type { DashboardOverview } from "@/lib/dashboard/overview";
import {
  buildActivityBuckets,
  buildDashboardCsv,
  type DashboardRangeKey,
  formatDay,
} from "@/lib/dashboard/series";
import {
  formatDraftStatus,
  formatInfoCheckStatus,
} from "@/lib/ui-labels";
import { cn } from "@/lib/utils";
import { getChannelLabel } from "@/lib/validations/onboarding";
import { formatRupiahId } from "@/lib/validations/publisher-analytics";

export interface DashboardDraftPreview {
  id: string;
  channel: string;
  status: string;
  claimStatus: string;
  caption: string;
}

export interface DashboardLeadPreview {
  id: string;
  companyName: string;
  score: number;
}

interface DashboardRechartsWorkspaceProps {
  brandName: string;
  brandSubtitle: string;
  automationPaused: boolean;
  isGuest: boolean;
  waitingApprovalCount: number;
  overview: DashboardOverview;
  brief: DailyBrief;
  analyticsSummary: AnalyticsData["summary"];
  drafts: DashboardDraftPreview[];
  leads: DashboardLeadPreview[];
}

const numberFormat = new Intl.NumberFormat("id-ID");
const fmt = (value: number) => numberFormat.format(value);

const RANGE_OPTIONS: Array<{ value: DashboardRangeKey; label: string; days: number }> = [
  { value: "7d", label: "7 hari terakhir", days: 7 },
  { value: "14d", label: "14 hari terakhir", days: 14 },
  { value: "28d", label: "28 hari terakhir", days: 28 },
];

const SERIES_COLORS = {
  inbound: "#2563eb",
  newLeads: "#15803d",
  published: "#d97706",
  approvals: "#c45d3e",
} as const;

const DRAFT_STAGE_META = [
  { key: "draft", label: "Draf", color: "#2563eb" },
  { key: "ready", label: "Siap", color: "#7c3aed" },
  { key: "scheduled", label: "Terjadwal", color: "#d97706" },
  { key: "published", label: "Terbit", color: "#15803d" },
  { key: "on_hold", label: "Ditahan", color: "#b91c1c" },
] as const;

const emptySubscribe = () => () => {};

function useIsClient() {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
}

function getCompanyInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "CL";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0] ?? ""}${words[1][0] ?? ""}`.toUpperCase();
}

function sumTail(values: number[], count: number): number {
  const start = Math.max(0, values.length - count);
  let total = 0;
  for (let i = start; i < values.length; i += 1) {
    total += values[i] ?? 0;
  }
  return total;
}

function MiniSparkBars({
  values,
  color,
  isClient,
}: {
  values: number[];
  color: string;
  isClient: boolean;
}) {
  const recent = values.slice(-7);
  const max = Math.max(...recent, 1);
  const chartData = recent.map((v, idx) => ({
    idx,
    raw: v,
    display: v > 0 ? v : max * 0.08,
  }));

  if (!isClient) {
    return (
      <div
        aria-hidden="true"
        className="flex h-10 w-[76px] shrink-0 items-end gap-1"
      >
        {recent.map((_, idx) => (
          <span
            className="bg-secondary h-2 flex-1 rounded-sm"
            key={idx}
          />
        ))}
      </div>
    );
  }

  return (
    <div aria-hidden="true" className="h-10 w-[76px] shrink-0">
      <BarChart
        data={chartData}
        height={40}
        margin={{ top: 2, right: 0, bottom: 2, left: 0 }}
        width={76}
      >
        <Bar
          dataKey="display"
          isAnimationActive={false}
          maxBarSize={7}
          radius={[3, 3, 3, 3]}
        >
          {chartData.map((entry) => (
            <Cell
              fill={color}
              fillOpacity={entry.raw > 0 ? 1 : 0.22}
              key={entry.idx}
            />
          ))}
        </Bar>
      </BarChart>
    </div>
  );
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{
    name?: string;
    value?: number;
    color?: string;
    payload?: { rangeLabel?: string };
  }>;
  label?: string;
}

function ActivityTooltip({ active, payload, label }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) {
    return null;
  }
  const rangeLabel = payload[0]?.payload?.rangeLabel;

  return (
    <div className="bg-popover border-border min-w-44 rounded-xl border px-3 py-2.5 shadow-sm">
      <p className="text-foreground text-xs font-semibold">{label}</p>
      {rangeLabel && rangeLabel !== label ? (
        <p className="text-muted-foreground mt-0.5 text-[11px]">{rangeLabel}</p>
      ) : null}
      <ul className="mt-2 space-y-1">
        {payload.map((entry) => (
          <li
            className="flex items-center justify-between gap-4 text-xs"
            key={entry.name}
          >
            <span className="text-muted-foreground flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="size-2 shrink-0 rounded-full"
                style={{ backgroundColor: entry.color }}
              />
              {entry.name}
            </span>
            <span className="text-foreground font-semibold tabular-nums">
              {fmt(Number(entry.value ?? 0))}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function DashboardRechartsWorkspace({
  brandName,
  brandSubtitle,
  automationPaused,
  isGuest,
  waitingApprovalCount,
  overview,
  brief,
  analyticsSummary,
  drafts,
  leads,
}: DashboardRechartsWorkspaceProps) {
  const isClient = useIsClient();
  const [range, setRange] = useState<DashboardRangeKey>("28d");
  const [breakdownTab, setBreakdownTab] = useState<"drafts" | "funnel">("drafts");
  const [bottomTab, setBottomTab] = useState<"actions" | "drafts">("actions");

  const activeRangeMeta =
    RANGE_OPTIONS.find((item) => item.value === range) ?? RANGE_OPTIONS[2];

  const buckets = useMemo(
    () => buildActivityBuckets(overview, range),
    [overview, range],
  );

  const inboundTotal = useMemo(
    () => sumTail(overview.inbound, activeRangeMeta.days),
    [overview.inbound, activeRangeMeta.days],
  );
  const newLeadsTotal = useMemo(
    () => sumTail(overview.newLeads, activeRangeMeta.days),
    [overview.newLeads, activeRangeMeta.days],
  );
  const publishedInRange = useMemo(
    () => sumTail(overview.published, activeRangeMeta.days),
    [overview.published, activeRangeMeta.days],
  );
  const totalActivity = inboundTotal + newLeadsTotal + publishedInRange;
  const hasChartData = totalActivity > 0;

  const heldDraftCount = drafts.filter((d) => d.status === "on_hold").length;
  const publishedDraftCount = drafts.filter(
    (d) => d.status === "published",
  ).length;
  const warmLeadCount = leads.filter((l) => l.score >= 75).length;

  const readyOrPublishedRatio =
    drafts.length > 0
      ? Math.round(
          (drafts.filter((d) => d.status === "ready" || d.status === "scheduled" || d.status === "published").length /
            drafts.length) *
            100,
        )
      : 0;

  const draftBreakdown = DRAFT_STAGE_META.map((stage) => ({
    ...stage,
    count: drafts.filter((d) => d.status === stage.key).length,
  }));

  const dealTotal =
    analyticsSummary.dealsOpen +
    analyticsSummary.dealsWon +
    analyticsSummary.dealsLost;
  const funnelBreakdown = [
    {
      key: "clicks",
      label: "Klik tautan",
      count: analyticsSummary.totalClicks,
      color: "#2563eb",
    },
    {
      key: "leads",
      label: "Calon klien masuk",
      count: analyticsSummary.attributedLeadsTotal,
      color: "#7c3aed",
    },
    {
      key: "deals",
      label: "Penawaran berjalan",
      count: dealTotal,
      color: "#d97706",
    },
    {
      key: "won",
      label: "Penjualan berhasil",
      count: analyticsSummary.dealsWon,
      color: "#15803d",
    },
  ];

  const activeSegments =
    breakdownTab === "drafts" ? draftBreakdown : funnelBreakdown;
  const activeSegmentTotal = activeSegments.reduce(
    (sum, item) => sum + item.count,
    0,
  );

  const briefActions = [
    {
      label: "Persetujuan menunggu",
      hint: "Tinjau draf terbit atau balasan penting sebelum dikirim",
      count: brief.pendingApprovals,
      href: "/approvals",
    },
    {
      label: "Draf perlu diperbarui",
      hint: "Ada harga atau info yang berubah di Data Bisnis",
      count: brief.heldDrafts,
      href: "/studio/claims",
    },
    {
      label: "Pesan belum dijawab",
      hint: "Tindak lanjuti percakapan masuk di Kotak Masuk",
      count: brief.unanswered,
      href: "/inbox",
    },
    {
      label: "Calon klien potensial belum dihubungi",
      hint: "Siapkan pesan perkenalan di Calon Klien",
      count: brief.warmLeads,
      href: "/leads",
    },
    {
      label: "Batas balas WhatsApp hari ini",
      hint: "Segera balas sebelum lewat jendela 24 jam",
      count: brief.followUpsSoon,
      href: "/inbox",
    },
  ].filter((item) => item.count > 0);
  const totalBriefActions = briefActions.reduce((sum, item) => sum + item.count, 0);

  const rangeStartDay =
    overview.days[Math.max(0, overview.days.length - activeRangeMeta.days)] ??
    overview.today;
  const rangeDateCaption = `${formatDay(rangeStartDay, { day: "numeric", month: "short" })} - ${formatDay(overview.today, { day: "numeric", month: "short", year: "numeric" })}`;

  const kpiCards = [
    {
      label: "Perlu Persetujuan",
      value: waitingApprovalCount,
      note: waitingApprovalCount > 0 ? "Menunggu tinjauan" : "Semua beres",
      href: "/approvals",
      icon: TaskDone01Icon,
      color: SERIES_COLORS.approvals,
      series: overview.approvalsCreated,
    },
    {
      label: "Draf Konten",
      value: drafts.length,
      note:
        heldDraftCount > 0
          ? `${heldDraftCount} ditahan perlu revisi`
          : `${publishedDraftCount} sudah terbit`,
      href: heldDraftCount > 0 ? "/studio/claims" : "/studio",
      icon: File01Icon,
      color: SERIES_COLORS.published,
      series: overview.draftsCreated,
    },
    {
      label: "Pesan Belum Dibalas",
      value: brief.unanswered,
      note: `${fmt(inboundTotal)} masuk (${activeRangeMeta.days} hari)`,
      href: "/inbox",
      icon: InboxIcon,
      color: SERIES_COLORS.newLeads,
      series: overview.inbound,
    },
    {
      label: "Calon Klien",
      value: leads.length,
      note: `${warmLeadCount} sangat cocok (>=75%)`,
      href: "/leads",
      icon: UserSearch01Icon,
      color: SERIES_COLORS.inbound,
      series: overview.newLeads,
    },
  ] as const;

  function handleExportCsv() {
    const startIdx = Math.max(0, overview.days.length - activeRangeMeta.days);
    const csv = buildDashboardCsv({
      brandName,
      rangeLabel: rangeDateCaption,
      days: overview.days.slice(startIdx),
      inbound: overview.inbound.slice(startIdx),
      newLeads: overview.newLeads.slice(startIdx),
      published: overview.published.slice(startIdx),
      approvalsCreated: overview.approvalsCreated.slice(startIdx),
      draftsCreated: overview.draftsCreated.slice(startIdx),
      funnel: funnelBreakdown.map((item) => ({
        label: item.label,
        value: item.count,
      })),
    });
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `ringkasan-${brandName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${range}.csv`;
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="mx-auto flex w-full max-w-[1680px] flex-col gap-5 px-4 py-5 sm:px-6 lg:px-7">
      {/* Header Bar */}
      <section className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="break-words text-2xl font-semibold tracking-tight sm:text-[26px]">
              {brandName}
            </h2>
            <Badge variant={automationPaused ? "destructive" : "secondary"}>
              {automationPaused ? "Otomatis Dijeda" : "Otomatis Jalan"}
            </Badge>
          </div>
          <div className="text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-1 text-xs sm:text-sm">
            <span className="inline-flex items-center gap-1.5">
              <HugeiconsIcon
                aria-hidden="true"
                className="size-3.5 shrink-0"
                icon={Calendar03Icon}
              />
              <time dateTime={overview.today}>
                {formatDay(overview.today, {
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                })}
              </time>
            </span>
            {brandSubtitle ? (
              <>
                <span aria-hidden="true" className="hidden sm:inline">
                  ·
                </span>
                <span className="break-words">{brandSubtitle}</span>
              </>
            ) : null}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
          <Button
            className="min-h-11 rounded-xl px-3.5 sm:min-h-9"
            onClick={handleExportCsv}
            size="sm"
            type="button"
            variant="outline"
          >
            <HugeiconsIcon aria-hidden="true" icon={Download04Icon} />
            <span>Ekspor CSV</span>
          </Button>

          <Select
            items={RANGE_OPTIONS.map((opt) => ({
              value: opt.value,
              label: opt.label,
            }))}
            onValueChange={(value) => {
              if (value === "7d" || value === "14d" || value === "28d") {
                setRange(value);
              }
            }}
            value={range}
          >
            <SelectTrigger
              aria-label="Pilih rentang waktu grafik"
              className="bg-card h-11 min-w-40 rounded-xl sm:h-9"
              size="sm"
            >
              <SelectValue placeholder="28 hari terakhir" />
            </SelectTrigger>
            <SelectContent align="end">
              {RANGE_OPTIONS.map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Button
            className="min-h-11 rounded-xl px-4 sm:min-h-9"
            nativeButton={false}
            render={<Link href="/campaigns/brief" />}
            size="sm"
          >
            <HugeiconsIcon aria-hidden="true" icon={Add01Icon} />
            <span>Buat Promosi</span>
          </Button>
        </div>
      </section>

      {/* Row 1: 4 KPI cards with Recharts mini bar sparklines */}
      <section
        aria-label="Ringkasan angka utama"
        className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4 xl:gap-4"
      >
        {kpiCards.map((card) => (
          <Link
            className="bg-card border-border hover:bg-secondary/50 focus-visible:ring-ring flex min-w-0 flex-col justify-between gap-4 rounded-2xl border p-4 transition-colors outline-none focus-visible:ring-2 sm:p-5"
            href={card.href}
            key={card.label}
          >
            <div className="flex items-start justify-between gap-2">
              <span className="text-muted-foreground text-sm font-medium">
                {card.label}
              </span>
              <span className="text-muted-foreground shrink-0">
                <HugeiconsIcon
                  aria-hidden="true"
                  className="size-4"
                  icon={card.icon}
                />
              </span>
            </div>

            <div className="flex items-end justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <p className="text-foreground text-3xl leading-none font-semibold tracking-tight tabular-nums">
                  {fmt(card.value)}
                </p>
                <p className="text-muted-foreground truncate text-xs font-medium">
                  {card.note}
                </p>
              </div>
              <MiniSparkBars
                color={card.color}
                isClient={isClient}
                values={card.series}
              />
            </div>
          </Link>
        ))}
      </section>

      {/* Row 2: Main Analytics (8 : 4) */}
      <section className="grid grid-cols-1 gap-4 xl:grid-cols-12 xl:gap-5">
        {/* Left: Grouped Bar Chart (Appointment Volume equivalent) */}
        <div className="bg-card border-border flex min-w-0 flex-col gap-5 rounded-2xl border p-5 sm:p-6 xl:col-span-8">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-0.5">
              <h2 className="text-base font-semibold tracking-tight sm:text-lg">
                Aktivitas Promosi
              </h2>
              <p className="text-muted-foreground text-xs">{rangeDateCaption}</p>
            </div>

            <Link
              className="text-muted-foreground hover:text-foreground inline-flex min-h-11 items-center gap-1 text-xs font-medium transition-colors sm:min-h-0"
              href="/analytics"
            >
              <span>Lihat Laporan</span>
              <HugeiconsIcon
                aria-hidden="true"
                className="size-3.5"
                icon={ArrowUpRight01Icon}
              />
            </Link>
          </div>

          <div className="flex flex-col gap-6 lg:flex-row lg:items-stretch">
            {/* Left summary figures */}
            <div className="grid grid-cols-3 gap-4 border-b pb-4 lg:w-44 lg:shrink-0 lg:grid-cols-1 lg:content-between lg:gap-5 lg:border-r lg:border-b-0 lg:pr-5 lg:pb-0">
              <div className="min-w-0 space-y-0.5">
                <p className="text-foreground text-2xl font-semibold tracking-tight tabular-nums sm:text-3xl">
                  {fmt(totalActivity)}
                </p>
                <p className="text-muted-foreground text-xs leading-snug">
                  Total aktivitas ({activeRangeMeta.days} hari)
                </p>
              </div>
              <div className="min-w-0 space-y-0.5">
                <p className="text-foreground text-2xl font-semibold tracking-tight tabular-nums sm:text-3xl">
                  {readyOrPublishedRatio}%
                </p>
                <p className="text-muted-foreground text-xs leading-snug">
                  Draf siap / terbit
                </p>
              </div>
              <div className="min-w-0 space-y-0.5">
                <p className="text-foreground text-2xl font-semibold tracking-tight tabular-nums sm:text-3xl">
                  {fmt(analyticsSummary.totalClicks)}
                </p>
                <p className="text-muted-foreground text-xs leading-snug">
                  Klik tautan /r/[code]
                </p>
              </div>
            </div>

            {/* Right Recharts Grouped Bar Chart */}
            <div className="flex min-w-0 flex-1 flex-col gap-3">
              <div
                aria-hidden="true"
                className="flex flex-wrap items-center justify-end gap-x-4 gap-y-1.5 text-xs"
              >
                <span className="text-muted-foreground inline-flex items-center gap-1.5">
                  <span
                    className="size-2.5 rounded-full"
                    style={{ backgroundColor: SERIES_COLORS.inbound }}
                  />
                  Pesan masuk
                </span>
                <span className="text-muted-foreground inline-flex items-center gap-1.5">
                  <span
                    className="size-2.5 rounded-full"
                    style={{ backgroundColor: SERIES_COLORS.newLeads }}
                  />
                  Calon klien
                </span>
                <span className="text-muted-foreground inline-flex items-center gap-1.5">
                  <span
                    className="size-2.5 rounded-full"
                    style={{ backgroundColor: SERIES_COLORS.published }}
                  />
                  Konten terbit
                </span>
              </div>

              {!hasChartData ? (
                <div className="bg-secondary/40 border-border flex h-[250px] flex-col items-center justify-center gap-2 rounded-xl border border-dashed px-4 text-center">
                  <p className="text-foreground text-sm font-medium">
                    Belum ada aktivitas pada {activeRangeMeta.days} hari terakhir
                  </p>
                  <p className="text-muted-foreground max-w-sm text-xs">
                    Pesan masuk, calon klien baru, dan konten terbit akan
                    langsung muncul pada grafik ini.
                  </p>
                </div>
              ) : isClient ? (
                <div className="h-[250px] w-full min-w-0">
                  <ResponsiveContainer height="100%" width="100%">
                    <BarChart
                      barCategoryGap="24%"
                      barGap={6}
                      data={buckets}
                      margin={{ top: 8, right: 8, left: -18, bottom: 0 }}
                    >
                      <CartesianGrid
                        stroke="var(--border)"
                        strokeDasharray="3 3"
                        vertical={false}
                      />
                      <XAxis
                        axisLine={false}
                        dataKey="label"
                        tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
                        tickLine={false}
                        tickMargin={10}
                      />
                      <YAxis
                        allowDecimals={false}
                        axisLine={false}
                        tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
                        tickLine={false}
                      />
                      <Tooltip
                        content={<ActivityTooltip />}
                        cursor={{ fill: "var(--secondary)", opacity: 0.55 }}
                      />
                      <Bar
                        dataKey="inbound"
                        fill={SERIES_COLORS.inbound}
                        isAnimationActive={false}
                        maxBarSize={20}
                        name="Pesan masuk"
                        radius={[4, 4, 0, 0]}
                      />
                      <Bar
                        dataKey="newLeads"
                        fill={SERIES_COLORS.newLeads}
                        isAnimationActive={false}
                        maxBarSize={20}
                        name="Calon klien"
                        radius={[4, 4, 0, 0]}
                      />
                      <Bar
                        dataKey="published"
                        fill={SERIES_COLORS.published}
                        isAnimationActive={false}
                        maxBarSize={20}
                        name="Konten terbit"
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="bg-secondary/40 h-[250px] w-full animate-pulse rounded-xl" />
              )}

              <table className="sr-only">
                <caption>Aktivitas promosi ({rangeDateCaption})</caption>
                <thead>
                  <tr>
                    <th scope="col">Periode</th>
                    <th scope="col">Pesan masuk</th>
                    <th scope="col">Calon klien</th>
                    <th scope="col">Konten terbit</th>
                  </tr>
                </thead>
                <tbody>
                  {buckets.map((bucket) => (
                    <tr key={bucket.label}>
                      <th scope="row">{bucket.rangeLabel}</th>
                      <td>{bucket.inbound}</td>
                      <td>{bucket.newLeads}</td>
                      <td>{bucket.published}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Right: Segmented Distribution (Department Load equivalent) */}
        <div className="bg-card border-border flex min-w-0 flex-col gap-5 rounded-2xl border p-5 sm:p-6 xl:col-span-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold tracking-tight sm:text-lg">
              Sebaran Konten &amp; Funnel
            </h2>
            <Link
              className="text-muted-foreground hover:text-foreground inline-flex min-h-11 items-center gap-1 text-xs font-medium transition-colors sm:min-h-0"
              href={breakdownTab === "drafts" ? "/studio" : "/analytics"}
            >
              <span>Detail</span>
              <HugeiconsIcon
                aria-hidden="true"
                className="size-3.5"
                icon={ArrowUpRight01Icon}
              />
            </Link>
          </div>

          <div
            aria-label="Pilih jenis sebaran"
            className="bg-secondary inline-flex w-full rounded-xl p-1"
            role="tablist"
          >
            <button
              aria-selected={breakdownTab === "drafts"}
              className={cn(
                "min-h-9 flex-1 rounded-lg px-3 text-xs font-medium transition-colors",
                breakdownTab === "drafts"
                  ? "bg-card text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
              onClick={() => setBreakdownTab("drafts")}
              role="tab"
              type="button"
            >
              Status Draf
            </button>
            <button
              aria-selected={breakdownTab === "funnel"}
              className={cn(
                "min-h-9 flex-1 rounded-lg px-3 text-xs font-medium transition-colors",
                breakdownTab === "funnel"
                  ? "bg-card text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
              onClick={() => setBreakdownTab("funnel")}
              role="tab"
              type="button"
            >
              Funnel
            </button>
          </div>

          <div className="space-y-3">
            <div className="flex items-baseline justify-between gap-2 text-sm">
              <span className="text-muted-foreground text-xs font-medium">
                {breakdownTab === "drafts"
                  ? "Total draf konten"
                  : "Total interaksi & peluang"}
              </span>
              <span className="text-foreground font-semibold tabular-nums">
                {fmt(activeSegmentTotal)}
              </span>
            </div>

            {activeSegmentTotal === 0 ? (
              <div className="bg-secondary/60 h-4 w-full rounded-full" />
            ) : (
              <div
                aria-hidden="true"
                className="flex h-4 w-full items-center gap-1"
              >
                {activeSegments
                  .filter((seg) => seg.count > 0)
                  .map((seg) => (
                    <div
                      className="h-full rounded-md transition-all"
                      key={seg.key}
                      style={{
                        backgroundColor: seg.color,
                        flexBasis: 0,
                        flexGrow: seg.count,
                      }}
                      title={`${seg.label}: ${fmt(seg.count)}`}
                    />
                  ))}
              </div>
            )}
          </div>

          <ul className="divide-border divide-y text-sm">
            {activeSegments.map((seg) => {
              const pct =
                activeSegmentTotal > 0
                  ? `${((seg.count / activeSegmentTotal) * 100).toFixed(1)}%`
                  : "0.0%";
              return (
                <li
                  className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                  key={seg.key}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <span
                      aria-hidden="true"
                      className="size-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: seg.color }}
                    />
                    <span className="text-foreground truncate">{seg.label}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-3 tabular-nums">
                    <span className="text-foreground font-semibold">
                      {fmt(seg.count)}
                    </span>
                    <span className="text-muted-foreground w-12 text-right text-xs">
                      {pct}
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>

          {breakdownTab === "funnel" && dealTotal > 0 ? (
            <p className="text-muted-foreground border-border mt-auto border-t pt-3.5 text-xs">
              Nilai penawaran &amp; penjualan:{" "}
              <span className="text-foreground font-semibold tabular-nums">
                {formatRupiahId(analyticsSummary.pipelineValue)}
              </span>
            </p>
          ) : null}
        </div>
      </section>

      {/* Row 3: Operational Lists (8 : 4) */}
      <section className="grid grid-cols-1 gap-4 xl:grid-cols-12 xl:gap-5">
        {/* Left: Today's actions / Recent drafts */}
        <div className="bg-card border-border flex min-w-0 flex-col gap-4 rounded-2xl border p-5 sm:p-6 xl:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <h2 className="text-base font-semibold tracking-tight sm:text-lg">
                Perlu Ditangani Hari Ini
              </h2>
              {totalBriefActions > 0 ? (
                <span className="bg-secondary text-foreground rounded-md px-2 py-0.5 text-xs font-semibold tabular-nums">
                  {totalBriefActions}
                </span>
              ) : null}
            </div>

            <div
              aria-label="Pilih tampilan daftar"
              className="bg-secondary inline-flex rounded-xl p-1"
              role="tablist"
            >
              <button
                aria-selected={bottomTab === "actions"}
                className={cn(
                  "min-h-8 rounded-lg px-3 text-xs font-medium transition-colors",
                  bottomTab === "actions"
                    ? "bg-card text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground",
                )}
                onClick={() => setBottomTab("actions")}
                role="tab"
                type="button"
              >
                Perlu Tindakan
              </button>
              <button
                aria-selected={bottomTab === "drafts"}
                className={cn(
                  "min-h-8 rounded-lg px-3 text-xs font-medium transition-colors",
                  bottomTab === "drafts"
                    ? "bg-card text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground",
                )}
                onClick={() => setBottomTab("drafts")}
                role="tab"
                type="button"
              >
                Draf Terbaru ({drafts.length})
              </button>
            </div>
          </div>

          {bottomTab === "actions" ? (
            briefActions.length > 0 ? (
              <ul className="space-y-2.5">
                {briefActions.map((item) => (
                  <li key={item.label}>
                    <Link
                      className="bg-secondary/70 hover:bg-secondary focus-visible:ring-ring group flex min-h-14 items-center justify-between gap-3 rounded-xl px-4 py-3 transition-colors outline-none focus-visible:ring-2"
                      href={item.href}
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <p className="text-foreground break-words text-sm font-medium">
                          {item.label}
                        </p>
                        <p className="text-muted-foreground break-words text-xs sm:truncate">
                          {item.hint}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-3">
                        <span className="bg-card border-border rounded-lg border px-2.5 py-1 text-xs font-semibold tabular-nums">
                          {item.count}
                        </span>
                        <HugeiconsIcon
                          aria-hidden="true"
                          className="text-muted-foreground size-4 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                          icon={ArrowUpRight01Icon}
                        />
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="bg-secondary/50 flex flex-col items-start justify-between gap-3 rounded-xl p-4 sm:flex-row sm:items-center">
                <p className="text-muted-foreground text-sm">
                  Semua persetujuan, info konten, dan pesan pelanggan sudah
                  beres.
                </p>
                <Button
                  className="min-h-11 shrink-0 rounded-xl sm:min-h-9"
                  nativeButton={false}
                  render={<Link href="/campaigns/brief" />}
                  size="sm"
                  variant="outline"
                >
                  Buat Promosi Baru
                </Button>
              </div>
            )
          ) : drafts.length === 0 ? (
            <div className="bg-secondary/50 flex flex-col items-start justify-between gap-3 rounded-xl p-4 sm:flex-row sm:items-center">
              <p className="text-muted-foreground text-sm">
                Belum ada draf konten untuk bisnis ini.
              </p>
              <Button
                className="min-h-11 shrink-0 rounded-xl sm:min-h-9"
                nativeButton={false}
                render={<Link href="/studio" />}
                size="sm"
                variant="outline"
              >
                Buka Draf Konten
              </Button>
            </div>
          ) : (
            <ul className="divide-border divide-y">
              {drafts.slice(0, 5).map((draft) => (
                <li className="py-3 first:pt-0 last:pb-0" key={draft.id}>
                  <Link
                    className="hover:bg-secondary/50 focus-visible:ring-ring -mx-2 flex flex-col gap-1.5 rounded-xl px-2 py-1.5 transition-colors outline-none focus-visible:ring-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
                    href={draft.status === "on_hold" ? "/studio/claims" : "/studio"}
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant="outline">
                          {getChannelLabel(draft.channel)}
                        </Badge>
                        <Badge
                          variant={
                            draft.claimStatus === "bersumber"
                              ? "secondary"
                              : "destructive"
                          }
                        >
                          {formatInfoCheckStatus(draft.claimStatus)}
                        </Badge>
                      </div>
                      <p className="text-foreground line-clamp-1 text-sm">
                        {draft.caption}
                      </p>
                    </div>
                    <span className="text-muted-foreground shrink-0 text-xs font-medium">
                      {formatDraftStatus(draft.status)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}

          {isGuest && brief.quota.length > 0 ? (
            <p className="text-muted-foreground border-border mt-auto border-t pt-3 text-xs">
              Sisa kuota demo hari ini:{" "}
              {brief.quota
                .map(
                  (item) =>
                    `${item.label} ${item.remaining} dari ${item.limit}`,
                )
                .join(", ")}
              .
            </p>
          ) : null}
        </div>

        {/* Right: Top Leads (Staff performance equivalent) */}
        <div className="bg-card border-border flex min-w-0 flex-col gap-4 rounded-2xl border p-5 sm:p-6 xl:col-span-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold tracking-tight sm:text-lg">
              Calon Klien Teratas
            </h2>
            <Link
              className="text-muted-foreground hover:text-foreground inline-flex min-h-11 items-center gap-1 text-xs font-medium transition-colors sm:min-h-0"
              href="/leads"
            >
              <span>Lihat semua</span>
              <HugeiconsIcon
                aria-hidden="true"
                className="size-3.5"
                icon={ArrowUpRight01Icon}
              />
            </Link>
          </div>

          {leads.length === 0 ? (
            <div className="bg-secondary/50 flex flex-1 flex-col items-start justify-center gap-3 rounded-xl p-4">
              <p className="text-muted-foreground text-sm">
                Belum ada daftar calon klien untuk bisnis ini.
              </p>
              <Button
                className="min-h-11 rounded-xl sm:min-h-9"
                nativeButton={false}
                render={<Link href="/leads" />}
                size="sm"
                variant="outline"
              >
                Cari Calon Klien
              </Button>
            </div>
          ) : (
            <ul className="divide-border divide-y">
              {leads.slice(0, 5).map((lead) => {
                const barColor =
                  lead.score >= 75
                    ? "#15803d"
                    : lead.score >= 50
                      ? "#d97706"
                      : "#78716c";
                return (
                  <li className="py-3 first:pt-0 last:pb-0" key={lead.id}>
                    <Link
                      className="hover:bg-secondary/50 focus-visible:ring-ring -mx-2 flex items-center gap-3 rounded-xl px-2 py-1.5 transition-colors outline-none focus-visible:ring-2"
                      href="/leads"
                    >
                      <span
                        aria-hidden="true"
                        className="bg-secondary text-foreground flex size-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold"
                      >
                        {getCompanyInitials(lead.companyName)}
                      </span>
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-foreground truncate text-sm font-medium">
                            {lead.companyName}
                          </span>
                          <span className="text-foreground shrink-0 text-xs font-semibold tabular-nums">
                            {lead.score}%
                          </span>
                        </div>
                        <div
                          aria-hidden="true"
                          className="bg-secondary h-1.5 w-full overflow-hidden rounded-full"
                        >
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${Math.max(4, Math.min(100, lead.score))}%`,
                              backgroundColor: barColor,
                            }}
                          />
                        </div>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}

