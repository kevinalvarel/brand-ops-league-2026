import {
  ArrowUpRight01Icon,
  InboxIcon,
  Megaphone01Icon,
  TaskDone01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { asc, desc, eq } from "drizzle-orm";
import Link from "next/link";
import { Suspense } from "react";

import { DailyBriefCard } from "@/components/features/daily-brief-card";
import {
  ActivityCard,
  FunnelCard,
  PipelineCard,
} from "@/components/features/dashboard-overview";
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
import { Skeleton } from "@/components/ui/skeleton";
import { getDb } from "@/db";
import {
  approvalRequests,
  brandFacts,
  contentDrafts,
  conversations,
  executionTraces,
  leads,
} from "@/db/schema";
import { getAnalyticsData } from "@/lib/analytics/queries";
import { getOptionalSession } from "@/lib/auth/session";
import { getDailyBrief } from "@/lib/dashboard/daily-brief";
import { getDashboardOverview } from "@/lib/dashboard/overview";
import { formatDay } from "@/lib/dashboard/series";
import {
  formatActivityToolLabel,
  formatDraftStatus,
  formatFactCategoryLabel,
  formatFactKeyLabel,
  formatInfoCheckStatus,
} from "@/lib/ui-labels";
import {
  getCompanySizeLabel,
  getIndustryLabel,
} from "@/lib/validations/onboarding";

function formatShortTimeWib(date: Date): string {
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Jakarta",
  }).format(date);
}

