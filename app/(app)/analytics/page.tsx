import { Suspense } from "react";

import { AnalyticsWorkspace } from "@/components/features/analytics/analytics-workspace";
import { Skeleton } from "@/components/ui/skeleton";
import { getAnalyticsData } from "@/lib/analytics/queries";
import { getActiveBrand, getOptionalSession } from "@/lib/auth/session";

function AnalyticsSkeleton() {
  return (
    <div className="mx-auto flex w-full max-w-[1680px] flex-col gap-5 px-4 py-5 sm:px-6 lg:px-7">
      <Skeleton className="h-24 w-full rounded-xl" />
      <Skeleton className="h-[460px] w-full rounded-xl" />
    </div>
  );
}

async function AnalyticsContent() {
  const session = await getOptionalSession();
  const activeBrand = getActiveBrand(session);

  if (!session || !activeBrand) {
    return (
      <AnalyticsWorkspace
        brandName={null}
        hasSession={false}
        initialData={null}
      />
    );
  }

  const data = await getAnalyticsData(activeBrand.id);

  return (
    <AnalyticsWorkspace
      brandName={activeBrand.name}
      isSampleData={activeBrand.isGuestDemo}
      hasSession
      initialData={data}
      initialTab="attribution"
    />
  );
}

export default function AnalyticsPage() {
  return (
    <Suspense fallback={<AnalyticsSkeleton />}>
      <AnalyticsContent />
    </Suspense>
  );
}
