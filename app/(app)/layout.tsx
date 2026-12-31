import { and, count, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { AppShell } from "@/components/features/app-shell";
import { Skeleton } from "@/components/ui/skeleton";
import { getDb } from "@/db";
import { approvalRequests, contentDrafts, conversations } from "@/db/schema";
import {
  getActiveBrand,
  getCurrentSession,
  needsOnboarding,
} from "@/lib/auth/session";

function AppShellFallback() {
  return (
    <div className="flex h-svh w-full gap-4 overflow-hidden bg-[#faf9f5] p-3 dark:bg-[#141413]">
      <Skeleton className="hidden h-full w-64 rounded-2xl md:block" />
      <div className="flex flex-1 flex-col gap-3">
        <Skeleton className="h-16 w-full rounded-2xl" />
        <Skeleton className="h-full w-full rounded-2xl" />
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

  const activeBrand = getActiveBrand(session);
  let shellCounts = {
    pendingApprovals: 0,
    heldDrafts: 0,
    unanswered: 0,
  };

  if (activeBrand) {
    const db = getDb();
    const [pendingRes, heldRes, escalatedRes] = await Promise.all([
      db
        .select({ total: count() })
        .from(approvalRequests)
        .where(
          and(
            eq(approvalRequests.brandId, activeBrand.id),
            eq(approvalRequests.status, "pending"),
          ),
        ),
      db
        .select({ total: count() })
        .from(contentDrafts)
        .where(
          and(
            eq(contentDrafts.brandId, activeBrand.id),
            eq(contentDrafts.status, "on_hold"),
          ),
        ),
      db
        .select({ total: count() })
        .from(conversations)
        .where(
          and(
            eq(conversations.brandId, activeBrand.id),
            eq(conversations.escalatedToHuman, true),
          ),
        ),
    ]);

    shellCounts = {
      pendingApprovals: Number(pendingRes[0]?.total ?? 0),
      heldDrafts: Number(heldRes[0]?.total ?? 0),
      unanswered: Number(escalatedRes[0]?.total ?? 0),
    };
  }

  return (
    <AppShell session={session} shellCounts={shellCounts}>
      {children}
    </AppShell>
  );
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<AppShellFallback />}>
      <WorkspaceShell>{children}</WorkspaceShell>
    </Suspense>
  );
}
