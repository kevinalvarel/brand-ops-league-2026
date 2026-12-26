"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";

function resolveSafeRedirect(path?: string): string {
  if (!path || !path.startsWith("/") || path.startsWith("//")) {
    return "/dashboard";
  }
  return path;
}

export function GuestEntryButton({
  label = "Masuk Mode Tamu (Data Sintetis)",
  variant = "default",
  className,
  redirectTo,
}: {
  label?: string;
  variant?: "default" | "outline" | "secondary";
  className?: string;
  redirectTo?: string;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleStartGuest() {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/auth/guest", { method: "POST" });
      const data = (await response.json().catch(() => null)) as {
        error?: string;
        requiresOnboarding?: boolean;
      } | null;

      if (!response.ok) {
        setError(data?.error ?? "Gagal memulai mode tamu. Coba lagi.");
        return;
      }
      router.push(
        data?.requiresOnboarding
          ? "/onboarding"
          : resolveSafeRedirect(redirectTo)
      );
      router.refresh();
    } catch {
      setError("Koneksi ke server terputus. Periksa server lalu coba lagi.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <Button
        className={className}
        disabled={loading}
        onClick={handleStartGuest}
        size="lg"
        type="button"
        variant={variant}
      >
        {loading ? "Menyiapkan data sintetis..." : label}
      </Button>
      {error ? (
        <p className="text-destructive text-xs" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
