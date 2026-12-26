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
      description="Percakapan Email dan WhatsApp dengan klasifikasi risiko tiga tingkat (Aman, Sensitif, Berisiko), eskalasi, dan opt-out."
      plannedItems={[
        "Webhook Email & WhatsApp Business Platform (cek jendela 24 jam)",
        "Routing otomatis server-side berdasarkan tingkat risiko",
        "Badge sumber fakta pada balasan, tombol ambil alih, dan opt-out",
      ]}
      stage="Tahap 3"
      title="Inbox"
    />
  );
}

export default function InboxPage() {
  return (
    <Suspense fallback={<div className="p-6"><Skeleton className="h-64 w-full max-w-3xl rounded-xl" /></div>}>
      <Content />
    </Suspense>
  );
}

