import { Suspense } from "react";

import { ApprovalsWorkspace } from "@/components/features/approvals/approvals-workspace";
import { Skeleton } from "@/components/ui/skeleton";
import { getApprovalsForBrand } from "@/lib/approvals/queries";
import { getActiveBrand, getOptionalSession } from "@/lib/auth/session";

function ApprovalsSkeleton() {
  return (
    <div className="mx-auto flex w-full max-w-[1680px] flex-col gap-5 px-4 py-5 sm:px-6 lg:px-7">
      <Skeleton className="h-14 w-full rounded-xl" />
      <Skeleton className="h-[520px] w-full rounded-xl" />
    </div>
  );
}

async function ApprovalsContent() {
  const session = await getOptionalSession();
  const activeBrand = getActiveBrand(session);

  if (!session || !activeBrand) {
    return (
      <ApprovalsWorkspace
        automationPaused={false}
        brandName={null}
        hasSession={false}
        initialApprovals={[]}
      />
    );
  }

  const approvals = await getApprovalsForBrand(activeBrand.id);

  return (
    <ApprovalsWorkspace
      automationPaused={activeBrand.automationPaused}
      brandName={activeBrand.name}
      hasSession
      initialApprovals={approvals}
    />
  );
}

export default function ApprovalsPage() {
  return (
    <Suspense fallback={<ApprovalsSkeleton />}>
      <ApprovalsContent />
    </Suspense>
  );
}
