"use client";

import {
  Cancel01Icon,
  Notification03Icon,
  Search01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

import {
  BRANDOPS_NAV_GROUPS,
  resolveActiveNavHref,
  resolvePageTitle,
} from "@/components/notra-ui/navigations/app-sidebar/constants/brandops-nav";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group";
import { SidebarTrigger } from "@/components/ui/sidebar";
import type { AccessibleBrand } from "@/lib/auth/types";
import { cn } from "@/lib/utils";
import { CrisisControl } from "@/components/layout/crisis-control";
import { ExecutionTraceDrawer } from "@/components/layout/execution-trace-drawer";
import type { ShellCounts } from "@/components/layout/workspace-sidebar";

interface QuickSearchEntry {
  label: string;
  description: string;
  href: string;
  keywords: string;
}

const QUICK_SEARCH_ENTRIES: QuickSearchEntry[] = [
  ...BRANDOPS_NAV_GROUPS.map((item) => ({
    label: item.title,
    description: `Buka halaman ${item.title}`,
    href: item.href,
    keywords: `${item.title} ${item.href}`.toLowerCase(),
  })),
  {
    label: "Buat Rencana Promosi",
    description: "Susun strategi kampanye baru bersama AI",
    href: "/campaigns/brief",
    keywords: "kampanye buat brief gemini rencana promosi",
  },
  {
    label: "Cek Info Draf Konten",
    description: "Periksa info lama atau harga yang berubah",
    href: "/studio/claims",
    keywords: "info cek harga kadaluarsa studio",
  },
  {
    label: "Data & Harga Resmi Bisnis",
    description: "Kelola daftar harga dan info di Data Bisnis",
    href: "/brand-hub/facts",
    keywords: "data harga faq pusat data bisnis brand hub",
  },
  {
    label: "Cari Kontak Calon Klien",
    description: "Temukan kontak bisnis publik dari situs web",
    href: "/leads/scrape",
    keywords: "prospek cari calon klien csv kontak",
  },
  {
    label: "Koneksi Akun & Privasi",
    description: "Kelola akun media sosial dan pengaturan data",
    href: "/settings",
    keywords: "koneksi akun linkedin whatsapp email privasi pengaturan",
  },
];

interface WorkspaceTopbarProps {
  isGuest: boolean;
  activeBrand: AccessibleBrand | undefined;
  shellCounts: ShellCounts;
  onCrisisChange: (nextPaused: boolean) => void;
}

export function WorkspaceTopbar({
  isGuest,
  activeBrand,
  shellCounts,
  onCrisisChange,
}: WorkspaceTopbarProps) {
  const pathname = usePathname();
  const router = useRouter();

  const [searchQuery, setSearchQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [isMobileSearchOpen, setIsMobileSearchOpen] = useState(false);

  const searchContainerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const mobileSearchInputRef = useRef<HTMLInputElement>(null);

  const activeNavHref = resolveActiveNavHref(pathname);
  const pageTitle = resolvePageTitle(pathname);
  const currentNav = BRANDOPS_NAV_GROUPS.find(
    (item) => item.href === activeNavHref,
  );

  const filteredResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) {
      return QUICK_SEARCH_ENTRIES.slice(0, 6);
    }
    return QUICK_SEARCH_ENTRIES.filter(
      (entry) =>
        entry.label.toLowerCase().includes(q) ||
        entry.description.toLowerCase().includes(q) ||
        entry.keywords.includes(q),
    ).slice(0, 7);
  }, [searchQuery]);

  const safeActiveIndex =
    filteredResults.length > 0
      ? Math.min(activeIndex, filteredResults.length - 1)
      : 0;

  const totalPendingAlerts =
    shellCounts.pendingApprovals +
    shellCounts.heldDrafts +
    shellCounts.unanswered;

  const pendingItems = [
    shellCounts.pendingApprovals > 0
      ? {
          id: "approvals",
          title: `${shellCounts.pendingApprovals} persetujuan menunggu`,
          description:
            "Tinjau draf terbit atau balasan penting sebelum dikirim.",
          href: "/approvals",
        }
      : null,
    shellCounts.heldDrafts > 0
      ? {
          id: "held-drafts",
          title: `${shellCounts.heldDrafts} draf perlu pembaruan info`,
          description:
            "Ada harga atau info yang berubah di Pusat Data.",
          href: "/studio/claims",
        }
      : null,
    shellCounts.unanswered > 0
      ? {
          id: "unanswered",
          title: `${shellCounts.unanswered} pesan belum dibalas`,
          description: "Periksa percakapan masuk di Kotak Masuk.",
          href: "/inbox",
        }
      : null,
  ].filter(Boolean) as Array<{
    id: string;
    title: string;
    description: string;
    href: string;
  }>;

  function navigateToResult(href: string) {
    setSearchOpen(false);
    setIsMobileSearchOpen(false);
    setSearchQuery("");
    router.push(href);
  }

  function handleSearchKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setSearchOpen(true);
      setActiveIndex((prev) =>
        filteredResults.length === 0 ? 0 : (prev + 1) % filteredResults.length,
      );
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setSearchOpen(true);
      setActiveIndex((prev) =>
        filteredResults.length === 0
          ? 0
          : (prev - 1 + filteredResults.length) % filteredResults.length,
      );
    } else if (event.key === "Enter" && filteredResults[safeActiveIndex]) {
      event.preventDefault();
      navigateToResult(filteredResults[safeActiveIndex].href);
    } else if (event.key === "Escape") {
      setSearchOpen(false);
      setIsMobileSearchOpen(false);
      searchInputRef.current?.blur();
    }
  }

  useEffect(() => {
    const handleGlobalKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        if (window.matchMedia("(max-width: 1023px)").matches) {
          setIsMobileSearchOpen(true);
          requestAnimationFrame(() => mobileSearchInputRef.current?.focus());
          return;
        }
        setSearchOpen(true);
        requestAnimationFrame(() => searchInputRef.current?.focus());
      }
    };

    const handleClickOutside = (event: MouseEvent) => {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(event.target as Node)
      ) {
        setSearchOpen(false);
      }
    };

    window.addEventListener("keydown", handleGlobalKeyDown);
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      window.removeEventListener("keydown", handleGlobalKeyDown);
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  return (
    <header className="bg-card border-border relative flex h-16 w-full min-w-0 items-center justify-between gap-2 border px-3 md:rounded-t-2xl md:px-6">
      {isMobileSearchOpen ? (
        <div className="relative flex w-full items-center gap-2 lg:hidden">
          <InputGroup className="bg-secondary h-11 flex-1 border-none px-2.5">
            <InputGroupAddon className="pl-0">
              <HugeiconsIcon
                aria-hidden="true"
                className="text-input-addon-foreground size-4"
                icon={Search01Icon}
              />
            </InputGroupAddon>
            <InputGroupInput
              aria-label="Cari menu atau fitur BrandOps"
              className="h-full p-0 px-1.5!"
              onChange={(event) => {
                setSearchQuery(event.target.value);
                setActiveIndex(0);
              }}
              onKeyDown={handleSearchKeyDown}
              placeholder="Cari menu atau fitur..."
              ref={mobileSearchInputRef}
              value={searchQuery}
            />
          </InputGroup>
          <Button
            aria-label="Tutup pencarian"
            className="size-11 shrink-0 rounded-full"
            onClick={() => {
              setIsMobileSearchOpen(false);
              setSearchQuery("");
            }}
            size="icon"
            type="button"
            variant="outline"
          >
            <HugeiconsIcon
              aria-hidden="true"
              className="size-4.5"
              icon={Cancel01Icon}
            />
          </Button>

          <div className="bg-popover border-border absolute inset-x-0 top-13 z-50 rounded-xl border p-1.5 shadow-md">
            {filteredResults.length === 0 ? (
              <p className="text-muted-foreground px-3 py-2.5 text-xs">
                Tidak ada menu yang cocok dengan &ldquo;{searchQuery}&rdquo;.
              </p>
            ) : (
              <ul role="listbox">
                {filteredResults.map((item, idx) => (
                  <li key={item.href}>
                    <button
                      className={cn(
                        "flex min-h-11 w-full flex-col items-start justify-center rounded-lg px-3 py-2 text-left transition-colors",
                        idx === safeActiveIndex
                          ? "bg-secondary text-foreground"
                          : "hover:bg-secondary/70",
                      )}
                      onClick={() => navigateToResult(item.href)}
                      type="button"
                    >
                      <span className="text-xs font-medium">{item.label}</span>
                      <span className="text-muted-foreground text-[11px]">
                        {item.description}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      ) : (
        <>
          <div className="flex min-w-0 flex-1 items-center gap-2.5 md:gap-3 lg:gap-4">
            <SidebarTrigger
              aria-label="Buka menu navigasi"
              className="size-11 shrink-0 rounded-xl md:hidden [&_svg]:size-5"
            />

            <div className="flex min-w-0 shrink items-center gap-2">
              {currentNav ? (
                <span
                  aria-hidden="true"
                  className="text-muted-foreground hidden shrink-0 sm:inline-flex [&_svg]:size-4.5"
                >
                  {currentNav.icon}
                </span>
              ) : null}
              <h1 className="truncate text-base font-semibold tracking-tight md:text-lg">
                {pageTitle}
              </h1>
            </div>

            <div
              className="relative hidden min-w-0 flex-1 lg:block lg:max-w-56 xl:max-w-72"
              ref={searchContainerRef}
            >
              <InputGroup className="bg-secondary h-9 w-full border-none px-2.5">
                <InputGroupAddon className="pl-0">
                  <HugeiconsIcon
                    aria-hidden="true"
                    className="text-input-addon-foreground size-4"
                    icon={Search01Icon}
                  />
                </InputGroupAddon>
                <InputGroupInput
                  aria-expanded={searchOpen}
                  aria-label="Cari menu atau fitur BrandOps"
                  className="h-full min-w-0 p-0 px-1.5! text-sm"
                  onChange={(event) => {
                    setSearchQuery(event.target.value);
                    setSearchOpen(true);
                    setActiveIndex(0);
                  }}
                  onFocus={() => setSearchOpen(true)}
                  onKeyDown={handleSearchKeyDown}
                  placeholder="Cari menu atau fitur..."
                  ref={searchInputRef}
                  value={searchQuery}
                />
                {searchQuery === "" ? (
                  <InputGroupAddon
                    align="inline-end"
                    className="text-input-addon-foreground hidden pr-0 xl:flex"
                  >
                    <kbd className="bg-card border-border rounded border px-1.5 py-0.5 font-mono text-[10px]">
                      Ctrl K
                    </kbd>
                  </InputGroupAddon>
                ) : null}
              </InputGroup>

              {searchOpen ? (
                <div className="bg-popover border-border absolute top-11 left-0 z-50 w-80 rounded-xl border p-1.5 shadow-md">
                  {filteredResults.length === 0 ? (
                    <p className="text-muted-foreground px-3 py-2.5 text-xs">
                      Tidak ada menu yang cocok dengan &ldquo;{searchQuery}
                      &rdquo;.
                    </p>
                  ) : (
                    <ul role="listbox">
                      {filteredResults.map((item, idx) => (
                        <li key={item.href}>
                          <button
                            className={cn(
                              "flex w-full flex-col items-start rounded-lg px-3 py-2 text-left transition-colors",
                              idx === safeActiveIndex
                                ? "bg-secondary text-foreground"
                                : "hover:bg-secondary/70",
                            )}
                            onClick={() => navigateToResult(item.href)}
                            onMouseEnter={() => setActiveIndex(idx)}
                            type="button"
                          >
                            <span className="text-xs font-medium">
                              {item.label}
                            </span>
                            <span className="text-muted-foreground text-[11px]">
                              {item.description}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ) : null}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {isGuest ? (
              <Badge className="hidden xl:inline-flex" variant="outline">
                Mode Tamu
              </Badge>
            ) : null}

            <Button
              aria-label="Cari menu atau fitur"
              className="size-11 rounded-full lg:hidden md:size-9"
              onClick={() => {
                setIsMobileSearchOpen(true);
                requestAnimationFrame(() =>
                  mobileSearchInputRef.current?.focus(),
                );
              }}
              size="icon"
              type="button"
              variant="outline"
            >
              <HugeiconsIcon
                aria-hidden="true"
                className="size-4.5"
                icon={Search01Icon}
              />
            </Button>

            <DropdownMenu>
              <DropdownMenuTrigger
                aria-label={
                  totalPendingAlerts > 0
                    ? `Tindakan menunggu (${totalPendingAlerts})`
                    : "Tindakan menunggu"
                }
                className={buttonVariants({
                  variant: "outline",
                  size: "icon",
                  className: "relative size-11 rounded-full md:size-9",
                })}
                type="button"
              >
                <HugeiconsIcon
                  aria-hidden="true"
                  className="size-4.5"
                  icon={Notification03Icon}
                />
                {totalPendingAlerts > 0 ? (
                  <span className="bg-destructive text-primary-foreground absolute -top-0.5 -right-0.5 flex min-w-4.5 items-center justify-center rounded-full px-1 font-mono text-[10px] font-semibold">
                    {totalPendingAlerts}
                  </span>
                ) : null}
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="end"
                className="w-[min(19rem,calc(100vw-2rem))]"
              >
                <DropdownMenuGroup>
                  <DropdownMenuLabel>Tindakan Menunggu</DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  {pendingItems.length === 0 ? (
                    <div className="text-muted-foreground px-3 py-4 text-xs">
                      Semua antrean persetujuan, info konten, dan pesan sudah
                      beres.
                    </div>
                  ) : (
                    pendingItems.map((item) => (
                      <DropdownMenuItem
                        className="cursor-pointer items-start py-2.5"
                        key={item.id}
                        nativeButton={false}
                        render={<Link href={item.href} />}
                      >
                        <div className="space-y-0.5">
                          <p className="text-xs font-medium">{item.title}</p>
                          <p className="text-muted-foreground text-[11px] leading-snug">
                            {item.description}
                          </p>
                        </div>
                      </DropdownMenuItem>
                    ))
                  )}
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="cursor-pointer justify-center text-xs font-medium"
                  nativeButton={false}
                  render={<Link href="/approvals" />}
                >
                  Buka Panel Persetujuan
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            {activeBrand ? (
              <>
                <ExecutionTraceDrawer
                  brandId={activeBrand.id}
                  brandName={activeBrand.name}
                />
                <CrisisControl
                  brandId={activeBrand.id}
                  brandName={activeBrand.name}
                  onStatusChange={onCrisisChange}
                  paused={activeBrand.automationPaused}
                />
              </>
            ) : null}
          </div>
        </>
      )}
    </header>
  );
}
