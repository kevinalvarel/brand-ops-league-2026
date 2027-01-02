import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";

import {
  type PublisherTabKey,
  PublisherWorkspace,
} from "@/components/features/publisher/publisher-workspace";
import { Skeleton } from "@/components/ui/skeleton";
import { getActiveBrand, getOptionalSession } from "@/lib/auth/session";
import { getPublisherData } from "@/lib/publisher/queries";

const SECTION_TAB_MAP: Record<string, PublisherTabKey> = {
  preview: "preview",
  schedule: "schedule",
};

function PublisherSectionSkeleton() {
  return (
    <div className="mx-auto flex w-full max-w-[1680px] flex-col gap-5 px-4 py-5 sm:px-6 lg:px-7">
      <Skeleton className="h-14 w-full rounded-xl" />
      <Skeleton className="h-[520px] w-full rounded-xl" />
    </div>
  );
}

async function PublisherSectionContent({
  sectionPromise,
}: {
  sectionPromise: Promise<{ section: string }>;
}) {
  const { section } = await sectionPromise;
  if (section === "channels") {
    redirect("/settings");
  }
  const initialTab = SECTION_TAB_MAP[section];
  if (!initialTab) {
    notFound();
  }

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
        initialTab={initialTab}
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
      initialTab={initialTab}
    />
  );
}

export default function PublisherSectionPage({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  return (
    <Suspense fallback={<PublisherSectionSkeleton />}>
      <PublisherSectionContent sectionPromise={params} />
    </Suspense>
  );
}
