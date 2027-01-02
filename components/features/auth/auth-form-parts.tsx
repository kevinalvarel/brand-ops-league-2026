"use client";

import {
  AlertCircleIcon,
  ViewIcon,
  ViewOffIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { cn } from "cn";
import Link from "next/link";
import { useState, type ComponentProps } from "react";

import { Input } from "@/components/ui/input";
import { resolveSafeNextPath } from "@/lib/auth/redirect";

export function sanitizeNextPath(raw: string | null | undefined): string {
  return resolveSafeNextPath(raw, "/dashboard");
}

export function AuthModeSwitch({ active }: { active: "login" | "register" }) {
  return (
    <nav
      aria-label="Pilih mode autentikasi"
      className="bg-muted grid grid-cols-2 rounded-lg p-1"
    >
      <Link
        aria-current={active === "login" ? "page" : undefined}
        className={cn(
          "focus-visible:ring-ring flex min-h-10 items-center justify-center rounded-md text-sm font-medium transition-colors outline-none focus-visible:ring-2",
          active === "login"
            ? "bg-background text-foreground shadow-xs"
            : "text-muted-foreground hover:text-foreground"
        )}
        href="/login"
      >
        Masuk
      </Link>
      <Link
        aria-current={active === "register" ? "page" : undefined}
        className={cn(
          "focus-visible:ring-ring flex min-h-10 items-center justify-center rounded-md text-sm font-medium transition-colors outline-none focus-visible:ring-2",
          active === "register"
            ? "bg-background text-foreground shadow-xs"
            : "text-muted-foreground hover:text-foreground"
        )}
        href="/register"
      >
        Daftar
      </Link>
    </nav>
  );
}

export function PasswordInput({
  className,
  ...props
}: Omit<ComponentProps<typeof Input>, "type">) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="relative">
      <Input
        className={cn("h-11 pr-12", className)}
        type={visible ? "text" : "password"}
        {...props}
      />
      <button
        aria-label={visible ? "Sembunyikan password" : "Tampilkan password"}
        aria-pressed={visible}
        className="text-muted-foreground hover:text-foreground focus-visible:ring-ring absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-lg transition-colors outline-none focus-visible:ring-2"
        onClick={() => setVisible((prev) => !prev)}
        type="button"
      >
        <HugeiconsIcon
          aria-hidden="true"
          className="size-4"
          icon={visible ? ViewOffIcon : ViewIcon}
        />
      </button>
    </div>
  );
}

export function AuthErrorBanner({ message }: { message: string }) {
  return (
    <div
      className="border-destructive/30 bg-destructive/8 text-destructive flex items-start gap-2.5 rounded-lg border px-3.5 py-2.5 text-sm leading-snug"
      role="alert"
    >
      <HugeiconsIcon
        aria-hidden="true"
        className="mt-0.5 size-4 shrink-0"
        icon={AlertCircleIcon}
      />
      <span>{message}</span>
    </div>
  );
}

