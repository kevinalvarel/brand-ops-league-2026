import { Suspense } from "react";

import { InboxWorkspace } from "@/components/features/inbox/inbox-workspace";
import { Skeleton } from "@/components/ui/skeleton";
import { getActiveBrand, getOptionalSession } from "@/lib/auth/session";
import { sendDueFollowUpsAfterResponse } from "@/lib/follow-ups/follow-up-service";
import { getInboxThreadsForBrand } from "@/lib/inbox/queries";

function InboxSkeleton() {
  return (
    <div className="mx-auto grid w-full max-w-6xl gap-4 p-4 sm:p-6 lg:grid-cols-[340px_1fr]">
      <Skeleton className="h-[540px] w-full rounded-xl" />
      <Skeleton className="h-[540px] w-full rounded-xl" />
    </div>
  );
}

async function InboxContent() {
  const session = await getOptionalSession();
  const activeBrand = getActiveBrand(session);

  if (!session || !activeBrand) {
    return (
      <InboxWorkspace
        automationPaused={false}
        brandName={null}
        hasSession={false}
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
      initialFilter="all"
      initialThreads={threads}
    />
  );
}

export default function InboxPage() {
  return (
    <Suspense fallback={<InboxSkeleton />}>
      <InboxContent />
    </Suspense>
  );
}
