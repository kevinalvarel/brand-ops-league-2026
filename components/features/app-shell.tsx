"use client";

import { Alert02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useRouter } from "next/navigation";
import { type CSSProperties, useState } from "react";

import { SidebarProvider } from "@/components/ui/sidebar";
import type { SessionContext } from "@/lib/auth/types";
import { ThemeProvider } from "./theme-provider";
import { type ShellCounts, WorkspaceSidebar } from "./workspace-sidebar";
import { WorkspaceTopbar } from "./workspace-topbar";
import "./workspace-shell.css";

const DEFAULT_COUNTS: ShellCounts = {
  pendingApprovals: 0,
  heldDrafts: 0,
  unanswered: 0,
};

export function AppShell({
  session,
  shellCounts = DEFAULT_COUNTS,
  children,
}: {
  session: SessionContext;
  shellCounts?: ShellCounts;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [pendingBrandId, setPendingBrandId] = useState<string | null>(null);
  const [pendingCrisis, setPendingCrisis] = useState<{
    brandId: string;
    paused: boolean;
  } | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);

  const activeBrandId =
    (pendingBrandId && session.brands.some((b) => b.id === pendingBrandId)
      ? pendingBrandId
      : session.activeBrandId) ??
    session.brands[0]?.id ??
    "";

  const brands = session.brands.map((brand) =>
    pendingCrisis && pendingCrisis.brandId === brand.id
      ? { ...brand, automationPaused: pendingCrisis.paused }
      : brand,
  );

  const activeBrand = brands.find((b) => b.id === activeBrandId) ?? brands[0];

  async function handleBrandChange(nextBrandId: string) {
    if (nextBrandId === activeBrandId) {
      return;
    }
    const previous = activeBrandId;
    setPendingBrandId(nextBrandId);
    try {
      const response = await fetch("/api/session/brand", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brandId: nextBrandId }),
      });
      if (!response.ok) {
        setPendingBrandId(previous);
        return;
      }
      router.refresh();
    } catch {
      setPendingBrandId(previous);
    }
  }

  function handleCrisisChange(nextPaused: boolean) {
    if (!activeBrand) {
      return;
    }
    setPendingCrisis({ brandId: activeBrand.id, paused: nextPaused });
    router.refresh();
  }

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push("/");
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <ThemeProvider>
      <SidebarProvider
        className="brandops-shell brandops-workspace-frame no-scrollbar h-full max-h-full max-w-full gap-3 overflow-hidden md:gap-4"
        style={
          {
            "--sidebar-width": "16.5rem",
            "--sidebar-width-icon": "4.75rem",
          } as CSSProperties
        }
      >
        <WorkspaceSidebar
          activeBrand={activeBrand}
          activeBrandId={activeBrandId}
          brands={brands}
          loggingOut={loggingOut}
          onBrandChange={handleBrandChange}
          onLogout={handleLogout}
          session={session}
          shellCounts={shellCounts}
        />

        <main className="flex min-w-0 flex-1 flex-col overflow-hidden md:p-1.5 md:pl-0">
          <div className="bg-background sticky top-0 z-40 w-full shrink-0">
            <WorkspaceTopbar
              activeBrand={activeBrand}
              isGuest={session.isGuest}
              onCrisisChange={handleCrisisChange}
              shellCounts={shellCounts}
            />
          </div>

          {activeBrand?.automationPaused ? (
            <div
              className="bg-destructive/10 text-destructive border-destructive/20 flex items-center gap-2 border-x border-b px-4 py-2.5 text-xs font-medium"
              role="status"
            >
              <HugeiconsIcon
                aria-hidden="true"
                className="size-4 shrink-0"
                icon={Alert02Icon}
              />
              <span>
                Jeda Darurat aktif untuk {activeBrand.name}. Semua jadwal
                terbit, pesan perkenalan, dan balasan otomatis sedang ditahan
                sampai Anda aktifkan kembali.
              </span>
            </div>
          ) : null}

          <div className="bg-card border-border min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto border-x border-b md:rounded-b-2xl">
            <div className="min-h-full min-w-0 w-full">{children}</div>
          </div>
        </main>
      </SidebarProvider>
    </ThemeProvider>
  );
}
