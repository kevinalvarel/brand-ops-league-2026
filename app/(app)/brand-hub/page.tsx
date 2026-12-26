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
      description="Pusat data profil brand, fakta berversi (produk, harga, FAQ, kontak), dan deteksi konsistensi antarprofil."
      plannedItems={[
        "CRUD profil brand dan brand_facts dengan kenaikan version otomatis",
        "Trigger invalidasi otomatis saat fakta harga atau layanan berubah",
        "Cek konsistensi profil dan tombol salin teks",
      ]}
      stage="Tahap 2"
      title="Brand Hub"
    />
  );
}

export default function BrandHubPage() {
  return (
    <Suspense fallback={<div className="p-6"><Skeleton className="h-64 w-full max-w-3xl rounded-xl" /></div>}>
      <Content />
    </Suspense>
  );
}

