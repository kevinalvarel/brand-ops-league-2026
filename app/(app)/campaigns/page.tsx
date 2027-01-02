import { Suspense } from "react";

import { CampaignsWorkspace } from "@/components/features/campaigns/campaigns-workspace";
import { Skeleton } from "@/components/ui/skeleton";
import { getActiveBrand, getOptionalSession } from "@/lib/auth/session";
import { getCampaignsData } from "@/lib/campaigns/queries";
import { getIndustryLabel } from "@/lib/validations/onboarding";

function CampaignsSkeleton() {
  return (
    <div className="mx-auto flex w-full max-w-[1680px] flex-col gap-5 px-4 py-5 sm:px-6 lg:px-7">
      <Skeleton className="h-14 w-full rounded-xl" />
      <Skeleton className="h-[460px] w-full rounded-xl" />
    </div>
  );
}

async function CampaignsContent() {
  const session = await getOptionalSession();
  const activeBrand = getActiveBrand(session);

  if (!session || !activeBrand) {
    return (
      <CampaignsWorkspace
        automationPaused={false}
        brandName={null}
        connectedOAuthChannels={[]}
        defaultChannels={["linkedin", "whatsapp"]}
        defaultIndustry=""
        factsCount={0}
        hasSession={false}
        initialCampaigns={[]}
      />
    );
  }

  const data = await getCampaignsData(activeBrand.id);

  return (
    <CampaignsWorkspace
      automationPaused={activeBrand.automationPaused}
      brandName={activeBrand.name}
      connectedOAuthChannels={data.connectedOAuthChannels}
      defaultChannels={activeBrand.primaryChannels}
      defaultIndustry={
        activeBrand.industry ? getIndustryLabel(activeBrand.industry) : ""
      }
      factsCount={data.factsCount}
      hasSession
      initialCampaigns={data.campaigns}
      initialTab="brief"
    />
  );
}

export default function CampaignsPage() {
  return (
    <Suspense fallback={<CampaignsSkeleton />}>
      <CampaignsContent />
    </Suspense>
  );
}
