import { notFound } from "next/navigation";
import { Suspense } from "react";

import { ModulePlaceholder } from "@/components/features/module-placeholder";
import { Skeleton } from "@/components/ui/skeleton";
import { getOptionalSession } from "@/lib/auth/session";
import { MODULE_SECTIONS } from "@/lib/navigation/modules";

async function SubPageContent({
  moduleKey,
  section,
}: {
  moduleKey: string;
  section: string;
}) {
  const meta = MODULE_SECTIONS[moduleKey]?.[section];
  if (!meta) {
    notFound();
  }

  const session = await getOptionalSession();
  const activeBrand =
    session?.brands.find((b) => b.id === session.activeBrandId) ??
    session?.brands[0] ??
    null;

  return (
    <ModulePlaceholder
      brandName={activeBrand?.name ?? null}
      description={meta.description}
      plannedItems={meta.plannedItems}
      stage={meta.stage}
      title={meta.title}
    />
  );
}

export function ModuleSubPage({
  moduleKey,
  sectionPromise,
}: {
  moduleKey: string;
  sectionPromise: Promise<{ section: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="p-6">
          <Skeleton className="h-64 w-full max-w-3xl rounded-xl" />
        </div>
      }
    >
      <SectionLoader moduleKey={moduleKey} sectionPromise={sectionPromise} />
    </Suspense>
  );
}

async function SectionLoader({
  moduleKey,
  sectionPromise,
}: {
  moduleKey: string;
  sectionPromise: Promise<{ section: string }>;
}) {
  const { section } = await sectionPromise;
  return <SubPageContent moduleKey={moduleKey} section={section} />;
}

