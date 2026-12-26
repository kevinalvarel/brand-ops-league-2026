import { Suspense } from "react";

import { ModulePlaceholder } from "@/components/features/module-placeholder";
import { Skeleton } from "@/components/ui/skeleton";
import { getOptionalSession } from "@/lib/auth/session";

async function Content() {
  const session = await getOptionalSession();
  const activeBrand =
    session?.brands.find((b) => b.id === session.activeBrandId) ??
    session?.brands[0] ??
    null;

  return (
    <ModulePlaceholder
      brandName={activeBrand?.name ?? null}
      description="Antrean persetujuan server-side untuk setiap aksi berisiko seperti publikasi, rencana kampanye, dan balasan sensitif."
      plannedItems={[
        "Tinjauan draf tertahan akibat perubahan fakta Brand Hub",
        "Aksi setujui, sunting lalu setujui, atau tolak",
        "Penegakan guardrail langsung di server Next.js",
      ]}
      stage="Tahap 2"
      title="Persetujuan"
    />
  );
}

export default function ApprovalsPage() {
  return (
    <Suspense fallback={<div className="p-6"><Skeleton className="h-64 w-full max-w-3xl rounded-xl" /></div>}>
      <Content />
    </Suspense>
  );
}

