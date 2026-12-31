"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MAX_BRANDS_PER_OWNER } from "@/lib/validations/brand";

export function AddBrandCard({ brandCount }: { brandCount: number }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const full = brandCount >= MAX_BRANDS_PER_OWNER;

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = new FormData(event.currentTarget).get("name");
    setBusy(true);
    setError(null);
    const response = await fetch("/api/brands", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    }).catch(() => null);
    if (!response?.ok) {
      const data = (await response?.json().catch(() => null)) as {
        error?: string;
        fieldErrors?: { name?: string[] };
      } | null;
      setError(
        data?.fieldErrors?.name?.[0] ?? data?.error ?? "Brand gagal dibuat.",
      );
      setBusy(false);
      return;
    }
    router.push("/onboarding?edit=1");
    router.refresh();
  }

  return (
    <Card id="tambah-brand">
      <CardHeader>
        <CardTitle>Tambah brand</CardTitle>
        <CardDescription>
          {brandCount} dari {MAX_BRANDS_PER_OWNER} brand terpakai. Data tiap
          brand terpisah. Ganti brand lewat menu di bawah sidebar.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="flex flex-col gap-3 sm:flex-row sm:items-end"
          onSubmit={handleSubmit}
        >
          <div className="flex-1 space-y-1.5">
            <Label htmlFor="new-brand-name">Nama brand baru</Label>
            <Input
              className="h-11 md:h-9"
              disabled={full}
              id="new-brand-name"
              name="name"
              required
            />
          </div>
          <Button
            className="min-h-11 sm:min-h-9"
            disabled={busy || full}
            size="sm"
            type="submit"
          >
            {busy ? "Membuat..." : "Buat brand"}
          </Button>
        </form>
        {error ? (
          <p className="text-destructive mt-2 text-xs" role="alert">
            {error}
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}
