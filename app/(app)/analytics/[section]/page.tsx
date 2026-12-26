import { ModuleSubPage } from "@/components/features/module-subpage";

export default function AnalyticsSectionPage({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  return <ModuleSubPage moduleKey="analytics" sectionPromise={params} />;
}

