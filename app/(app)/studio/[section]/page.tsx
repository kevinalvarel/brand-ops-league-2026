import { ModuleSubPage } from "@/components/features/module-subpage";

export default function StudioSectionPage({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  return <ModuleSubPage moduleKey="studio" sectionPromise={params} />;
}

