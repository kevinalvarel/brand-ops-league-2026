import { Suspense } from "react";

import { PublisherWorkspace } from "@/components/features/publisher/publisher-workspace";
import { Skeleton } from "@/components/ui/skeleton";
import { getActiveBrand, getOptionalSession } from "@/lib/auth/session";
import { getPublisherData } from "@/lib/publisher/queries";

function PublisherSkeleton() {
  return (
    <div className="mx-auto flex w-full max-w-[1680px] flex-col gap-5 px-4 py-5 sm:px-6 lg:px-7">
      <Skeleton className="h-14 w-full rounded-xl" />
      <Skeleton className="h-[520px] w-full rounded-xl" />
    </div>
  );
}

async function PublisherContent() {
  const session = await getOptionalSession();
  const activeBrand = getActiveBrand(session);

  if (!session || !activeBrand) {
    return (
      <PublisherWorkspace
        automationPaused={false}
        brandId={null}
        brandName={null}
        hasSession={false}
        initialDrafts={[]}
        initialJobs={[]}
      />
    );
  }

  const data = await getPublisherData(activeBrand.id);

  return (
    <PublisherWorkspace
      automationPaused={activeBrand.automationPaused}
      brandId={activeBrand.id}
      brandName={activeBrand.name}
      hasSession
      initialDrafts={data.drafts}
      initialJobs={data.jobs}
      initialLiveChannels={data.liveChannels}
      initialTab="preview"
    />
  );
}

export default function PublisherPage() {
  return (
    <Suspense fallback={<PublisherSkeleton />}>
      <PublisherContent />
    </Suspense>
  );
}
