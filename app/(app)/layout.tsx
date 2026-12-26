import { redirect } from "next/navigation";
import { Suspense } from "react";

import { AppShell } from "@/components/features/app-shell";
import { Skeleton } from "@/components/ui/skeleton";
import { getCurrentSession, needsOnboarding } from "@/lib/auth/session";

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

async function WorkspaceShell({ children }: { children: React.ReactNode }) {
  const session = await getCurrentSession();
  if (!session) {
    redirect("/login");
  }

  if (needsOnboarding(session)) {
    redirect("/onboarding");
  }

  return <AppShell session={session}>{children}</AppShell>;
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<AppShellFallback />}>
      <WorkspaceShell>{children}</WorkspaceShell>
    </Suspense>
  );
}
