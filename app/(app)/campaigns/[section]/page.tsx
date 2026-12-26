import { ModuleSubPage } from "@/components/features/module-subpage";

export default function CampaignsSectionPage({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  return <ModuleSubPage moduleKey="campaigns" sectionPromise={params} />;
}

