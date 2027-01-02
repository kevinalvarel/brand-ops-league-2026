import { asc, desc, eq } from "drizzle-orm";
import Link from "next/link";
import { Suspense } from "react";

import { DailyBriefCard } from "@/components/features/dashboard/daily-brief-card";
import {
  ActivityCard,
  FunnelCard,
  PipelineCard,
} from "@/components/features/dashboard/dashboard-overview";
import { GuestEntryButton } from "@/components/ui/guest-entry-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { getDb } from "@/db";
import {
  approvalRequests,
  brandFacts,
  contentDrafts,
  leads,
} from "@/db/schema";
import { getAnalyticsData } from "@/lib/analytics/queries";
import { getOptionalSession } from "@/lib/auth/session";
import { getDailyBrief } from "@/lib/dashboard/daily-brief";
import { getDashboardOverview } from "@/lib/dashboard/overview";
import { formatDay } from "@/lib/dashboard/series";
import {
  formatDraftStatus,
  formatFactCategoryLabel,
  formatFactKeyLabel,
  formatInfoCheckStatus,
} from "@/lib/ui-labels";
import {
  getChannelLabel,
  getCompanySizeLabel,
  getIndustryLabel,
} from "@/lib/validations/onboarding";

function DashboardSkeleton() {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 md:px-7 md:py-8">
      <Skeleton className="h-20 w-full rounded-2xl" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <Skeleton className="h-24 rounded-2xl" />
        <Skeleton className="h-24 rounded-2xl" />
        <Skeleton className="h-24 rounded-2xl" />
        <Skeleton className="h-24 rounded-2xl" />
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Skeleton className="h-72 rounded-2xl lg:col-span-7" />
        <Skeleton className="h-72 rounded-2xl lg:col-span-5" />
      </div>
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
        <Skeleton className="h-56 rounded-2xl" />
        <Skeleton className="h-56 rounded-2xl" />
        <Skeleton className="h-56 rounded-2xl md:col-span-2 lg:col-span-1" />
      </div>
    </div>
  );
}

