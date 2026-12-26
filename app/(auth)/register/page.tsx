"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";

import { GuestEntryButton } from "@/components/features/guest-entry-button";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { registerSchema, type RegisterInput } from "@/lib/validations/auth";

export default function RegisterPage() {
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
    defaultValues: { name: "", email: "", password: "" },
  });

  async function onSubmit(values: RegisterInput) {
    setServerError(null);
    try {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });

      if (!response.ok) {
        const data = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        setServerError(data?.error ?? "Pendaftaran gagal. Coba lagi.");
        return;
      }

      router.push("/dashboard");
      router.refresh();
    } catch {
      setServerError("Koneksi ke server terputus. Silakan coba lagi.");
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Buat Akun BrandOps</CardTitle>
        <CardDescription>
          Sistem akan membuat ruang kerja brand awal yang terpisah untuk akun
          Anda.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <form className="space-y-4" noValidate onSubmit={handleSubmit(onSubmit)}>
          <div className="space-y-2">
            <Label htmlFor="register-name">Nama</Label>
            <Input
              aria-invalid={Boolean(errors.name)}
              autoComplete="name"
              className="min-h-11 sm:min-h-9"
              id="register-name"
              placeholder="Nama Anda"
              type="text"
              {...register("name")}
            />
            {errors.name ? (
              <p className="text-destructive text-xs">{errors.name.message}</p>
            ) : null}
          </div>

          <div className="space-y-2">
            <Label htmlFor="register-email">Email</Label>
            <Input
              aria-invalid={Boolean(errors.email)}
              autoComplete="email"
              className="min-h-11 sm:min-h-9"
              id="register-email"
              placeholder="nama@perusahaan.id"
              type="email"
              {...register("email")}
            />
            {errors.email ? (
              <p className="text-destructive text-xs">{errors.email.message}</p>
            ) : null}
          </div>

          <div className="space-y-2">
            <Label htmlFor="register-password">Password</Label>
            <Input
              aria-invalid={Boolean(errors.password)}
              autoComplete="new-password"
              className="min-h-11 sm:min-h-9"
              id="register-password"
              placeholder="Minimal 8 karakter"
              type="password"
              {...register("password")}
            />
            {errors.password ? (
              <p className="text-destructive text-xs">
                {errors.password.message}
              </p>
            ) : null}
          </div>

          {serverError ? (
            <p className="text-destructive text-sm" role="alert">
              {serverError}
            </p>
          ) : null}

          <Button
            className="min-h-11 w-full sm:min-h-9"
            disabled={isSubmitting}
            type="submit"
          >
            {isSubmitting ? "Membuat akun..." : "Buat Akun"}
          </Button>
        </form>

        <div className="flex items-center gap-3">
          <Separator className="flex-1" />
          <span className="text-muted-foreground text-xs">atau</span>
          <Separator className="flex-1" />
        </div>

        <GuestEntryButton className="min-h-11 w-full sm:min-h-9" variant="outline" />
      </CardContent>
      <CardFooter className="justify-center text-sm">
        <span className="text-muted-foreground">Sudah punya akun?</span>
        <Link
          className="text-foreground ml-1.5 font-medium underline underline-offset-4"
          href="/login"
        >
          Masuk
        </Link>
      </CardFooter>
    </Card>
  );
}

