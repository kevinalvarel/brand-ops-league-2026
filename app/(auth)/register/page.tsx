"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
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
import {
  registerFormSchema,
  type RegisterFormInput,
} from "@/lib/validations/auth";

export default function RegisterPage() {
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormInput>({
    resolver: zodResolver(registerFormSchema),
    defaultValues: { name: "", email: "", password: "", confirmPassword: "" },
  });

  async function onSubmit(values: RegisterFormInput) {
    setServerError(null);
    try {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: values.name,
          email: values.email,
          password: values.password,
        }),
      });

      if (!response.ok) {
        const data = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        setServerError(data?.error ?? "Pendaftaran gagal. Coba lagi.");
        return;
      }

      router.push("/onboarding");
      router.refresh();
    } catch {
      setServerError("Koneksi ke server terputus. Silakan coba lagi.");
    }
  }

  return (
    <div className="space-y-7">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">
          Buat akun BrandOps
        </h1>
        <p className="text-muted-foreground text-sm leading-relaxed">
          Akun baru otomatis mendapatkan ruang kerja brand terpisah untuk data
          Anda.
        </p>
      </div>

      <AuthModeSwitch active="register" />

      <form className="space-y-4" noValidate onSubmit={handleSubmit(onSubmit)}>
        <div className="space-y-2">
          <Label htmlFor="register-name">Nama lengkap</Label>
          <Input
            aria-describedby={errors.name ? "register-name-error" : undefined}
            aria-invalid={Boolean(errors.name)}
            autoComplete="name"
            className="h-11"
            id="register-name"
            placeholder="Nama Anda"
            type="text"
            {...register("name")}
          />
          {errors.name ? (
            <p className="text-destructive text-xs" id="register-name-error">
              {errors.name.message}
            </p>
          ) : null}
        </div>

        <div className="space-y-2">
          <Label htmlFor="register-email">Email</Label>
          <Input
            aria-describedby={errors.email ? "register-email-error" : undefined}
            aria-invalid={Boolean(errors.email)}
            autoComplete="email"
            className="h-11"
            id="register-email"
            placeholder="nama@perusahaan.id"
            type="email"
            {...register("email")}
          />
          {errors.email ? (
            <p className="text-destructive text-xs" id="register-email-error">
              {errors.email.message}
            </p>
          ) : null}
        </div>

        <div className="space-y-2">
          <Label htmlFor="register-password">Password</Label>
          <PasswordInput
            aria-describedby={
              errors.password
                ? "register-password-error"
                : "register-password-hint"
            }
            aria-invalid={Boolean(errors.password)}
            autoComplete="new-password"
            id="register-password"
            placeholder="Minimal 8 karakter"
            {...register("password")}
          />
          {errors.password ? (
            <p
              className="text-destructive text-xs"
              id="register-password-error"
            >
              {errors.password.message}
            </p>
          ) : (
            <p
              className="text-muted-foreground text-xs"
              id="register-password-hint"
            >
              Gunakan 8 sampai 72 karakter.
            </p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="register-confirm-password">Konfirmasi password</Label>
          <PasswordInput
            aria-describedby={
              errors.confirmPassword
                ? "register-confirm-password-error"
                : undefined
            }
            aria-invalid={Boolean(errors.confirmPassword)}
            autoComplete="new-password"
            id="register-confirm-password"
            placeholder="Ulangi password"
            {...register("confirmPassword")}
          />
          {errors.confirmPassword ? (
            <p
              className="text-destructive text-xs"
              id="register-confirm-password-error"
            >
              {errors.confirmPassword.message}
            </p>
          ) : null}
        </div>

        {serverError ? <AuthErrorBanner message={serverError} /> : null}

        <Button
          className="h-11 w-full text-sm font-medium"
          disabled={isSubmitting}
          type="submit"
        >
          {isSubmitting ? "Membuat akun..." : "Buat Akun"}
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
          variant="outline"
        />
        <p className="text-muted-foreground text-center text-xs leading-relaxed">
          Ingin melihat alur dulu? Mode tamu membuka data sintetis NusaLogistik
          B2B tanpa registrasi.
        </p>
      </div>

      <p className="text-muted-foreground text-center text-sm">
        Sudah punya akun?{" "}
        <Link
          className="text-foreground focus-visible:ring-ring rounded-sm font-medium underline underline-offset-4 outline-none focus-visible:ring-2"
          href="/login"
        >
          Masuk di sini
        </Link>
      </p>
    </div>
  );
}
