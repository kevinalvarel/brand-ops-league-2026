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
      description="Penyusunan instruksi kampanye dan pemecahan tujuan menjadi sub-tugas terstruktur berbasis fakta Brand Hub."
      plannedItems={[
        "Input brief kampanye dengan validasi React Hook Form + Zod",
        "Orkestrasi plan_campaign melalui service /agent (Tahap P0B + Tahap 2)",
        "Tampilan execution trace setiap pemanggilan tool agen",
      ]}
      stage="Tahap P0B & Tahap 2"
      title="Kampanye"
    />
  );
}

export default function CampaignsPage() {
  return (
    <Suspense fallback={<div className="p-6"><Skeleton className="h-64 w-full max-w-3xl rounded-xl" /></div>}>
      <Content />
    </Suspense>
  );
}

