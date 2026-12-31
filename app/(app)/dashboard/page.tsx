import { asc, desc, eq } from "drizzle-orm";
import Link from "next/link";
import { Suspense } from "react";

import { DailyBriefCard } from "@/components/features/daily-brief-card";
import {
  ActivityCard,
  FunnelCard,
  ModuleShortcuts,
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
  getChannelLabel,
  getCompanySizeLabel,
  getIndustryLabel,
} from "@/lib/validations/onboarding";

function DashboardSkeleton() {
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 p-4 sm:p-6">
      <Skeleton className="h-28 w-full rounded-xl" />
      <Skeleton className="h-56 w-full rounded-xl" />
      <Skeleton className="h-44 w-full rounded-xl" />
    </div>
  );
}

async function DashboardContent() {
  const session = await getOptionalSession();

  if (!session) {
    return (
      <div className="mx-auto flex w-full max-w-3xl p-4 sm:p-6">
        <Card className="w-full">
          <CardHeader>
            <CardTitle>Ruang Kerja BrandOps</CardTitle>
            <CardDescription>
              Autentikasi belum diterapkan. Anda dapat langsung menjelajahi
              modul lewat sidebar atau memuat data sintetis NusaLogistik B2B ke
              PostgreSQL.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <GuestEntryButton label="Muat Data Sintetis (Mode Tamu)" />
            <p className="text-muted-foreground text-xs">
              Membutuhkan PostgreSQL aktif dan migrasi Drizzle sudah
              dijalankan.
            </p>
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
      <div className="mx-auto flex w-full max-w-3xl p-4 sm:p-6">
        <Card className="w-full">
          <CardHeader>
            <CardTitle>Belum Ada Brand</CardTitle>
            <CardDescription>
              Sesi ini belum memiliki profil brand aktif. Keluar lalu masuk
              kembali untuk membuat brand awal.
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
          runId: executionTraces.runId,
          toolName: executionTraces.toolName,
          latencyMs: executionTraces.latencyMs,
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
  const n = (value: number) => value.toLocaleString("id-ID");
  const shortcutDetails: Record<string, string> = {
    "/brand-hub": `${n(facts.length)} fakta`,
    "/campaigns": `${n(overview.activeCampaigns)} aktif`,
    "/studio": `${n(drafts.length)} draf`,
    "/approvals": `${n(waitingApprovalCount)} menunggu`,
    "/publisher": `${n(drafts.filter((draft) => draft.status === "scheduled").length)} terjadwal`,
    "/leads": `${n(leadRows.length)} prospek`,
    "/inbox": `${n(conversationRows.length)} percakapan`,
    "/analytics": `${n(analytics.summary.totalClicks)} klik`,
    "/settings": "Kanal dan token",
  };

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 p-4 sm:p-6">
      <section className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-2">
          <p className="text-muted-foreground text-sm">
            <time dateTime={overview.today}>
              {formatDay(overview.today, {
                weekday: "long",
                day: "numeric",
                month: "long",
                year: "numeric",
              })}
            </time>
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xl font-semibold tracking-tight">
              {activeBrand.name}
            </h2>
            {activeBrand.industry ? (
              <Badge variant="secondary">
                {getIndustryLabel(activeBrand.industry)}
              </Badge>
            ) : null}
            {activeBrand.isGuestDemo ? (
              <Badge variant="outline">Data Sintetis Demo</Badge>
            ) : null}
            <Badge
              variant={activeBrand.automationPaused ? "destructive" : "secondary"}
            >
              {activeBrand.automationPaused
                ? "Otomatisasi Ditahan"
                : "Otomatisasi Aktif"}
            </Badge>
          </div>
          {activeBrand.bio ? (
            <p className="text-muted-foreground max-w-3xl text-sm leading-relaxed">
              {activeBrand.bio}
            </p>
          ) : null}
          <div className="text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
            {activeBrand.companySize ? (
              <span>Tim: {getCompanySizeLabel(activeBrand.companySize)}</span>
            ) : null}
            {activeBrand.location ? (
              <span>Lokasi: {activeBrand.location}</span>
            ) : null}
            {activeBrand.primaryChannels.length > 0 ? (
              <span>
                Kanal:{" "}
                {activeBrand.primaryChannels.map(getChannelLabel).join(", ")}
              </span>
            ) : null}
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap gap-2">
          <Button
            className="min-h-11 sm:min-h-9"
            nativeButton={false}
            render={<Link href="/brand-hub/profile" />}
            size="sm"
            variant="outline"
          >
            Buka Brand Hub
          </Button>
          <Button
            className="min-h-11 sm:min-h-9"
            nativeButton={false}
            render={<Link href="/onboarding?edit=1" />}
            size="sm"
            variant="ghost"
          >
            Ubah Profil
          </Button>
          <Button
            className="min-h-11 sm:min-h-9"
            nativeButton={false}
            render={<Link href="/settings" />}
            size="sm"
            variant="ghost"
          >
            Pengaturan
          </Button>
        </div>
      </section>

      <ModuleShortcuts details={shortcutDetails} />

      <section className="grid gap-6 lg:grid-cols-2">
        <DailyBriefCard brief={brief} isGuest={session.isGuest} />
        <FunnelCard summary={analytics.summary} />
      </section>

      <section className="grid gap-6 lg:grid-cols-2">
        <ActivityCard overview={overview} />
        <PipelineCard
          draftStatuses={drafts.map((draft) => draft.status)}
          leadScores={leadRows.map((lead) => lead.score)}
        />
      </section>

      <section className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Fakta Brand Hub</CardTitle>
            <CardDescription>
              Sumber tunggal untuk verifikasi klaim di konten dan balasan.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {facts.length === 0 ? (
              <p className="text-muted-foreground text-sm">
                Belum ada fakta tercatat. Pengelolaan penuh Brand Hub tersedia
                pada Tahap 2.
              </p>
            ) : (
              <dl className="divide-border divide-y">
                {facts.map((fact) => (
                  <div
                    className="space-y-1 py-3 first:pt-0 last:pb-0"
                    key={fact.id}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                        {fact.category} / {fact.key}
                      </dt>
                      <span className="text-muted-foreground font-mono text-xs">
                        v{fact.version}
                      </span>
                    </div>
                    <dd className="text-sm leading-snug">{fact.value}</dd>
                  </div>
                ))}
              </dl>
            )}
          </CardContent>
        </Card>

        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Draf & Prospek Terkini</CardTitle>
              <CardDescription>
                Cuplikan relasi data yang sudah terisolasi per brand_id.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  Draf Konten
                </h3>
                {drafts.length === 0 ? (
                  <p className="text-muted-foreground text-sm">
                    Belum ada draf konten untuk brand ini.
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {drafts.map((draft) => (
                      <li
                        className="border-border flex flex-col gap-1 border-b pb-2 last:border-b-0 last:pb-0"
                        key={draft.id}
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant="outline">{draft.channel}</Badge>
                          <Badge variant="secondary">{draft.claimStatus}</Badge>
                        </div>
                        <p className="text-muted-foreground line-clamp-2 text-xs">
                          {draft.caption}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  Prospek
                </h3>
                {leadRows.length === 0 ? (
                  <p className="text-muted-foreground text-sm">
                    Belum ada prospek untuk brand ini.
                  </p>
                ) : (
                  <ul className="space-y-1.5">
                    {leadRows.map((lead) => (
                      <li
                        className="flex items-center justify-between gap-2 text-sm"
                        key={lead.id}
                      >
                        <span className="truncate">{lead.companyName}</span>
                        <span className="text-muted-foreground font-mono text-xs">
                          skor {lead.score}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Jejak Aktivitas Sistem</CardTitle>
              <CardDescription>
                5 catatan terbaru pada tabel execution_traces (termasuk Tombol
                Krisis dan pencabutan token).
              </CardDescription>
            </CardHeader>
            <CardContent>
              {traces.length === 0 ? (
                <p className="text-muted-foreground text-sm">
                  Belum ada catatan trace untuk brand ini.
                </p>
              ) : (
                <ul className="divide-border divide-y">
                  {traces.map((trace) => (
                    <li
                      className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs first:pt-0 last:pb-0"
                      key={trace.id}
                    >
                      <span className="font-mono font-medium">
                        {trace.toolName}
                      </span>
                      <span className="text-muted-foreground font-mono">
                        {trace.runId} ({trace.latencyMs} ms)
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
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
