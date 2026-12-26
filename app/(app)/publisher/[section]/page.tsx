import { ModuleSubPage } from "@/components/features/module-subpage";

export default function PublisherSectionPage({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  return <ModuleSubPage moduleKey="publisher" sectionPromise={params} />;
}

