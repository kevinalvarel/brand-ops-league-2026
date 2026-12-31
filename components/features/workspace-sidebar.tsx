"use client";

import {
  Logout01Icon,
  Moon02Icon,
  PlusSignIcon,
  Settings01Icon,
  Store01Icon,
  Sun03Icon,
  UnfoldMoreIcon,
  UserEdit01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";

import {
  BRANDOPS_NAV_SECTIONS,
  resolveActiveNavHref,
} from "@/components/notra-ui/navigations/app-sidebar/constants/brandops-nav";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar";
import type { AccessibleBrand, SessionContext } from "@/lib/auth/types";
import { getChannelLabel } from "@/lib/validations/onboarding";
import { useWorkspaceTheme } from "./theme-provider";

export interface ShellCounts {
  pendingApprovals: number;
  heldDrafts: number;
  unanswered: number;
}

interface WorkspaceSidebarProps {
  session: SessionContext;
  brands: AccessibleBrand[];
  activeBrand: AccessibleBrand | undefined;
  activeBrandId: string;
  shellCounts: ShellCounts;
  loggingOut: boolean;
  onBrandChange: (brandId: string) => void;
  onLogout: () => void;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return "BO";
  }
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`.toUpperCase();
}

export function WorkspaceSidebar({
  session,
  brands,
  activeBrand,
  activeBrandId,
  shellCounts,
  loggingOut,
  onBrandChange,
  onLogout,
}: WorkspaceSidebarProps) {
  const pathname = usePathname();
  const { theme, toggleTheme } = useWorkspaceTheme();
  const { isMobile, setOpenMobile } = useSidebar();
  const activeNavHref = resolveActiveNavHref(pathname);

  const userName = session.isGuest
    ? "Mode Tamu"
    : (session.user?.name ?? "Pengguna");
  const userEmail = session.isGuest
    ? "Sesi demo data sintetis"
    : (session.user?.email ?? "");
  const initials = getInitials(userName);

  const badgeByHref: Record<string, number> = {
    "/approvals": shellCounts.pendingApprovals,
    "/studio": shellCounts.heldDrafts,
    "/inbox": shellCounts.unanswered,
  };

  return (
    <Sidebar
      className="brandops-shell border-none p-1.5"
      collapsible="icon"
    >
      <SidebarHeader className="p-0">
        <div className="bg-card border-border rounded-2xl border p-2.5 pt-3 group-data-[collapsible=icon]:p-2!">
          <div className="mb-3 flex items-center justify-between group-data-[collapsible=icon]:mb-2 group-data-[collapsible=icon]:justify-center">
            <Link
              aria-label="BrandOps, ke dashboard"
              className="focus-visible:ring-ring flex items-center rounded-md outline-none focus-visible:ring-2 group-data-[collapsible=icon]:hidden"
              href="/dashboard"
            >
              <Image
                alt="BrandOps"
                className="h-6.5 w-auto dark:hidden"
                height={256}
                priority
                src="/brand/brandops-lockup.svg"
                width={800}
              />
              <Image
                alt=""
                className="hidden h-6.5 w-auto dark:block"
                height={256}
                priority
                src="/brand/brandops-lockup-white.svg"
                width={800}
              />
            </Link>
            <SidebarTrigger
              aria-label="Ciutkan atau lebarkan sidebar"
              className="size-9 rounded-xl [&_svg]:size-4.5 group-data-[collapsible=icon]:size-11"
            />
          </div>

          <DropdownMenu>
            <DropdownMenuTrigger
              aria-label="Pilih brand aktif"
              className="bg-secondary hover:bg-accent focus-visible:ring-ring flex w-full items-center gap-2.5 rounded-xl p-2 pr-2.5 text-left transition-colors outline-none focus-visible:ring-2 group-data-[collapsible=icon]:size-11 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:gap-0 group-data-[collapsible=icon]:p-2"
              type="button"
            >
              <div className="bg-foreground text-background flex size-8 shrink-0 items-center justify-center rounded-lg">
                <HugeiconsIcon
                  aria-hidden="true"
                  className="size-4"
                  icon={Store01Icon}
                />
              </div>
              <div className="min-w-0 flex-1 group-data-[collapsible=icon]:hidden">
                <p className="truncate text-xs font-semibold">
                  {activeBrand?.name ?? "Belum ada brand"}
                </p>
                <p className="text-xxs text-muted-foreground truncate">
                  {activeBrand?.automationPaused
                    ? "Otomatisasi ditahan"
                    : activeBrand?.isGuestDemo
                      ? "Data sintetis demo"
                      : "Otomatisasi aktif"}
                </p>
              </div>
              <HugeiconsIcon
                aria-hidden="true"
                className="text-muted-foreground ml-auto size-4 shrink-0 group-data-[collapsible=icon]:hidden"
                icon={UnfoldMoreIcon}
              />
            </DropdownMenuTrigger>

            <DropdownMenuContent align="start" className="w-60">
              <DropdownMenuGroup>
                <DropdownMenuLabel>Pilih brand aktif</DropdownMenuLabel>
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuRadioGroup
                onValueChange={onBrandChange}
                value={activeBrandId}
              >
                {brands.map((brand) => (
                  <DropdownMenuRadioItem
                    className="cursor-pointer py-2"
                    key={brand.id}
                    value={brand.id}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium">
                        {brand.name}
                      </p>
                      <p className="text-xxs text-muted-foreground truncate">
                        {brand.automationPaused
                          ? "Otomatisasi ditahan"
                          : brand.isGuestDemo
                            ? "Data sintetis"
                            : "Aktif"}
                      </p>
                    </div>
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="cursor-pointer"
                nativeButton={false}
                render={<Link href="/settings#tambah-brand" />}
              >
                <HugeiconsIcon
                  aria-hidden="true"
                  className="size-4"
                  icon={PlusSignIcon}
                />
                <span>Tambah brand baru</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          {activeBrand && activeBrand.primaryChannels.length > 0 ? (
            <div className="mt-2.5 group-data-[collapsible=icon]:hidden">
              <p className="text-xxs text-muted-foreground font-medium">
                Kanal aktif ({activeBrand.primaryChannels.length})
              </p>
              <div className="mt-1 flex flex-wrap gap-1">
                {activeBrand.primaryChannels.slice(0, 4).map((channel) => (
                  <span
                    className="bg-secondary text-foreground rounded-md px-2 py-0.5 text-[11px] font-medium"
                    key={channel}
                  >
                    {getChannelLabel(channel)}
                  </span>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </SidebarHeader>

      <SidebarContent className="no-scrollbar px-2 pt-2.5 pb-2 group-data-[collapsible=icon]:overflow-x-hidden group-data-[collapsible=icon]:overflow-y-auto">
        <nav aria-label="Navigasi utama" className="flex flex-col gap-2">
          {BRANDOPS_NAV_SECTIONS.map((section) => (
            <SidebarGroup className="p-0" key={section.id}>
              <SidebarGroupLabel className="text-muted-foreground mb-1 h-5 px-2.5 text-[11px] font-medium group-data-[collapsible=icon]:hidden">
                {section.label}
              </SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu className="gap-0.5">
                  {section.items.map((item) => {
                    const active = activeNavHref === item.href;
                    const badgeCount = badgeByHref[item.href] ?? 0;

                    return (
                      <SidebarMenuItem key={item.href}>
                        <SidebarMenuButton
                          className="h-auto [&_svg]:size-4.5 group-data-[collapsible=icon]:size-11! group-data-[collapsible=icon]:justify-center! group-data-[collapsible=icon]:gap-0! group-data-[collapsible=icon]:p-0! group-data-[collapsible=icon]:[&>span]:hidden"
                          isActive={active}
                          render={
                            <Link
                              aria-current={active ? "page" : undefined}
                              className="text-muted-foreground hover:bg-sidebar-accent/70 hover:text-foreground aria-[current=page]:border-border aria-[current=page]:bg-card aria-[current=page]:text-foreground flex min-h-11 items-center gap-2.5 rounded-xl border border-transparent px-2.5 py-1.5 text-sm transition-colors aria-[current=page]:font-medium md:min-h-9"
                              href={item.href}
                              onClick={() => {
                                if (isMobile) {
                                  setOpenMobile(false);
                                }
                              }}
                            />
                          }
                          tooltip={item.title}
                        >
                          <span aria-hidden="true" className="shrink-0">
                            {item.icon}
                          </span>
                          <span className="truncate">{item.title}</span>
                          {badgeCount > 0 ? (
                            <span className="bg-secondary text-foreground ml-auto rounded-md px-1.5 py-0.5 font-mono text-[11px] font-semibold">
                              {badgeCount}
                            </span>
                          ) : null}
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    );
                  })}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          ))}
        </nav>
      </SidebarContent>

      <SidebarFooter className="p-0">
        <div className="bg-card border-border rounded-2xl border p-2 group-data-[collapsible=icon]:p-1.5">
          <DropdownMenu>
            <DropdownMenuTrigger
              aria-label="Menu akun dan tampilan"
              className="hover:bg-secondary focus-visible:ring-ring flex w-full items-center gap-2.5 rounded-xl p-1.5 text-left transition-colors outline-none focus-visible:ring-2 group-data-[collapsible=icon]:size-10 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:gap-0 group-data-[collapsible=icon]:p-0"
              type="button"
            >
              <Avatar className="size-9 shrink-0">
                <AvatarFallback className="bg-secondary text-foreground text-xs font-semibold">
                  {initials}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1 group-data-[collapsible=icon]:hidden">
                <p className="text-foreground truncate text-xs font-semibold">
                  {userName}
                </p>
                {userEmail ? (
                  <p className="text-muted-foreground truncate text-[11px]">
                    {userEmail}
                  </p>
                ) : null}
              </div>
            </DropdownMenuTrigger>

            <DropdownMenuContent align="start" className="w-60">
              <DropdownMenuGroup>
                <DropdownMenuLabel className="font-normal">
                  <p className="text-foreground truncate text-xs font-semibold">
                    {userName}
                  </p>
                  {userEmail ? (
                    <p className="text-muted-foreground truncate text-xs">
                      {userEmail}
                    </p>
                  ) : null}
                </DropdownMenuLabel>
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="cursor-pointer"
                nativeButton={false}
                render={<Link href="/onboarding?edit=1" />}
              >
                <HugeiconsIcon
                  aria-hidden="true"
                  className="size-4"
                  icon={UserEdit01Icon}
                />
                <span>Ubah Profil Brand</span>
              </DropdownMenuItem>
              <DropdownMenuItem
                className="cursor-pointer"
                nativeButton={false}
                render={<Link href="/settings" />}
              >
                <HugeiconsIcon
                  aria-hidden="true"
                  className="size-4"
                  icon={Settings01Icon}
                />
                <span>Pengaturan & OAuth</span>
              </DropdownMenuItem>
              <DropdownMenuItem
                className="cursor-pointer"
                onClick={toggleTheme}
              >
                <HugeiconsIcon
                  aria-hidden="true"
                  className="size-4"
                  icon={theme === "dark" ? Sun03Icon : Moon02Icon}
                />
                <span>
                  {theme === "dark" ? "Mode Terang (Cream)" : "Mode Gelap"}
                </span>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="cursor-pointer"
                disabled={loggingOut}
                onClick={onLogout}
                variant="destructive"
              >
                <HugeiconsIcon
                  aria-hidden="true"
                  className="size-4"
                  icon={Logout01Icon}
                />
                <span>
                  {loggingOut
                    ? "Keluar..."
                    : session.isGuest
                      ? "Keluar dari mode tamu"
                      : "Keluar"}
                </span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}