function DashboardSkeleton() {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 md:px-7 md:py-8">
      <Skeleton className="h-20 w-full rounded-2xl" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Skeleton className="h-36 rounded-2xl" />
        <Skeleton className="h-36 rounded-2xl" />
        <Skeleton className="h-36 rounded-2xl" />
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Skeleton className="h-72 rounded-2xl lg:col-span-7" />
        <Skeleton className="h-72 rounded-2xl lg:col-span-5" />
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
    conversationRows,
    pendingApprovals,
    traces,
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
        version: brandFacts.version,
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
      .select({ id: conversations.id })
      .from(conversations)
      .where(eq(conversations.brandId, activeBrand.id)),
    db
      .select({
        id: approvalRequests.id,
        actionType: approvalRequests.actionType,
        status: approvalRequests.status,
      })
      .from(approvalRequests)
      .where(eq(approvalRequests.brandId, activeBrand.id)),
    db
      .select({
        id: executionTraces.id,
        toolName: executionTraces.toolName,
        createdAt: executionTraces.createdAt,
      })
      .from(executionTraces)
      .where(eq(executionTraces.brandId, activeBrand.id))
      .orderBy(desc(executionTraces.createdAt))
      .limit(5),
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
  const warmLeadCount = leadRows.filter((l) => l.score >= 75).length;

  const priorityActions = [
    {
      title: "Persetujuan & Cek Info",
      description:
        waitingApprovalCount > 0 || heldDraftCount > 0
          ? `${waitingApprovalCount} menunggu izin, ${heldDraftCount} draf ditahan`
          : "Semua info konten dan persetujuan sudah beres",
      metric: `${waitingApprovalCount} antrean`,
      href: heldDraftCount > 0 ? "/studio/claims" : "/approvals",
      icon: TaskDone01Icon,
    },
    {
      title: "Kampanye & Studio Konten",
      description: `${overview.activeCampaigns} promosi aktif dan ${drafts.length} draf konten siap kelola`,
      metric: `${drafts.length} draf`,
      href: "/campaigns/brief",
      icon: Megaphone01Icon,
    },
    {
      title: "Kotak Masuk & Prospek",
      description: `${conversationRows.length} percakapan aktif dan ${warmLeadCount} calon klien hangat siap dihubungi`,
      metric: `${leadRows.length} prospek`,
      href: "/inbox",
      icon: InboxIcon,
    },
  ] as const;

  return (
    <div className="mx-auto w-full max-w-6xl space-y-8 px-4 py-6 md:px-7 md:py-8">
      {/* Brand command header */}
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
            <h2 className="text-2xl font-semibold tracking-tight">
              {activeBrand.name}
            </h2>
            <Badge
              variant={activeBrand.automationPaused ? "destructive" : "secondary"}
            >
              {activeBrand.automationPaused
                ? "Otomatisasi Ditahan"
                : "Otomatisasi Aktif"}
            </Badge>
          </div>
          <p className="text-muted-foreground text-sm">
            {[
              activeBrand.industry ? getIndustryLabel(activeBrand.industry) : null,
              activeBrand.companySize
                ? `Tim ${getCompanySizeLabel(activeBrand.companySize)}`
                : null,
              activeBrand.location ?? null,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap gap-2">
          <Button
            className="min-h-11 rounded-full px-5 sm:min-h-9"
            nativeButton={false}
            render={<Link href="/campaigns/brief" />}
            size="sm"
          >
            Buat Kampanye
          </Button>
          <Button
            className="min-h-11 rounded-full px-4 sm:min-h-9"
            nativeButton={false}
            render={<Link href="/brand-hub/facts" />}
            size="sm"
            variant="secondary"
          >
            Kelola Data Bisnis
          </Button>
        </div>
      </section>

      {/* Watermelon-style 3 priority action cards */}
      <section
        aria-label="Alur utama ruang kerja"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
      >
        {priorityActions.map((action) => (
          <Link
            className="bg-background/70 border-border hover:bg-secondary focus-visible:ring-ring group flex flex-col justify-between gap-6 rounded-2xl border p-5 transition-colors outline-none focus-visible:ring-2"
            href={action.href}
            key={action.title}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="bg-secondary group-hover:bg-card border-border flex size-11 items-center justify-center rounded-xl border transition-colors">
                <HugeiconsIcon
                  aria-hidden="true"
                  className="text-foreground size-5"
                  icon={action.icon}
                />
              </div>
              <div className="flex items-center gap-2">
                <span className="bg-secondary group-hover:bg-card rounded-lg px-2.5 py-1 font-mono text-xs font-semibold transition-colors">
                  {action.metric}
                </span>
                <HugeiconsIcon
                  aria-hidden="true"
                  className="text-muted-foreground size-4 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                  icon={ArrowUpRight01Icon}
                />
              </div>
            </div>

            <div className="space-y-1">
              <p className="text-foreground font-semibold tracking-tight">
                {action.title}
              </p>
              <p className="text-muted-foreground text-sm leading-relaxed">
                {action.description}
              </p>
            </div>
          </Link>
        ))}
      </section>

      {/* Asymmetric operational split */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="flex flex-col gap-6 lg:col-span-7">
          <DailyBriefCard brief={brief} isGuest={session.isGuest} />
          <FunnelCard summary={analytics.summary} />
        </div>
        <div className="flex flex-col gap-6 lg:col-span-5">
          <ActivityCard overview={overview} />
          <PipelineCard
            draftStatuses={drafts.map((draft) => draft.status)}
            leadScores={leadRows.map((lead) => lead.score)}
          />
        </div>
      </section>

      {/* Bottom split: Brand Hub facts & recent workspace activity */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="bg-background/60 border-border flex flex-col gap-5 rounded-2xl border p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <h2 className="text-base font-semibold tracking-tight">
                Data Resmi Bisnis ({facts.length})
              </h2>
              <p className="text-muted-foreground text-sm">
                Acuan harga, layanan, dan jadwal untuk konten serta balasan.
              </p>
            </div>
            <Button
              className="min-h-11 rounded-full sm:min-h-9"
              nativeButton={false}
              render={<Link href="/brand-hub/facts" />}
              size="sm"
              variant="secondary"
            >
              Ubah Data
            </Button>
          </div>

          {facts.length === 0 ? (
            <p className="text-muted-foreground text-sm">
              Belum ada data tercatat. Tambahkan layanan, harga, dan info umum
              di Pusat Data.
            </p>
          ) : (
            <dl className="divide-border divide-y">
              {facts.map((fact) => (
                <div
                  className="space-y-1 py-3 first:pt-0 last:pb-0"
                  key={fact.id}
                >
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-muted-foreground text-xs font-medium">
                      {formatFactCategoryLabel(fact.category)} ·{" "}
                      {formatFactKeyLabel(fact.key)}
                    </dt>
                    <span className="bg-secondary rounded-md px-1.5 py-0.5 text-[11px] font-medium">
                      Versi {fact.version}
                    </span>
                  </div>
                  <dd className="text-sm leading-snug">{fact.value}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>

        <div className="bg-background/60 border-border flex flex-col gap-6 rounded-2xl border p-5 sm:p-6">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold tracking-tight">
                Draf konten terkini
              </h2>
              <Link
                className="text-muted-foreground hover:text-foreground text-xs font-medium underline underline-offset-4"
                href="/studio"
              >
                Buka Studio
              </Link>
            </div>
            {drafts.length === 0 ? (
              <p className="text-muted-foreground text-sm">
                Belum ada draf konten untuk brand ini.
              </p>
            ) : (
              <ul className="space-y-2">
                {drafts.slice(0, 3).map((draft) => (
                  <li
                    className="bg-secondary flex flex-col gap-1.5 rounded-xl p-3"
                    key={draft.id}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="outline">{draft.channel}</Badge>
                      <Badge variant="secondary">
                        {formatInfoCheckStatus(draft.claimStatus)}
                      </Badge>
                      <span className="text-muted-foreground ml-auto text-[11px] font-medium">
                        {formatDraftStatus(draft.status)}
                      </span>
                    </div>
                    <p className="text-muted-foreground line-clamp-2 text-xs leading-relaxed">
                      {draft.caption}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="border-border space-y-3 border-t pt-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold tracking-tight">
                Calon klien prioritas
              </h2>
              <Link
                className="text-muted-foreground hover:text-foreground text-xs font-medium underline underline-offset-4"
                href="/leads"
              >
                Cari Prospek
              </Link>
            </div>
            {leadRows.length === 0 ? (
              <p className="text-muted-foreground text-sm">
                Belum ada calon klien untuk bisnis ini.
              </p>
            ) : (
              <ul className="divide-border divide-y">
                {leadRows.slice(0, 4).map((lead) => (
                  <li
                    className="flex items-center justify-between gap-2 py-2 text-sm first:pt-0 last:pb-0"
                    key={lead.id}
                  >
                    <span className="truncate font-medium">
                      {lead.companyName}
                    </span>
                    <span className="bg-secondary rounded-md px-2 py-0.5 text-xs font-medium">
                      Cocok {lead.score}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="border-border space-y-2.5 border-t pt-5">
            <h2 className="text-base font-semibold tracking-tight">
              Riwayat kerja terbaru
            </h2>
            {traces.length === 0 ? (
              <p className="text-muted-foreground text-sm">
                Belum ada aktivitas terbaru untuk bisnis ini.
              </p>
            ) : (
              <ul className="divide-border divide-y">
                {traces.map((trace) => (
                  <li
                    className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs first:pt-0 last:pb-0"
                    key={trace.id}
                  >
                    <span className="font-medium">
                      {formatActivityToolLabel(trace.toolName)}
                    </span>
                    <span className="text-muted-foreground">
                      {formatShortTimeWib(trace.createdAt)} WIB
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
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
