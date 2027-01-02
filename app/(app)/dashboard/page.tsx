import { desc, eq } from "drizzle-orm";
import { Suspense } from "react";

import { DashboardRechartsWorkspace } from "@/components/features/dashboard/dashboard-recharts-workspace";
import { GuestEntryButton } from "@/components/ui/guest-entry-button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { getDb } from "@/db";
import { approvalRequests, contentDrafts, leads } from "@/db/schema";
import { getAnalyticsData } from "@/lib/analytics/queries";
import { getOptionalSession } from "@/lib/auth/session";
import { getDailyBrief } from "@/lib/dashboard/daily-brief";
import { getDashboardOverview } from "@/lib/dashboard/overview";
import {
  getCompanySizeLabel,
  getIndustryLabel,
} from "@/lib/validations/onboarding";

function DashboardSkeleton() {
  return (
    <div className="mx-auto flex w-full max-w-[1680px] flex-col gap-5 px-4 py-5 sm:px-6 lg:px-7">
      <Skeleton className="h-16 w-full rounded-2xl" />
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4 xl:gap-4">
        <Skeleton className="h-28 rounded-2xl" />
        <Skeleton className="h-28 rounded-2xl" />
        <Skeleton className="h-28 rounded-2xl" />
        <Skeleton className="h-28 rounded-2xl" />
      </div>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12 xl:gap-5">
        <Skeleton className="h-80 rounded-2xl xl:col-span-8" />
        <Skeleton className="h-80 rounded-2xl xl:col-span-4" />
      </div>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12 xl:gap-5">
        <Skeleton className="h-64 rounded-2xl xl:col-span-8" />
        <Skeleton className="h-64 rounded-2xl xl:col-span-4" />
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
  const [drafts, leadRows, pendingApprovals, brief, analytics, overview] =
    await Promise.all([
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

  const brandSubtitle = [
    activeBrand.industry ? getIndustryLabel(activeBrand.industry) : null,
    activeBrand.companySize
      ? `Tim ${getCompanySizeLabel(activeBrand.companySize)}`
      : null,
    activeBrand.location ?? null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <DashboardRechartsWorkspace
      analyticsSummary={analytics.summary}
      automationPaused={activeBrand.automationPaused}
      brandName={activeBrand.name}
      brandSubtitle={brandSubtitle}
      brief={brief}
      drafts={drafts}
      isGuest={session.isGuest}
      leads={leadRows}
      overview={overview}
      waitingApprovalCount={waitingApprovalCount}
    />
  );
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <DashboardContent />
    </Suspense>
  );
}