async function DashboardContent() {
  const session = await getOptionalSession();

  if (!session) {
    return (
      <div className="mx-auto flex w-full max-w-3xl px-4 py-8 md:px-7">
        <Card className="w-full rounded-2xl">
          <CardHeader>
            <CardTitle>Ruang Kerja BrandOps</CardTitle>
            <CardDescription>
              Masuk dengan akun Anda atau buka contoh bisnis demo NusaLogistik
              B2B untuk mencoba seluruh fitur.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <GuestEntryButton label="Coba Demo Gratis" />
          </CardContent>
        </Card>
      </div>
    );
  }

  const activeBrand =
    session.brands.find((b) => b.id === session.activeBrandId) ??
    session.brands[0];

  if (!activeBrand) {
    return (
      <div className="mx-auto flex w-full max-w-3xl px-4 py-8 md:px-7">
        <Card className="w-full rounded-2xl">
          <CardHeader>
            <CardTitle>Belum Ada Brand</CardTitle>
            <CardDescription>
              Sesi ini belum memiliki profil brand aktif. Keluar lalu masuk
              kembali untuk menyiapkan brand awal.
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  const db = getDb();
  const [
    facts,
    drafts,
    leadRows,
    pendingApprovals,
    brief,
    analytics,
    overview,
  ] = await Promise.all([
    db
      .select({
        id: brandFacts.id,
        category: brandFacts.category,
        key: brandFacts.key,
        value: brandFacts.value,
      })
      .from(brandFacts)
      .where(eq(brandFacts.brandId, activeBrand.id))
      .orderBy(asc(brandFacts.category), asc(brandFacts.key)),
    db
      .select({
        id: contentDrafts.id,
        channel: contentDrafts.channel,
        status: contentDrafts.status,
        claimStatus: contentDrafts.claimStatus,
        caption: contentDrafts.caption,
      })
      .from(contentDrafts)
      .where(eq(contentDrafts.brandId, activeBrand.id))
      .orderBy(desc(contentDrafts.createdAt)),
    db
      .select({
        id: leads.id,
        companyName: leads.companyName,
        score: leads.score,
      })
      .from(leads)
      .where(eq(leads.brandId, activeBrand.id))
      .orderBy(desc(leads.score)),
    db
      .select({
        id: approvalRequests.id,
        status: approvalRequests.status,
      })
      .from(approvalRequests)
      .where(eq(approvalRequests.brandId, activeBrand.id)),
    getDailyBrief({
      brandId: activeBrand.id,
      isGuest: session.isGuest,
      sessionId: session.sessionId,
    }),
    getAnalyticsData(activeBrand.id),
    getDashboardOverview(activeBrand.id),
  ]);

  const waitingApprovalCount = pendingApprovals.filter(
    (item) => item.status === "pending",
  ).length;
  const heldDraftCount = drafts.filter((d) => d.status === "on_hold").length;

  const summaryMetrics = [
    {
      label: "Perlu Persetujuan",
      value: waitingApprovalCount,
      href: "/approvals",
      alert: waitingApprovalCount > 0 ? "Menunggu izin" : null,
    },
    {
      label: "Draf Konten",
      value: drafts.length,
      href: heldDraftCount > 0 ? "/studio/claims" : "/studio",
      alert: heldDraftCount > 0 ? `${heldDraftCount} ditahan` : null,
    },
    {
      label: "Pesan Belum Dibalas",
      value: brief.unanswered,
      href: "/inbox",
      alert: null,
    },
    {
      label: "Calon Klien",
      value: leadRows.length,
      href: "/leads",
      alert: null,
    },
  ] as const;

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-6 md:px-7 md:py-8">
      {/* Zona 1: Header bisnis */}
      <section className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0 space-y-1.5">
          <p className="text-muted-foreground text-xs font-medium">
            <time dateTime={overview.today}>
              {formatDay(overview.today, {
                weekday: "long",
                day: "numeric",
                month: "long",
                year: "numeric",
              })}
            </time>
          </p>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="break-words text-2xl font-semibold tracking-tight">
              {activeBrand.name}
            </h2>
            <Badge
              variant={
                activeBrand.automationPaused ? "destructive" : "secondary"
              }
            >
              {activeBrand.automationPaused
                ? "Otomatis Dijeda"
                : "Otomatis Jalan"}
            </Badge>
          </div>
          <p className="text-muted-foreground break-words text-sm">
            {[
              activeBrand.industry
                ? getIndustryLabel(activeBrand.industry)
                : null,
              activeBrand.companySize
                ? `Tim ${getCompanySizeLabel(activeBrand.companySize)}`
                : null,
              activeBrand.location ?? null,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>

        <div className="flex flex-wrap gap-2 sm:shrink-0">
          <Button
            className="min-h-11 rounded-full px-5 sm:min-h-9"
            nativeButton={false}
            render={<Link href="/campaigns/brief" />}
            size="sm"
          >
            Buat Promosi
          </Button>
          <Button
            className="min-h-11 rounded-full px-4 sm:min-h-9"
            nativeButton={false}
            render={<Link href="/brand-hub/facts" />}
            size="sm"
            variant="secondary"
          >
            Atur Data Bisnis
          </Button>
        </div>
      </section>

      {/* Zona 1b: 4 ringkasan angka cepat */}
      <section
        aria-label="Ringkasan angka utama"
        className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4"
      >
        {summaryMetrics.map((metric) => (
          <Link
            className="bg-background/70 border-border hover:bg-secondary focus-visible:ring-ring flex min-h-24 min-w-0 flex-col justify-between gap-2 overflow-hidden rounded-2xl border p-4 transition-colors outline-none focus-visible:ring-2 sm:p-5"
            href={metric.href}
            key={metric.label}
          >
            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
              <span className="text-muted-foreground min-w-0 text-xs font-medium">
                {metric.label}
              </span>
              {metric.alert ? (
                <span className="bg-secondary text-foreground shrink-0 whitespace-nowrap rounded-md px-1.5 py-0.5 text-[11px] font-medium">
                  {metric.alert}
                </span>
              ) : null}
            </div>
            <p className="font-mono text-2xl font-semibold tracking-tight sm:text-3xl">
              {metric.value}
            </p>
          </Link>
        ))}
      </section>

      {/* Zona 2: Grid operasional asimetris 7 : 5 */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="flex min-w-0 flex-col gap-6 lg:col-span-7">
          <DailyBriefCard brief={brief} isGuest={session.isGuest} />
          <FunnelCard summary={analytics.summary} />
        </div>
        <div className="flex min-w-0 flex-col gap-6 lg:col-span-5">
          <ActivityCard overview={overview} />
          <PipelineCard
            draftStatuses={drafts.map((draft) => draft.status)}
            leadScores={leadRows.map((lead) => lead.score)}
          />
        </div>
      </section>

      {/* Zona 3: Pratinjau kerja cepat (3 kolom seimbang) */}
      <section
        aria-label="Pratinjau kerja cepat"
        className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3"
      >
        <div className="bg-background/60 border-border flex min-w-0 flex-col gap-4 overflow-hidden rounded-2xl border p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold tracking-tight">
              Draf konten terbaru
            </h2>
            <Link
              className="text-muted-foreground hover:text-foreground inline-flex min-h-11 items-center text-xs font-medium underline underline-offset-4 sm:min-h-0"
              href="/studio"
            >
              Buka Studio
            </Link>
          </div>

          {drafts.length === 0 ? (
            <p className="text-muted-foreground text-sm">
              Belum ada draf konten untuk bisnis ini.
            </p>
          ) : (
            <ul className="space-y-2.5">
              {drafts.slice(0, 3).map((draft) => (
                <li
                  className="bg-secondary flex min-w-0 flex-col gap-1.5 overflow-hidden rounded-xl p-3"
                  key={draft.id}
                >
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant="outline">
                      {getChannelLabel(draft.channel)}
                    </Badge>
                    <Badge variant="secondary">
                      {formatInfoCheckStatus(draft.claimStatus)}
                    </Badge>
                    <span className="text-muted-foreground ml-auto text-[11px] font-medium">
                      {formatDraftStatus(draft.status)}
                    </span>
                  </div>
                  <p className="text-muted-foreground line-clamp-2 break-words text-xs leading-relaxed">
                    {draft.caption}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="bg-background/60 border-border flex min-w-0 flex-col gap-4 overflow-hidden rounded-2xl border p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold tracking-tight">
              Calon klien paling cocok
            </h2>
            <Link
              className="text-muted-foreground hover:text-foreground inline-flex min-h-11 items-center text-xs font-medium underline underline-offset-4 sm:min-h-0"
              href="/leads"
            >
              Cari Prospek
            </Link>
          </div>

          {leadRows.length === 0 ? (
            <p className="text-muted-foreground text-sm">
              Belum ada daftar calon klien untuk bisnis ini.
            </p>
          ) : (
            <ul className="divide-border divide-y">
              {leadRows.slice(0, 4).map((lead) => (
                <li
                  className="flex min-w-0 items-center justify-between gap-3 py-2.5 text-sm first:pt-0 last:pb-0"
                  key={lead.id}
                >
                  <span className="min-w-0 truncate font-medium">
                    {lead.companyName}
                  </span>
                  <span className="bg-secondary shrink-0 rounded-md px-2 py-0.5 text-xs font-medium">
                    {lead.score}% cocok
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="bg-background/60 border-border flex min-w-0 flex-col gap-4 overflow-hidden rounded-2xl border p-5 sm:p-6 md:col-span-2 lg:col-span-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold tracking-tight">
              Data resmi bisnis
            </h2>
            <Link
              className="text-muted-foreground hover:text-foreground inline-flex min-h-11 items-center text-xs font-medium underline underline-offset-4 sm:min-h-0"
              href="/brand-hub/facts"
            >
              {facts.length > 0
                ? `Lihat semua (${facts.length})`
                : "Tambah Data"}
            </Link>
          </div>

          {facts.length === 0 ? (
            <p className="text-muted-foreground text-sm">
              Belum ada data tercatat. Tambahkan layanan, harga, dan jadwal di
              Pusat Data.
            </p>
          ) : (
            <dl className="divide-border divide-y">
              {facts.slice(0, 4).map((fact) => (
                <div
                  className="min-w-0 space-y-0.5 py-2.5 first:pt-0 last:pb-0"
                  key={fact.id}
                >
                  <dt className="text-muted-foreground break-words text-xs font-medium">
                    {formatFactCategoryLabel(fact.category)} ·{" "}
                    {formatFactKeyLabel(fact.key)}
                  </dt>
                  <dd className="line-clamp-2 break-words text-sm leading-snug">
                    {fact.value}
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      </section>
    </div>
  );
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <DashboardContent />
    </Suspense>
  );
}
