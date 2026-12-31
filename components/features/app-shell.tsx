"use client";

import {
  Alert02Icon,
  Logout01Icon,
  PlusSignIcon,
  Settings01Icon,
  Store01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";

import {
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/notra-ui/dropdown-menu/components/dropdown-menu";
import { SidebarNav } from "@/components/notra-ui/navigations/app-sidebar/components/sidebar-nav";
import {
  SidebarHeaderRow,
  SidebarSwitcher,
} from "@/components/notra-ui/navigations/app-sidebar/components/sidebar-switcher";
import {
  BRANDOPS_NAV_SECTIONS,
  resolveActiveNavHref,
  resolvePageTitle,
} from "@/components/notra-ui/navigations/app-sidebar/constants/brandops-nav";
import { useScrollMore } from "@/components/notra-ui/navigations/app-sidebar/hooks/use-scroll-more";
import type { SidebarLinkRender } from "@/components/notra-ui/navigations/app-sidebar/types/app-sidebar";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarProvider,
  SidebarRail,
  SidebarSeparator,
  SidebarTrigger,
  useSidebar,
} from "@/components/notra-ui/navigations/sidebar/components/sidebar";
import { Badge } from "@/components/ui/badge";
import type { SessionContext } from "@/lib/auth/types";
import { cn } from "@/lib/utils";
import { CrisisControl } from "./crisis-control";
import { ExecutionTraceDrawer } from "./execution-trace-drawer";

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

  const linkRender: SidebarLinkRender = ({
    children: linkChildren,
    ...props
  }) => <Link {...props}>{linkChildren}</Link>;

  const activeNavHref = resolveActiveNavHref(pathname);
  const pageTitle = resolvePageTitle(pathname);

  async function handleBrandChange(nextBrandId: string) {
    if (nextBrandId === activeBrandId || nextBrandId === "account-preview") {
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
    ? "Mode Tamu"
    : (session.user?.name ?? "Pengguna");
  const userEmail = session.isGuest
    ? "Sesi demo terisolasi (data sintetis)"
    : session.user?.email;

  const accountOptions =
    switcherOptions.length > 0
      ? switcherOptions
      : [
          {
            value: "account-preview",
            label: userName,
            description: userEmail ?? "Belum masuk",
            icon: (
              <HugeiconsIcon
                aria-hidden="true"
                className="size-4"
                icon={Store01Icon}
              />
            ),
          },
        ];

  const activeSwitcherValue =
    switcherOptions.length > 0 ? activeBrandId : "account-preview";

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
                alt="Brand Ops Logo"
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
        </SidebarHeader>
        <SidebarContent ref={scrollRef}>
          <nav aria-label="Navigasi utama" className="flex flex-col">
            {BRANDOPS_NAV_SECTIONS.map((section, index) => (
              <div key={section.id}>
                {index > 0 ? (
                  <SidebarSeparator className="my-1 hidden group-data-[collapsible=icon]:block" />
                ) : null}
                <SidebarGroup
                  aria-labelledby={`sidebar-group-${section.id}`}
                  className={cn(
                    "px-2 pb-1 group-data-[collapsible=icon]:py-1",
                    index === 0 ? "pt-1" : "pt-3",
                  )}
                >
                  <SidebarGroupLabel
                    className="text-muted-foreground h-6 px-2 text-[11px] font-medium uppercase tracking-wider group-data-[collapsible=icon]:-mt-6"
                    id={`sidebar-group-${section.id}`}
                  >
                    {section.label}
                  </SidebarGroupLabel>
                  <SidebarGroupContent>
                    <SidebarNav
                      activeHref={activeNavHref}
                      className="gap-0.5 [&_[data-slot=sidebar-menu-button]]:min-h-11 [&_[data-slot=sidebar-menu-button]]:rounded-lg [&_[data-slot=sidebar-menu-button][data-active]]:bg-foreground/8 [&_[data-slot=sidebar-menu-button][data-active]]:font-medium [&_[data-slot=sidebar-menu-button][data-active]]:text-foreground md:[&_[data-slot=sidebar-menu-button]]:min-h-8 dark:[&_[data-slot=sidebar-menu-button][data-active]]:bg-sidebar-accent"
                      groups={section.items}
                      linkRender={linkRender}
                    />
                  </SidebarGroupContent>
                </SidebarGroup>
              </div>
            ))}
          </nav>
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
          <SidebarSwitcher
            actions={
              <>
                <div className="grid gap-0.5 px-2 py-1.5">
                  <span className="truncate text-xs font-medium">
                    {userName}
                  </span>
                  {userEmail ? (
                    <span className="text-muted-foreground truncate text-xs">
                      {userEmail}
                    </span>
                  ) : null}
                </div>
                <DropdownMenuSeparator />
                <DropdownMenuGroup>
                  <DropdownMenuItem
                    className="cursor-pointer py-2"
                    nativeButton={false}
                    render={<Link href="/settings" />}
                  >
                    <HugeiconsIcon aria-hidden="true" icon={Settings01Icon} />
                    <span>Pengaturan</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    className="cursor-pointer py-2"
                    nativeButton={false}
                    render={<Link href="/settings#tambah-brand" />}
                  >
                    <HugeiconsIcon aria-hidden="true" icon={PlusSignIcon} />
                    <span>Tambah brand</span>
                  </DropdownMenuItem>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                {session.sessionId === "preview" ? (
                  <DropdownMenuGroup>
                    <DropdownMenuItem
                      className="cursor-pointer py-2"
                      nativeButton={false}
                      render={<Link href="/login" />}
                    >
                      Masuk Akun
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      className="cursor-pointer py-2"
                      nativeButton={false}
                      render={<Link href="/register" />}
                    >
                      Buat Akun
                    </DropdownMenuItem>
                  </DropdownMenuGroup>
                ) : (
                  <DropdownMenuGroup>
                    <DropdownMenuItem
                      className="cursor-pointer py-2"
                      disabled={loggingOut}
                      onClick={handleLogout}
                      variant="destructive"
                    >
                      <HugeiconsIcon aria-hidden="true" icon={Logout01Icon} />
                      <span>
                        {loggingOut
                          ? "Keluar..."
                          : session.isGuest
                            ? "Keluar dari mode tamu"
                            : "Keluar"}
                      </span>
                    </DropdownMenuItem>
                  </DropdownMenuGroup>
                )}
              </>
            }
            label={session.isGuest ? "Akun Tamu & Brand" : "Akun & Brand"}
            onValueChange={handleBrandChange}
            options={accountOptions}
            placement="bottom"
            value={activeSwitcherValue}
          />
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
              <ExecutionTraceDrawer
                brandId={activeBrand.id}
                brandName={activeBrand.name}
              />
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
        <main className="min-h-0 flex-1 w-full overflow-auto">{children}</main>
      </SidebarInset>
    </SidebarProvider>
  );
}
