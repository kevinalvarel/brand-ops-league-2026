import Link from "next/link";

import { BRANDOPS_NAV_GROUPS } from "@/components/notra-ui/navigations/app-sidebar/constants/brandops-nav";
import { Button } from "@/components/ui/button";
import type { AnalyticsData } from "@/lib/analytics/queries";
import type { DashboardOverview } from "@/lib/dashboard/overview";
import { formatDay } from "@/lib/dashboard/series";
import { cn } from "@/lib/utils";
import { formatRupiahId } from "@/lib/validations/publisher-analytics";

const numberFormat = new Intl.NumberFormat("id-ID");
const fmt = (value: number) => numberFormat.format(value);
const SHORT_DAY = { day: "numeric", month: "short" } as const;

export function ModuleShortcuts({
  details,
}: {
  details: Record<string, string>;
}) {
  return (
    <nav aria-label="Pintasan modul">
      <ul className="flex flex-wrap gap-2">
        {BRANDOPS_NAV_GROUPS.filter((item) => item.href !== "/dashboard").map(
          (item) => (
            <li key={item.href}>
              <Link
                className="bg-secondary hover:bg-accent focus-visible:ring-ring inline-flex min-h-11 items-center gap-2 rounded-xl px-3.5 text-sm transition-colors outline-none focus-visible:ring-2"
                href={item.href}
              >
                <span
                  aria-hidden="true"
                  className="text-muted-foreground shrink-0 [&_svg]:size-4"
                >
                  {item.icon}
                </span>
                <span className="font-medium">{item.title}</span>
                {details[item.href] ? (
                  <span className="text-muted-foreground text-xs">
                    {details[item.href]}
                  </span>
                ) : null}
              </Link>
            </li>
          ),
        )}
      </ul>
    </nav>
  );
}

