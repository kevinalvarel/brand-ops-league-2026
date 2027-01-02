import {
  Analytics01Icon,
  Calendar03Icon,
  DashboardSquare01Icon,
  InboxIcon,
  Megaphone01Icon,
  Sent02Icon,
  Settings01Icon,
  Store01Icon,
  TaskDone01Icon,
  UserSearch01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

import type { SidebarNavGroup } from "../types/app-sidebar";

export interface BrandOpsNavSection {
  id: string;
  label: string;
  items: readonly SidebarNavGroup[];
}

export const BRANDOPS_NAV_SECTIONS: readonly BrandOpsNavSection[] = [
  {
    id: "utama",
    label: "Ringkasan",
    items: [
      {
        title: "Beranda",
        href: "/dashboard",
        icon: <HugeiconsIcon aria-hidden="true" icon={DashboardSquare01Icon} />,
      },
      {
        title: "Laporan",
        href: "/analytics",
        icon: <HugeiconsIcon aria-hidden="true" icon={Analytics01Icon} />,
      },
    ],
  },
  {
    id: "konten",
    label: "Konten",
    items: [
      {
        title: "Rencana Promosi",
        href: "/campaigns",
        icon: <HugeiconsIcon aria-hidden="true" icon={Megaphone01Icon} />,
      },
      {
        title: "Draf Konten",
        href: "/studio",
        icon: <HugeiconsIcon aria-hidden="true" icon={Calendar03Icon} />,
      },
      {
        title: "Persetujuan",
        href: "/approvals",
        icon: <HugeiconsIcon aria-hidden="true" icon={TaskDone01Icon} />,
      },
      {
        title: "Jadwal Terbit",
        href: "/publisher",
        icon: <HugeiconsIcon aria-hidden="true" icon={Sent02Icon} />,
      },
    ],
  },
  {
    id: "prospek",
    label: "Pelanggan",
    items: [
      {
        title: "Calon Klien",
        href: "/leads",
        icon: <HugeiconsIcon aria-hidden="true" icon={UserSearch01Icon} />,
      },
      {
        title: "Kotak Masuk",
        href: "/inbox",
        icon: <HugeiconsIcon aria-hidden="true" icon={InboxIcon} />,
      },
    ],
  },
  {
    id: "sistem",
    label: "Manajemen",
    items: [
      {
        title: "Data Bisnis",
        href: "/brand-hub",
        icon: <HugeiconsIcon aria-hidden="true" icon={Store01Icon} />,
      },
      {
        title: "Pengaturan",
        href: "/settings",
        icon: <HugeiconsIcon aria-hidden="true" icon={Settings01Icon} />,
      },
    ],
  },
];

export const BRANDOPS_NAV_GROUPS: readonly SidebarNavGroup[] =
  BRANDOPS_NAV_SECTIONS.flatMap((section) => section.items);

export const BRANDOPS_DEFAULT_HREF = "/dashboard";

export const BRANDOPS_PAGE_TITLES: Record<string, string> = Object.fromEntries(
  BRANDOPS_NAV_GROUPS.map((group) => [group.href, group.title]),
);

export function resolveActiveNavHref(pathname: string): string {
  const matched = BRANDOPS_NAV_GROUPS.find(
    (group) =>
      pathname === group.href || pathname.startsWith(`${group.href}/`),
  );
  return matched?.href ?? pathname;
}

export function resolvePageTitle(pathname: string): string {
  const activeHref = resolveActiveNavHref(pathname);
  return BRANDOPS_PAGE_TITLES[activeHref] ?? "Beranda";
}
