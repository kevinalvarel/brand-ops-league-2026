"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { useForm } from "react-hook-form";

import {
  AuthErrorBanner,
  AuthModeSwitch,
  PasswordInput,
} from "@/components/features/auth-form-parts";
import { GuestEntryButton } from "@/components/features/guest-entry-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { resolveSafeNextPath } from "@/lib/auth/redirect";
import { loginSchema, type LoginInput } from "@/lib/validations/auth";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = resolveSafeNextPath(searchParams.get("next"));
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  async function onSubmit(values: LoginInput) {
    setServerError(null);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });

      const data = (await response.json().catch(() => null)) as {
        error?: string;
        requiresOnboarding?: boolean;
      } | null;

      if (!response.ok) {
        setServerError(data?.error ?? "Gagal masuk. Periksa kembali akun Anda.");
        return;
      }

      router.push(data?.requiresOnboarding ? "/onboarding" : nextPath);
      router.refresh();
    } catch {
      setServerError("Koneksi ke server terputus. Silakan coba lagi.");
    }
  }

  return (
    <div className="space-y-7">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">
          Masuk ke ruang kerja
        </h1>
        <p className="text-muted-foreground text-sm leading-relaxed">
          Kelola fakta brand, draf konten, dan status otomatisasi Anda.
        </p>
      </div>

      <AuthModeSwitch active="login" />

      <form className="space-y-4" noValidate onSubmit={handleSubmit(onSubmit)}>
        <div className="space-y-2">
          <Label htmlFor="login-email">Email</Label>
          <Input
            aria-describedby={errors.email ? "login-email-error" : undefined}
            aria-invalid={Boolean(errors.email)}
            autoComplete="email"
            className="h-11"
            id="login-email"
            placeholder="nama@perusahaan.id"
            type="email"
            {...register("email")}
          />
          {errors.email ? (
            <p className="text-destructive text-xs" id="login-email-error">
              {errors.email.message}
            </p>
          ) : null}
        </div>

        <div className="space-y-2">
          <Label htmlFor="login-password">Password</Label>
          <PasswordInput
            aria-describedby={
              errors.password ? "login-password-error" : undefined
            }
            aria-invalid={Boolean(errors.password)}
            autoComplete="current-password"
            id="login-password"
            placeholder="Masukkan password"
            {...register("password")}
          />
          {errors.password ? (
            <p className="text-destructive text-xs" id="login-password-error">
              {errors.password.message}
            </p>
          ) : null}
        </div>

        {serverError ? <AuthErrorBanner message={serverError} /> : null}

        <Button
          className="h-11 w-full text-sm font-medium"
          disabled={isSubmitting}
          type="submit"
        >
          {isSubmitting ? "Memeriksa akun..." : "Masuk"}
        </Button>
      </form>

      <div className="space-y-3">
        <div className="flex items-center gap-3">
          <Separator className="flex-1" />
          <span className="text-muted-foreground text-xs">atau</span>
          <Separator className="flex-1" />
        </div>

        <GuestEntryButton
          className="h-11 w-full"
          label="Coba Mode Tamu"
          redirectTo={nextPath}
          variant="outline"
        />
        <p className="text-muted-foreground text-center text-xs leading-relaxed">
          Langsung buka ruang kerja sintetis NusaLogistik B2B tanpa perlu
          mendaftar.
        </p>
      </div>

      <p className="text-muted-foreground text-center text-sm">
        Belum punya akun?{" "}
        <Link
          className="text-foreground focus-visible:ring-ring rounded-sm font-medium underline underline-offset-4 outline-none focus-visible:ring-2"
          href="/register"
        >
          Buat akun baru
        </Link>
      </p>
    </div>
  );
}

function LoginSkeleton() {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-4 w-72" />
      </div>
      <Skeleton className="h-12 w-full rounded-lg" />
      <div className="space-y-4">
        <Skeleton className="h-11 w-full rounded-lg" />
        <Skeleton className="h-11 w-full rounded-lg" />
        <Skeleton className="h-11 w-full rounded-lg" />
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<LoginSkeleton />}>
      <LoginForm />
    </Suspense>
  );
}
