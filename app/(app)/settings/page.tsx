import { Suspense } from "react";

import { SettingsWorkspace } from "@/components/features/settings-workspace";
import { Skeleton } from "@/components/ui/skeleton";
import { getActiveBrand, getOptionalSession } from "@/lib/auth/session";

function SettingsSkeleton() {
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 p-4 sm:p-6">
      <Skeleton className="h-24 w-full rounded-xl" />
      <Skeleton className="h-64 w-full rounded-xl" />
      <Skeleton className="h-40 w-full rounded-xl" />
    </div>
  );
}

async function SettingsContent() {
  const session = await getOptionalSession();
  const activeBrand = getActiveBrand(session);

  return (
    <SettingsWorkspace
      activeBrand={activeBrand}
      hasSession={Boolean(session)}
      isGuest={session?.isGuest ?? false}
      userEmail={session?.user?.email ?? null}
    />
  );
}

export default function SettingsPage() {
  return (
    <Suspense fallback={<SettingsSkeleton />}>
      <SettingsContent />
    </Suspense>
  );
}

