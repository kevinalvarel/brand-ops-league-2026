"use client";

import {
  Alert02Icon,
  Logout01Icon,
  Store01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";

import { SidebarNav } from "@/components/notra-ui/navigations/app-sidebar/components/sidebar-nav";
import {
  SidebarHeaderRow,
  SidebarSwitcher,
} from "@/components/notra-ui/navigations/app-sidebar/components/sidebar-switcher";
import { SidebarUserMenu } from "@/components/notra-ui/navigations/app-sidebar/components/sidebar-user-menu";
import {
  BRANDOPS_NAV_GROUPS,
  BRANDOPS_PAGE_TITLES,
} from "@/components/notra-ui/navigations/app-sidebar/constants/brandops-nav";
import { useScrollMore } from "@/components/notra-ui/navigations/app-sidebar/hooks/use-scroll-more";
import type { SidebarLinkRender } from "@/components/notra-ui/navigations/app-sidebar/types/app-sidebar";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarHeader,
  SidebarInset,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
  useSidebar,
} from "@/components/notra-ui/navigations/sidebar/components/sidebar";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenuGroup,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu";
import type { AccessibleBrand, SessionContext } from "@/lib/auth/types";
import { CrisisControl } from "./crisis-control";

function MobileTrigger() {
  const { isMobile } = useSidebar();
  return isMobile ? <SidebarTrigger className="size-11" /> : null;
}

