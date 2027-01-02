import { notFound } from "next/navigation";
import { Suspense } from "react";

import {
  type LeadsTabKey,
  LeadsWorkspace,
} from "@/components/features/leads/leads-workspace";
import { Skeleton } from "@/components/ui/skeleton";
import { getActiveBrand, getOptionalSession } from "@/lib/auth/session";
import { getLeadsForBrand } from "@/lib/leads/queries";

const SECTION_TAB_MAP: Record<string, LeadsTabKey> = {
  prospects: "prospects",
  import: "import",
  scrape: "scrape",
};

function LeadsSectionSkeleton() {
  return (
    <div className="mx-auto flex w-full max-w-[1680px] flex-col gap-5 px-4 py-5 sm:px-6 lg:px-7">
      <Skeleton className="h-14 w-full rounded-xl" />
      <Skeleton className="h-[460px] w-full rounded-xl" />
    </div>
  );
}

async function LeadsSectionContent({
  sectionPromise,
  queryPromise,
}: {
  sectionPromise: Promise<{ section: string }>;
  queryPromise: Promise<{ icp?: string | string[] }>;
}) {
  const { section } = await sectionPromise;
  // Campaigns link here with their lead criteria prefilled.
  const { icp } = await queryPromise;
  const initialKeywords = typeof icp === "string" ? icp.slice(0, 200) : "";
  const initialTab = SECTION_TAB_MAP[section];
  if (!initialTab) {
    notFound();
  }

  const session = await getOptionalSession();
  const activeBrand = getActiveBrand(session);

  if (!session || !activeBrand) {
    return (
      <LeadsWorkspace
        automationPaused={false}
        brandName={null}
        factsCount={0}
        hasSession={false}
        initialLeads={[]}
        initialTab={initialTab}
      />
    );
  }

  const data = await getLeadsForBrand(activeBrand.id);

  return (
    <LeadsWorkspace
      automationPaused={activeBrand.automationPaused}
      brandName={activeBrand.name}
      factsCount={data.factsCount}
      hasSession
      initialKeywords={initialKeywords}
      initialLeads={data.leads}
      initialTab={initialTab}
    />
  );
}

export default function LeadsSectionPage({
  params,
  searchParams,
}: {
  params: Promise<{ section: string }>;
  searchParams: Promise<{ icp?: string | string[] }>;
}) {
  return (
    <Suspense fallback={<LeadsSectionSkeleton />}>
      <LeadsSectionContent
        queryPromise={searchParams}
        sectionPromise={params}
      />
    </Suspense>
  );
}
