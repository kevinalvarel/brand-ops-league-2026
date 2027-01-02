import { notFound } from "next/navigation";
import { Suspense } from "react";

import {
  type StudioTabKey,
  StudioWorkspace,
} from "@/components/features/studio/studio-workspace";
import { Skeleton } from "@/components/ui/skeleton";
import { getActiveBrand, getOptionalSession } from "@/lib/auth/session";
import { getContentStudioData } from "@/lib/content/queries";

const SECTION_TAB_MAP: Record<string, StudioTabKey> = {
  calendar: "calendar",
  assets: "assets",
  claims: "claims",
};

function StudioSectionSkeleton() {
  return (
    <div className="mx-auto flex w-full max-w-[1680px] flex-col gap-5 px-4 py-5 sm:px-6 lg:px-7">
      <Skeleton className="h-14 w-full rounded-xl" />
      <Skeleton className="h-[520px] w-full rounded-xl" />
    </div>
  );
}

async function StudioSectionContent({
  sectionPromise,
}: {
  sectionPromise: Promise<{ section: string }>;
}) {
  const { section } = await sectionPromise;
  const initialTab = SECTION_TAB_MAP[section];
  if (!initialTab) {
    notFound();
  }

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
        initialTab={initialTab}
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
      initialTab={initialTab}
    />
  );
}

export default function StudioSectionPage({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  return (
    <Suspense fallback={<StudioSectionSkeleton />}>
      <StudioSectionContent sectionPromise={params} />
    </Suspense>
  );
}