export function AppShell({
  session,
  children,
}: {
  session: SessionContext;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { ref: scrollRef, hasMore } = useScrollMore<HTMLDivElement>();

  const [brands, setBrands] = useState<AccessibleBrand[]>(session.brands);
  const [activeBrandId, setActiveBrandId] = useState<string>(
    session.activeBrandId ?? session.brands[0]?.id ?? "",
  );
  const [loggingOut, setLoggingOut] = useState(false);

  const activeBrand = brands.find((b) => b.id === activeBrandId) ?? brands[0];

  const linkRender: SidebarLinkRender = ({
    children: linkChildren,
    ...props
  }) => <Link {...props}>{linkChildren}</Link>;

  const pageTitle = BRANDOPS_PAGE_TITLES[pathname] ?? "Dashboard";

  async function handleBrandChange(nextBrandId: string) {
    if (nextBrandId === activeBrandId) {
      return;
    }
    const previous = activeBrandId;
    setActiveBrandId(nextBrandId);
    try {
      const response = await fetch("/api/session/brand", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brandId: nextBrandId }),
      });
      if (!response.ok) {
        setActiveBrandId(previous);
        return;
      }
      router.refresh();
    } catch {
      setActiveBrandId(previous);
    }
  }

  function handleCrisisChange(nextPaused: boolean) {
    if (!activeBrand) {
      return;
    }
    setBrands((prev) =>
      prev.map((brand) =>
        brand.id === activeBrand.id
          ? { ...brand, automationPaused: nextPaused }
          : brand,
      ),
    );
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

  const switcherOptions = brands.map((brand) => ({
    value: brand.id,
    label: brand.name,
    description: brand.automationPaused
      ? "Otomatisasi ditahan"
      : brand.isGuestDemo
        ? "Data sintetis"
        : "Aktif",
    icon: (
      <HugeiconsIcon aria-hidden="true" className="size-4" icon={Store01Icon} />
    ),
  }));

  const userName = session.isGuest
    ? "Tamu"
    : (session.user?.name ?? "Pengguna");
  const userEmail = session.isGuest
    ? "Sesi demo terisolasi (data sintetis)"
    : session.user?.email;

  return (
    <SidebarProvider className="h-svh overflow-hidden">
      <Sidebar className="border-none" collapsible="icon" variant="inset">
        <SidebarHeader className="pt-px pb-2">
          <SidebarHeaderRow trigger={<SidebarTrigger />}>
            <Link
              aria-label="BrandOps, ke dashboard"
              className="focus-visible:ring-sidebar-ring flex h-10 items-center rounded-md px-2 outline-none focus-visible:ring-2 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0"
              href="/dashboard"
            >
              <Image
                alt=""
                className="h-7 w-auto group-data-[collapsible=icon]:hidden dark:hidden"
                height={256}
                priority
                src="/brand/brandops-lockup.svg"
                width={800}
              />
              <Image
                alt=""
                className="hidden h-7 w-auto group-data-[collapsible=icon]:hidden dark:block dark:group-data-[collapsible=icon]:hidden"
                height={256}
                priority
                src="/brand/brandops-lockup-white.svg"
                width={800}
              />
              <Image
                alt=""
                className="hidden size-6 group-data-[collapsible=icon]:block dark:group-data-[collapsible=icon]:hidden"
                height={256}
                src="/brand/brandops-symbol.svg"
                width={256}
              />
              <Image
                alt=""
                className="hidden size-6 dark:group-data-[collapsible=icon]:block"
                height={256}
                src="/brand/brandops-symbol-white.svg"
                width={256}
              />
            </Link>
          </SidebarHeaderRow>
          {switcherOptions.length > 0 ? (
            <div className="pt-1">
              <SidebarSwitcher
                label="Brand Anda"
                onValueChange={handleBrandChange}
                options={switcherOptions}
                value={activeBrandId}
              />
            </div>
          ) : null}
        </SidebarHeader>
        <SidebarContent ref={scrollRef}>
          <SidebarGroup>
            <SidebarNav
              activeHref={pathname}
              groups={BRANDOPS_NAV_GROUPS}
              linkRender={linkRender}
            />
          </SidebarGroup>
        </SidebarContent>
        <div className="relative shrink-0">
          {hasMore ? (
            <div
              aria-hidden="true"
              className="from-sidebar pointer-events-none absolute inset-x-0 bottom-full z-10 h-8 bg-linear-to-t to-transparent group-data-[collapsible=icon]:hidden"
            />
          ) : null}
        </div>
        <SidebarFooter className="pt-1.75">
          <SidebarUserMenu email={userEmail} name={userName}>
            <DropdownMenuGroup>
              <DropdownMenuItem
                className="cursor-pointer py-2"
                disabled={loggingOut}
                onClick={handleLogout}
              >
                <HugeiconsIcon aria-hidden="true" icon={Logout01Icon} />
                {loggingOut
                  ? "Keluar..."
                  : session.isGuest
                    ? "Keluar dari mode tamu"
                    : "Keluar"}
              </DropdownMenuItem>
            </DropdownMenuGroup>
          </SidebarUserMenu>
        </SidebarFooter>
        <SidebarRail />
      </Sidebar>
      <SidebarInset className="min-h-0 overflow-hidden">
        <header className="border-border flex h-14 shrink-0 items-center justify-between gap-2 border-b px-3 sm:h-12 sm:px-4">
          <div className="flex min-w-0 items-center gap-2">
            <MobileTrigger />
            <h1 className="truncate text-sm font-medium">{pageTitle}</h1>
            {session.isGuest ? (
              <Badge className="hidden md:inline-flex" variant="outline">
                Mode Tamu: Data Sintetis
              </Badge>
            ) : null}
          </div>
          {activeBrand ? (
            <div className="flex shrink-0 items-center gap-2">
              <Badge
                className="hidden sm:inline-flex"
                variant={
                  activeBrand.automationPaused ? "destructive" : "secondary"
                }
              >
                {activeBrand.automationPaused
                  ? "Otomatisasi Ditahan"
                  : "Otomatisasi Aktif"}
              </Badge>
              <CrisisControl
                brandId={activeBrand.id}
                brandName={activeBrand.name}
                onStatusChange={handleCrisisChange}
                paused={activeBrand.automationPaused}
              />
            </div>
          ) : null}
        </header>
        {activeBrand?.automationPaused ? (
          <div
            className="bg-destructive/10 text-destructive border-destructive/20 flex items-center gap-2 border-b px-4 py-2 text-xs font-medium"
            role="status"
          >
            <HugeiconsIcon
              aria-hidden="true"
              className="size-4 shrink-0"
              icon={Alert02Icon}
            />
            <span>
              Tombol Krisis aktif untuk {activeBrand.name}. Seluruh jadwal
              unggah, outreach, dan balasan otomatis ditahan hingga diaktifkan
              kembali.
            </span>
          </div>
        ) : null}
        <main className="min-h-0 flex-1 overflow-auto">{children}</main>
      </SidebarInset>
    </SidebarProvider>
  );
}
