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
      description="Pratinjau per platform, penjadwalan, koneksi OAuth nyata ke 1 kanal sosial, dan publikasi dengan idempotency key."
      plannedItems={[
        "Alur OAuth kanal sosial nyata memakai vault AES-256-GCM yang sudah siap di Tahap P0A",
        "Publikasi dengan idempotency_key dan retry terkendali agar tidak ganda",
        "Tampilan status unggahan beserta alasan gagal",
      ]}
      stage="Tahap 4"
      title="Publisher"
    />
  );
}

export default function PublisherPage() {
  return (
    <Suspense fallback={<div className="p-6"><Skeleton className="h-64 w-full max-w-3xl rounded-xl" /></div>}>
      <Content />
    </Suspense>
  );
}

