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
    label: "Utama",
    items: [
      {
        title: "Dashboard",
        href: "/dashboard",
        icon: <HugeiconsIcon icon={DashboardSquare01Icon} />,
      },
      {
        title: "Brand Hub",
        href: "/brand-hub",
        icon: <HugeiconsIcon icon={Store01Icon} />,
      },
    ],
  },
  {
    id: "konten",
    label: "Konten & Publikasi",
    items: [
      {
        title: "Kampanye",
        href: "/campaigns",
        icon: <HugeiconsIcon icon={Megaphone01Icon} />,
      },
      {
        title: "Content Studio",
        href: "/studio",
        icon: <HugeiconsIcon icon={Calendar03Icon} />,
      },
      {
        title: "Persetujuan",
        href: "/approvals",
        icon: <HugeiconsIcon icon={TaskDone01Icon} />,
      },
      {
        title: "Publisher",
        href: "/publisher",
        icon: <HugeiconsIcon icon={Sent02Icon} />,
      },
    ],
  },
  {
    id: "prospek",
    label: "Prospek & Pesan",
    items: [
      {
        title: "Lead Finder",
        href: "/leads",
        icon: <HugeiconsIcon icon={UserSearch01Icon} />,
      },
      {
        title: "Inbox",
        href: "/inbox",
        icon: <HugeiconsIcon icon={InboxIcon} />,
      },
    ],
  },
  {
    id: "sistem",
    label: "Observasi & Sistem",
    items: [
      {
        title: "Analytics",
        href: "/analytics",
        icon: <HugeiconsIcon icon={Analytics01Icon} />,
      },
      {
        title: "Pengaturan",
        href: "/settings",
        icon: <HugeiconsIcon icon={Settings01Icon} />,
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
  return BRANDOPS_PAGE_TITLES[activeHref] ?? "Dashboard";
}
