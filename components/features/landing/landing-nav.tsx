"use client";

import {
  Cancel01Icon,
  Menu01Icon,
  Moon02Icon,
  Sun03Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { BrandOpsLogo } from "@/components/features/brandops-logo";
import { useWorkspaceTheme } from "@/components/features/theme-provider";
import { cn } from "@/lib/utils";
import { LANDING_NAV_ITEMS } from "./landing-data";
import { useLandingScroll } from "./landing-smooth-scroll";

export function LandingNav() {
  const { toggleTheme } = useWorkspaceTheme();
  const { scrollTo } = useLandingScroll();
  const [menuOpen, setMenuOpen] = useState(false);
  const [isVisible, setIsVisible] = useState(true);
  const [isScrolled, setIsScrolled] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const lastScrollYRef = useRef(0);

  useEffect(() => {
    let rafId = 0;

    const updateNavState = () => {
      rafId = 0;
      const currentY = window.scrollY;
      const delta = currentY - lastScrollYRef.current;

      setIsScrolled(currentY > 72);

      // Always show near top; below hero, hide when scrolling down and reveal on scroll up.
      if (currentY < 140) {
        setIsVisible(true);
      } else if (delta < -6) {
        setIsVisible(true);
      } else if (delta > 8) {
        setIsVisible(false);
      }

      lastScrollYRef.current = currentY;
    };

    const onScroll = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(updateNavState);
      }
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
      }
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  useEffect(() => {
    if (!menuOpen) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
        triggerRef.current?.focus();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [menuOpen]);

  function handleAnchorClick(
    event: React.MouseEvent<HTMLAnchorElement>,
    href: string,
  ) {
    event.preventDefault();
    setMenuOpen(false);

    if (href === "#cerita") {
      const prefersStickyStory = window.matchMedia(
        "(min-width: 1024px) and (prefers-reduced-motion: no-preference)",
      ).matches;
      const track = document.getElementById("cerita-track");
      if (prefersStickyStory && track) {
        const maxScroll = Math.max(1, track.offsetHeight - window.innerHeight);
        scrollTo(track.offsetTop + maxScroll * 0.42);
        return;
      }
    }

    scrollTo(href);
  }

  const showHeader = isVisible || menuOpen;

  return (
    <header
      className={cn(
        "fixed inset-x-0 top-0 z-50 px-4 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] sm:px-7",
        isScrolled ? "pt-3" : "pt-5 sm:pt-7",
        showHeader
          ? "translate-y-0 opacity-100"
          : "pointer-events-none -translate-y-full opacity-0",
      )}
    >
      <div
        className={cn(
          "mx-auto flex max-w-[1360px] items-center justify-between gap-3 rounded-2xl transition-all duration-300",
          isScrolled
            ? "bg-card/90 border-border border px-3.5 py-2 shadow-[0_14px_34px_-16px_rgba(20,20,19,0.2)] backdrop-blur-md"
            : "px-2 py-1 lg:px-4",
        )}
      >
        <Link
          aria-label="BrandOps, beranda"
          className="inline-flex min-h-11 shrink-0 items-center rounded-lg px-1 transition-opacity hover:opacity-80 lg:min-h-10"
          href="/"
          onClick={(event) => {
            if (window.location.pathname === "/") {
              event.preventDefault();
              scrollTo(0);
            }
          }}
        >
          <BrandOpsLogo className="h-6 w-auto sm:h-7" priority />
        </Link>

        <nav
          aria-label="Navigasi bagian landing page"
          className={cn(
            "hidden items-center gap-1 rounded-xl p-1 lg:flex",
            isScrolled
              ? ""
              : "bg-card/90 border-border border shadow-[0_4px_16px_-6px_rgba(20,20,19,0.1)] backdrop-blur-md",
          )}
        >
          {LANDING_NAV_ITEMS.map((item) => (
            <a
              className="text-muted-foreground hover:text-foreground hover:bg-secondary inline-flex min-h-9 items-center rounded-lg px-3.5 text-sm font-medium whitespace-nowrap transition-colors"
              href={item.href}
              key={item.href}
              onClick={(event) => handleAnchorClick(event, item.href)}
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="flex shrink-0 items-center gap-2">
          <button
            aria-label="Ubah tema terang atau gelap"
            className="bg-card/92 border-border text-foreground hover:bg-secondary inline-flex size-11 items-center justify-center rounded-xl border transition-colors lg:size-10"
            onClick={toggleTheme}
            title="Ubah tema"
            type="button"
          >
            <HugeiconsIcon
              aria-hidden="true"
              className="size-4.5 dark:hidden"
              icon={Moon02Icon}
            />
            <HugeiconsIcon
              aria-hidden="true"
              className="hidden size-4.5 dark:block"
              icon={Sun03Icon}
            />
          </button>

          <Link
            className="bg-card/92 border-border text-foreground hover:bg-secondary hidden min-h-10 items-center justify-center rounded-xl border px-4 text-sm font-medium whitespace-nowrap transition-colors sm:inline-flex"
            href="/login"
          >
            Masuk
          </Link>

          <button
            aria-controls="landing-mobile-menu"
            aria-expanded={menuOpen}
            className="bg-card/92 border-border text-foreground hover:bg-secondary inline-flex min-h-11 items-center gap-2 rounded-xl border px-3.5 text-sm font-medium transition-colors lg:hidden"
            onClick={() => setMenuOpen((prev) => !prev)}
            ref={triggerRef}
            type="button"
          >
            <HugeiconsIcon
              aria-hidden="true"
              className="size-4"
              icon={menuOpen ? Cancel01Icon : Menu01Icon}
            />
            <span>Menu</span>
          </button>
        </div>
      </div>

      {menuOpen ? (
        <nav
          aria-label="Menu navigasi ponsel"
          className="bg-popover border-border mx-auto mt-2 flex max-w-[1360px] flex-col gap-1 rounded-2xl border p-2 shadow-[0_18px_40px_rgba(20,20,19,0.16)] lg:hidden"
          id="landing-mobile-menu"
        >
          {LANDING_NAV_ITEMS.map((item) => (
            <a
              className="text-foreground hover:bg-secondary flex min-h-11 items-center rounded-xl px-3.5 text-sm font-medium transition-colors"
              href={item.href}
              key={item.href}
              onClick={(event) => handleAnchorClick(event, item.href)}
            >
              {item.label}
            </a>
          ))}
          <div className="border-border mt-1 flex flex-col gap-2 border-t pt-2 sm:flex-row">
            <Link
              className="border-border text-foreground hover:bg-secondary flex min-h-11 flex-1 items-center justify-center rounded-xl border px-4 text-sm font-medium transition-colors"
              href="/login"
              onClick={() => setMenuOpen(false)}
            >
              Masuk
            </Link>
            <Link
              className="bg-primary text-primary-foreground flex min-h-11 flex-1 items-center justify-center rounded-xl px-4 text-sm font-medium transition-opacity hover:opacity-90"
              href="/register"
              onClick={() => setMenuOpen(false)}
            >
              Buat Akun
            </Link>
          </div>
        </nav>
      ) : null}
    </header>
  );
}
