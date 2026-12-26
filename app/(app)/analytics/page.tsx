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
      description="Pelacakan tautan berkode /r/[code] dari konten organik menuju percakapan, prospek, status transaksi, dan saran revisi rencana."
      plannedItems={[
        "Redirect /r/[code] pencatat klik ke attribution_links",
        "Pembaruan status transaksi (open, won, lost)",
        "Perbandingan konten berbasis peluang nyata beserta dasar sarannya",
      ]}
      stage="Tahap 5"
      title="Analytics"
    />
  );
}

export default function AnalyticsPage() {
  return (
    <Suspense fallback={<div className="p-6"><Skeleton className="h-64 w-full max-w-3xl rounded-xl" /></div>}>
      <Content />
    </Suspense>
  );
}

