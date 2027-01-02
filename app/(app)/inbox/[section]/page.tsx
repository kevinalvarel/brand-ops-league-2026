import { notFound } from "next/navigation";
import { Suspense } from "react";

import {
  type InboxFilterTab,
  InboxWorkspace,
} from "@/components/features/inbox/inbox-workspace";
import { Skeleton } from "@/components/ui/skeleton";
import { getActiveBrand, getOptionalSession } from "@/lib/auth/session";
import { sendDueFollowUpsAfterResponse } from "@/lib/follow-ups/follow-up-service";
import { getInboxThreadsForBrand } from "@/lib/inbox/queries";

const SECTION_FILTER_MAP: Record<string, InboxFilterTab> = {
  threads: "all",
  escalations: "escalated",
  "opt-out": "opt-out",
};

function InboxSectionSkeleton() {
  return (
    <div className="mx-auto grid w-full max-w-[1680px] gap-4 px-4 py-5 sm:px-6 lg:grid-cols-[360px_1fr] lg:px-7">
      <Skeleton className="h-[540px] w-full rounded-xl" />
      <Skeleton className="h-[540px] w-full rounded-xl" />
    </div>
  );
}

async function InboxSectionContent({
  sectionPromise,
}: {
  sectionPromise: Promise<{ section: string }>;
}) {
  const { section } = await sectionPromise;
  const initialFilter = SECTION_FILTER_MAP[section];
  if (!initialFilter) {
    notFound();
  }

  const session = await getOptionalSession();
  const activeBrand = getActiveBrand(session);

  if (!session || !activeBrand) {
    return (
      <InboxWorkspace
        automationPaused={false}
        brandName={null}
        hasSession={false}
        initialFilter={initialFilter}
        initialThreads={[]}
      />
    );
  }

  sendDueFollowUpsAfterResponse(activeBrand.id);
  const threads = await getInboxThreadsForBrand(activeBrand.id);

  return (
    <InboxWorkspace
      automationPaused={activeBrand.automationPaused}
      brandName={activeBrand.name}
      hasSession
      initialFilter={initialFilter}
      initialThreads={threads}
    />
  );
}

export default function InboxSectionPage({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  return (
    <Suspense fallback={<InboxSectionSkeleton />}>
      <InboxSectionContent sectionPromise={params} />
    </Suspense>
  );
}
