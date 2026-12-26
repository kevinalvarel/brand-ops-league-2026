import { redirect } from "next/navigation";
import { Suspense } from "react";

import { AppShell } from "@/components/features/app-shell";
import { Skeleton } from "@/components/ui/skeleton";
import { getOptionalSession, needsOnboarding } from "@/lib/auth/session";
import type { SessionContext } from "@/lib/auth/types";

const FALLBACK_GUEST_SESSION: SessionContext = {
  sessionId: "preview",
  isGuest: true,
  expiresAt: "",
  user: null,
  brands: [],
  activeBrandId: null,
};

function AppShellFallback() {
  return (
    <div className="flex h-svh w-full gap-4 overflow-hidden p-4">
      <Skeleton className="hidden h-full w-60 rounded-xl md:block" />
      <div className="flex flex-1 flex-col gap-4">
        <Skeleton className="h-12 w-full rounded-xl" />
        <Skeleton className="h-full w-full rounded-xl" />
      </div>
    </div>
  );
}

async function WorkspaceShell({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getOptionalSession();
  if (session && needsOnboarding(session)) {
    redirect("/onboarding");
  }

  return (
    <AppShell session={session ?? FALLBACK_GUEST_SESSION}>{children}</AppShell>
  );
}

export default function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense fallback={<AppShellFallback />}>
      <WorkspaceShell>{children}</WorkspaceShell>
    </Suspense>
  );
}
