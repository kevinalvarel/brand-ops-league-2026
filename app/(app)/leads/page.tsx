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
      description="Impor CSV prospek, deduplikasi kontak, pencarian aman situs publik, skor prospek, dan draf outreach."
      plannedItems={[
        "Upload CSV prospek dengan deduplikasi di server Next.js",
        "Safe scraper anti-SSRF dan kepatuhan robots.txt di /agent",
        "Skor numerik beserta alasan terstruktur dan draf outreach",
      ]}
      stage="Tahap 3"
      title="Lead Finder"
    />
  );
}

export default function LeadsPage() {
  return (
    <Suspense fallback={<div className="p-6"><Skeleton className="h-64 w-full max-w-3xl rounded-xl" /></div>}>
      <Content />
    </Suspense>
  );
}

