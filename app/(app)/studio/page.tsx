import { Suspense } from "react";

import { StudioWorkspace } from "@/components/features/studio/studio-workspace";
import { Skeleton } from "@/components/ui/skeleton";
import { getActiveBrand, getOptionalSession } from "@/lib/auth/session";
import { getContentStudioData } from "@/lib/content/queries";

function StudioSkeleton() {
  return (
    <div className="mx-auto flex w-full max-w-[1680px] flex-col gap-5 px-4 py-5 sm:px-6 lg:px-7">
      <Skeleton className="h-14 w-full rounded-xl" />
      <Skeleton className="h-[520px] w-full rounded-xl" />
    </div>
  );
}

async function StudioContent() {
  const session = await getOptionalSession();
  const activeBrand = getActiveBrand(session);

  if (!session || !activeBrand) {
    return (
      <StudioWorkspace
        automationPaused={false}
        brandName={null}
        campaigns={[]}
        factsCount={0}
        hasSession={false}
        initialDrafts={[]}
      />
    );
  }

  const data = await getContentStudioData(activeBrand.id);

  return (
    <StudioWorkspace
      automationPaused={activeBrand.automationPaused}
      brandName={activeBrand.name}
      campaigns={data.campaigns}
      factsCount={data.facts.length}
      hasSession
      initialDrafts={data.drafts}
      initialTab="calendar"
    />
  );
}

export default function StudioPage() {
  return (
    <Suspense fallback={<StudioSkeleton />}>
      <StudioContent />
    </Suspense>
  );
}
