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
      description="Pembuatan kalender konten, caption, aset gambar melalui job queue, dan penandaan Cek Klaim inline."
      plannedItems={[
        "Editor caption dengan highlight klaim bersumber, kedaluwarsa, atau tanpa_sumber",
        "Status progres pembuatan gambar dari Redis worker",
        "Kunci tombol terbit bila masih ada klaim bermasalah",
      ]}
      stage="Tahap 4"
      title="Content Studio"
    />
  );
}

export default function StudioPage() {
  return (
    <Suspense fallback={<div className="p-6"><Skeleton className="h-64 w-full max-w-3xl rounded-xl" /></div>}>
      <Content />
    </Suspense>
  );
}