export function FunnelCard({
  summary,
}: {
  summary: AnalyticsData["summary"];
}) {
  const deals = summary.dealsOpen + summary.dealsWon + summary.dealsLost;
  const stages = [
    { label: "Klik tautan berkode", value: summary.totalClicks, won: false },
    {
      label: "Prospek dari tautan",
      value: summary.attributedLeadsTotal,
      won: false,
    },
    { label: "Transaksi tercatat", value: deals, won: false },
    { label: "Transaksi menang", value: summary.dealsWon, won: true },
  ];
  const max = Math.max(...stages.map((stage) => stage.value));

  return (
    <section
      aria-labelledby="funnel-heading"
      className="bg-background/60 border-border flex flex-col gap-5 rounded-2xl border p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h2
            className="text-base font-semibold tracking-tight"
            id="funnel-heading"
          >
            Dari klik konten sampai transaksi
          </h2>
          <p className="text-muted-foreground text-sm">
            Seluruh periode, disinkronkan dengan halaman Analytics.
          </p>
        </div>
        <Button
          className="min-h-11 rounded-full sm:min-h-9"
          nativeButton={false}
          render={<Link href={max === 0 ? "/publisher" : "/analytics"} />}
          size="sm"
          variant="secondary"
        >
          {max === 0 ? "Buka Publisher" : "Lihat Analytics"}
        </Button>
      </div>

      {max === 0 ? (
        <p className="text-muted-foreground text-sm">
          Belum ada klik atau prospek dari tautan berkode. Tautan dibuat saat
          konten diterbitkan dari Publisher.
        </p>
      ) : (
        <ul className="space-y-3.5">
          {stages.map((stage) => (
            <li key={stage.label}>
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span>{stage.label}</span>
                <span className="font-mono font-semibold">
                  {fmt(stage.value)}
                </span>
              </div>
              <div
                aria-hidden="true"
                className="bg-secondary mt-1.5 h-2 overflow-hidden rounded-full"
              >
                <div
                  className={cn(
                    "h-full rounded-full",
                    stage.won ? "bg-emerald-600" : "bg-chart-1",
                  )}
                  style={{
                    width: stage.value
                      ? `${Math.max(3, (stage.value / max) * 100)}%`
                      : 0,
                  }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}

      {deals > 0 ? (
        <p className="text-muted-foreground border-border border-t pt-3.5 text-xs">
          Nilai transaksi terbuka dan menang:{" "}
          <span className="text-foreground font-mono font-semibold">
            {formatRupiahId(summary.pipelineValue)}
          </span>
        </p>
      ) : null}
    </section>
  );
}

const SERIES = [
  { key: "inbound", label: "Pesan masuk" },
  { key: "newLeads", label: "Prospek baru" },
  { key: "published", label: "Konten terbit" },
] as const;

export function ActivityCard({ overview }: { overview: DashboardOverview }) {
  const { days } = overview;
  const rows = SERIES.map((series) => ({
    ...series,
    values: overview[series.key],
  }));
  const empty = rows.every((row) => row.values.every((value) => value === 0));

  return (
    <section
      aria-labelledby="activity-heading"
      className="bg-background/60 border-border flex flex-col gap-5 rounded-2xl border p-5 sm:p-6"
    >
      <div className="space-y-1">
        <h2
          className="text-base font-semibold tracking-tight"
          id="activity-heading"
        >
          Aktivitas 14 hari terakhir
        </h2>
        <p className="text-muted-foreground text-sm">
          {formatDay(days[0], SHORT_DAY)} sampai hari ini (WIB).
        </p>
      </div>

      {empty ? (
        <p className="text-muted-foreground text-sm">
          Belum ada pesan masuk, prospek baru, atau konten terbit dalam 14 hari
          terakhir.
        </p>
      ) : (
        <div className="space-y-4">
          {rows.map((row) => (
            <ActivityRow key={row.key} label={row.label} values={row.values} />
          ))}
          <div
            aria-hidden="true"
            className="text-muted-foreground flex justify-between text-xs"
          >
            <span>{formatDay(days[0], SHORT_DAY)}</span>
            <span>Hari ini</span>
          </div>
          <table className="sr-only">
            <caption>Aktivitas per hari, 14 hari terakhir</caption>
            <thead>
              <tr>
                <th scope="col">Tanggal</th>
                {rows.map((row) => (
                  <th key={row.key} scope="col">
                    {row.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {days.map((day, index) => (
                <tr key={day}>
                  <th scope="row">{formatDay(day, SHORT_DAY)}</th>
                  {rows.map((row) => (
                    <td key={row.key}>{row.values[index]}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function ActivityRow({ label, values }: { label: string; values: number[] }) {
  const sum = values.reduce((total, value) => total + value, 0);
  const peak = Math.max(...values);
  const last = values.length - 1;

  return (
    <div>
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="font-medium">{label}</span>
        <span className="text-muted-foreground text-xs">
          Total{" "}
          <span className="text-foreground font-mono font-semibold">
            {fmt(sum)}
          </span>
          {peak > 0 ? `, puncak ${fmt(peak)}/hari` : ""}
        </span>
      </div>
      <div
        aria-hidden="true"
        className="border-border mt-1.5 flex h-9 items-end gap-0.5 border-b sm:gap-1"
      >
        {values.map((value, index) => (
          <div
            className={cn(
              "flex-1 rounded-t-sm",
              value === 0 ? "" : index === last ? "bg-chart-1" : "bg-chart-2",
            )}
            key={index}
            style={
              value === 0
                ? undefined
                : { height: `${Math.max(12, (value / peak) * 100)}%` }
            }
          />
        ))}
      </div>
    </div>
  );
}

interface Segment {
  label: string;
  count: number;
  className: string;
}

function StackedBar({ segments }: { segments: Segment[] }) {
  return (
    <>
      <div
        aria-hidden="true"
        className="bg-secondary flex h-2.5 gap-0.5 overflow-hidden rounded-full"
      >
        {segments
          .filter((segment) => segment.count > 0)
          .map((segment) => (
            <div
              className={segment.className}
              key={segment.label}
              style={{ flexBasis: 0, flexGrow: segment.count }}
            />
          ))}
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs">
        {segments.map((segment) => (
          <li className="flex items-center gap-1.5" key={segment.label}>
            <span
              aria-hidden="true"
              className={cn(
                "size-2 shrink-0 rounded-full",
                segment.className,
              )}
            />
            <span>{segment.label}</span>
            <span className="font-mono font-semibold">
              {fmt(segment.count)}
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}

const DRAFT_STAGES = [
  { status: "draft", label: "Draf", className: "bg-chart-2" },
  { status: "on_hold", label: "Ditahan", className: "bg-destructive" },
  { status: "ready", label: "Siap", className: "bg-amber-600" },
  { status: "scheduled", label: "Terjadwal", className: "bg-chart-1" },
  { status: "published", label: "Terbit", className: "bg-emerald-600" },
] as const;

const LEAD_BANDS = [
  {
    label: "Hangat (75+)",
    min: 75,
    max: 101,
    className: "bg-emerald-600",
  },
  {
    label: "Sedang (50 sampai 74)",
    min: 50,
    max: 75,
    className: "bg-amber-600",
  },
  {
    label: "Dingin (< 50)",
    min: 0,
    max: 50,
    className: "bg-chart-2",
  },
] as const;

const inlineLink = "text-foreground font-medium underline underline-offset-4";

export function PipelineCard({
  draftStatuses,
  leadScores,
}: {
  draftStatuses: string[];
  leadScores: number[];
}) {
  return (
    <section
      aria-labelledby="pipeline-heading"
      className="bg-background/60 border-border flex flex-col gap-5 rounded-2xl border p-5 sm:p-6"
    >
      <div className="space-y-1">
        <h2
          className="text-base font-semibold tracking-tight"
          id="pipeline-heading"
        >
          Posisi draf dan prospek
        </h2>
        <p className="text-muted-foreground text-sm">
          Distribusi status konten dan prioritas prospek saat ini.
        </p>
      </div>

      <div className="space-y-2.5">
        <h3 className="text-xs font-medium text-muted-foreground">
          Draf konten per tahap
        </h3>
        {draftStatuses.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            Belum ada draf. Buat dari{" "}
            <Link className={inlineLink} href="/campaigns">
              Kampanye
            </Link>{" "}
            atau{" "}
            <Link className={inlineLink} href="/studio">
              Content Studio
            </Link>
            .
          </p>
        ) : (
          <StackedBar
            segments={DRAFT_STAGES.map((stage) => ({
              label: stage.label,
              className: stage.className,
              count: draftStatuses.filter((status) => status === stage.status)
                .length,
            }))}
          />
        )}
      </div>

      <div className="border-border space-y-2.5 border-t pt-4">
        <h3 className="text-xs font-medium text-muted-foreground">
          Prospek menurut skor ICP
        </h3>
        {leadScores.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            Belum ada prospek. Tambahkan lewat{" "}
            <Link className={inlineLink} href="/leads">
              Lead Finder
            </Link>
            .
          </p>
        ) : (
          <StackedBar
            segments={LEAD_BANDS.map((band) => ({
              label: band.label,
              className: band.className,
              count: leadScores.filter(
                (score) => score >= band.min && score < band.max,
              ).length,
            }))}
          />
        )}
      </div>
    </section>
  );
}
