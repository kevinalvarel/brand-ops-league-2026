import { Suspense } from "react";

import { SettingsWorkspace } from "@/components/features/settings/settings-workspace";
import { Skeleton } from "@/components/ui/skeleton";
import { getActiveBrand, getOptionalSession } from "@/lib/auth/session";

function SettingsSkeleton() {
  return (
    <div className="mx-auto flex w-full max-w-[1680px] flex-col gap-6 px-4 py-5 sm:px-6 lg:px-7">
      <Skeleton className="h-16 w-full rounded-xl" />
      <div className="grid gap-5 xl:grid-cols-2">
        <Skeleton className="h-80 w-full rounded-xl" />
        <Skeleton className="h-80 w-full rounded-xl" />
      </div>
    </div>
  );
}

async function SettingsContent({
  searchParamsPromise,
}: {
  searchParamsPromise: Promise<{
    oauth?: string;
    oauth_error?: string;
    provider?: string;
  }>;
}) {
  const [session, searchParams] = await Promise.all([
    getOptionalSession(),
    searchParamsPromise,
  ]);
  const activeBrand = getActiveBrand(session);

  return (
    <SettingsWorkspace
      activeBrand={activeBrand}
      brandCount={session?.brands.length ?? 0}
      hasSession={Boolean(session)}
      isGuest={session?.isGuest ?? false}
      oauthNotice={{
        status: searchParams.oauth ?? null,
        error: searchParams.oauth_error ?? null,
        provider: searchParams.provider ?? null,
      }}
      userEmail={session?.user?.email ?? null}
    />
  );
}

export default function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{
    oauth?: string;
    oauth_error?: string;
    provider?: string;
  }>;
}) {
  return (
    <Suspense fallback={<SettingsSkeleton />}>
      <SettingsContent searchParamsPromise={searchParams} />
    </Suspense>
  );
}
